import { useState, useEffect, useRef } from 'react';
import { toast } from 'react-toastify';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import { inboundInvoiceFormSchema } from '../../../../../../../shared-utils/inboundInvoiceFormSchema';
import { inboundXmlUploadFormSchema } from '../../../../../../../shared-utils/fileFormSchemas';
import { inboundXmlFormSchema } from '../../../../../../../shared-utils/lookupFormSchemas';
import { normalizeFiscalIdentifier } from '../../../../../../../shared-utils/fiscalIdentifiers';
import { hasInboundItemCommercialData } from '../../../../../../../shared-utils/inboundInvoiceCompleteness';
import { assertInboundInvoiceRecipientMatchesCompany } from '../../../../../../../shared-utils/inboundInvoiceRecipient';
import { getSettings } from '@/pages/utils/settingsService';
import type { z } from 'zod';
import {
  saveInboundInvoice,
  checkInboundInvoiceKeyExists,
} from '@/pages/utils/inboundNfe/inboundInvoicesService';
import { parseInboundNfeXml } from '@/pages/utils/inboundNfe/inboundXmlParser';
import { InboundInvoice } from '@/pages/utils/inboundNfe/inboundNfeTypes';
import { INBOUND_XML_WITHOUT_COMMERCIAL_DATA_ERROR } from '../../../../../../../shared-utils/inboundSummaryHelp';
import { findInboundInvoiceSupplier } from '@/pages/utils/inboundNfe/services/inboundInvoiceSupplierLookupService';
import { isSalvadosOnlySupplier } from '../../../../../../../shared-utils/productSupplierStockOrigin';
import { markInboundInvoiceItemsNotApplicable } from '../../../../../../../shared-utils/inboundInvoiceSupplierRules';

export interface UseInboundDocumentImportProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onImportSuccess: (invoice: InboundInvoice) => void;
  readonly initialFile?: File | null;
  readonly expectedAccessKey?: string;
}

interface PendingXmlReplacement {
  readonly incomingInvoice: InboundInvoice;
  readonly existingInvoice: InboundInvoice;
  readonly source: 'file' | 'sefaz';
}

