import React from 'react';
import { toast } from 'react-toastify';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import { labelGridModelSaveFormSchema } from '../../../../../../../shared-utils/labelLayoutFormSchemas';
import { createGridModelFromEditorState } from '../services/labelGridModelFactory';
import { LabelGridModelToolbar } from './label-grid-model-editor/LabelGridModelToolbar';
import { LabelGridModelHeader } from './label-grid-model-editor/LabelGridModelHeader';
import { LabelGridModelDesignCanvas } from './label-grid-model-editor/LabelGridModelDesignCanvas';
import { LabelGridModelSettingsView } from './label-grid-model-editor/LabelGridModelSettingsView';
import { useLabelGridModelSession } from './label-grid-model-editor/useLabelGridModelSession';
import { useLabelGridModelInteractions } from './label-grid-model-editor/useLabelGridModelInteractions';

const BOOTSTRAP_ICONS_URL =
  'https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css';
const GOOGLE_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;700;900&family=Montserrat:wght@400;700;900&family=Oswald:wght@400;700&family=Roboto:wght@400;700;900&family=Playfair+Display:wght@400;700;900&family=Bebas+Neue&family=Libre+Barcode+128&display=swap';

import type { GridModel } from '../types/LabelGridModelTypes';
export type { GridModel } from '../types/LabelGridModelTypes';

interface LabelGridModelModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (model: GridModel, stillCurrent?: () => boolean) => Promise<boolean>;
  isPersisting?: boolean;
  error?: string;
  blocked?: boolean;
  editingModel?: GridModel | null;
  currentCategory?: 'identificacao' | 'precos' | 'logos' | 'posts' | null;
  currentType?: 'round' | 'rect';
  previewImage?: string | null;
}

