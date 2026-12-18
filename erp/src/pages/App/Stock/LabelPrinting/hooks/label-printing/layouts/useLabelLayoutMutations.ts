import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { toast } from 'react-toastify';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import {
  LabelLayoutUnconfirmedError,
  labelLayoutCopyFormSchema,
  labelLayoutDefaultFormSchema,
  labelLayoutDeleteFormSchema,
  labelLayoutDuplicateFormSchema,
} from '../../../../../../../../../shared-utils/labelLayoutFormSchemas';
import {
  findIdenticalGridModel,
  saveGridModelWithFallback,
} from '../../../services/labelGridModelPersistence';
import { getSettings, saveSettings } from '../../../../../../utils/settingsService';
import { deleteRemoteLabelLayout, loadCompleteLabelModels } from '../../../services/labelLayoutService';
import type { GridModel } from '../../../types/LabelGridModelTypes';
import { DEFAULT_LAYOUT_MODELS, type LabelConfig } from '../../../utils/LabelConstants';
import type { CategoryType } from '../useLabelCategory';

interface UseLabelLayoutMutationsParams {
  selectedCategory: CategoryType | null;
  editingGridModel: GridModel | null;
  modelToDelete: string | null;
  isMounted: () => boolean;
  getCategoryRevision: () => number;
  getMutationRevision: () => number;
  bumpMutationRevision: () => void;
  getCustomLayouts: () => GridModel[];
  getHiddenDefaultIds: () => string[];
  getDefaultLayoutIds: () => Record<string, string>;
  getCurrentConfig: () => LabelConfig;
  applyCustomLayouts: (next: GridModel[], persistLocal?: boolean) => boolean;
  applyHiddenDefaultIds: (next: string[], persistLocal?: boolean) => boolean;
  applyDefaultLayoutIds: (next: Record<string, string>) => void;
  ensureLayoutModel: (model: GridModel) => Promise<GridModel>;
  selectLayout: (model: GridModel) => Promise<boolean>;
  setCurrentModel: Dispatch<SetStateAction<GridModel | null>>;
  setConfig: Dispatch<SetStateAction<LabelConfig>>;
  setLayoutsBusy: Dispatch<SetStateAction<boolean>>;
  setLayoutsError: Dispatch<SetStateAction<string>>;
  setLayoutsBlocked: Dispatch<SetStateAction<boolean>>;
}

