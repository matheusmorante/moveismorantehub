import { useCallback } from 'react';
import type { FieldErrors } from 'react-hook-form';
import { toast } from 'react-toastify';
import type { z } from 'zod';
import { flattenFormErrors } from '@/hooks/useZodForm';
import { saveVariation } from '@/pages/utils/productService/productService';
import { normalizeProductGalleryImages } from '../../../../../../../../shared-utils/productImageOrdering';
import { serializeProductFormForDirtyCheck } from '../../../utils/form/productFormDirtyCheck';
import type Product from '@/pages/types/product.type';
import type { Variation } from '@/pages/types/product.type';
import type { createProductVariationFormSchema } from '../../../../../../../../shared-utils/productVariationValidation';
import { limitInheritedVariationGalleries } from '../../../../../../../../shared-utils/productVariationImages';
import { getEnteredProductName } from '../rules/productDraftRules';

type VariationFormSchema = ReturnType<typeof createProductVariationFormSchema>;
type VariationFormInput = z.input<VariationFormSchema>;
type VariationFormOutput = z.output<VariationFormSchema>;

type ValidateSavedVariation = <TResult>(
  nextValues: VariationFormInput,
  onValid: (data: VariationFormOutput) => TResult | Promise<TResult>,
  onInvalid?: (errors: FieldErrors<VariationFormInput>) => void,
) => Promise<TResult | false>;

interface UseProductFormVariationSaveParams {
  validateSavedVariation: ValidateSavedVariation;
  latestFormDataRef: React.MutableRefObject<Partial<Product>>;
  autoSaveDraft: (data: Partial<Product>) => Promise<boolean>;
  isDraftProduct: boolean;
  pendingNewVariationIdRef: React.MutableRefObject<string | null>;
  setFormData: React.Dispatch<React.SetStateAction<Partial<Product>>>;
  setEditingVariationId: React.Dispatch<React.SetStateAction<string | null>>;
  setEditingVariationIssue?: React.Dispatch<
    React.SetStateAction<{ fieldKey: string; message: string } | null>
  >;
  draftSaveTimerRef: React.MutableRefObject<ReturnType<typeof setTimeout> | null>;
  syncedParentImagesKeyRef?: React.MutableRefObject<string | null>;
  syncedInitialSnapshotRef?: React.MutableRefObject<string>;
  initialFormDataRef?: React.MutableRefObject<string>;
  hasChanged?: React.MutableRefObject<boolean>;
}

export const PRODUCT_FORM_ERROR_TOAST_OPTIONS = { autoClose: 8000 } as const;

