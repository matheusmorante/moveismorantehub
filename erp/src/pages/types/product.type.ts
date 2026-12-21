export type InitialStockEntry = {
  quantity: number;
  unitCost: number;
  ipiPercent?: number;
  ipiType?: 'fixed' | 'percentage';
  freightCost?: number;
  freightType?: 'fixed' | 'percentage';
  finalUnitCost?: number;
};

export type Variation = {
  id: string;
  /** Representação de um produto sem variações físicas; usada somente na interface. */
  isVirtual?: boolean;
  // Preenchido quando esta variação é uma referência histórica para outra
  // variação canônica. O UUID próprio nunca é substituído.
  mergedToVariationId?: string;
  sku: string;
  barcode?: string;
  name: string; // e.g., "SOFA 3 LUG AZUL" (Nome ERP)
  title?: string; // e.g., "Sofá 3 Lugares Conforto Azul" (Título Catálogo)
  stock: number;
  unitPrice: number;
  promoPrice?: number; // Preço promocional
  promotionId?: string;
  promotionName?: string;
  promotionDiscountPercent?: number;
  costPrice?: number;
  active: boolean;
  status?: 'draft' | 'published' | 'hidden';
  condition?: 'novo' | 'usado' | 'salvado' | '';
  attributes: { name: string; value: string | boolean | null; showName?: boolean }[];
  technicalValues?: Record<string, any>;
  syncWithParent?: boolean; // Legacy/Global
  syncUnitPrice?: boolean;
  syncPromoPrice?: boolean;
  syncCostPrice?: boolean;
  syncCondition?: boolean;
  syncDescription?: boolean;
  syncDimensions?: boolean;
  syncFiscal?: boolean;
  syncWidth?: boolean;
  syncHeight?: boolean;
  syncDepth?: boolean;
  syncWeight?: boolean;
  syncIpi?: boolean;
  syncFreight?: boolean;
  fiscal?: FiscalInfo;
  /** Mantém somente o NCM próprio da variação enquanto os demais dados fiscais herdam do pai. */
  syncNcm?: boolean;
  hideAttributeNames?: boolean;
  images?: string[];

  freightType?: 'fixed' | 'percentage' | 'none';
  freightCost?: number;
  ipiPercent?: number;
  ipiType?: 'fixed' | 'percentage' | 'none';
  finalPurchasePrice?: number;
  minStock?: number;
  comboItems?: ComboItem[];
  // Intelligence Fields
  leadTime?: number;
  avgMonthlySales?: number;
  classification?: 'Q1' | 'Q2' | 'Q3' | 'Q4';

  // Logistics & Marketplace (Inherited or specific)
  width?: number;
  height?: number;
  depth?: number;
  weight?: number;
  pkgWidth?: number;
  pkgHeight?: number;
  pkgDepth?: number;
  marketplaceTitle?: string;
  description?: string; // Ecommerce specific description for this variation
};

export type FiscalInfo = {
  ncm?: string;
  ncmDescription?: string; // Auto-generated category or description of the NCM
  material?: string; // Material or composition to aid NCM search
  condition?: 'novo' | 'usado' | 'salvado' | ''; // Store condition inside fiscal jsonb for DB flexibility
  commercialUnit?: string;
  taxableUnit?: string;
  cest?: string;
  origem?: string;
  cst?: string; // or CSOSN
  cfop?: string;
  isOwnProduction?: boolean;
  hasSt?: boolean;
  isSt?: boolean;
  pisCst?: string;
  cofinsCst?: string;
  icmsPercent?: number;
  codigoServico?: string; // Para serviços LC 116/03
  issPercent?: number; // Aliquota ISS Municipal
  merchandiseOrigin?: 'third_party' | 'own_production' | 'not_applicable';
};

export type ComboItem = {
  productId: string;
  variationId?: string;
  quantity: number;
  description: string;
  unitPrice: number;
  stock: number;
};

export type ExtraDimension = {
  label: string;
  value: string;
};

export type ProductKind = 'normal' | 'salvado' | 'usado';