const LabelGridModelDialog: React.FC<LabelGridModelModalProps> = ({
  isOpen,
  onClose,
  onSave,
  editingModel,
  currentCategory,
  currentType,
  previewImage,
  isPersisting = false,
  error = '',
  blocked = false,
}) => {
  const session = useLabelGridModelSession({
    isOpen,
    editingModel,
    currentCategory,
    currentType,
    previewImage,
  });

  const interactions = useLabelGridModelInteractions(session);

  const [isSaving, setIsSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState('');
  const [saveBlocked, setSaveBlocked] = React.useState(false);

  const saveLocked = React.useRef(false);
  const mounted = React.useRef(false);
  const closed = React.useRef(false);

  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const busy = isSaving || isPersisting;
  const current = () => mounted.current && !closed.current;

  const close = () => {
    if (current() && !saveLocked.current && !isPersisting) {
      closed.current = true;
      onClose();
    }
  };

  const modelForm = useZodForm(labelGridModelSaveFormSchema, {
    id: '',
    name: '',
    columns: 1,
    rows: 1,
    marginT: 0,
    marginB: 0,
    marginL: 0,
    marginR: 0,
    gapH: 0,
    gapV: 0,
    paperSize: 'A4',
    icon: '',
  });

  const handleSave = async () => {
    if (!current() || saveLocked.current || isPersisting || saveBlocked || blocked) return;
    saveLocked.current = true;
    setIsSaving(true);
    setSaveError('');

    try {
      const editorState = session.buildEditorState();
      const newModel = createGridModelFromEditorState(editorState);

      await modelForm.validateAndRun(
        { ...newModel },
        async (values) => {
          if (!current()) return;
          const confirmed = await onSave(values, current);
          if (!current()) return;
          if (confirmed === true) {
            closed.current = true;
            onClose();
          } else {
            setSaveError(
              'A gravação do modelo não foi confirmada. Confira os dados antes de repetir.'
            );
          }
        },
        (errors) => {
          const message = Object.values(flattenFormErrors(errors))[0] || 'Confira o modelo.';
          if (current()) {
            setSaveError(message);
            toast.error(message);
          }
        }
      );
    } catch (cause) {
      if (current()) {
        const message =
          cause instanceof Error ? cause.message : 'Não foi possível salvar o modelo.';
        setSaveError(message);
        toast.error(message);
        if ((cause as { uncertain?: boolean })?.uncertain) setSaveBlocked(true);
      }
    } finally {
      saveLocked.current = false;
      if (mounted.current) setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-busy={busy}
      aria-labelledby="label-grid-modal-title"
      onKeyDown={(e) => {
        if (e.key === 'Escape') close();
      }}
      className="fixed inset-0 z-[500] flex items-stretch justify-center p-0 sm:items-center sm:p-4"
    >
      <link rel="stylesheet" href={GOOGLE_FONTS_URL} />
      <link rel="stylesheet" href={BOOTSTRAP_ICONS_URL} />
      <button
        type="button"
        className="absolute inset-0 bg-slate-950/80 backdrop-blur-md transition-all duration-500 border-0 cursor-default"
        onClick={close}
        disabled={busy}
        aria-label="Fechar editor de grade de etiqueta"
      />
      <fieldset
        disabled={busy}
        onMouseDownCapture={(event) => {
          if (busy) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        onPointerDownCapture={(event) => {
          if (busy) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        onKeyDownCapture={(event) => {
          if (busy) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        className={`relative m-0 min-w-0 p-0 bg-white dark:bg-slate-900 w-full ${
          interactions.isDesignMode ? 'max-w-7xl' : 'max-w-5xl'
        } h-[100dvh] rounded-none shadow-[0_40px_100px_-20px_rgba(0,0,0,0.5)] border-0 dark:border-slate-800 flex flex-col overflow-hidden animate-in fade-in zoom-in duration-500 sm:h-[95vh] sm:rounded-[3rem] sm:border`}
      >
        {(error || saveError) && (
          <p role="alert" className="px-3 pt-3 text-sm text-red-600 sm:px-8 sm:pt-4">
            {error || saveError}
          </p>
        )}
        {busy && (
          <p role="status" className="flex items-center gap-2 px-3 pt-3 text-sm text-blue-600 sm:px-8 sm:pt-4">
            <span
              aria-hidden="true"
              className="h-4 w-4 animate-spin rounded-full border-2 border-blue-500 border-t-transparent"
            />
            Salvando modelo…
          </p>
        )}
        <LabelGridModelHeader
          isDesignMode={interactions.isDesignMode}
          setIsDesignMode={interactions.setIsDesignMode}
          marginT={session.marginT}
          marginB={session.marginB}
          marginL={session.marginL}
          marginR={session.marginR}
          gapH={session.gapH}
          gapV={session.gapV}
          displayName={session.name.trim() || session.generatedName}
          onSave={handleSave}
          busy={busy}
          saveBlocked={saveBlocked}
          blocked={blocked}
          isSaving={isSaving}
        />

        {interactions.isDesignMode ? (
          <>
            <LabelGridModelToolbar
              state={interactions.toolbarState}
              handlers={interactions.toolbarHandlers}
            />
            <LabelGridModelDesignCanvas
              customWidth={session.customWidth}
              customHeight={session.customHeight}
              columns={session.columns}
              rows={session.rows}
              gapH={session.gapH}
              gapV={session.gapV}
              marginL={session.marginL}
              marginR={session.marginR}
              marginT={session.marginT}
              marginB={session.marginB}
              bgColor={session.bgColor}
              effectivePreviewImage={session.effectivePreviewImage}
              imageScale={session.imageScale}
              setPreviewRef={interactions.setPreviewRef}
              handleMouseMove={interactions.handleMouseMove}
              handleMouseUp={interactions.handleMouseUp}
              showGuides={interactions.showGuides}
              isPromoPreview={interactions.isPromoPreview}
              promoNamePos={session.promoNamePos}
              namePos={session.namePos}
              promoNameWidth={session.promoNameWidth}
              nameWidth={session.nameWidth}
              promoNameHeight={session.promoNameHeight}
              nameHeight={session.nameHeight}
              promoNameFontSize={session.promoNameFontSize}
              nameFontSize={session.nameFontSize}
              promoNameColor={session.promoNameColor}
              nameColor={session.nameColor}
              promoNameBold={session.promoNameBold}
              nameBold={session.nameBold}
              promoNameAlign={session.promoNameAlign}
              nameAlign={session.nameAlign}
              promoNameVAlign={session.promoNameVAlign}
              nameVAlign={session.nameVAlign}
              promoNameBgColor={session.promoNameBgColor}
              nameBgColor={session.nameBgColor}
              promoPos={session.promoPos}
              pricePos={session.pricePos}
              promoWidth={session.promoWidth}
              priceWidth={session.priceWidth}
              promoHeight={session.promoHeight}
              priceHeight={session.priceHeight}
              promoPriceFontSize={session.promoPriceFontSize}
              priceFontSize={session.priceFontSize}
              priceFontSizeThousands={session.priceFontSizeThousands}
              promoPriceColor={session.promoPriceColor}
              priceColor={session.priceColor}
              promoPriceBold={session.promoPriceBold}
              priceBold={session.priceBold}
              promoPriceAlign={session.promoPriceAlign}
              priceAlign={session.priceAlign}
              promoPriceVAlign={session.promoPriceVAlign}
              priceVAlign={session.priceVAlign}
              promoBgColor={session.promoBgColor}
              priceBgColor={session.priceBgColor}
              oldPricePos={session.oldPricePos}
              oldPriceWidth={session.oldPriceWidth}
              oldPriceHeight={session.oldPriceHeight}
              oldPriceFontSize={session.oldPriceFontSize}
              oldPriceColor={session.oldPriceColor}
              oldPriceBold={session.oldPriceBold}
              oldPriceAlign={session.oldPriceAlign}
              oldPriceVAlign={session.oldPriceVAlign}
              priceFormat={session.priceFormat}
              promoPriceSymbolPos={session.promoPriceSymbolPos}
              priceSymbolPos={session.priceSymbolPos}
              promoPriceSymbolFontSize={session.promoPriceSymbolFontSize}
              priceSymbolFontSize={session.priceSymbolFontSize}
              promoPriceSymbolColor={session.promoPriceSymbolColor}
              priceSymbolColor={session.priceSymbolColor}
              promoPriceSymbolBold={session.promoPriceSymbolBold}
              priceSymbolBold={session.priceSymbolBold}
              promoPriceDecimalsPos={session.promoPriceDecimalsPos}
              priceDecimalsPos={session.priceDecimalsPos}
              promoPriceDecimalsFontSize={session.promoPriceDecimalsFontSize}
              priceDecimalsFontSize={session.priceDecimalsFontSize}
              promoPriceDecimalsColor={session.promoPriceDecimalsColor}
              priceDecimalsColor={session.priceDecimalsColor}
              promoPriceDecimalsBold={session.promoPriceDecimalsBold}
              priceDecimalsBold={session.priceDecimalsBold}
              currentCategory={currentCategory}
              promoBarcodePos={session.promoBarcodePos}
              barcodePos={session.barcodePos}
              extraFields={session.extraFields}
              extraFieldsPromo={session.extraFieldsPromo}
              draggingElement={interactions.draggingElement}
              resizingElement={interactions.resizingElement}
              selectedElement={interactions.selectedElement}
              editingTextElement={interactions.editingTextElement}
              fontFamily={session.fontFamily}
              setDraggingElement={interactions.setDraggingElement}
              setSelectedElement={interactions.setSelectedElement}
              setEditingTextElement={interactions.setEditingTextElement}
              updateStyle={interactions.updateStyle}
              duplicateExtraField={interactions.duplicateExtraField}
              removeExtraField={interactions.removeExtraField}
              handleMouseDownResize={interactions.handleMouseDownResize}
            />
          </>
        ) : (
          <LabelGridModelSettingsView
            isOpen={isOpen}
            busy={busy}
            currentCategory={currentCategory}
            editingModelId={editingModel?.id}
            editingModelCategory={editingModel?.category}
            session={session}
            onEnterDesignMode={() => interactions.setIsDesignMode(true)}
          />
        )}
      </fieldset>
    </div>
  );
};

const LabelGridModelModal: React.FC<LabelGridModelModalProps> = (props) =>
  props.isOpen ? (
    <LabelGridModelDialog
      key={JSON.stringify([
        props.currentCategory,
        props.currentType,
        props.editingModel?.id ?? 'new',
      ])}
      {...props}
    />
  ) : null;

export default LabelGridModelModal;