export function useProductFormVariationSave({
  validateSavedVariation,
  latestFormDataRef,
  autoSaveDraft,
  isDraftProduct,
  pendingNewVariationIdRef,
  setFormData,
  setEditingVariationId,
  setEditingVariationIssue,
  draftSaveTimerRef,
  syncedParentImagesKeyRef,
  syncedInitialSnapshotRef,
  initialFormDataRef,
  hasChanged,
}: UseProductFormVariationSaveParams) {
  return useCallback(
    async (updatedVariation: Variation): Promise<boolean> => {
      return (await validateSavedVariation({ ...updatedVariation }, async (values) => {
        const updatedVar = values as Variation;
        const current = latestFormDataRef.current;
        const sku = updatedVar.sku?.trim().toLocaleUpperCase();
        const duplicateSku = (current.variations || []).some(
          (item) =>
            Boolean(sku) &&
            String(item.id) !== String(updatedVar.id) &&
            item.sku?.trim().toLocaleUpperCase() === sku
        );
        if (duplicateSku) {
          toast.error(
            `O SKU "${updatedVar.sku}" já está em uso em outra variação.`,
            PRODUCT_FORM_ERROR_TOAST_OPTIONS
          );
          return false;
        }

        const mergeVariation = (product: Partial<Product>): Partial<Product> => {
          const variations = product.variations || [];
          const alreadyPresent = variations.some((item) => String(item.id) === String(updatedVar.id));
          const mergedVariations = alreadyPresent
            ? variations.map((item) => String(item.id) === String(updatedVar.id) ? updatedVar : item)
            : [...variations, updatedVar];
          const nextVariations = isDraftProduct
            ? limitInheritedVariationGalleries(product.images, mergedVariations)
            : mergedVariations;
          return {
            ...product,
            hasVariations:
              nextVariations.length > 1 || Boolean(product.isDraft && product.hasVariations),
            variations: nextVariations,
          };
        };
        const next = mergeVariation(current);
        const adjustedInheritedGallery = isDraftProduct && (current.variations || []).some((variation) => {
          if (String(variation.id) === String(updatedVar.id)) return false;
          const saved = next.variations?.find((item) => String(item.id) === String(variation.id));
          return (variation.images?.length || 0) > (saved?.images?.length || 0);
        });

        if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current);
        draftSaveTimerRef.current = null;

        try {
          let syncedParentGallery = false;
          let currentImages: string[] = [];
          let currentImagesKey = '[]';
          if (isDraftProduct) {
            const saved = await autoSaveDraft(next);
            if (!saved && getEnteredProductName(next)) return false;
          } else {
            const productId = String(current.parentId || current.id || '');
            if (!productId)
              throw new Error('O produto precisa estar salvo antes de cadastrar a variação.');
            currentImages = normalizeProductGalleryImages(current.images);
            currentImagesKey = JSON.stringify(currentImages);
            syncedParentGallery = Boolean(
              syncedParentImagesKeyRef &&
              syncedParentImagesKeyRef.current !== null &&
              syncedParentImagesKeyRef.current !== currentImagesKey
            );
            if (syncedParentGallery) {
              await saveVariation(productId, updatedVar, { parentImages: currentImages });
            } else {
              await saveVariation(productId, updatedVar);
            }
          }
          // O autosave pode ter confirmado uma nova identidade/versão enquanto
          // aguardávamos; mesclar a variação preserva essa confirmação e outros campos.
          const mergedFormData = mergeVariation(latestFormDataRef.current);
          latestFormDataRef.current = mergedFormData;
          setFormData(mergeVariation);
          if (!isDraftProduct && syncedParentImagesKeyRef && syncedParentGallery) {
            syncedParentImagesKeyRef.current = currentImagesKey;
          }
          if (!isDraftProduct && initialFormDataRef?.current) {
            try {
              const previousInitial = JSON.parse(initialFormDataRef.current) as Partial<Product>;
              const nextInitial: Partial<Product> = {
                ...previousInitial,
                ...(syncedParentGallery ? { images: currentImages } : {}),
                hasVariations: mergedFormData.hasVariations,
                variations: mergedFormData.variations,
              };
              const nextInitialJson = JSON.stringify(nextInitial);
              initialFormDataRef.current = nextInitialJson;
              if (syncedInitialSnapshotRef) {
                syncedInitialSnapshotRef.current = nextInitialJson;
              }
              if (hasChanged) {
                hasChanged.current =
                  serializeProductFormForDirtyCheck(mergedFormData) !==
                  serializeProductFormForDirtyCheck(nextInitial);
              }
            } catch {
              // Mantém estado de dirty-check anterior caso initialFormDataRef esteja inválido.
            }
          }
          pendingNewVariationIdRef.current = null;
          setEditingVariationId(null);
          setEditingVariationIssue?.(null);
          if (adjustedInheritedGallery) {
            toast.info('A variação anterior ficou vinculada às 15 primeiras fotos. Todas continuam na galeria do produto.');
          }
          return true;
        } catch (error) {
          toast.error(
            error instanceof Error ? error.message : 'Erro ao salvar a variação.',
            PRODUCT_FORM_ERROR_TOAST_OPTIONS
          );
          console.error('[ProductForm] Falha ao salvar variação concluída:', error);
          return false;
        }
      }, (errors) =>
        toast.error(Object.values(flattenFormErrors(errors))[0], PRODUCT_FORM_ERROR_TOAST_OPTIONS)
      )) === true;
    },
    [
      autoSaveDraft,
      draftSaveTimerRef,
      isDraftProduct,
      latestFormDataRef,
      pendingNewVariationIdRef,
      setEditingVariationId,
      setEditingVariationIssue,
      setFormData,
      syncedParentImagesKeyRef,
      syncedInitialSnapshotRef,
      initialFormDataRef,
      hasChanged,
      validateSavedVariation,
    ]
  );
}
