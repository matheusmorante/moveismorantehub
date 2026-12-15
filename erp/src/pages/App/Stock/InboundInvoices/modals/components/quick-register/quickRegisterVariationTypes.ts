import type { ComboItem } from '@/pages/types/product.type';

export interface QuickRegisterItem {
  readonly productDescription: string;
  readonly productCode?: string;
  readonly unit?: string;
  readonly ncm?: string;
  readonly ean?: string;
  readonly eanTrib?: string;
  readonly cest?: string;
  readonly cfop?: string;
  readonly quantity: number;
  readonly unitCost: number;
  readonly finalCost?: number;
}

export type QuickRegisterMode = 'SIMPLE' | 'EXISTING_PARENT' | 'COMPOSITION';

export type QuickRegisterSelection = {
  readonly mode: QuickRegisterMode;
  readonly name?: string;
  readonly nameSuffix?: string;
  readonly parentProductId?: string;
  readonly parentProductName?: string;
  readonly categoryId?: string;
  readonly ncm?: string;
  readonly costPrice?: number;
  readonly barcode?: string;
  readonly variationFullName?: string;
  readonly existingVariationNames?: string[];
  readonly ncmMismatch?: boolean;
  readonly ncmResolution?: 'variation' | 'update-parent' | 'keep-parent';
  readonly requiredVariableFields?: string[];
  readonly technicalValues?: Record<string, unknown>;
  readonly components?: ComboItem[];
};

export interface QuickRegisterDuplicateCandidate {
  readonly productId: string;
  readonly productName: string;
  readonly variationId?: string;
  readonly variationName?: string;
  readonly reason: 'supplier-code' | 'gtin';
}

export type CategoryOption = { id: string; name: string; type?: string; active?: boolean };
export type SelectedParent = { id: string; name: string };
export type SelectedComponent = ComboItem & { key: string };

export const INITIAL_QUICK_REGISTER_SELECTION = {
  mode: 'SIMPLE' as QuickRegisterMode,
  name: '',
  nameSuffix: '',
  parentName: '',
  variationFullName: '',
  existingVariationNames: [],
  ncmMismatch: false,
  ncm: '',
  costPrice: 0,
  categoryId: '',
  ncmResolution: undefined,
  requiredVariableFields: [],
  technicalValues: {},
  components: [],
};

export const QUICK_REGISTER_FIELD_CLASS =
  'w-full rounded-none border-x-0 border-t-0 border-b border-b-slate-300 bg-transparent px-0 py-2 text-sm text-slate-800 outline-none transition-colors focus:border-b-indigo-600 focus:ring-0 dark:border-b-slate-600 dark:text-slate-100';
