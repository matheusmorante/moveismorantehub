import { useEffect, useRef, useState, type FormEvent } from 'react';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import type Product from '@/pages/types/product.type';
import type { ComboItem, Variation } from '@/pages/types/product.type';
import { quickRegisterSelectionFormSchema } from '../../../../../../../../../shared-utils/operationsFormSchemas';
import { deriveQuickRegisterParentMeta } from './quickRegisterVariationMeta';
import {
  INITIAL_QUICK_REGISTER_SELECTION,
  type CategoryOption,
  type QuickRegisterDuplicateCandidate,
  type QuickRegisterItem,
  type QuickRegisterMode,
  type QuickRegisterSelection,
  type SelectedComponent,
  type SelectedParent,
} from './quickRegisterVariationTypes';
import { useQuickRegisterVariationLoaders } from './useQuickRegisterVariationLoaders';

interface UseQuickRegisterVariationStateParams {
  isOpen: boolean;
  item: QuickRegisterItem | null;
  supplierId?: string;
  duplicateCandidate?: QuickRegisterDuplicateCandidate | null;
  nameMatches: readonly string[];
  onClose: () => void;
  onConfirmSelection: (selection: QuickRegisterSelection) => Promise<boolean>;
  onReuseDuplicate?: () => Promise<boolean>;
}

