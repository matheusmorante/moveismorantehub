import type Product from '@/pages/types/product.type';
import { getApplicableTechnicalFields, resolveVariableTechnicalFieldNames } from '@/pages/utils/technicalValuesService';
import {
  getCompleteQuickVariationName,
  hasSiblingVariationName,
  normalizeNcm,
} from '../../../../../../../../../shared-utils/inboundQuickRegisterRules';

interface DeriveQuickRegisterParentMetaParams {
  parentProduct: Product | null;
  technicalDefinitions: any[];
  nameSuffix: string;
  ncm: string;
  supplierId?: string;
}

/** Deriva características variáveis, validação de nome, NCM e fornecedor do produto pai carregado. */
export function deriveQuickRegisterParentMeta({
  parentProduct,
  technicalDefinitions,
  nameSuffix,
  ncm,
  supplierId,
}: DeriveQuickRegisterParentMetaParams) {
  const variableFieldNames = parentProduct
    ? resolveVariableTechnicalFieldNames(parentProduct.variableTechnicalFields, parentProduct.variations || [])
    : [];

  const applicableTechnicalFields = parentProduct
    ? getApplicableTechnicalFields(
        technicalDefinitions,
        parentProduct.categoryIds || [],
        parentProduct.technicalValues || {},
        [],
        [parentProduct.category || '']
      )
    : [];

  const variationFields = variableFieldNames.map((fieldName) => {
    const definition = technicalDefinitions.find(
      (field) => field.name.toLocaleLowerCase('pt-BR') === fieldName.toLocaleLowerCase('pt-BR')
    );
    const applicable = applicableTechnicalFields.find(
      (field) => field.name.toLocaleLowerCase('pt-BR') === fieldName.toLocaleLowerCase('pt-BR')
    );
    return { name: fieldName, definition, required: Boolean(applicable?.isRequired || definition?.isRequired) };
  });

  const requiredVariableFields = variationFields.filter((field) => field.required).map((field) => field.name);

  const completeVariationName = parentProduct
    ? getCompleteQuickVariationName(parentProduct.name || parentProduct.description || '', nameSuffix)
    : '';

  const variationNameDuplicate = Boolean(
    parentProduct &&
      hasSiblingVariationName(
        parentProduct.variations || [],
        parentProduct.name || parentProduct.description || '',
        completeVariationName
      )
  );

  const ncmMismatch = Boolean(ncm && normalizeNcm(parentProduct?.fiscal?.ncm) !== normalizeNcm(ncm));
  const normalizedSupplierId = supplierId?.trim();
  const supplierMatches = Boolean(
    parentProduct &&
      normalizedSupplierId &&
      ((parentProduct.supplierIds || []).includes(normalizedSupplierId) ||
        (parentProduct.mainSupplierId || parentProduct.supplierId) === normalizedSupplierId)
  );

  return {
    variationFields,
    requiredVariableFields,
    completeVariationName,
    variationNameDuplicate,
    ncmMismatch,
    supplierMatches,
  };
}