/** Gerencia mutações serializadas (salvar, duplicar, copiar, favoritar e excluir) de modelos de etiqueta. */
export function useLabelLayoutMutations({
  selectedCategory,
  editingGridModel,
  modelToDelete,
  isMounted,
  getCategoryRevision,
  getMutationRevision,
  bumpMutationRevision,
  getCustomLayouts,
  getHiddenDefaultIds,
  getDefaultLayoutIds,
  getCurrentConfig,
  applyCustomLayouts,
  applyHiddenDefaultIds,
  applyDefaultLayoutIds,
  ensureLayoutModel,
  selectLayout,
  setCurrentModel,
  setConfig,
  setLayoutsBusy,
  setLayoutsError,
  setLayoutsBlocked,
}: UseLabelLayoutMutationsParams) {
  const mutationLock = useRef(false);
  const replayBlocked = useRef(false);

  const duplicateForm = useZodForm(labelLayoutDuplicateFormSchema, { model: { ...DEFAULT_LAYOUT_MODELS[0] } });
  const copyForm = useZodForm(labelLayoutCopyFormSchema, { model: { ...DEFAULT_LAYOUT_MODELS[0] }, category: 'logos' });
  const deleteForm = useZodForm(labelLayoutDeleteFormSchema, { id: '' });
  const defaultForm = useZodForm(labelLayoutDefaultFormSchema, { modelId: '', category: 'identificacao', type: 'rect' });

  useEffect(() => {
    if (!replayBlocked.current) setLayoutsError('');
  }, [selectedCategory, setLayoutsError]);

  const report = (message: string) => {
    if (isMounted()) {
      setLayoutsError(message);
      toast.error(message);
    }
  };
  const invalid = (current: () => boolean, errors: Parameters<typeof flattenFormErrors>[0]) => {
    if (current()) report(Object.values(flattenFormErrors(errors))[0] || 'Confira os dados do modelo.');
  };

  const runMutation = async (
    task: (current: () => boolean) => Promise<boolean | false>,
    stillCurrent: () => boolean = () => true
  ): Promise<boolean> => {
    if (!isMounted() || mutationLock.current || replayBlocked.current) return false;
    mutationLock.current = true;
    setLayoutsBusy(true);
    setLayoutsError('');
    const revision = getCategoryRevision();
    const current = () => isMounted() && revision === getCategoryRevision() && stillCurrent();
    try {
      return (await task(current)) === true && current();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Não foi possível alterar o modelo. Confira os dados e as permissões.';
      if ((cause as { uncertain?: boolean; requiresRefresh?: boolean })?.uncertain || (cause as { requiresRefresh?: boolean })?.requiresRefresh) {
        replayBlocked.current = true;
        if (isMounted()) {
          setLayoutsBlocked(true);
          setLayoutsError(message);
        }
        if (current()) toast.error(message);
      } else if (current()) {
        report(message);
      }
      return false;
    } finally {
      mutationLock.current = false;
      if (isMounted()) setLayoutsBusy(false);
    }
  };

  const createCopy = async (model: GridModel, category: CategoryType | undefined, name: string, current: () => boolean) => {
    if (!current()) return false;
    model = await ensureLayoutModel(model);
    if (!current()) return false;
    const result = await saveGridModelWithFallback({
      newModel: { ...model, id: '', baseModelId: undefined, name, category },
      editingGridModel: null,
      customLayouts: getCustomLayouts(),
      isCurrent: current,
      getCurrentLayouts: getCustomLayouts,
    });
    if (!current()) return false;
    bumpMutationRevision();
    const updated = [...getCustomLayouts().filter((entry) => entry.id !== result.finalModel.id), result.finalModel];
    applyCustomLayouts(updated, true);
    toast.success(result.savedToDb ? 'Cópia salva no banco.' : 'Cópia salva neste computador.');
    return true;
  };

  const handleDuplicateLayout = (model: GridModel): Promise<boolean> =>
    runMutation((current) =>
      duplicateForm.validateAndRun(
        { model: { ...model } },
        async (values) => createCopy(values.model, values.model.category, `${values.model.name} (Cópia)`, current),
        (errors) => invalid(current, errors)
      )
    );

  const handleSaveGridModel = (newModel: GridModel, stillCurrent?: () => boolean): Promise<boolean> =>
    runMutation(async (current) => {
      if (!current()) return false;
      if (newModel.__layoutSummary) throw new Error('Carregue a arte completa antes de salvar.');
      const summaries = getCustomLayouts().filter((model) => model.__layoutSummary);
      if (summaries.length) {
        const revision = getMutationRevision();
        const completeModels = await loadCompleteLabelModels(summaries);
        if (revision !== getMutationRevision()) throw new Error('O modelo mudou durante o carregamento. Selecione-o novamente.');
        if (!current()) return false;
        const completeById = new Map(completeModels.map((model) => [model.id, model]));
        const updated = getCustomLayouts().map((model) => {
          if (!model.__layoutSummary) return model;
          const complete = completeById.get(model.id);
          if (!complete) throw new Error('Nem todos os modelos puderam ser conferidos. Atualize a lista antes de salvar.');
          return complete;
        });
        applyCustomLayouts(updated, true);
      }
      if (!current()) return false;
      const editing = editingGridModel;
      if (editing?.category && selectedCategory && editing.category !== selectedCategory) {
        throw new Error('O modelo pertence a outra categoria. Feche o editor e selecione o modelo novamente.');
      }
      const system = editing && DEFAULT_LAYOUT_MODELS.some((model) => model.id === editing.id);
      const targetId = system ? getCustomLayouts().find((model) => model.baseModelId === editing.id)?.id ?? null : editing?.id ?? null;
      const identical = findIdenticalGridModel(getCustomLayouts(), newModel, targetId, editing?.id);
      if (identical) throw new Error(`Este modelo já existe como "${identical.name}". Selecione-o ou altere o design.`);
      const result = await saveGridModelWithFallback({
        newModel, editingGridModel: editing, customLayouts: getCustomLayouts(),
        selectedCategory, isCurrent: current, getCurrentLayouts: getCustomLayouts,
      });
      if (!current()) return false;
      bumpMutationRevision();
      const baseId = result.finalModel.baseModelId;
      const updated = [
        ...getCustomLayouts().filter((model) => model.id !== result.finalModel.id && !(baseId && model.baseModelId === baseId)),
        result.finalModel,
      ];
      applyCustomLayouts(updated, true);
      const currentConfig = getCurrentConfig();
      if (editing?.id === currentConfig.layoutId || currentConfig.layoutId === result.finalModel.id) {
        void selectLayout(result.finalModel);
      }
      toast.success(result.savedToDb ? 'Modelo salvo no banco.' : 'Modelo salvo neste computador.');
      return true;
    }, stillCurrent);

  const toggleDefaultLayout = (modelId: string, category: string): Promise<boolean> =>
    runMutation((current) => {
      const model = [...DEFAULT_LAYOUT_MODELS, ...getCustomLayouts()].find((entry) => entry.id === modelId.trim());
      if (!model) throw new Error('O modelo não está mais disponível. Recarregue a lista.');
      return defaultForm.validateAndRun(
        { modelId, category, type: model.type || 'rect' },
        async (values) => {
          if (!current()) return false;
          if (model.category !== values.category) throw new Error('O modelo não pertence à categoria selecionada.');
          const currentDefaults = getDefaultLayoutIds();
          const categoryTypeKey = `${values.category}_${values.type}`;
          const pinnedId =
            values.category === 'logos'
              ? currentDefaults[values.category] ||
                currentDefaults[categoryTypeKey] ||
                currentDefaults['logos_round'] ||
                currentDefaults['logos_rect']
              : currentDefaults[categoryTypeKey] || currentDefaults[values.category];
          const isUnpinning = pinnedId === values.modelId;
          const newDefaults: Record<string, string> = { ...currentDefaults };
          if (isUnpinning) {
            delete newDefaults[values.category];
            delete newDefaults[categoryTypeKey];
            if (values.category === 'logos') {
              delete newDefaults['logos_rect'];
              delete newDefaults['logos_round'];
            }
          } else {
            if (values.category === 'logos') {
              delete newDefaults['logos_rect'];
              delete newDefaults['logos_round'];
              newDefaults[values.category] = values.modelId;
            }
            newDefaults[categoryTypeKey] = values.modelId;
          }
          const result = await saveSettings({ ...getSettings(), defaultLabelLayoutIds: newDefaults }, { confirm: true, isCurrent: current });
          if (!result?.confirmed || !current()) {
            throw Object.assign(new Error('O padrão foi confirmado em outro contexto. Recarregue antes de alterar os modelos.'), { requiresRefresh: true });
          }
          applyDefaultLayoutIds(newDefaults);
          if (!result.cached) report('O padrão foi salvo na nuvem; o cache local não pôde ser atualizado.');
          toast.info(isUnpinning ? 'Modelo desafixado.' : 'Modelo fixado como padrão na nuvem.');
          return true;
        },
        (errors) => invalid(current, errors)
      );
    });

  const handleDeleteLayout = (modelId: string, stillCurrent?: () => boolean): Promise<boolean> =>
    runMutation((current) =>
      deleteForm.validateAndRun(
        { id: modelId },
        async ({ id }) => {
          if (!current()) return false;
          const system = DEFAULT_LAYOUT_MODELS.some((model) => model.id === id);
          if (!system && !getCustomLayouts().some((model) => model.id === id)) throw new Error('O modelo não está mais disponível. Recarregue a lista.');
          const hidden = system ? [...new Set([...getHiddenDefaultIds(), id])] : getHiddenDefaultIds();
          const local = id.startsWith('custom_');
          if (!system && !local) {
            let result;
            try { result = await deleteRemoteLabelLayout(id); } catch { throw new LabelLayoutUnconfirmedError(); }
            if (!result) throw new LabelLayoutUnconfirmedError();
            if (result.error) throw result.error;
          }
          if (!current()) return false;
          const updated = system ? getCustomLayouts() : getCustomLayouts().filter((model) => model.id !== id);
          const saved = system ? applyHiddenDefaultIds(hidden, true) : applyCustomLayouts(updated, true);
          if (system) applyCustomLayouts(updated, false);
          if (saved !== true && (system || local)) throw new Error('Não foi possível confirmar a alteração neste computador.');
          bumpMutationRevision();
          if (saved !== true) report('Modelo excluído na nuvem; o cache local não pôde ser atualizado. Recarregue a página.');
          const currentConfig = getCurrentConfig();
          if (currentConfig.layoutId === id) {
            const available = [...DEFAULT_LAYOUT_MODELS, ...updated].find(
              (model) => model.id !== id && !hidden.includes(model.id) && model.category === selectedCategory && (model.type ?? 'rect') === currentConfig.type
            );
            if (available) void selectLayout(available);
            else { setCurrentModel(null); setConfig((previous) => ({ ...previous, layoutId: undefined })); }
          }
          toast.success(system ? 'Modelo ocultado neste computador.' : 'Modelo excluído.');
          return true;
        },
        (errors) => invalid(current, errors)
      ),
      stillCurrent
    );

  const confirmDeleteLayout = (stillCurrent?: () => boolean): Promise<boolean> =>
    handleDeleteLayout(modelToDelete ?? '', stillCurrent);

  const handleCopyToCategory = (model: GridModel, category: CategoryType, stillCurrent?: () => boolean): Promise<boolean> =>
    runMutation((current) =>
      copyForm.validateAndRun(
        { model: { ...model }, category },
        async (values) => createCopy(values.model, values.category, values.model.name, current),
        (errors) => invalid(current, errors)
      ),
      stillCurrent
    );

  return {
    handleDuplicateLayout,
    handleSaveGridModel,
    toggleDefaultLayout,
    handleDeleteLayout,
    confirmDeleteLayout,
    handleCopyToCategory,
  };
}