/** Gerencia carga de categorias/produto pai, validação Zod e submissão do cadastro rápido pela NF-e. */
export function useQuickRegisterVariationState({
  isOpen,
  item,
  supplierId,
  duplicateCandidate,
  nameMatches,
  onClose,
  onConfirmSelection,
  onReuseDuplicate,
}: UseQuickRegisterVariationStateParams) {
  const [mode, setMode] = useState<QuickRegisterMode>('SIMPLE');
  const [selectedParent, setSelectedParent] = useState<SelectedParent | null>(null);
  const [parentProduct, setParentProduct] = useState<Product | null>(null);
  const [parentLoading, setParentLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [categoryLoading, setCategoryLoading] = useState(false);
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [nameSuffix, setNameSuffix] = useState('');
  const [ncmResolution, setNcmResolution] = useState<QuickRegisterSelection['ncmResolution']>();
  const [technicalValues, setTechnicalValues] = useState<Record<string, unknown>>({});
  const [technicalDefinitions, setTechnicalDefinitions] = useState<any[]>([]);
  const [technicalLoading, setTechnicalLoading] = useState(false);
  const [components, setComponents] = useState<SelectedComponent[]>([]);
  const [nameMatchesConfirmed, setNameMatchesConfirmed] = useState(false);
  const inFlight = useRef(false);
  const active = useRef(true);
  const context = useRef({ isOpen, item, supplierId });
  if (context.current.isOpen !== isOpen || context.current.item !== item || context.current.supplierId !== supplierId) {
    context.current = { isOpen, item, supplierId };
  }
  const form = useZodForm(quickRegisterSelectionFormSchema, INITIAL_QUICK_REGISTER_SELECTION);

  const ncm = item?.ncm || '';
  const costPrice = item?.finalCost ?? item?.unitCost ?? 0;

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  useQuickRegisterVariationLoaders({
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
  });

  const {
    variationFields,
    requiredVariableFields,
    completeVariationName,
    variationNameDuplicate,
    ncmMismatch,
    supplierMatches,
  } = deriveQuickRegisterParentMeta({
    parentProduct,
    technicalDefinitions,
    nameSuffix,
    ncm,
    supplierId,
  });

  const componentPayload = (): ComboItem[] => components.map(({ key: _key, ...component }) => ({ ...component }));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!item || inFlight.current) return;
    inFlight.current = true;
    const submittedContext = context.current;
    setBusy(true);
    setError('');
    const selected =
      mode === 'EXISTING_PARENT'
        ? {
            ...INITIAL_QUICK_REGISTER_SELECTION,
            mode,
            parentProductId: selectedParent?.id || '',
            parentName: parentProduct?.name || parentProduct?.description || '',
            nameSuffix,
            variationFullName: completeVariationName,
            existingVariationNames: parentProduct?.variations?.map((variation) => variation.name || '') || [],
            ncmMismatch,
            ncm,
            ncmResolution,
            nameMatchCount: nameMatches.length,
            duplicateNameConfirmed: nameMatchesConfirmed,
            costPrice: item.finalCost ?? item.unitCost,
            requiredVariableFields,
            technicalValues,
          }
        : {
            ...INITIAL_QUICK_REGISTER_SELECTION,
            mode,
            name,
            categoryId,
            ncm,
            costPrice,
            components: mode === 'COMPOSITION' ? componentPayload() : [],
            nameMatchCount: nameMatches.length,
            duplicateNameConfirmed: nameMatchesConfirmed,
          };

    try {
      await form.validateAndRun(
        selected,
        async (values) => {
          if (!active.current || submittedContext !== context.current) return;
          if (duplicateCandidate) throw new Error('Reutilize o cadastro encontrado ou atualize o vínculo antes de criar outro.');
          if (values.mode === 'EXISTING_PARENT' && !supplierMatches) {
            throw new Error('O produto pai não pertence ao fornecedor da nota. Escolha outro produto.');
          }
          if (values.mode === 'EXISTING_PARENT' && variationNameDuplicate) {
            throw new Error('O nome completo desta variação já existe no produto pai.');
          }
          if (values.mode === 'EXISTING_PARENT' && technicalLoading) {
            throw new Error('Aguarde o carregamento das características do produto pai.');
          }
          const selection = values as unknown as QuickRegisterSelection;
          if (!(await onConfirmSelection(selection))) {
            throw new Error('Não foi possível confirmar o cadastro e o vínculo. Confira a nota antes de repetir.');
          }
        },
        (errors) => {
          if (active.current && submittedContext === context.current) {
            setError(Object.values(flattenFormErrors(errors))[0] || 'Confira os campos.');
          }
        }
      );
    } catch (failure) {
      if (active.current && context.current === submittedContext) {
        setError(failure instanceof Error ? failure.message : 'Erro ao cadastrar o produto.');
      }
    } finally {
      inFlight.current = false;
      if (active.current) setBusy(false);
    }
  };

  const handleReuseDuplicate = async () => {
    if (!onReuseDuplicate || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      if (!(await onReuseDuplicate())) setError('Não foi possível confirmar o vínculo com o cadastro localizado.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível reutilizar o cadastro.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const updateTechnicalValue = (fieldName: string, value: unknown) =>
    setTechnicalValues((current) => ({ ...current, [fieldName]: value }));

  const handleAddComponent = (product: Product, variation?: Variation) => {
    const productId = String(product.id || '');
    if (!productId) return;
    const selectedVariation = variation?.isVirtual ? undefined : variation;
    const variationId = selectedVariation?.id;
    if (components.some((component) => component.productId === productId && component.variationId === variationId)) {
      setError('Este componente já foi adicionado. Ajuste a quantidade na linha existente.');
      return;
    }
    const component: SelectedComponent = {
      key: crypto.randomUUID(),
      productId,
      variationId,
      description: selectedVariation?.name || product.name || product.title || 'Produto',
      unitPrice: Number(selectedVariation?.unitPrice ?? product.unitPrice ?? 0),
      stock: Number(selectedVariation?.stock ?? product.stock ?? 0),
      quantity: 1,
    };
    setComponents((current) => [...current, component]);
  };

  return {
    form,
    mode,
    setMode,
    selectedParent,
    setSelectedParent,
    parentProduct,
    setParentProduct,
    parentLoading,
    busy,
    error,
    categories,
    categoryLoading,
    name,
    setName,
    categoryId,
    setCategoryId,
    ncm,
    nameSuffix,
    setNameSuffix,
    ncmResolution,
    setNcmResolution,
    technicalValues,
    setTechnicalValues,
    technicalLoading,
    components,
    setComponents,
    nameMatchesConfirmed,
    setNameMatchesConfirmed,
    variationFields,
    completeVariationName,
    variationNameDuplicate,
    ncmMismatch,
    supplierMatches,
    handleSubmit,
    handleReuseDuplicate,
    updateTechnicalValue,
    handleAddComponent,
  };
}
