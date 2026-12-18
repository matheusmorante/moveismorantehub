import { useCallback, useEffect, useMemo, useRef, type Dispatch, type SetStateAction } from 'react';
import { loadCompleteLabelModel } from '../../../services/labelLayoutService';
import { applyPresetToConfig, mapModelToLabelConfig } from '../../../services/labelModelMapper';
import type { GridModel } from '../../../types/LabelGridModelTypes';
import {
  DEFAULT_LAYOUT_MODELS,
  type LabelConfig,
  type LabelPreset,
  type LabelType,
} from '../../../utils/LabelConstants';
import type { CategoryType } from '../useLabelCategory';
import { getPinnedLabelLayoutId } from './defaultLabelLayout';

interface UseLabelLayoutSelectionParams {
  selectedCategory: CategoryType | null;
  catFromUrl?: CategoryType | null;
  config: LabelConfig;
  setConfig: Dispatch<SetStateAction<LabelConfig>>;
  currentModel: GridModel | null;
  setCurrentModel: Dispatch<SetStateAction<GridModel | null>>;
  customLayouts: GridModel[];
  hiddenDefaultIds: string[];
  defaultLayoutIds: Record<string, string>;
  savedArtConfigs: Record<string, NonNullable<LabelConfig['artConfig']>>;
  lastSelectedRoundModelId: string;
  lastSelectedRectModelId: string;
  setLastSelectedRoundModelId: Dispatch<SetStateAction<string>>;
  setLastSelectedRectModelId: Dispatch<SetStateAction<string>>;
  setLayoutHydrating: Dispatch<SetStateAction<boolean>>;
  setLayoutsQueryError: Dispatch<SetStateAction<string>>;
  isMounted: () => boolean;
  getMutationRevision: () => number;
  getCustomLayouts: () => GridModel[];
  getCurrentConfig: () => LabelConfig;
  applyCustomLayouts: (next: GridModel[], persistLocal?: boolean) => boolean | void;
}

