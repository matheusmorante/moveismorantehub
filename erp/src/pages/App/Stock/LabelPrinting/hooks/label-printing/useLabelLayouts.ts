import { useCallback, useEffect, useRef, useState } from 'react';
import { getSettings } from '../../../../../utils/settingsService';
import { createInitialLabelConfig } from '../../services/labelModelMapper';
import {
  getCustomLabelLayouts,
  getHiddenDefaultLayoutIds,
  getLastSelectedRectModelId,
  getLastSelectedRoundModelId,
  saveCustomLabelLayouts,
  saveHiddenDefaultLayoutIds,
} from '../../services/labelStorageService';
import type { GridModel } from '../../types/LabelGridModelTypes';
import { DEFAULT_LAYOUT_MODELS, type LabelConfig } from '../../utils/LabelConstants';
import type { CategoryType } from './useLabelCategory';
import { useLabelLayoutRemoteSync } from './layouts/useLabelLayoutRemoteSync';
import { useLabelLayoutSelection } from './layouts/useLabelLayoutSelection';
import { useLabelLayoutMutations } from './layouts/useLabelLayoutMutations';

interface UseLabelLayoutsProps {
  selectedCategory: CategoryType | null;
  catFromUrl?: CategoryType | null;
  isProductContext?: boolean;
}

