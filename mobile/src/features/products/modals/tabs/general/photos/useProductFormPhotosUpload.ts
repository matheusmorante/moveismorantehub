import * as DocumentPicker from 'expo-document-picker';
import { useState } from 'react';
import { Alert, Platform } from 'react-native';
import { flattenFormErrors, useZodForm } from '../../../../../../hooks/useZodForm';
import { uploadMobileProductPhoto } from '../../../../services/products/mobileProductPhotoService';
import {
  mobileProductPhotoUploadFormSchema,
  mobileProductPhotoUrlsFormSchema,
} from '../../../../../../../../shared-utils/productImageFormSchemas';
import { limitProductImageSelection } from '../../../../../../../../shared-utils/productImageSelection';
import { withTimeout } from '../../../../../../../../shared-utils/core/withTimeout';

export type PhotoUploadTarget = { kind: 'add' } | { kind: 'replace'; index: number };
export type PhotoUploadState = { kind: 'add'; count: number } | { kind: 'replace'; index: number };

interface PickImagesParams {
  multiple?: boolean;
  imageLimit?: { currentCount: number; maxCount: number };
  uploadTarget: PhotoUploadTarget;
  onImagesPicked: (urls: string[]) => void;
}

/**
 * Manages product gallery photo selection, Zod validation, and upload progress state.
 */
export function useProductFormPhotosUpload(onReplaceStart: () => void) {
  const [uploadState, setUploadState] = useState<PhotoUploadState | null>(null);
  const photoUploadForm = useZodForm(mobileProductPhotoUploadFormSchema, { photos: [] });
  const photoUrlsForm = useZodForm(mobileProductPhotoUrlsFormSchema, { urls: [] });

  const uploadPhotos = async (
    photos: Array<{ file: Blob; name: string; contentType: string; sourceUri?: string }>
  ) => {
    const result = await photoUploadForm.validateAndRun(
      { photos },
      async ({ photos: validatedPhotos }) => {
        const urls: string[] = [];
        for (const photo of validatedPhotos) {
          urls.push(
            await uploadMobileProductPhoto(photo.file, photo.name, photo.contentType, photo.sourceUri)
          );
        }
        return urls;
      },
      (errors) => {
        const messages = flattenFormErrors(errors);
        Alert.alert('Foto inválida', Object.values(messages)[0] || 'Selecione uma imagem válida.');
      }
    );
    if (result === false || result.length === 0) return [];
    const validatedUrls = await photoUrlsForm.validateAndRun(
      { urls: result },
      (values) => values.urls,
      (errors) => {
        const messages = flattenFormErrors(errors);
        Alert.alert(
          'Foto não confirmada',
          Object.values(messages)[0] || 'O serviço não confirmou as fotos enviadas.'
        );
      }
    );
    return validatedUrls === false ? [] : validatedUrls;
  };

  const pickImages = ({
    multiple = true,
    imageLimit,
    uploadTarget,
    onImagesPicked,
  }: PickImagesParams) => {
    const beginUpload = (count: number) => {
      if (uploadTarget.kind === 'replace') onReplaceStart();
      setUploadState(uploadTarget.kind === 'add' ? { kind: 'add', count } : uploadTarget);
    };

    const limitSelectedFiles = <T,>(files: readonly T[]): T[] => {
      const candidates = multiple ? [...files] : files.slice(0, 1);
      if (!imageLimit) return candidates;
      const selection = limitProductImageSelection(
        candidates,
        imageLimit.currentCount,
        imageLimit.maxCount
      );
      if (selection.skippedCount > 0) {
        Alert.alert(
          'Limite de fotos',
          `Apenas as primeiras ${selection.filesToUpload.length} foto(s) serão enviadas (limite máximo de ${imageLimit.maxCount} fotos). As demais não serão enviadas.`
        );
      }
      return selection.filesToUpload;
    };

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      if (multiple) input.multiple = true;
      input.onchange = async () => {
        const files = limitSelectedFiles(Array.from(input.files || []));
        if (files.length === 0) return;
        beginUpload(files.length);
        const photos: Array<{ file: Blob; name: string; contentType: string; sourceUri: string }> = [];
        try {
          for (const file of files) {
            photos.push({
              file,
              name: file.name || 'produto.jpg',
              contentType: file.type || '',
              sourceUri: URL.createObjectURL(file),
            });
          }
          const uploadedUrls = await uploadPhotos(photos);
          if (uploadedUrls.length > 0) onImagesPicked(uploadedUrls);
        } catch (error: any) {
          Alert.alert('Erro ao enviar foto(s)', error?.message || 'Tente novamente.');
        } finally {
          photos.forEach(({ sourceUri }) => URL.revokeObjectURL(sourceUri));
          setUploadState(null);
        }
      };
      input.click();
      return;
    }

    DocumentPicker.getDocumentAsync({
      type: 'image/*',
      copyToCacheDirectory: true,
      multiple,
    })
      .then(async (result) => {
        if (result.canceled || !result.assets || result.assets.length === 0) return;
        const assets = limitSelectedFiles(result.assets);
        if (assets.length === 0) return;
        beginUpload(assets.length);
        try {
          const photos: Array<{
            file: Blob;
            name: string;
            contentType: string;
            sourceUri?: string;
          }> = [];
          for (const asset of assets) {
            const response = await withTimeout(fetch(asset.uri), 15_000, null, 'Ler foto selecionada');
            if (!response?.ok) throw new Error('Não foi possível ler uma das fotos selecionadas.');
            const blob = await withTimeout(response.blob(), 12_000, null, 'Preparar foto selecionada');
            if (!blob) throw new Error('A leitura da foto demorou demais. Tente novamente.');
            photos.push({
              file: blob,
              name: asset.name || 'produto.jpg',
              contentType: asset.mimeType || blob.type || '',
              sourceUri: asset.uri,
            });
          }
          const uploadedUrls = await uploadPhotos(photos);
          if (uploadedUrls.length > 0) onImagesPicked(uploadedUrls);
        } catch (error: any) {
          Alert.alert('Erro ao enviar foto(s)', error?.message || 'Tente novamente.');
        } finally {
          setUploadState(null);
        }
      })
      .catch((error: any) =>
        Alert.alert(
          'Erro ao selecionar foto(s)',
          error?.message || 'Não foi possível abrir a galeria.'
        )
      );
  };

  return {
    uploadState,
    uploading: uploadState !== null,
    pickImages,
  };
}
