import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { fiscalExportFormSchema } from '../../schemas/fiscalExportSchema';
import {
  generateFiscalExportPackage,
  saveFiscalExportPackage,
} from '../../services/fiscalExportPackageService';
import {
  fetchFiscalExportHistory,
  previewFiscalExport,
  recordFiscalExport,
} from '../../services/fiscalExportService';
import type {
  FiscalExportFilters,
  FiscalExportFormValues,
  FiscalExportHistoryItem,
  FiscalExportPreview,
  FiscalExportStatus,
} from '../../types/fiscalExport.types';
import {
  buildFiscalExportFilters,
  createDefaultFiscalExportValues,
  currentMonthBounds,
  previousMonthBounds,
} from './fiscalExportHelpers';

interface UseFiscalExportControllerParams {
  isOpen: boolean;
  onClose: () => void;
}

/** Gerencia RHF+Zod, prévia reativa, histórico e geração do pacote ZIP fiscal. */
export function useFiscalExportController({ isOpen, onClose }: UseFiscalExportControllerParams) {
  const [preview, setPreview] = useState<FiscalExportPreview | null>(null);
  const [previewKey, setPreviewKey] = useState('');
  const [history, setHistory] = useState<FiscalExportHistoryItem[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const {
    control,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<FiscalExportFormValues>({
    resolver: zodResolver(fiscalExportFormSchema),
    defaultValues: createDefaultFiscalExportValues(),
    mode: 'onSubmit',
  });

  const values = useWatch({ control });
  const currentValues = (values || getValues()) as FiscalExportFormValues;
  const liveFilters = buildFiscalExportFilters(currentValues);
  const liveKey = JSON.stringify(liveFilters);
  const hasCurrentPreview = Boolean(preview && previewKey === liveKey);
  const visiblePreview = hasCurrentPreview ? preview : null;
  const accountingPurpose = currentValues.purpose === 'accounting';
  const environmentStatuses: FiscalExportStatus[] = accountingPurpose
    ? ['autorizada']
    : currentValues.environment === '1'
      ? ['autorizada', 'cancelada', 'denegada', 'rejeitada']
      : ['homologada', 'cancelada', 'denegada', 'rejeitada'];

  const previewRequestRef = useRef<{ key: string; promise: Promise<FiscalExportPreview> } | null>(
    null
  );
  const requestPreview = useCallback((filters: FiscalExportFilters, key: string) => {
    const currentRequest = previewRequestRef.current;
    if (currentRequest?.key === key) return currentRequest.promise;
    const request = { key, promise: previewFiscalExport(filters) };
    previewRequestRef.current = request;
    void request.promise.then(
      () => {
        if (previewRequestRef.current === request) previewRequestRef.current = null;
      },
      () => {
        if (previewRequestRef.current === request) previewRequestRef.current = null;
      }
    );
    return request.promise;
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setPreview(null);
    setPreviewKey('');
    setMessage(null);
    setIsLoadingHistory(true);
    setHistoryError(null);
    void fetchFiscalExportHistory()
      .then((rows) => {
        if (active) setHistory(rows);
      })
      .catch((error: unknown) => {
        if (active) setHistoryError(error instanceof Error ? error.message : 'Histórico indisponível.');
      })
      .finally(() => {
        if (active) setIsLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const filters = JSON.parse(liveKey) as FiscalExportFilters;
    setPreview(null);
    setPreviewKey('');
    setMessage(null);
    setIsPreviewing(true);
    void requestPreview(filters, liveKey)
      .then((result) => {
        if (!active) return;
        setPreview(result);
        setPreviewKey(liveKey);
      })
      .catch((error: unknown) => {
        if (active) {
          setMessage(
            error instanceof Error ? error.message : 'Não foi possível consultar os documentos fiscais.'
          );
        }
      })
      .finally(() => {
        if (active) setIsPreviewing(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, liveKey, requestPreview]);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isExporting) onClose();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [isOpen, isExporting, onClose]);

  const changePeriod = (period: FiscalExportFormValues['period']) => {
    setValue('period', period, { shouldValidate: true });
    const bounds = period === 'this_month' ? currentMonthBounds() : previousMonthBounds();
    if (period !== 'custom') {
      setValue('periodStart', bounds.start, { shouldValidate: true });
      setValue('periodEnd', bounds.end, { shouldValidate: true });
    }
  };

  const handlePurposeChange = (purpose: FiscalExportFormValues['purpose']) => {
    setValue('purpose', purpose, { shouldValidate: true });
    if (purpose === 'accounting') {
      setValue('environment', '1', { shouldValidate: true });
      setValue(
        'documentTypes',
        getValues('documentTypes').filter((type) => type !== 'inbound'),
        { shouldValidate: true }
      );
      setValue('statuses', ['autorizada'], { shouldValidate: true });
      setValue('includeEvents', true, { shouldValidate: true });
    }
  };

  const handleEnvironmentChange = (environment: '1' | '2') => {
    setValue('environment', environment, { shouldValidate: true });
    setValue(
      'statuses',
      environment === '1' ? ['autorizada', 'cancelada'] : ['homologada', 'cancelada'],
      { shouldValidate: true }
    );
  };

  const handleExport = async (formValues: FiscalExportFormValues) => {
    const filters = buildFiscalExportFilters(formValues);
    const filtersKey = JSON.stringify(filters);
    setMessage(null);
    setIsExporting(true);
    try {
      const currentPreview =
        hasCurrentPreview && preview ? preview : await requestPreview(filters, filtersKey);
      setPreview(currentPreview);
      setPreviewKey(filtersKey);
      if (!currentPreview.totalCount) {
        setMessage('Nenhum documento corresponde aos filtros.');
        return;
      }
      setMessage('Iniciando a preparação do arquivo…');
      const generatedPackage = await generateFiscalExportPackage(filters, currentPreview, setMessage);
      await recordFiscalExport({
        exportId: generatedPackage.exportId,
        archiveName: generatedPackage.archiveName,
        filters,
      });
      saveFiscalExportPackage(generatedPackage);
      setMessage('Exportação registrada no histórico e download iniciado.');
      const rows = await fetchFiscalExportHistory();
      setHistory(rows);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível gerar o pacote fiscal.');
    } finally {
      setIsExporting(false);
    }
  };

  return {
    control,
    errors,
    handleSubmit,
    currentValues,
    accountingPurpose,
    environmentStatuses,
    visiblePreview,
    isPreviewing,
    message,
    isExporting,
    history,
    historyError,
    isLoadingHistory,
    changePeriod,
    handlePurposeChange,
    handleEnvironmentChange,
    handleExport,
  };
}