/** Gerencia resolução, seleção, hidratação e troca automática de layouts de etiqueta. */
export function useLabelLayoutSelection({
  selectedCategory,
  catFromUrl,
  config,
  setConfig,
  currentModel,
  setCurrentModel,
  customLayouts,
  hiddenDefaultIds,
  defaultLayoutIds,
  savedArtConfigs,
  lastSelectedRoundModelId,
  lastSelectedRectModelId,
  setLastSelectedRoundModelId,
  setLastSelectedRectModelId,
  setLayoutHydrating,
  setLayoutsQueryError,
  isMounted,
  getMutationRevision,
  getCustomLayouts,
  getCurrentConfig,
  applyCustomLayouts,
}: UseLabelLayoutSelectionParams) {
  const selectionRequest = useRef(0);
  const prevCategoryRef = useRef<CategoryType | null>(null);
  const prevTypeRef = useRef<LabelType>(config.type || 'rect');
  const manualSelectionRef = useRef(false);
  const appliedDefaultKeyRef = useRef('');

  const ensureLayoutModel = useCallback(
    async (model: GridModel) => {
      if (!model.__layoutSummary) return model;
      const cached = getCustomLayouts().find(
        (entry) =>
          entry.id === model.id &&
          !entry.__layoutSummary &&
          entry.remoteUpdatedAt === model.remoteUpdatedAt
      );
      if (cached) return cached;
      const revision = getMutationRevision();
      const full = await loadCompleteLabelModel(model);
      if (!isMounted() || revision !== getMutationRevision()) {
        throw new Error('O modelo mudou durante o carregamento. Selecione-o novamente.');
      }
      if (model.__layoutSummary) {
        const updated = getCustomLayouts().map((entry) => (entry.id === full.id ? full : entry));
        applyCustomLayouts(updated, true);
      }
      return full;
    },
    [applyCustomLayouts, getCustomLayouts, getMutationRevision, isMounted]
  );

  const applyLayout = useCallback(
    (source: GridModel, isManual: boolean): Promise<boolean> => {
      if (isManual) manualSelectionRef.current = true;
      const request = ++selectionRequest.current;
      const apply = (model: GridModel) => {
        setCurrentModel(model);
        if (model.type === 'round') setLastSelectedRoundModelId(model.id);
        else setLastSelectedRectModelId(model.id);
        setConfig((prefConfig) => mapModelToLabelConfig(model, prefConfig, savedArtConfigs));
      };
      if (!source.__layoutSummary) {
        apply(source);
        setLayoutHydrating(false);
        return Promise.resolve(true);
      }
      setLayoutHydrating(true);
      setLayoutsQueryError('');
      return ensureLayoutModel(source)
        .then((model) => {
          if (!isMounted() || request !== selectionRequest.current) return false;
          apply(model);
          return true;
        })
        .catch((cause) => {
          if (isMounted() && request === selectionRequest.current) {
            setLayoutsQueryError(
              cause instanceof Error ? cause.message : 'Não foi possível carregar o modelo.'
            );
          }
          return false;
        })
        .finally(() => {
          if (isMounted() && request === selectionRequest.current) setLayoutHydrating(false);
        });
    },
    [
      ensureLayoutModel,
      isMounted,
      savedArtConfigs,
      setConfig,
      setCurrentModel,
      setLastSelectedRectModelId,
      setLastSelectedRoundModelId,
      setLayoutHydrating,
      setLayoutsQueryError,
    ]
  );

  const selectLayout = useCallback(
    (source: GridModel): Promise<boolean> => applyLayout(source, true),
    [applyLayout]
  );

  const applyPresetWithConfig = useCallback(
    (preset: LabelPreset, baseConfig: LabelConfig) => {
      setConfig(applyPresetToConfig(preset, baseConfig));
    },
    [setConfig]
  );

  const layoutModels = useMemo(() => {
    const matchesCategory = (m: GridModel) => m.category === selectedCategory;
    const defaults = DEFAULT_LAYOUT_MODELS.filter(
      (m) => matchesCategory(m) && !hiddenDefaultIds.includes(m.id)
    );
    const customs = customLayouts.filter(matchesCategory);
    const finalMap = new Map<string, GridModel>();
    defaults.forEach((def) => finalMap.set(def.id, def));
    customs.forEach((c) => finalMap.set(c.baseModelId || c.id, c));
    return Array.from(finalMap.values());
  }, [selectedCategory, hiddenDefaultIds, customLayouts]);

  useEffect(() => {
    const cat = selectedCategory || catFromUrl;
    if (!cat || layoutModels.length === 0) return;

    const currentConfig = getCurrentConfig();
    const type = currentConfig.type || 'rect';
    const categoryChanged = prevCategoryRef.current !== cat;
    const typeChanged = prevTypeRef.current !== type;
    prevCategoryRef.current = cat;
    prevTypeRef.current = type;
    if (categoryChanged) {
      manualSelectionRef.current = false;
      appliedDefaultKeyRef.current = '';
    }

    const preferredType: LabelType = categoryChanged && cat !== 'logos' ? 'rect' : type;
    const pinnedId = getPinnedLabelLayoutId(defaultLayoutIds, cat, preferredType);
    const isCurrentModelValid = layoutModels.some((m) => m.id === currentConfig.layoutId);
    const currentRemote = layoutModels.find((model) => model.id === currentConfig.layoutId);
    const needsHydration =
      currentRemote?.__layoutSummary &&
      currentRemote.remoteUpdatedAt !== currentModel?.remoteUpdatedAt;
    const pinnedModel = pinnedId ? layoutModels.find((m) => m.id === pinnedId) : undefined;
    const shouldApplyPinned = Boolean(
      !manualSelectionRef.current &&
        pinnedModel &&
        appliedDefaultKeyRef.current !== `${cat}:${pinnedId}`
    );
    if (
      !categoryChanged &&
      (!typeChanged || cat === 'logos') &&
      isCurrentModelValid &&
      !needsHydration &&
      !shouldApplyPinned
    ) {
      return;
    }

    let targetModel: GridModel | undefined;
    if (cat === 'precos') {
      const targetId = pinnedId || 'preco_2x5_restored';
      targetModel = layoutModels.find((m) => m.id === targetId);
    } else if (cat === 'identificacao') {
      targetModel =
        pinnedModel ||
        layoutModels.find((m) => m.id === 'ident_2x5' || m.baseModelId === 'ident_2x5');
    } else if (pinnedModel) {
      targetModel = pinnedModel;
    }
    if (!targetModel) targetModel = layoutModels.find((m) => m.type === preferredType) || layoutModels[0];
    if (needsHydration && !categoryChanged && !typeChanged && !shouldApplyPinned) {
      targetModel = currentRemote;
    }

    if (targetModel && pinnedId && targetModel.id === pinnedId) {
      appliedDefaultKeyRef.current = `${cat}:${pinnedId}`;
    }

    const targetType = targetModel?.type || 'rect';
    if (
      targetModel &&
      (currentConfig.layoutId !== targetModel.id ||
        currentConfig.category !== cat ||
        currentConfig.type !== targetType ||
        needsHydration)
    ) {
      void applyLayout(targetModel, false);
    }
  }, [
    catFromUrl,
    selectedCategory,
    config.type,
    defaultLayoutIds,
    layoutModels,
    applyLayout,
    currentModel,
    getCurrentConfig,
  ]);

  const selectModelId = (modelId: string) => {
    const model = layoutModels.find((m) => m.id === modelId);
    if (!model) return;
    void selectLayout(model);
    if (model.type === 'round') setLastSelectedRoundModelId(modelId);
    else setLastSelectedRectModelId(modelId);
  };

  const handleTypeChange = (type: LabelType) => {
    const targetCategory = selectedCategory || 'logos';
    const categoryModels = [...DEFAULT_LAYOUT_MODELS, ...customLayouts].filter(
      (m) => m.category === targetCategory
    );
    const pinnedId = getPinnedLabelLayoutId(defaultLayoutIds, targetCategory, type);
    const pinnedModel = pinnedId
      ? categoryModels.find((m) => m.id === pinnedId && (m.type || 'rect') === type)
      : undefined;
    const lastSelectedId = type === 'round' ? lastSelectedRoundModelId : lastSelectedRectModelId;
    const targetModel =
      pinnedModel ||
      categoryModels.find((m) => m.id === lastSelectedId && (m.type || 'rect') === type) ||
      categoryModels.find((m) => (m.type || 'rect') === type);
    setConfig({ ...config, type });
    if (targetModel) void selectLayout(targetModel);
  };

  return { ensureLayoutModel, selectLayout, applyPresetWithConfig, layoutModels, selectModelId, handleTypeChange };
}
