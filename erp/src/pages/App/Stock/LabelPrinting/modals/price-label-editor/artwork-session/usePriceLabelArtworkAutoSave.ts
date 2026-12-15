import { useCallback, useEffect } from 'react';
import { toast } from 'react-toastify';
import { useZodForm } from '@/hooks/useZodForm';
import { labelPartialConfigFormSchema } from '../../../../../../../../../shared-utils/labelDesignFormSchemas';
import { withTimeout } from '../../../../../../../../../shared-utils/core/withTimeout';
import { buildPriceLabelAutoSaveConfig } from '../../../services/priceLabelAutoSaveConfig';
import {
  executePriceLabelAutoSave,
  recordPriceLabelAutoSaveFailure,
} from './executePriceLabelAutoSave';
import type {
  ArtworkSaveGuard,
  UsePriceLabelArtworkAutoSaveParams,
} from './priceLabelArtworkSessionTypes';

/** Gerencia fila serializada de auto-save, debounce, tentativa manual e flush ao fechar o editor. */
export function usePriceLabelArtworkAutoSave({
  isOpen,
  onClose,
  onSaveConfig,
  saveGuard,
  getSnapshot,
  lastQueuedSnapshotRef,
  latestRequestedSnapshotRef,
  saveQueueRef,
  isArtConfigLoading,
  autoSaveStatus,
  setAutoSaveStatus,
  oppColorsMap,
  selectedOppId,
  title,
  normalPrice,
  promoPrice,
  showPromoPrice,
  priceColor,
  showTitle,
  scaleTens,
  scaleHundreds,
  scaleThousands,
  scaleTenThousands,
  titlePos,
  titleWidth,
  promoPricePos,
  dePricePorGroupPos,
  dePricePorGroupRotation,
  dePricePorGroupGap,
  active,
  sessionId,
  confirmedSnapshot,
  saveFailure,
  loadedArtConfig,
  closing,
  actionInFlight,
  isClosing,
  setIsClosing,
  artQueryError,
  setSaveError,
}: UsePriceLabelArtworkAutoSaveParams) {
  const { validateAndRun: validateConfig } = useZodForm(labelPartialConfigFormSchema, {});

  const queueAutoSave = useCallback(
    (snapshot: Record<string, any>, serialized: string, force = false) => {
      if (!active.current) return Promise.resolve();
      if (saveGuard.error || saveFailure.current) return Promise.reject(saveGuard.error || saveFailure.current);
      if (!force && serialized === lastQueuedSnapshotRef.current) return saveQueueRef.current;

      const intent = structuredClone(
        buildPriceLabelAutoSaveConfig({
          artConfig: loadedArtConfig.current,
          snapshot,
          oppColorsMap,
          selectedOppId,
          title,
          normalPrice,
          promoPrice,
          showPromoPrice,
          priceColor,
          showTitle,
          scaleTens,
          scaleHundreds,
          scaleThousands,
          scaleTenThousands,
          titlePos,
          titleWidth,
          promoPricePos,
          dePricePorGroupPos,
          dePricePorGroupRotation,
          dePricePorGroupGap,
        })
      );
      lastQueuedSnapshotRef.current = serialized;
      latestRequestedSnapshotRef.current = serialized;
      setAutoSaveStatus('saving');

      const operation = saveQueueRef.current
        .catch(() => undefined)
        .then(() =>
          executePriceLabelAutoSave({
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
          })
        )
        .catch((error) =>
          recordPriceLabelAutoSaveFailure(
            error,
            active,
            saveGuard,
            saveFailure,
            confirmedSnapshot,
            lastQueuedSnapshotRef,
            setSaveError,
            setAutoSaveStatus
          )
        );

      saveQueueRef.current = operation;
      return operation;
    },
    [
      active,
      confirmedSnapshot,
      loadedArtConfig,
      saveFailure,
      saveGuard,
      sessionId,
      validateConfig,
      onSaveConfig,
      oppColorsMap,
      selectedOppId,
      title,
      normalPrice,
      promoPrice,
      showPromoPrice,
      priceColor,
      showTitle,
      scaleTens,
      scaleHundreds,
      scaleThousands,
      scaleTenThousands,
      titlePos,
      titleWidth,
      promoPricePos,
      dePricePorGroupPos,
      dePricePorGroupRotation,
      dePricePorGroupGap,
      lastQueuedSnapshotRef,
      latestRequestedSnapshotRef,
      saveQueueRef,
      setAutoSaveStatus,
      setSaveError,
    ]
  );

  useEffect(() => {
    if (!isOpen) {
      lastQueuedSnapshotRef.current = '';
      latestRequestedSnapshotRef.current = '';
      setAutoSaveStatus('saved');
      return;
    }
    if (isArtConfigLoading || artQueryError || saveGuard.error || saveFailure.current || isClosing) return;

    const snapshot = getSnapshot();
    const serialized = JSON.stringify(snapshot);
    if (!lastQueuedSnapshotRef.current) {
      lastQueuedSnapshotRef.current = serialized;
      latestRequestedSnapshotRef.current = serialized;
      confirmedSnapshot.current = serialized;
      return;
    }
    if (serialized === lastQueuedSnapshotRef.current) return;

    const timer = setTimeout(() => {
      queueAutoSave(snapshot, serialized).catch(() => undefined);
    }, 500);
    return () => clearTimeout(timer);
  }, [
    isOpen,
    isArtConfigLoading,
    artQueryError,
    saveGuard,
    saveFailure,
    confirmedSnapshot,
    isClosing,
    getSnapshot,
    queueAutoSave,
    lastQueuedSnapshotRef,
    latestRequestedSnapshotRef,
    setAutoSaveStatus,
  ]);

  const handleBackToErp = async () => {
    if (closing.current || actionInFlight.current || isArtConfigLoading || artQueryError || saveGuard.error) return;
    closing.current = true;
    setIsClosing(true);
    const snapshot = getSnapshot();
    const serialized = JSON.stringify(snapshot);
    try {
      if (saveFailure.current) throw saveFailure.current;
      if (serialized !== lastQueuedSnapshotRef.current || autoSaveStatus === 'saving') {
        if (serialized !== lastQueuedSnapshotRef.current) queueAutoSave(snapshot, serialized);
        const drained = await withTimeout(
          saveQueueRef.current.then(() => true),
          45000,
          false,
          'etiquetas:aguardar-saida-editor'
        );
        if (!drained) {
          throw Object.assign(
            new Error('A confirmação das alterações excedeu o prazo. Recarregue a página antes de continuar.'),
            { uncertain: true }
          );
        }
      }
      if (active.current) onClose();
    } catch (error) {
      if ((error as { uncertain?: boolean })?.uncertain) {
        (saveGuard as ArtworkSaveGuard).error = error as Error;
        saveFailure.current = error as Error;
        if (active.current) {
          setSaveError((error as Error).message);
          setAutoSaveStatus('error');
        }
      }
      toast.error('A alteração ainda não foi salva. Tente voltar novamente.');
    } finally {
      closing.current = false;
      if (active.current) setIsClosing(false);
    }
  };

  const retrySave = async () => {
    if (saveGuard.error || isArtConfigLoading || artQueryError || closing.current || actionInFlight.current) return;
    saveFailure.current = null;
    setSaveError('');
    lastQueuedSnapshotRef.current = confirmedSnapshot.current;
    const snapshot = getSnapshot();
    try {
      await queueAutoSave(snapshot, JSON.stringify(snapshot), true);
    } catch {
      /* Visible owner error is set by the queue. */
    }
  };

  return { handleBackToErp, retrySave };
}
