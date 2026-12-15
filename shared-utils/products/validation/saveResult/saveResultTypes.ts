import type {
  ProductActivationProduct,
  ProductActivationVariation,
} from '../../core/productActivationValidation';

export type SaveResultCatalogStatus = 'published' | 'hidden';

export interface SaveResultVariationLike extends ProductActivationVariation, Record<string, any> {
  sku?: string | null;
  name?: string | null;
  active?: boolean | null;
  status?: string | null;
  deleted?: boolean | null;
  mergedToVariationId?: string | null;
  merged_to_variation_id?: string | null;
  isMerged?: boolean | null;
  stock?: number | null;
  unitPrice?: number | null;
  price?: number | null;
  use_parent_price?: boolean | null;
}

export interface SaveResultProductLike extends ProductActivationProduct, Record<string, any> {
  name?: string | null;
  description?: string | null;
  title?: string | null;
  marketplaceTitle?: string | null;
  active?: boolean | null;
  status?: string | null;
  itemType?: string | null;
  unitPrice?: number | null;
  price?: number | null;
  variations?: SaveResultVariationLike[] | null;
  allVariations?: SaveResultVariationLike[] | null;
  activeVariationsCount?: number | null;
}

export interface SaveResultVariationCatalogReadiness {
  readonly isValid: boolean;
  readonly errorMessage?: string;
  readonly missingItems: string[];
}

export interface SavedProductSchemaInput extends Record<string, any> {
  id: string;
  name: string;
  unitPrice: number;
  active?: boolean;
  isDraft?: boolean;
  status?: 'draft' | 'published' | 'hidden';
}
