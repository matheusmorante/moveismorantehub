import type { ReconciliationProductValues } from '../../../../../../../../shared-utils/reconciliationFormSchemas';

export type ProductEditField = Exclude<keyof ReconciliationProductValues['productUpdates'], 'id'>;
export type VariationEditField = Exclude<
  keyof ReconciliationProductValues['variationUpdates'][number],
  'id'
>;

/** Builds minimal edited parent & variation payload slices from validated form values. */
export function buildReconciliationUpdatePayload(
  validated: ReconciliationProductValues,
  submittedProductFields: ReadonlySet<ProductEditField>,
  submittedVariationFields: ReadonlyMap<string, ReadonlySet<VariationEditField>>
) {
  const productUpdates: ReconciliationProductValues['productUpdates'] = {
    id: validated.productUpdates.id,
  };
  if (
    submittedProductFields.has('mainSupplierId') &&
    validated.productUpdates.mainSupplierId !== undefined
  ) {
    productUpdates.mainSupplierId = validated.productUpdates.mainSupplierId;
  }
  if (
    submittedProductFields.has('categoryId') &&
    validated.productUpdates.categoryId !== undefined
  ) {
    productUpdates.categoryId = validated.productUpdates.categoryId;
  }
  if (submittedProductFields.has('ncm') && validated.productUpdates.ncm !== undefined) {
    productUpdates.ncm = validated.productUpdates.ncm;
  }
  if (submittedProductFields.has('price') && validated.productUpdates.price !== undefined) {
    productUpdates.price = validated.productUpdates.price;
  }

  const variationUpdates = validated.variationUpdates.flatMap((variation) => {
    const editedFields = submittedVariationFields.get(variation.id);
    if (!editedFields) return [];
    const update: ReconciliationProductValues['variationUpdates'][number] = { id: variation.id };
    if (editedFields.has('price') && variation.price !== undefined) update.price = variation.price;
    if (editedFields.has('attributes') && variation.attributes !== undefined) {
      update.attributes = variation.attributes;
    }
    return Object.keys(update).length > 1 ? [update] : [];
  });

  return { productUpdates, variationUpdates };
}

/** Clears dirty tracking for submitted fields whose edit revision did not advance while saving. */
export function pruneConfirmedReconciliationRevisions(params: {
  submittedProductFieldRevisions: ReadonlyMap<ProductEditField, number>;
  submittedVariationFieldRevisions: ReadonlyMap<string, ReadonlyMap<VariationEditField, number>>;
  editedProductFields: Set<ProductEditField>;
  productFieldRevisions: Map<ProductEditField, number>;
  editedVariationFields: Map<string, Set<VariationEditField>>;
  variationFieldRevisions: Map<string, Map<VariationEditField, number>>;
}): boolean {
  const {
    submittedProductFieldRevisions,
    submittedVariationFieldRevisions,
    editedProductFields,
    productFieldRevisions,
    editedVariationFields,
    variationFieldRevisions,
  } = params;

  submittedProductFieldRevisions.forEach((revision, field) => {
    if (productFieldRevisions.get(field) !== revision) return;
    editedProductFields.delete(field);
    productFieldRevisions.delete(field);
  });

  submittedVariationFieldRevisions.forEach((revisions, variationId) => {
    const editedFields = editedVariationFields.get(variationId);
    const currentRevisions = variationFieldRevisions.get(variationId);
    if (!editedFields || !currentRevisions) return;
    revisions.forEach((revision, field) => {
      if (currentRevisions.get(field) !== revision) return;
      editedFields.delete(field);
      currentRevisions.delete(field);
    });
    if (editedFields.size === 0) {
      editedVariationFields.delete(variationId);
      variationFieldRevisions.delete(variationId);
    }
  });

  return (
    editedProductFields.size > 0 ||
    Array.from(editedVariationFields.values()).some((fields) => fields.size > 0)
  );
}
