import { useEffect, type Dispatch, type SetStateAction } from 'react';
import { useZodForm } from '@/hooks/useZodForm';
import { labelLayoutPreferenceFormSchema } from '../../../../../../../../../shared-utils/labelLayoutFormSchemas';
import { subscribeToSettings } from '../../../../../../utils/settingsService';
import { fetchRemoteLabelLayouts } from '../../../services/labelLayoutService';
import {
  getCustomLabelLayouts,
  saveLastSelectedRectModelId,
  saveLastSelectedRoundModelId,
} from '../../../services/labelStorageService';
import { subscribeToPriceLabelTemplateUpdates } from '../../../services/priceLabelTemplateSync';
import type { GridModel } from '../../../types/LabelGridModelTypes';
import type { LabelConfig } from '../../../utils/LabelConstants';

interface UseLabelLayoutRemoteSyncParams {
  configLayoutId: string | undefined;
  configArtConfig: LabelConfig['artConfig'];
  savedArtConfigs: Record<string, NonNullable<LabelConfig['artConfig']>>;
  lastSelectedRoundModelId: string;
  lastSelectedRectModelId: string;
  isMounted: () => boolean;
  getMutationRevision: () => number;
  getCustomLayouts: () => GridModel[];
  applyCustomLayouts: (next: GridModel[], persistLocal?: boolean) => boolean | void;
  applyDefaultLayoutIds: (next: Record<string, string>) => void;
  setSavedArtConfigs: Dispatch<
    SetStateAction<Record<string, NonNullable<LabelConfig['artConfig']>>>
  >;
  setConfig: Dispatch<SetStateAction<LabelConfig>>;
  setArtVersion: Dispatch<SetStateAction<number>>;
  setLayoutsLoading: Dispatch<SetStateAction<boolean>>;
  setLayoutsQueryError: Dispatch<SetStateAction<string>>;
  setLayoutPreferenceError: Dispatch<SetStateAction<string>>;
}

/** Sincroniza configurações, templates de preço, busca remota inicial e preferências locais de etiqueta. */
export function useLabelLayoutRemoteSync({
  configLayoutId,
  configArtConfig,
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
}: UseLabelLayoutRemoteSyncParams) {
  const { enqueueAndRun: persistPreferences } = useZodForm(labelLayoutPreferenceFormSchema, {
    roundId: lastSelectedRoundModelId,
    rectId: lastSelectedRectModelId,
  });

  useEffect(() => {
    return subscribeToSettings((settings) => {
      if (settings.defaultLabelLayoutIds) {
        applyDefaultLayoutIds(settings.defaultLabelLayoutIds);
      }
    });
  }, [applyDefaultLayoutIds]);

  useEffect(
    () =>
      subscribeToPriceLabelTemplateUpdates(({ layoutId, artConfig }) => {
        setSavedArtConfigs((prev) => ({
          ...prev,
          [layoutId]: artConfig,
          preco_2x5_restored: artConfig,
        }));
        setConfig((prev) => ({ ...prev, artConfig }));
        setArtVersion((prev) => prev + 1);
      }),
    [setArtVersion, setConfig, setSavedArtConfigs]
  );

  useEffect(() => {
    let active = true;
    const revision = getMutationRevision();
    const fetchCustomLayouts = async () => {
      try {
        const { data, error } = await fetchRemoteLabelLayouts({ summary: true });
        if (!active || revision !== getMutationRevision()) return;
        const saved = getCustomLabelLayouts() ?? getCustomLayouts();
        const layouts =
          data && !error
            ? [
                ...data.map((model) => {
                  const cached = saved.find(
                    (entry) =>
                      entry.id === model.id &&
                      !entry.__layoutSummary &&
                      entry.remoteUpdatedAt &&
                      entry.remoteUpdatedAt === model.remoteUpdatedAt
                  );
                  return cached || model;
                }),
                ...saved.filter(
                  (model) =>
                    model.id.startsWith('custom_') &&
                    !data.some((remote) => remote.id === model.id)
                ),
              ]
            : saved;
        applyCustomLayouts(layouts, Boolean(data && !error));
        if (error) {
          setLayoutsQueryError(
            'Não foi possível consultar os modelos na nuvem. A lista local foi preservada; recarregue para tentar novamente.'
          );
        }
      } catch {
        if (active && revision === getMutationRevision()) {
          const saved = getCustomLabelLayouts() ?? getCustomLayouts();
          applyCustomLayouts(saved, false);
          setLayoutsQueryError(
            'Não foi possível consultar os modelos na nuvem. A lista local foi preservada; recarregue para tentar novamente.'
          );
        }
      } finally {
        if (active) setLayoutsLoading(false);
      }
    };
    void fetchCustomLayouts();
    return () => {
      active = false;
    };
  }, [applyCustomLayouts, getCustomLayouts, getMutationRevision, setLayoutsLoading, setLayoutsQueryError]);

  useEffect(() => {
    const artConfig = savedArtConfigs[configLayoutId || ''];
    if (artConfig && configArtConfig !== artConfig) {
      setConfig((prev) => ({ ...prev, artConfig }));
    }
  }, [configLayoutId, configArtConfig, savedArtConfigs, setConfig]);

  useEffect(() => {
    let active = true;
    const fail = () => {
      if (active && isMounted()) {
        setLayoutPreferenceError(
          'Não foi possível salvar a seleção de modelos neste computador.'
        );
      }
    };
    void persistPreferences(
      { roundId: lastSelectedRoundModelId, rectId: lastSelectedRectModelId },
      (values) => {
        if (!active || !isMounted()) return;
        if (
          saveLastSelectedRoundModelId(values.roundId) !== true ||
          saveLastSelectedRectModelId(values.rectId) !== true
        ) {
          fail();
        } else {
          setLayoutPreferenceError('');
        }
      },
      fail
    ).catch(fail);
    return () => {
      active = false;
    };
  }, [isMounted, lastSelectedRoundModelId, lastSelectedRectModelId, persistPreferences, setLayoutPreferenceError]);
}