export type Product = {
  productKind?: ProductKind;
  id?: string;
  code?: string;
  sku?: string;
  barcode?: string;
  name?: string;
  title?: string;
  description: string;
  category?: string;
  categoryIds?: string[]; // IDs das categorias/subcategorias associadas
  condition?: 'novo' | 'usado' | 'salvado' | ''; // Condição do Móvel
  opportunityId?: string | null; // Oportunidade do e-commerce (Salvados, Liquidação, Mostruário)
  opportunityName?: string | null;
  opportunity?: { id: string; name: string; badge_color?: string } | null;
  unitPrice: number;
  promoPrice?: number; // Preço promocional
  promotionId?: string;
  promotionName?: string;
  promotionDiscountPercent?: number;
  costPrice?: number; // Preço de custo base
  freightType?: 'fixed' | 'percentage' | 'none';
  freightCost?: number;
  ipiPercent?: number;
  ipiType?: 'fixed' | 'percentage' | 'none';
  finalPurchasePrice?: number;
  initialStock?: number;
  stock?: number;
  minStock?: number;
  unit: string;
  active: boolean;
  isDraft?: boolean;
  deleted?: boolean;
  can_trash?: boolean;
  trash_block_reason?: string | null;
  createdAt?: string;
  updatedAt?: string;
  productListUpdatedAt?: string;

  // Dimensions & Details
  width?: number;
  height?: number;
  depth?: number;
  weight?: number; // Peso bruto em KG
  pkgWidth?: number; // Largura da embalagem
  pkgHeight?: number; // Altura da embalagem
  pkgDepth?: number; // Profundidade da embalagem
  extraDimensions?: ExtraDimension[];
  line?: string;
  model?: string;
  color?: string;
  mainDifferential?: string;
  material?: string;
  colors?: string;
  notIncluded?: string;

  // Ecommerce & Marketplace
  images?: string[];
  brand?: string;
  marketplaceTitle?: string;
  ecommerceDescription?: string;
  whatsappDescription?: string;
  ecommerceTemplate?: string;
  whatsappTemplate?: string;
  whatsappSync?: boolean;
  ecommerceSync?: boolean;
  whatsappAutoSync?: boolean;
  lastWhatsappSync?: string;

  // Combo / Jogo
  isCombo?: boolean;
  comboItems?: ComboItem[];

  // Variations
  hasVariations?: boolean;
  variations?: Variation[];

  // Item Type
  itemType: 'product' | 'service' | 'composition';

  // UI Hierarchical fields (Synthetic)
  isParent?: boolean;
  isVariation?: boolean;
  parentId?: string;

  // Fiscal
  fiscal?: FiscalInfo;

  // Additional Fields (Dynamic blocks)
  extraFields?: { id: string; label: string; value: string; includeInTitle?: boolean }[];
  technicalValues?: Record<string, any>;
  selectedCharacteristicGroupIds?: string[];
  activeCharacteristicGroupIds?: string[];
  selectedCharacteristicIds?: string[];
  activeCharacteristicIds?: string[];
  /** Características opcionais removidas pelo usuário dos padrões da categoria. */
  excludedDefaultCharacteristicIds?: string[];

  technicalSpecs?: Record<string, unknown>;

  /** Características que podem receber valores próprios em cada variação. */
  variableTechnicalFields?: string[];

  // Production / Origin
  merchandiseOrigin?: 'third_party' | 'own_production';
  isOwnProduction?: boolean;

  // Supplier Details
  supplierId?: string;
  mainSupplierId?: string; // Same as supplierId? Keeping for UI compatibility
  supplierIds?: string[];
  supplierRef?: string; // Referência do fornecedor

  // Per-product notification configuration
  notificationConfig?: ProductNotificationConfig;

  // Adicional
  observations?: string;

  // Intelligence Fields
  leadTime?: number;
  avgMonthlySales?: number;
  classification?: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  hasNoLine?: boolean;
  noHeight?: boolean;
  noWidth?: boolean;
  noDepth?: boolean;
  noWeight?: boolean;
  noBrand?: boolean;
  noColors?: boolean;
  launchInitialStock?: boolean;
  initialStockEntries?: InitialStockEntry[];

  // Dynamic Title Rules
  productTypeId?: string;
  productTypeName?: string;
  environment?: string;
  includeEnvironment?: boolean;
  includeLine?: boolean;
  includeBrand?: boolean;
  includeType?: boolean;
  includeSupplierRef?: boolean;
  titleComplement?: string;
  includeComplement?: boolean;
  titleOrder?: string[]; // e.g. ["type", "environment", "line", "brand", "supplierRef", "complement"]

  // SEO Fields
  slug?: string;
  meta_title?: string;
  meta_description?: string;
  seo_description?: string;
  availableEnvironments?: string[]; // Novos ambientes detectados
  featured?: boolean;
  depthUseLength?: boolean;
  status?: 'draft' | 'published' | 'hidden';
};

export type ProductNotificationConfig = {
  enabled: boolean; // Master toggle — disable all alerts for this product
  notifyZeroStock: boolean; // Alert when stock reaches 0
  notifyMinStock: boolean; // Alert when stock reaches minStock threshold
  notifyCustom?: string; // Optional: custom note about what to watch for this product
};

export type ProductVisibilitySettings = {
  id: boolean;
  sku: boolean;
  code: boolean;
  description: boolean;
  category: boolean;
  costPrice: boolean;
  unitPrice: boolean;
  weight: boolean;
  stock: boolean;
  status: boolean;
  createdAt: boolean;
  actions: boolean;
};

export default Product;
