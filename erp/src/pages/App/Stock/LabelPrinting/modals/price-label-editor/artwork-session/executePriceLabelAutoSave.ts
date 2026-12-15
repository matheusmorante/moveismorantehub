import type { MutableRefObject } from 'react';
import { flattenFormErrors } from '@/hooks/useZodForm';
import { withTimeout } from '../../../../../../../../../shared-utils/core/withTimeout';
import type { LabelConfig } from '../../../utils/LabelConstants';
import type {
  ArtworkSaveGuard,
  AutoSaveStatus,
  UsePriceLabelArtworkSessionParams,
  ValidateLabelConfigFn,
} from './priceLabelArtworkSessionTypes';

interface ExecutePriceLabelAutoSaveParams {
  active: MutableRefObject<boolean>;
  sessionId: MutableRefObject<symbol>;
  confirmedSnapshot: MutableRefObject<string>;
  loadedArtConfig: MutableRefObject<LabelConfig['artConfig'] | undefined>;
  saveFailure: MutableRefObject<Error | null>;
  latestRequestedSnapshotRef: MutableRefObject<string>;
  saveGuard: ArtworkSaveGuard;
  intent: Record<string, any>;
  serialized: string;
  validateConfig: ValidateLabelConfigFn;
  onSaveConfig: UsePriceLabelArtworkSessionParams['onSaveConfig'];
  setSaveError: (message: string) => void;
  setAutoSaveStatus: (status: AutoSaveStatus) => void;
}

/** Valida com Zod, adquire lock de sessão e confirma a persistência da arte com proteção de timeout. */
export async function executePriceLabelAutoSave({
  active,
  sessionId,
  confirmedSnapshot,
  loadedArtConfig,
  saveFailure,
  latestRequestedSnapshotRef,
  saveGuard,
  intent,
  serialized,
  validateConfig,
  onSaveConfig,
  setSaveError,
  setAutoSaveStatus,
}: ExecutePriceLabelAutoSaveParams) {
  if (!active.current) return;
  if (saveGuard.error || saveFailure.current) throw saveGuard.error || saveFailure.current;
  if (saveGuard.active && saveGuard.active !== sessionId.current) {
    throw Object.assign(
      new Error('Há uma gravação anterior sem confirmação. Recarregue antes de continuar.'),
      { requiresRefresh: true }
    );
  }
  saveGuard.active = sessionId.current;
  try {
    const saved = await validateConfig(
      intent,
      async (values) => {
        if (!active.current) return false;
        let acceptingConfirmation = true;
        let confirmed: boolean;
        try {
          confirmed = await withTimeout(
            Promise.resolve(
              onSaveConfig(values as Partial<LabelConfig>, () => active.current && acceptingConfirmation && !saveGuard.error)
            ),
            45000,
            false,
            'etiquetas:confirmar-arte-editor'
          );
        } finally {
          acceptingConfirmation = false;
        }
        if (confirmed !== true) {
          throw Object.assign(
            new Error('A gravação da arte não foi confirmada. Recarregue a página antes de continuar.'),
            { uncertain: true }
          );
        }
        if (!active.current || saveGuard.error) {
          throw (
            saveGuard.error ||
            Object.assign(
              new Error('O editor mudou durante uma gravação. Recarregue antes de continuar.'),
              { requiresRefresh: true }
            )
          );
        }
        loadedArtConfig.current = values.artConfig as LabelConfig['artConfig'];
        return true;
      },
      (errors) => {
        throw new Error(Object.values(flattenFormErrors(errors))[0]);
      }
    );
    if (saved !== true) throw new Error('Não foi possível validar a etiqueta.');
    confirmedSnapshot.current = serialized;
    if (active.current && latestRequestedSnapshotRef.current === serialized) {
      setSaveError('');
      setAutoSaveStatus('saved');
    }
  } finally {
    if (saveGuard.active === sessionId.current) saveGuard.active = null;
  }
}

export function recordPriceLabelAutoSaveFailure(
  error: unknown,
  active: MutableRefObject<boolean>,
  saveGuard: ArtworkSaveGuard,
  saveFailure: MutableRefObject<Error | null>,
  confirmedSnapshot: MutableRefObject<string>,
  lastQueuedSnapshotRef: MutableRefObject<string>,
  setSaveError: (message: string) => void,
  setAutoSaveStatus: (status: AutoSaveStatus) => void
): never {
  const failure =
    error instanceof Error
      ? error
      : Object.assign(new Error('Não foi possível salvar a arte. Tente novamente.'), { cause: error });
  if (
    (error as { uncertain?: boolean; requiresRefresh?: boolean })?.uncertain ||
    (error as { requiresRefresh?: boolean })?.requiresRefresh
  ) {
    saveGuard.error = failure;
  }
  if (active.current) {
    saveFailure.current = failure;
    lastQueuedSnapshotRef.current = confirmedSnapshot.current;
    setSaveError(failure.message);
    setAutoSaveStatus('error');
  }
  throw failure;
}