export function useInboundDocumentImport({
  isOpen,
  onClose,
  onImportSuccess,
  initialFile,
  expectedAccessKey,
}: UseInboundDocumentImportProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const { validateAndRun } = useZodForm(inboundInvoiceFormSchema, {} as z.input<typeof inboundInvoiceFormSchema>);
  const fileForm = useZodForm(inboundXmlUploadFormSchema, { file: undefined as unknown as File });
  const xmlForm = useZodForm(inboundXmlFormSchema, { xml: '' });
  const importInFlight = useRef(false);
  const showValidationError = (errors: Parameters<typeof flattenFormErrors>[0]) =>
    toast.error(Object.values(flattenFormErrors(errors))[0]);

  // Alerta de chave duplicada
  const [duplicateAlertOpen, setDuplicateAlertOpen] = useState(false);
  const [duplicateKey, setDuplicateKey] = useState('');
  const [duplicateExistingInvoice, setDuplicateExistingInvoice] = useState<InboundInvoice | null>(
    null
  );
  const [pendingXmlReplacement, setPendingXmlReplacement] = useState<PendingXmlReplacement | null>(null);

  /**
   * Persiste a nota no banco de dados e aciona o callback de sucesso
   */
  const persistAndFinish = async (
    parsedInvoice: InboundInvoice,
    source: 'file' | 'sefaz' = 'file',
    confirmedExistingInvoice?: InboundInvoice
  ) => {
    const expectedKey = normalizeFiscalIdentifier(expectedAccessKey);
    const parsedKey = normalizeFiscalIdentifier(parsedInvoice.nfeKey);
    if (expectedAccessKey !== undefined && (expectedKey.length !== 44 || parsedKey !== expectedKey)) {
      toast.error('O XML selecionado não corresponde à chave desta nota fiscal incompleta.');
      return;
    }
    await validateAndRun({ ...parsedInvoice, items: parsedInvoice.items.map((item) => ({ ...item })) }, async (data) => {
      let validated = data as InboundInvoice;
      const cleanKey = validated.nfeKey;
      assertInboundInvoiceRecipientMatchesCompany(validated.recipientCnpj, getSettings().companyCnpj);

      // Verifica duplicidade no banco
      setStatusMessage('Verificando notas existentes...');
      const existing = await checkInboundInvoiceKeyExists(cleanKey);
      let isReplacingExisting = false;
      if (!existing && confirmedExistingInvoice) {
        setPendingXmlReplacement(null);
        setDuplicateAlertOpen(false);
        setDuplicateKey('');
        setDuplicateExistingInvoice(null);
        toast.warn('A nota cadastrada não está mais disponível. Importe o XML novamente para conferir a situação atual.');
        return;
      }
      if (existing) {
        const hasExactSameXml =
          typeof existing.rawXml === 'string' &&
          typeof validated.rawXml === 'string' &&
          existing.rawXml === validated.rawXml;
        if (hasExactSameXml) {
          setPendingXmlReplacement(null);
          setDuplicateAlertOpen(false);
          toast.info('Esta NF-e já está cadastrada com este mesmo XML.');
          onImportSuccess(existing);
          onClose();
          return;
        }

        if (!hasInboundItemCommercialData(validated.items)) {
          throw new Error(INBOUND_XML_WITHOUT_COMMERCIAL_DATA_ERROR);
        }

        if (
          !confirmedExistingInvoice ||
          confirmedExistingInvoice.id !== existing.id ||
          confirmedExistingInvoice.rawXml !== existing.rawXml
        ) {
          setPendingXmlReplacement({ incomingInvoice: validated, existingInvoice: existing, source });
          setDuplicateKey(cleanKey);
          setDuplicateExistingInvoice(existing);
          setDuplicateAlertOpen(true);
          if (confirmedExistingInvoice) {
            toast.warn('Esta NF-e mudou desde a confirmação. Confira a versão atual e confirme a substituição novamente.');
          }
          return;
        }

        const existingEmitter = normalizeFiscalIdentifier(existing.emitterCnpj);
        const incomingEmitter = normalizeFiscalIdentifier(validated.emitterCnpj);
        const sameEmitter = Boolean(existingEmitter && existingEmitter === incomingEmitter);
        validated = {
          ...validated,
          id: existing.id,
          status: existing.status,
          receiptId: existing.receiptId,
          receivedAt: existing.receivedAt,
          createdAt: existing.createdAt,
          ...(sameEmitter && existing.supplierId ? { supplierId: existing.supplierId } : {}),
          ...(sameEmitter && existing.supplierStockOrigins
            ? { supplierStockOrigins: existing.supplierStockOrigins }
            : {}),
        };
        isReplacingExisting = true;
        setStatusMessage('Substituindo os dados da NF-e pelo XML confirmado...');
      } else if (!hasInboundItemCommercialData(validated.items)) {
        throw new Error(INBOUND_XML_WITHOUT_COMMERCIAL_DATA_ERROR);
      }

      setStatusMessage('Identificando fornecedor...');
      const supplier = await findInboundInvoiceSupplier(
        validated.emitterName,
        validated.emitterCnpj,
        validated.environment,
        validated.nfeKey
      ).catch((error) => {
        console.warn('[useInboundDocumentImport] Aviso ao localizar fornecedor:', error);
        return null;
      });
      const salvadosSupplier = isSalvadosOnlySupplier(supplier?.stockOrigins) ? supplier : null;
      const supplierId = salvadosSupplier?.id || validated.supplierId || supplier?.id;
      const supplierStockOrigins = salvadosSupplier?.stockOrigins
        || supplier?.stockOrigins
        || validated.supplierStockOrigins;
      const isSalvadosSupplier = isSalvadosOnlySupplier(supplierStockOrigins);

      const invoiceToSave: InboundInvoice = {
        ...validated,
        nfeKey: cleanKey,
        supplierId: supplierId || validated.supplierId,
        supplierStockOrigins,
        items: isSalvadosSupplier ? markInboundInvoiceItemsNotApplicable(validated.items) : validated.items,
      };

      setStatusMessage(
        isReplacingExisting ? 'Substituindo os dados da nota fiscal...' : 'Salvando nota fiscal no sistema...'
      );
      const saved = await saveInboundInvoice(invoiceToSave, {
        requireConfirmation: isReplacingExisting,
        replaceItems: isReplacingExisting,
        reuseLinks: !isReplacingExisting,
      });
      toast.success(
        isReplacingExisting
          ? `NF-e #${saved.nfeNumber || ''} substituída pelo XML confirmado.`
          : source === 'sefaz'
            ? `NF-e #${saved.nfeNumber || ''} sincronizada com os itens da SEFAZ.`
            : `NF-e #${saved.nfeNumber || ''} adicionada com sucesso!`
      );
      setPendingXmlReplacement(null);
      setDuplicateAlertOpen(false);
      onImportSuccess(saved);
      onClose();
    }, showValidationError);
  };

  const confirmPendingXmlReplacement = async () => {
    const pending = pendingXmlReplacement;
    if (!pending || importInFlight.current) return;
    importInFlight.current = true;
    try {
      setIsLoading(true);
      await persistAndFinish(
        pending.incomingInvoice,
        pending.source,
        pending.existingInvoice
      );
    } catch (error: unknown) {
      console.error('[useInboundDocumentImport] Erro ao substituir o XML:', error);
      toast.error(error instanceof Error ? error.message : 'Falha ao substituir o XML da nota fiscal.');
    } finally {
      importInFlight.current = false;
      setIsLoading(false);
      setStatusMessage('');
    }
  };

  const cancelPendingXmlReplacement = () => {
    setPendingXmlReplacement(null);
    setDuplicateAlertOpen(false);
    setDuplicateKey('');
    setDuplicateExistingInvoice(null);
  };

  /**
   * Processa exclusivamente o XML oficial da NF-e.
   */
  const handleFile = async (selectedFile?: File) => {
    if (!selectedFile || importInFlight.current) return;
    importInFlight.current = true;
    try {
      setIsLoading(true);
      await fileForm.validateAndRun({ file: selectedFile }, async ({ file }) => {
        setStatusMessage('Lendo e interpretando arquivo XML...');
        const xmlText = await file.text();
        await xmlForm.validateAndRun({ xml: xmlText }, async ({ xml }) => {
          await persistAndFinish(parseInboundNfeXml(xml));
        }, showValidationError);
      }, showValidationError);
    } catch (error: unknown) {
      console.error('[useInboundDocumentImport] Erro ao processar arquivo:', error);
      toast.error(error instanceof Error ? error.message : 'Falha ao processar o arquivo da nota fiscal.');
    } finally {
      importInFlight.current = false;
      setIsLoading(false);
      setStatusMessage('');
    }
  };

  /**
   * Processa o conteúdo XML da NF-e diretamente em memória, por exemplo após selecionar um arquivo.
   */
  const handleXmlString = async (xmlText: string, source: 'file' | 'sefaz' = 'file') => {
    if (importInFlight.current) return;
    importInFlight.current = true;
    try {
      setIsLoading(true);
      await xmlForm.validateAndRun({ xml: xmlText }, async ({ xml }) => {
        setStatusMessage('Interpretando dados oficiais da SEFAZ...');
        await persistAndFinish(parseInboundNfeXml(xml), source);
      }, showValidationError);
    } catch (error: unknown) {
      console.error('[useInboundDocumentImport] Erro ao processar XML direto:', error);
      toast.error(error instanceof Error ? error.message : 'Falha ao processar nota fiscal.');
    } finally {
      importInFlight.current = false;
      setIsLoading(false);
      setStatusMessage('');
    }
  };

  useEffect(() => {
    if (!isOpen) {
      setIsLoading(false);
      setStatusMessage('');
      setIsDraggingFile(false);
      setDuplicateAlertOpen(false);
      setDuplicateKey('');
      setDuplicateExistingInvoice(null);
      setPendingXmlReplacement(null);
    } else if (initialFile) {
      // Process the dropped file automatically when the modal opens
      void handleFile(initialFile);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialFile]);

  return {
    isLoading,
    statusMessage,
    isDraggingFile,
    setIsDraggingFile,
    duplicateAlertOpen,
    duplicateKey,
    duplicateExistingInvoice,
    pendingXmlReplacement,
    isImportInFlight: () => importInFlight.current,
    confirmPendingXmlReplacement,
    cancelPendingXmlReplacement,
    handleFile,
    handleXmlString,
  };
}
