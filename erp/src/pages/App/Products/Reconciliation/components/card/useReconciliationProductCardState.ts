import { useMemo, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import {
  applyReconciliationAttributeToVariations,
  getActiveReconciliationPendencies,
  updateReconciliationVariationAttribute,
} from '../../../../../../../../shared-utils/productReconciliation';
import {
  createReconciliationProductFormSchema,
  type ReconciliationProductValues,
  type ReconciliationResult,
} from '../../../../../../../../shared-utils/reconciliationFormSchemas';
import type {
  ReconciliationProductItem,
  ReconciliationVariationItem,
} from '../../types/reconciliation.types';
import { useReconciliationSupplierSearch } from '../useReconciliationSupplierSearch';
import {
  buildReconciliationUpdatePayload,
  pruneConfirmedReconciliationRevisions,
  type ProductEditField,
  type VariationEditField,
} from './reconciliationProductCardSaveHelper';

export type SaveReconciliationProductFn = (
  productId: string,
  productUpdates: ReconciliationProductValues['productUpdates'],
  variationUpdates?: ReconciliationProductValues['variationUpdates']
) => Promise<boolean | ReconciliationResult>;

/**
 * Owns inline edit state, dirty field revision tracking, Zod validation, and persistence.
 */
export function useReconciliationProductCardState(
  product: ReconciliationProductItem,
  onSaveProduct: SaveReconciliationProductFn
) {
  const [supplierId, setSupplierId] = useState<string>(
    product.mainSupplierId || product.supplierId || ''
  );
  const [categoryId, setCategoryId] = useState<string>(
    product.categoryId || product.categoryIds?.[0] || ''
  );
  const [categoryName, setCategoryName] = useState<string>(product.category || '');
  const [ncm, setNcm] = useState<string>(product.fiscal?.ncm || '');
  const [price, setPrice] = useState<string>(product.price ? String(product.price) : '');
  const [variations, setVariations] = useState<ReconciliationVariationItem[]>(
    product.variations || []
  );
  const supplierSearch = useReconciliationSupplierSearch(true);
  const [isExpanded, setIsExpanded] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  const editedProductFields = useRef(new Set<ProductEditField>());
  const editedVariationFields = useRef(new Map<string, Set<VariationEditField>>());
  const productFieldRevisions = useRef(new Map<ProductEditField, number>());
  const variationFieldRevisions = useRef(new Map<string, Map<VariationEditField, number>>());
  const editRevision = useRef(0);

  const formValues = {
    productUpdates: {
      id: product.id,
      ...(supplierId ? { mainSupplierId: supplierId } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(ncm ? { ncm } : {}),
      ...(price ? { price: Number(price) } : {}),
    },
    variationUpdates: variations.map((variation) => ({
      id: variation.id,
      price: variation.price,
      attributes: variation.attributes?.map((attribute) => ({ ...attribute })),
    })),
  };

  const form = useZodForm(
    createReconciliationProductFormSchema(
      product.pendencies.flatMap((pendency) =>
        pendency.attributeName
          ? [{ name: pendency.attributeName, dataType: pendency.attributeDataType }]
          : []
      )
    ),
    formValues
  );

  const markProductFieldChanged = (field: ProductEditField) => {
    editedProductFields.current.add(field);
    productFieldRevisions.current.set(field, ++editRevision.current);
    setHasChanges(true);
  };

  const markVariationFieldChanged = (variationId: string, field: VariationEditField) => {
    const fields = editedVariationFields.current.get(variationId) || new Set<VariationEditField>();
    fields.add(field);
    editedVariationFields.current.set(variationId, fields);
    const revisions =
      variationFieldRevisions.current.get(variationId) || new Map<VariationEditField, number>();
    revisions.set(field, ++editRevision.current);
    variationFieldRevisions.current.set(variationId, revisions);
    setHasChanges(true);
  };

  const { parent: activeParentPendencies, variations: activeVariationPendencies } = useMemo(
    () =>
      getActiveReconciliationPendencies(product.pendencies, {
        supplierId,
        categoryId,
        categoryName,
        ncm,
        price,
        variations,
      }),
    [product.pendencies, supplierId, categoryId, categoryName, ncm, price, variations]
  );

  const editableParentPendencies = product.pendencies.filter((p) => p.level === 'parent');
  const totalActivePendencies = activeParentPendencies.length + activeVariationPendencies.length;
  const sharedAttributePendencies = product.pendencies.filter(
    (p) =>
      p.level === 'parent' &&
      p.resolvesVariationsCount &&
      p.resolvesVariationsCount > 1 &&
      p.attributeName
  );

  const handleSave = async () => {
    if (uncertain) return;
    const submittedProductFields = new Set(editedProductFields.current);
    const submittedVariationFields = new Map<string, Set<VariationEditField>>();
    editedVariationFields.current.forEach((fields, variationId) =>
      submittedVariationFields.set(variationId, new Set(fields))
    );
    const submittedProductFieldRevisions = new Map<ProductEditField, number>();
    submittedProductFields.forEach((field) =>
      submittedProductFieldRevisions.set(field, productFieldRevisions.current.get(field) ?? -1)
    );
    const submittedVariationFieldRevisions = new Map<string, Map<VariationEditField, number>>();
    submittedVariationFields.forEach((fields, variationId) => {
      const revisions = new Map<VariationEditField, number>();
      fields.forEach((field) =>
        revisions.set(field, variationFieldRevisions.current.get(variationId)?.get(field) ?? -1)
      );
      submittedVariationFieldRevisions.set(variationId, revisions);
    });

    setSaveError('');
    setIsSaving(true);
    try {
      await form.validateAndRun(
        formValues,
        async (validated) => {
          try {
            const { productUpdates, variationUpdates } = buildReconciliationUpdatePayload(
              validated,
              submittedProductFields,
              submittedVariationFields
            );
            if (Object.keys(productUpdates).length === 1 && variationUpdates.length === 0) {
              setSaveError('Nenhuma correção preenchida pode ser salva. Informe um valor antes de tentar novamente.');
              return;
            }
            const success = await onSaveProduct(validated.productUpdates.id, productUpdates, variationUpdates);
            if (typeof success === 'object' && success.uncertain) setUncertain(true);
            if (success === true || (typeof success === 'object' && success.success)) {
              setHasChanges(
                pruneConfirmedReconciliationRevisions({
                  submittedProductFieldRevisions,
                  submittedVariationFieldRevisions,
                  editedProductFields: editedProductFields.current,
                  productFieldRevisions: productFieldRevisions.current,
                  editedVariationFields: editedVariationFields.current,
                  variationFieldRevisions: variationFieldRevisions.current,
                })
              );
              toast.success(`Alterações salvas para "${product.name}"!`);
            } else {
              setSaveError(
                (typeof success === 'object' && success.error) ||
                  'Não foi possível confirmar a gravação. Confira o produto antes de repetir.'
              );
            }
          } catch (cause) {
            setSaveError(
              cause instanceof Error ? cause.message : 'Não foi possível salvar as alterações.'
            );
          }
        },
        (errors) =>
          setSaveError(Object.values(flattenFormErrors(errors))[0] || 'Revise os dados informados.')
      );
    } finally {
      setIsSaving(false);
    }
  };

  return {
    supplierId,
    categoryId,
    ncm,
    price,
    variations,
    supplierSearch,
    isExpanded,
    setIsExpanded,
    isSaving,
    saveError,
    uncertain,
    hasChanges,
    editableParentPendencies,
    activeVariationPendencies,
    totalActivePendencies,
    sharedAttributePendencies,
    handleSelectSupplier: (id: string) => {
      if (id) supplierSearch.clearSearch();
      setSupplierId(id);
      markProductFieldChanged('mainSupplierId');
    },
    handleSelectCategory: (cat: { id: string; name: string }) => {
      setCategoryId(cat.id);
      setCategoryName(cat.name);
      markProductFieldChanged('categoryId');
    },
    handleRemoveCategory: () => {
      setCategoryId('');
      setCategoryName('');
      markProductFieldChanged('categoryId');
    },
    handleChangeNcm: (nextNcm: string) => {
      setNcm(nextNcm);
      markProductFieldChanged('ncm');
    },
    handleChangePrice: (nextPrice: string) => {
      setPrice(nextPrice);
      markProductFieldChanged('price');
    },
    handleUpdateVariationAttribute: (variationId: string, attrName: string, newValue: string) => {
      setVariations((prev) => updateReconciliationVariationAttribute(prev, variationId, attrName, newValue));
      markVariationFieldChanged(variationId, 'attributes');
    },
    handleChangeVariationPrice: (variationId: string, nextPrice: number) => {
      setVariations((prev) => prev.map((item) => (item.id === variationId ? { ...item, price: nextPrice } : item)));
      markVariationFieldChanged(variationId, 'price');
    },
    handleApplySharedAttribute: (attrName: string, value: string) => {
      if (!value.trim()) return;
      setVariations((prev) => applyReconciliationAttributeToVariations(prev, attrName, value));
      variations.forEach((variation) => markVariationFieldChanged(variation.id, 'attributes'));
      toast.info(`Característica "${attrName}" aplicada a todas as ${variations.length} variações.`);
    },
    handleSave,
  };
}