/** Orquestra layouts de etiqueta (estado, sincronização remota, seleção automática e mutações). */
export const useLabelLayouts = ({
  selectedCategory,
  catFromUrl,
  isProductContext = false,
}: UseLabelLayoutsProps) => {
  const [currentModel, setCurrentModel] = useState<GridModel | null>(null);
  const [editingGridModel, setEditingGridModel] = useState<GridModel | null>(null);
  const [customLayouts, setCustomLayouts] = useState<GridModel[]>(() => getCustomLabelLayouts() ?? []);
  const [savedArtConfigs, setSavedArtConfigs] = useState<
    Record<string, NonNullable<LabelConfig['artConfig']>>
  >({});
  const [hiddenDefaultIds, setHiddenDefaultIds] = useState<string[]>(getHiddenDefaultLayoutIds);
  const [artVersion, setArtVersion] = useState(0);
  const [modelToDelete, setModelToDelete] = useState<string | null>(null);

  const [lastSelectedRoundModelId, setLastSelectedRoundModelId] = useState<string>(getLastSelectedRoundModelId);
  const [lastSelectedRectModelId, setLastSelectedRectModelId] = useState<string>(getLastSelectedRectModelId);
  const [defaultLayoutIds, setDefaultLayoutIds] = useState<Record<string, string>>(
    getSettings().defaultLabelLayoutIds || {}
  );
  const [config, setConfig] = useState<LabelConfig>(() => createInitialLabelConfig(isProductContext));

  const [layoutsLoading, setLayoutsLoading] = useState(true);
  const [layoutsQueryError, setLayoutsQueryError] = useState('');
  const [layoutsBusy, setLayoutsBusy] = useState(false);
  const [layoutsError, setLayoutsError] = useState('');
  const [layoutsBlocked, setLayoutsBlocked] = useState(false);
  const [layoutPreferenceError, setLayoutPreferenceError] = useState('');
  const [layoutHydrating, setLayoutHydrating] = useState(false);

  const mounted = useRef(false);
  const mutationRevision = useRef(0);
  const defaultIdsRef = useRef(defaultLayoutIds);
  const layoutsRef = useRef(customLayouts);
  const hiddenIdsRef = useRef(hiddenDefaultIds);
  const configRef = useRef(config);
  defaultIdsRef.current = defaultLayoutIds;
  layoutsRef.current = customLayouts;
  hiddenIdsRef.current = hiddenDefaultIds;
  configRef.current = config;

  const categoryOwner = useRef({ category: selectedCategory, revision: 0 });
  if (categoryOwner.current.category !== selectedCategory) {
    categoryOwner.current = { category: selectedCategory, revision: categoryOwner.current.revision + 1 };
  }

  useEffect(() => {
    const revision = mutationRevision;
    mounted.current = true;
    return () => {
      mounted.current = false;
      revision.current++;
    };
  }, []);

  const isMounted = useCallback(() => mounted.current, []);
  const getMutationRevision = useCallback(() => mutationRevision.current, []);
  const bumpMutationRevision = useCallback(() => {
    mutationRevision.current += 1;
  }, []);
  const getCategoryRevision = useCallback(() => categoryOwner.current.revision, []);
  const getCustomLayouts = useCallback(() => layoutsRef.current, []);
  const getHiddenDefaultIds = useCallback(() => hiddenIdsRef.current, []);
  const getDefaultLayoutIds = useCallback(() => defaultIdsRef.current, []);
  const getCurrentConfig = useCallback(() => configRef.current, []);

  const applyCustomLayouts = useCallback((next: GridModel[], persistLocal = false) => {
    layoutsRef.current = next;
    setCustomLayouts(next);
    return persistLocal ? saveCustomLabelLayouts(next) : true;
  }, []);
  const applyHiddenDefaultIds = useCallback((next: string[], persistLocal = false) => {
    hiddenIdsRef.current = next;
    setHiddenDefaultIds(next);
    return persistLocal ? saveHiddenDefaultLayoutIds(next) : true;
  }, []);
  const applyDefaultLayoutIds = useCallback((next: Record<string, string>) => {
    defaultIdsRef.current = next;
    setDefaultLayoutIds(next);
  }, []);

  useLabelLayoutRemoteSync({
    configLayoutId: config.layoutId,
    configArtConfig: config.artConfig,
    savedArtConfigs,
    lastSelectedRoundModelId,
    lastSelectedRectModelId,
    isMounted,
    getMutationRevision,
    getCustomLayouts,
    applyCustomLayouts,
    applyDefaultLayoutIds,
    setSavedArtConfigs,
    setConfig,
    setArtVersion,
    setLayoutsLoading,
    setLayoutsQueryError,
    setLayoutPreferenceError,
  });

  const selection = useLabelLayoutSelection({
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
  });

  const mutations = useLabelLayoutMutations({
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
    ensureLayoutModel: selection.ensureLayoutModel,
    selectLayout: selection.selectLayout,
    setCurrentModel,
    setConfig,
    setLayoutsBusy,
    setLayoutsError,
    setLayoutsBlocked,
  });

  return {
    config,
    setConfig,
    DEFAULT_LAYOUT_MODELS,
    customLayouts,
    setCustomLayouts,
    savedArtConfigs,
    setSavedArtConfigs,
    artVersion,
    setArtVersion,
    layoutModels: selection.layoutModels,
    currentModel,
    setCurrentModel,
    editingGridModel,
    setEditingGridModel,
    selectLayout: selection.selectLayout,
    selectModelId: selection.selectModelId,
    handleTypeChange: selection.handleTypeChange,
    handleDuplicateLayout: mutations.handleDuplicateLayout,
    handleSaveGridModel: mutations.handleSaveGridModel,
    defaultLayoutIds,
    toggleDefaultLayout: mutations.toggleDefaultLayout,
    handleDeleteLayout: mutations.handleDeleteLayout,
    confirmDeleteLayout: mutations.confirmDeleteLayout,
    handleCopyToCategory: mutations.handleCopyToCategory,
    applyPresetWithConfig: selection.applyPresetWithConfig,
    modelToDelete,
    setModelToDelete,
    ensureLayoutModel: selection.ensureLayoutModel,
    layoutsBusy: layoutsBusy || layoutHydrating,
    layoutsLoading: layoutsLoading || layoutHydrating,
    layoutsQueryError,
    layoutPreferenceError,
    layoutsError,
    layoutsBlocked,
  };
};
