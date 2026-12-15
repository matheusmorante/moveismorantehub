import { useState } from 'react';
import * as DocumentPicker from 'expo-document-picker';
import { Alert } from 'react-native';
import { flattenFormErrors, useZodForm } from '../../../../../hooks/useZodForm';
import {
  DeliveryProofUploadUnavailableError,
  persistDeliveryProofForOffline,
  uploadDeliveryProof,
} from '../../../services/deliveryProofUploadService';
import type { LocalDeliveryProofMetadata } from '../../../services/deliveryProofRules';
import {
  unattendedDeliveryFormSchema,
  unattendedPreparationFormSchema,
  UNATTENDED_DELIVERY_REASONS,
  UNATTENDED_PREPARATION_REASONS,
} from '../../../../../../../shared-utils/operationsFormSchemas';

interface UseUnattendedModalControllerParams {
  variant: 'preparation' | 'arrival';
  onConfirm: (
    reason: string,
    notes: string,
    proofUrls: string[],
    proofMetadata?: LocalDeliveryProofMetadata[]
  ) => Promise<void>;
}

/** Gerencia motivos, validação RHF+Zod e anexo offline-first de comprovantes do modal de não atendimento. */
export function useUnattendedModalController({
  variant,
  onConfirm,
}: UseUnattendedModalControllerParams) {
  const isPreparation = variant === 'preparation';
  const reasons: readonly string[] = isPreparation
    ? UNATTENDED_PREPARATION_REASONS
    : UNATTENDED_DELIVERY_REASONS;
  const [selectedReason, setSelectedReason] = useState<string>(reasons[0]);
  const showNotesField = !isPreparation || selectedReason === 'Outro motivo';
  const [notes, setNotes] = useState('');
  const [proofUrls, setProofUrls] = useState<string[]>([]);
  const [proofMetadata, setProofMetadata] = useState<LocalDeliveryProofMetadata[]>([]);
  const [uploadingProofs, setUploadingProofs] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const form = useZodForm(
    (isPreparation
      ? unattendedPreparationFormSchema
      : unattendedDeliveryFormSchema) as typeof unattendedDeliveryFormSchema,
    { reason: selectedReason as any, notes, proofUrls }
  );

  const handleConfirm = async () => {
    if (uploadingProofs) return;
    const effectiveNotes = showNotesField ? notes : '';
    return form.validateAndRun(
      { reason: selectedReason as any, notes: effectiveNotes, proofUrls },
      async (values) => {
        setSubmitting(true);
        try {
          await onConfirm(
            values.reason,
            values.notes,
            values.proofUrls,
            proofMetadata.filter((proof) => values.proofUrls.includes(proof.uri))
          );
        } finally {
          setSubmitting(false);
        }
      },
      (errors) => Alert.alert('Revise o registro', Object.values(flattenFormErrors(errors))[0])
    );
  };

  const addProofImages = async () => {
    setUploadingProofs(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'image/*',
        copyToCacheDirectory: true,
        multiple: true,
      });
      if (result.canceled || !result.assets?.length) return;

      const assets = result.assets.slice(0, 5 - proofUrls.length);
      for (const [index, asset] of assets.entries()) {
        const contentType = asset.mimeType || 'image/jpeg';
        if (!contentType.startsWith('image/')) {
          throw new Error('Selecione somente arquivos de imagem.');
        }
        const fileName = (asset.name || 'comprovante.jpg').replace(/[^a-zA-Z0-9._-]/g, '-');
        try {
          const fileUrl = await uploadDeliveryProof(
            asset.uri,
            `${Date.now()}-${index}-${fileName}`,
            contentType
          );
          setProofUrls((current) => [...current, fileUrl].slice(0, 5));
        } catch (error) {
          if (!(error instanceof DeliveryProofUploadUnavailableError) || !asset.uri) throw error;
          const localUri = await persistDeliveryProofForOffline(asset.uri, fileName);
          setProofUrls((current) => [...current, localUri].slice(0, 5));
          setProofMetadata((current) => [...current, { uri: localUri, fileName, contentType }]);
        }
      }
    } catch (error: any) {
      Alert.alert('Erro ao anexar imagem', error?.message || 'Não foi possível enviar a imagem.');
    } finally {
      setUploadingProofs(false);
    }
  };

  const removeProofImage = (url: string) => {
    setProofUrls((current) => current.filter((proofUrl) => proofUrl !== url));
    setProofMetadata((current) => current.filter((proof) => proof.uri !== url));
  };

  return {
    isPreparation,
    reasons,
    selectedReason,
    setSelectedReason,
    showNotesField,
    notes,
    setNotes,
    proofUrls,
    uploadingProofs,
    submitting,
    handleConfirm,
    addProofImages,
    removeProofImage,
  };
}
