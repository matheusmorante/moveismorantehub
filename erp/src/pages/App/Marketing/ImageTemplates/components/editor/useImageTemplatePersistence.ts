import { useEffect, useRef, type FormEvent } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { requestConfirmation } from '@/components/shared/confirmationService';
import {
  imageTemplateFormSchema,
  templateAssetIds,
  type ImageFormat,
  type ImageTemplateDesign,
  type ImageTemplateFormValues,
} from '../../../../../../../../shared-utils/catalogImageTemplate';
import {
  imageTemplateError,
  saveImageTemplate,
  type ImageTemplateSummary,
  type SavedImageTemplate,
  type TemplateAsset,
} from '../../imageTemplateService';

interface UseImageTemplatePersistenceParams {
  id: string;
  original: SavedImageTemplate | null;
  record: ImageTemplateSummary | null;
  setRecord: React.Dispatch<React.SetStateAction<ImageTemplateSummary | null>>;
  form: UseFormReturn<ImageTemplateFormValues>;
  design: ImageTemplateDesign;
  isDirty: boolean;
  isSubmitting: boolean;
  busy: boolean;
  uploading: boolean;
  exporting: boolean;
  pendingAssets: Map<string, TemplateAsset>;
  confirmedAssetsRef: React.MutableRefObject<Set<string>>;
  setFormat: React.Dispatch<React.SetStateAction<ImageFormat>>;
  setActiveId: React.Dispatch<React.SetStateAction<string>>;
  setError: React.Dispatch<React.SetStateAction<string>>;
  setMessage: React.Dispatch<React.SetStateAction<string>>;
  onBack: () => void;
  onSaved: (isNew: boolean) => void;
}

/**
 * Gerencia salvamento manual, validação com foco em camada/grupo inválido, autosave e bloqueio ao sair.
 */
export function useImageTemplatePersistence({
  id,
  original,
  record,
  setRecord,
  form,
  design,
  isDirty,
  isSubmitting,
  busy,
  uploading,
  exporting,
  pendingAssets,
  confirmedAssetsRef,
  setFormat,
  setActiveId,
  setError,
  setMessage,
  onBack,
  onSaved,
}: UseImageTemplatePersistenceParams) {
  const saveInFlight = useRef(false);
  const autoSaveRequested = useRef(false);
  const autoSaveTick = useRef<() => void>(() => {});
  const designMigrationPending = useRef(
    !!original?.needsDesignMigration && !original.test_artifact
  );

  useEffect(() => {
    if (record && !isDirty && !isSubmitting) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [isDirty, isSubmitting, record]);

  const submitValid = form.handleSubmit(
    async (values) => {
      if (uploading || exporting) return;
      setError('');
      setMessage('');
      try {
        const pending = new Map(
          [...pendingAssets].filter(([key]) => !confirmedAssetsRef.current.has(key))
        );
        const saved = await saveImageTemplate(id, values, record, pending, (assetIds) => {
          assetIds.forEach((assetId) => confirmedAssetsRef.current.add(assetId));
        });
        designMigrationPending.current = false;
        templateAssetIds(values.design).forEach((key) => confirmedAssetsRef.current.add(key));
        setRecord(saved);
        form.reset(values);
        setMessage(
          autoSaveRequested.current ? 'Alterações salvas automaticamente.' : 'Modelo salvo.'
        );
        onSaved(!record);
      } catch (cause) {
        setError(imageTemplateError(cause));
      }
    },
    () => {
      autoSaveRequested.current = false;
      const result = imageTemplateFormSchema.safeParse(form.getValues());
      if (result.success) return;
      const first = result.error.issues[0];
      const affectedFormat = first.path[2] as ImageFormat;
      const layerIndex = first.path[4];
      const group =
        typeof layerIndex === 'number' && first.path[3] === 'groups'
          ? design.formats[affectedFormat]?.groups?.[layerIndex]
          : null;
      const layer =
        typeof layerIndex === 'number' && first.path[3] === 'layers'
          ? design.formats[affectedFormat]?.layers[layerIndex]
          : null;
      if (group) {
        setFormat(affectedFormat);
        setActiveId(group.id);
      }
      if (layer) {
        setFormat(affectedFormat);
        setActiveId(layer.id);
      }
      setError(
        group
          ? `Revise o agrupamento “${group.name || 'sem nome'}”. ${first.message}`
          : layer
            ? `Revise a camada “${layer.name || 'sem nome'}”. ${first.message}`
            : first.message
      );
    }
  );

  const submit = (event?: FormEvent<HTMLFormElement>) => {
    if (saveInFlight.current) {
      event?.preventDefault();
      return;
    }
    saveInFlight.current = true;
    autoSaveRequested.current ||= !event;
    void submitValid(event)
      .catch((cause) => setError(imageTemplateError(cause)))
      .finally(() => {
        saveInFlight.current = false;
        autoSaveRequested.current = false;
      });
  };

  autoSaveTick.current = () => {
    if ((!isDirty && !designMigrationPending.current) || busy || saveInFlight.current) return;
    autoSaveRequested.current = true;
    void submit();
  };

  useEffect(() => {
    if (designMigrationPending.current) autoSaveTick.current();
  }, [original?.id, original?.needsDesignMigration]);

  useEffect(() => {
    const timer = window.setInterval(() => autoSaveTick.current(), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  async function leave() {
    if (busy) return;
    if (!record || isDirty) {
      const discard = await requestConfirmation({
        title: 'Sair do editor?',
        message: 'As alterações ainda sem salvar serão descartadas.',
        confirmLabel: 'Sair do editor',
        type: 'warning',
      });
      if (!discard) return;
    }
    onBack();
  }

  return { submit, leave };
}
