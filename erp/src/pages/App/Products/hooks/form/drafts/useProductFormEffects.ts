import { useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { toast } from 'react-toastify';
import { fetchGroupsAndCategories } from '@/pages/utils/categoryService';
import { subscribeToPeople } from '@/pages/utils/personService';
import type Person from '@/pages/types/person.type';
import type Product from '@/pages/types/product.type';
import { normalizeProductGalleryImages } from '../../../../../../../../shared-utils/productImageOrdering';
import { getProductCategoryRootNames } from '../../../components/tabs/sections/productCategoryEnvironment';
import { serializeProductFormForDirtyCheck } from '../../../utils/form/productFormDirtyCheck';
import type { ProductFormTabKey } from '../../../utils/form/productRequirementNavigation';

interface UseProductFormEffectsParams {
  isOpen: boolean;
  isService: boolean;
  isMultiVariationMode: boolean;
  isStockistOnly: boolean;
  isProductCreation: boolean;
  activeTab: ProductFormTabKey;
  setActiveTab: Dispatch<SetStateAction<ProductFormTabKey>>;
  formData: Partial<Product>;
  setFormData: Dispatch<SetStateAction<Partial<Product>>>;
  availableCategories: any[];
  setSuppliers: Dispatch<SetStateAction<Person[]>>;
  setAvailableCategories: Dispatch<SetStateAction<any[]>>;
  hasChanged: MutableRefObject<boolean>;
  initialFormDataRef: MutableRefObject<string>;
  syncedInitialSnapshotRef: MutableRefObject<string>;
  syncedParentImagesKeyRef: MutableRefObject<string | null>;
}

/** Mantém coerência de abas visíveis, dirty check otimizado e carga de fornecedores/categorias no modal de produto. */
export function useProductFormEffects({
  isOpen,
  isService,
  isMultiVariationMode,
  isStockistOnly,
  isProductCreation,
  activeTab,
  setActiveTab,
  formData,
  setFormData,
  availableCategories,
  setSuppliers,
  setAvailableCategories,
  hasChanged,
  initialFormDataRef,
  syncedInitialSnapshotRef,
  syncedParentImagesKeyRef,
}: UseProductFormEffectsParams) {
  const initialDirtySignatureRef = useRef<string>('');

  useEffect(() => {
    if (isService && (activeTab === 'variacoes' || activeTab === 'ecommerce')) {
      setActiveTab('geral');
    }
  }, [isService, activeTab, setActiveTab]);

  useEffect(() => {
    if (!isMultiVariationMode && activeTab === 'variacoes') {
      setActiveTab('geral');
    }
  }, [isMultiVariationMode, activeTab, setActiveTab]);

  useEffect(() => {
    if (
      isStockistOnly &&
      (activeTab === 'ecommerce' || activeTab === 'technical' || activeTab === 'description')
    ) {
      setActiveTab('geral');
    }
  }, [isStockistOnly, activeTab, setActiveTab]);

  useEffect(() => {
    if (!isOpen) {
      syncedInitialSnapshotRef.current = '';
      syncedParentImagesKeyRef.current = null;
      initialDirtySignatureRef.current = '';
      return;
    }

    if (!initialFormDataRef.current) {
      const currentStr = JSON.stringify(formData);
      initialFormDataRef.current = currentStr;
      syncedInitialSnapshotRef.current = currentStr;
      syncedParentImagesKeyRef.current = JSON.stringify(
        normalizeProductGalleryImages(formData.images)
      );
      initialDirtySignatureRef.current = serializeProductFormForDirtyCheck(formData);
      return;
    }

    const initialChanged = syncedInitialSnapshotRef.current !== initialFormDataRef.current;
    if (initialChanged) {
      const initialData = JSON.parse(initialFormDataRef.current) as Partial<Product>;
      syncedInitialSnapshotRef.current = initialFormDataRef.current;
      syncedParentImagesKeyRef.current = JSON.stringify(
        normalizeProductGalleryImages(initialData.images)
      );
      initialDirtySignatureRef.current = serializeProductFormForDirtyCheck(initialData);
    }

    // Evita reserializar o formulário inteiro a cada tecla se alterações já foram marcadas.
    if (hasChanged.current && !initialChanged) {
      return;
    }

    if (serializeProductFormForDirtyCheck(formData) !== initialDirtySignatureRef.current) {
      hasChanged.current = true;
    }
  }, [
    formData,
    hasChanged,
    initialFormDataRef,
    isOpen,
    syncedInitialSnapshotRef,
    syncedParentImagesKeyRef,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const unsubscribe = subscribeToPeople('suppliers', (data) => setSuppliers(data));

    const fetchCategories = async () => {
      try {
        const result = await fetchGroupsAndCategories();
        const categoriesList = Array.isArray(result?.categories) ? result.categories : [];
        setAvailableCategories(categoriesList.map((c: any) => ({ ...c, isGroup: false })));
      } catch (error) {
        console.warn('[useProductFormModal] Erro ao carregar categorias:', error);
        toast.error('Não foi possível atualizar as categorias. A lista anterior foi mantida.');
      }
    };
    void fetchCategories();
    return () => unsubscribe();
  }, [isOpen, setAvailableCategories, setSuppliers]);

  useEffect(() => {
    if (formData.categoryIds?.length && availableCategories.length) {
      const allEnvs = getProductCategoryRootNames(formData.categoryIds, availableCategories);
      if (allEnvs.length === 0) return;

      setFormData((prev) => {
        const envsSame =
          Array.isArray(prev.availableEnvironments) &&
          prev.availableEnvironments.length === allEnvs.length &&
          prev.availableEnvironments.every((env, index) => env === allEnvs[index]);
        const shouldSetEnv = isProductCreation && !prev.environment;
        if (envsSame && !shouldSetEnv) return prev;

        return {
          ...prev,
          ...(envsSame ? {} : { availableEnvironments: allEnvs }),
          ...(shouldSetEnv ? { environment: allEnvs[0] } : {}),
        };
      });
    }
  }, [formData.categoryIds, availableCategories, isProductCreation, setFormData]);
}
