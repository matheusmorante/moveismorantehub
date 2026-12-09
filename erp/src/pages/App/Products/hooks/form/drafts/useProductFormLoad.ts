import { useEffect } from 'react';
import { toast } from 'react-toastify';
import Product from '@/pages/types/product.type';
import { getFullProduct, getNextSequentialProductCode } from '@/pages/utils/productService/productService';
import { ensureDefaultVariation } from '@/pages/utils/productService/productVariationDefaults';
import { isProductDraft } from '@/pages/utils/productService/drafts/productDraftSnapshot';
import { INITIAL_PRODUCT_FORM_DATA } from '../../../utils/form/productFormInitialData';
import { isSingleProductVariationFormMode } from '../../../../../../../../shared-utils/productVariationMode';
import { normalizeProductSupplierIds } from '../../../../../../../../shared-utils/productSupplierIds';

const normalizeProductFormSelections = (product: Partial<Product>): Partial<Product> => {
  const raw = product as Partial<Product> & {
    categoryId?: unknown;
    category_id?: unknown;
    main_supplier_id?: unknown;
    supplier_id?: unknown;
    supplier_ids?: unknown;
  };
  const storedCategoryIds = Array.isArray(product.categoryIds)
    ? product.categoryIds.map((id) => String(id || '').trim()).filter(Boolean)
    : [];
  const legacyCategoryId = raw.categoryId || raw.category_id;
  const categoryIds = storedCategoryIds.length
    ? storedCategoryIds
    : legacyCategoryId
      ? [String(legacyCategoryId)]
      : [];
  const mainSupplierId = String(
    product.mainSupplierId || raw.main_supplier_id || product.supplierId || raw.supplier_id || ''
  );
  const supplierId = String(
    product.supplierId || raw.supplier_id || product.mainSupplierId || raw.main_supplier_id || ''
  );
  const supplierIds = normalizeProductSupplierIds(
    Array.isArray(product.supplierIds) && product.supplierIds.length > 0
      ? product.supplierIds
      : Array.isArray(raw.supplier_ids)
        ? raw.supplier_ids
        : undefined,
    mainSupplierId,
    supplierId
  );
  const normalizedMainSupplierId = mainSupplierId || supplierIds[0] || '';
  const normalizedSupplierIds =
    normalizedMainSupplierId && !supplierIds.includes(normalizedMainSupplierId)
      ? [normalizedMainSupplierId, ...supplierIds]
      : supplierIds;

  return {
    ...product,
    categoryIds,
    mainSupplierId: normalizedMainSupplierId,
    supplierId: supplierId || normalizedMainSupplierId,
    supplierIds: normalizedSupplierIds,
  };
};

export const ensureProductFormVariation = <T extends Partial<Product>>(product: T): T => {
  if (product.itemType === 'service') return product;
  const withDefault = ensureDefaultVariation(product);
  const isDraft = isProductDraft(product);
  const hasVariations = !isSingleProductVariationFormMode(
    product,
    withDefault.variations?.length || 0,
    false
  );
  return {
    ...withDefault,
    hasVariations,
    ...(isDraft ? {
    variations: (withDefault.variations || []).map((variation) => ({
      ...variation,
      active: false,
      status: 'draft',
    })),
    } : {}),
  };
};

interface LoadProps {
  isOpen: boolean;
  product?: Product | null;
  initialData?: Partial<Product> | null;
  initialTab?: string;
  isQuickRegister?: boolean;
  openAddVariationOnOpen?: boolean;
  prevOpenRef: React.MutableRefObject<boolean>;
  loadedProductIdRef: React.MutableRefObject<string | null>;
  hasChanged: React.MutableRefObject<boolean>;
  initialFormDataRef: React.MutableRefObject<string>;
  latestFormDataRef: React.MutableRefObject<Partial<Product>>;
  creationProductIdRef: React.MutableRefObject<string | null>;
  setValidationErrors: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  setFormData: React.Dispatch<React.SetStateAction<Partial<Product>>>;
  pricing: any;
  setActiveTab: (tab: any) => void;
  variations: any;
}

