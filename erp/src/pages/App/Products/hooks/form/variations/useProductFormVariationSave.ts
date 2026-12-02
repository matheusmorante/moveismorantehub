import { useCallback } from 'react';
import type { FieldErrors } from 'react-hook-form';
import { toast } from 'react-toastify';
import type { z } from 'zod';
import { flattenFormErrors } from '@/hooks/useZodForm';
import { saveVariation } from '@/pages/utils/productService/productService';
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
          if (isDraftProduct) {
            const saved = await autoSaveDraft(next);
            if (!saved && getEnteredProductName(next)) return false;
          } else {
            const productId = String(current.parentId || current.id || '');
            if (!productId)
              throw new Error('O produto precisa estar salvo antes de cadastrar a variação.');
            await saveVariation(productId, updatedVar);
          }
          // O autosave pode ter confirmado uma nova identidade/versão enquanto
          // aguardávamos; mesclar a variação preserva essa confirmação e outros campos.
          latestFormDataRef.current = mergeVariation(latestFormDataRef.current);
          setFormData(mergeVariation);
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
      validateSavedVariation,
    ]
  );
}
