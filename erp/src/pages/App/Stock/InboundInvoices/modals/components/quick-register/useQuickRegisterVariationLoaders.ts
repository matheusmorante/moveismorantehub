import { useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { fetchTechnicalFieldDefinitions } from '@/pages/App/Products/services/technicalFieldService';
import type Product from '@/pages/types/product.type';
import { fetchGroupsAndCategories } from '@/pages/utils/categoryService';
import { getFullProduct } from '@/pages/utils/productService/productService';
import { withTimeout } from '../../../../../../../../../shared-utils/core/withTimeout';
import type {
  CategoryOption,
  QuickRegisterItem,
  QuickRegisterMode,
  QuickRegisterSelection,
  SelectedComponent,
  SelectedParent,
} from './quickRegisterVariationTypes';

interface UseQuickRegisterVariationLoadersParams {
  isOpen: boolean;
  item: QuickRegisterItem | null;
  supplierId?: string;
  selectedParent: SelectedParent | null;
  active: MutableRefObject<boolean>;
  inFlight: MutableRefObject<boolean>;
  context: MutableRefObject<{ isOpen: boolean; item: QuickRegisterItem | null; supplierId?: string }>;
  onClose: () => void;
  setMode: Dispatch<SetStateAction<QuickRegisterMode>>;
  setSelectedParent: Dispatch<SetStateAction<SelectedParent | null>>;
  setParentProduct: Dispatch<SetStateAction<Product | null>>;
  setParentLoading: Dispatch<SetStateAction<boolean>>;
  setName: Dispatch<SetStateAction<string>>;
  setNameSuffix: Dispatch<SetStateAction<string>>;
  setCategories: Dispatch<SetStateAction<CategoryOption[]>>;
  setCategoryLoading: Dispatch<SetStateAction<boolean>>;
  setCategoryId: Dispatch<SetStateAction<string>>;
  setNcmResolution: Dispatch<SetStateAction<QuickRegisterSelection['ncmResolution']>>;
  setTechnicalValues: Dispatch<SetStateAction<Record<string, unknown>>>;
  setTechnicalDefinitions: Dispatch<SetStateAction<any[]>>;
  setTechnicalLoading: Dispatch<SetStateAction<boolean>>;
  setComponents: Dispatch<SetStateAction<SelectedComponent[]>>;
  setNameMatchesConfirmed: Dispatch<SetStateAction<boolean>>;
  setError: Dispatch<SetStateAction<string>>;
}

/** Gerencia reset de abertura, carregamento de categorias, produto pai, definições técnicas e atalho Escape. */
export function useQuickRegisterVariationLoaders({
  isOpen,
  item,
  supplierId,
  selectedParent,
  active,
  inFlight,
  context,
  onClose,
  setMode,
  setSelectedParent,
  setParentProduct,
  setParentLoading,
  setName,
  setNameSuffix,
  setCategories,
  setCategoryLoading,
  setCategoryId,
  setNcmResolution,
  setTechnicalValues,
  setTechnicalDefinitions,
  setTechnicalLoading,
  setComponents,
  setNameMatchesConfirmed,
  setError,
}: UseQuickRegisterVariationLoadersParams) {
  useEffect(() => {
    if (!isOpen || !item) return;
    const submittedContext = context.current;
    let current = true;
    setMode('SIMPLE');
    setSelectedParent(null);
    setParentProduct(null);
    setName(item.productDescription.trim());
    setNameSuffix('');
    setCategories([]);
    setCategoryId('');
    setNcmResolution(undefined);
    setTechnicalValues({});
    setTechnicalDefinitions([]);
    setComponents([]);
    setNameMatchesConfirmed(false);
    setError('');

    const loadCategories = async () => {
      setCategoryLoading(true);
      try {
        const result = await withTimeout(fetchGroupsAndCategories(), 15000, null, 'entrada:categorias-cadastro-rapido');
        if (!current || !active.current || context.current !== submittedContext) return;
        const options = ((result?.categories || []) as CategoryOption[]).filter(
          (category) => category.active !== false && category.type !== 'environment' && Boolean(category.id && category.name)
        );
        setCategories(options);
        if (!options.length) setError('Nenhuma categoria ativa está disponível para seleção.');
      } catch {
        if (current && active.current && context.current === submittedContext) {
          setError('Não foi possível carregar as categorias. Tente novamente.');
        }
      } finally {
        if (current && active.current && context.current === submittedContext) setCategoryLoading(false);
      }
    };
    void loadCategories();
    return () => {
      current = false;
    };
  }, [
    isOpen,
    item,
    supplierId,
    active,
    context,
    setMode,
    setSelectedParent,
    setParentProduct,
    setName,
    setNameSuffix,
    setCategories,
    setCategoryId,
    setNcmResolution,
    setTechnicalValues,
    setTechnicalDefinitions,
    setComponents,
    setNameMatchesConfirmed,
    setError,
    setCategoryLoading,
  ]);

  useEffect(() => {
    if (!isOpen || !selectedParent) return;
    let current = true;
    setParentLoading(true);
    setTechnicalLoading(true);
    setParentProduct(null);
    setTechnicalDefinitions([]);
    const loadParent = async () => {
      let parentCategoryIds: string[];
      try {
        const full = await withTimeout(getFullProduct(selectedParent.id), 15000, null, 'entrada:produto-pai');
        if (!full || full.id !== selectedParent.id || full.deleted || full.isVariation || full.active === false || full.itemType !== 'product') {
          throw new Error('Produto pai não encontrado ou indisponível.');
        }
        parentCategoryIds = full.categoryIds ?? [];
        if (current && active.current) setParentProduct(full);
      } catch (failure) {
        if (current && active.current) {
          setError(failure instanceof Error ? failure.message : 'Não foi possível consultar o produto pai.');
          setTechnicalLoading(false);
        }
        return;
      } finally {
        if (current && active.current) setParentLoading(false);
      }
      if (!current || !active.current) return;
      try {
        const definitions = await withTimeout(
          fetchTechnicalFieldDefinitions('variation-form', { categoryIds: parentCategoryIds }),
          15000,
          null,
          'entrada:caracteristicas-variacao'
        );
        if (definitions && current && active.current) setTechnicalDefinitions(definitions);
      } catch {
        if (current && active.current) setError('Não foi possível carregar as características configuradas no produto pai.');
      } finally {
        if (current && active.current) setTechnicalLoading(false);
      }
    };
    void loadParent();
    return () => {
      current = false;
    };
  }, [
    isOpen,
    selectedParent,
    active,
    setParentLoading,
    setTechnicalLoading,
    setParentProduct,
    setTechnicalDefinitions,
    setError,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !inFlight.current) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, inFlight, onClose]);
}