export const useProductFormLoad = ({
  isOpen,
  product,
  initialData,
  initialTab,
  isQuickRegister,
  openAddVariationOnOpen,
  prevOpenRef,
  loadedProductIdRef,
  hasChanged,
  initialFormDataRef,
  latestFormDataRef,
  creationProductIdRef,
  setValidationErrors,
  setFormData,
  pricing,
  setActiveTab,
  variations,
}: LoadProps) => {
  useEffect(() => {
    if (!isOpen) {
      prevOpenRef.current = false;
      loadedProductIdRef.current = null;
      creationProductIdRef.current = null;
      return;
    }

    const currentTargetId = product?.id || initialData?.code || 'new_product';
    const isJustOpened = !prevOpenRef.current;
    const isTargetChanged = loadedProductIdRef.current !== currentTargetId;

    if (!isJustOpened && !isTargetChanged) {
      return;
    }

    prevOpenRef.current = true;
    loadedProductIdRef.current = currentTargetId;
    hasChanged.current = false;
    initialFormDataRef.current = '';
    setValidationErrors({});

    let isMounted = true;

    const loadFullData = async () => {
      let targetVariationIdToOpen: string | null = null;

      if (product?.id) {
        const initialNext = ensureProductFormVariation(
          normalizeProductFormSelections({
            ...INITIAL_PRODUCT_FORM_DATA,
            ...product,
          })
        );
        setFormData(initialNext);
        pricing.initializeDiscounts(product.unitPrice, product.promoPrice);

        const full = await getFullProduct(product.id);
        if (!isMounted) return;

        const baseProduct = full || product;
        const pendingVariations = isQuickRegister
          ? (product.variations || []).filter(
              (variation) =>
                !(baseProduct.variations || []).some((saved) => saved.id === variation.id)
            )
          : [];

        const isDraftFromBase =
          Boolean(baseProduct.isDraft) ||
          Boolean((baseProduct as any).is_draft) ||
          baseProduct.status === 'draft';
        const nextFormData = ensureProductFormVariation(
          normalizeProductFormSelections({
            ...baseProduct,
            isDraft: isDraftFromBase,
            variations: [...(baseProduct.variations || []), ...pendingVariations],
          })
        );

        initialFormDataRef.current = JSON.stringify(nextFormData);
        setFormData(nextFormData);
        pricing.initializeDiscounts(nextFormData.unitPrice, nextFormData.promoPrice);

        if (openAddVariationOnOpen) {
          if (pendingVariations.length > 0) {
            targetVariationIdToOpen = pendingVariations[pendingVariations.length - 1].id;
          }
        }
      } else if (product) {
        const nextFormData = ensureProductFormVariation(
          normalizeProductFormSelections({
            ...INITIAL_PRODUCT_FORM_DATA,
            ...product,
          })
        );
        initialFormDataRef.current = JSON.stringify(nextFormData);
        setFormData(nextFormData);
        pricing.initializeDiscounts(product.unitPrice, product.promoPrice);
      } else {
        const isNewCreationSession = !creationProductIdRef.current;
        const generatedId = String(
          initialData?.id || creationProductIdRef.current || crypto.randomUUID()
        );
        creationProductIdRef.current = generatedId;
        const initialNext = ensureProductFormVariation(
          normalizeProductFormSelections({
            ...INITIAL_PRODUCT_FORM_DATA,
            ...(isNewCreationSession ? initialData || {} : latestFormDataRef.current),
            id: generatedId,
            isDraft: true,
            active: false,
            status: 'draft',
          })
        );
        initialFormDataRef.current = JSON.stringify(initialNext);
        setFormData(initialNext);
        if (isNewCreationSession) {
          pricing.setDiscountFixed(null);
          pricing.setDiscountPercent(null);
        }

        let generatedSku = initialNext.code || '';
        if (!generatedSku) {
          try {
            generatedSku = await getNextSequentialProductCode();
          } catch (error) {
            if (isMounted) toast.error(error instanceof Error ? error.message : 'Não foi possível reservar o código do produto.');
          }
        }
        if (!isMounted) return;

        setFormData((previous) => {
          const next = ensureProductFormVariation({
            ...previous,
            id: previous.id || generatedId,
            code: previous.code || generatedSku,
          });
          const code = String(next.code || '');
          const variations = next.variations || [];
          if (!next.hasVariations && variations.length === 1 && !variations[0].sku && code) {
            return { ...next, variations: [{ ...variations[0], sku: `${code}-01` }] };
          }
          return next;
        });
      }

      if (!isMounted) return;
      setActiveTab((initialTab as any) || 'geral');

      if (openAddVariationOnOpen) {
        if (targetVariationIdToOpen) {
          variations.setEditingVariationId(targetVariationIdToOpen);
        } else {
          variations.addVariation();
        }
      }
    };

    loadFullData();

    return () => {
      isMounted = false;
    };
  }, [product?.id, initialData?.code, isOpen]);
};
