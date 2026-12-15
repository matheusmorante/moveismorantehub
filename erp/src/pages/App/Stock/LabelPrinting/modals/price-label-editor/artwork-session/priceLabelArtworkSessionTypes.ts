import type React from 'react';
import type { MutableRefObject } from 'react';
import type { useZodForm } from '@/hooks/useZodForm';
import type { labelPartialConfigFormSchema } from '../../../../../../../../../shared-utils/labelDesignFormSchemas';
import type { LabelConfig } from '../../../utils/LabelConstants';
import type { Opportunity } from '../../../types/PriceLabelArtEditorTypes';

export type AutoSaveStatus = 'saved' | 'saving' | 'error';

export type ValidateLabelConfigFn = ReturnType<
  typeof useZodForm<typeof labelPartialConfigFormSchema>
>['validateAndRun'];

export interface ArtworkSaveGuard {
  active: symbol | null;
  error: Error | null;
}

export interface UsePriceLabelArtworkSessionParams {
  isOpen: boolean;
  onClose: () => void;
  config: LabelConfig;
  onSaveConfig: (
    updatedConfig: Partial<LabelConfig>,
    stillCurrent?: () => boolean
  ) => boolean | Promise<boolean>;
  onArtConfigLoaded?: (
    artConfig: NonNullable<LabelConfig['artConfig']>,
    stillCurrent?: () => boolean
  ) => void;
  initialProduct?: {
    name?: string;
    price?: string;
    promoPrice?: string;
    sku?: string;
    opportunities?: any;
  };
  saveGuard: ArtworkSaveGuard;

  getSnapshot: () => Record<string, any>;
  applySnapshot: (snapshot: Record<string, any>, isInit: boolean) => void;
  lastQueuedSnapshotRef: React.MutableRefObject<string>;
  latestRequestedSnapshotRef: React.MutableRefObject<string>;
  saveQueueRef: React.MutableRefObject<Promise<unknown>>;
  isArtConfigLoading: boolean;
  setIsArtConfigLoading: (loading: boolean) => void;
  autoSaveStatus: 'saved' | 'saving' | 'error';
  setAutoSaveStatus: (status: 'saved' | 'saving' | 'error') => void;

  oppColorsMap: Record<string, Record<string, string>>;
  setOppColorsMap: React.Dispatch<React.SetStateAction<Record<string, Record<string, string>>>>;
  selectedOppId: string;
  setSelectedOppId: (id: string) => void;
  dbOpportunities: Opportunity[];
  setDbOpportunities: (opps: Opportunity[]) => void;
  setBgColor: (color: string) => void;

  title: string;
  setTitle: (title: string) => void;
  showTitle: boolean;
  normalPrice: string;
  promoPrice: string;
  showPromoPrice: boolean;
  priceColor: string;
  scaleTens: number;
  scaleHundreds: number;
  scaleThousands: number;
  scaleTenThousands: number;
  titlePos: { x: number; y: number };
  titleWidth: number;
  promoPricePos: { x: number; y: number };
  dePricePorGroupPos: { x: number; y: number };
  dePricePorGroupRotation: number;
  dePricePorGroupGap: number;

  setSelectedElement: (el: any) => void;
  setSelectedElements: (elements: Set<any>) => void;
  previewRef: React.RefObject<HTMLDivElement | null>;
  isTestValuesModalOpen: boolean;
}

export interface UsePriceLabelArtworkAutoSaveParams
  extends Pick<
    UsePriceLabelArtworkSessionParams,
    | 'isOpen'
    | 'onClose'
    | 'onSaveConfig'
    | 'saveGuard'
    | 'getSnapshot'
    | 'lastQueuedSnapshotRef'
    | 'latestRequestedSnapshotRef'
    | 'saveQueueRef'
    | 'isArtConfigLoading'
    | 'autoSaveStatus'
    | 'setAutoSaveStatus'
    | 'oppColorsMap'
    | 'selectedOppId'
    | 'title'
    | 'normalPrice'
    | 'promoPrice'
    | 'showPromoPrice'
    | 'priceColor'
    | 'showTitle'
    | 'scaleTens'
    | 'scaleHundreds'
    | 'scaleThousands'
    | 'scaleTenThousands'
    | 'titlePos'
    | 'titleWidth'
    | 'promoPricePos'
    | 'dePricePorGroupPos'
    | 'dePricePorGroupRotation'
    | 'dePricePorGroupGap'
  > {
  active: MutableRefObject<boolean>;
  sessionId: MutableRefObject<symbol>;
  confirmedSnapshot: MutableRefObject<string>;
  saveFailure: MutableRefObject<Error | null>;
  loadedArtConfig: MutableRefObject<LabelConfig['artConfig'] | undefined>;
  closing: MutableRefObject<boolean>;
  actionInFlight: MutableRefObject<boolean>;
  isClosing: boolean;
  setIsClosing: (closing: boolean) => void;
  artQueryError: string;
  setSaveError: (message: string) => void;
}
