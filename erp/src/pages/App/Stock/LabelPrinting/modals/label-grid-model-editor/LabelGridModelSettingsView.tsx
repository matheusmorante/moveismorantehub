import React from 'react';
import { LabelGridSheetPreview } from '../../components/LabelGridSheetPreview';
import { LabelGridModelSettingsPanel } from './LabelGridModelSettingsPanel';
import { PAPER_OPTIONS } from './useLabelGridModelSession';

interface LabelGridModelSettingsViewProps {
  isOpen: boolean;
  busy: boolean;
  currentCategory?: 'identificacao' | 'precos' | 'logos' | 'posts' | null;
  editingModelId?: string;
  editingModelCategory?: string;
  session: any;
  onEnterDesignMode: () => void;
}

export const LabelGridModelSettingsView: React.FC<LabelGridModelSettingsViewProps> = ({
  isOpen,
  busy,
  currentCategory,
  editingModelId,
  editingModelCategory,
  session,
  onEnterDesignMode,
}) => {
  const settingsPanelState = {
    name: session.name,
    generatedName: session.generatedName,
    paperSize: session.paperSize,
    paperOptions: PAPER_OPTIONS,
    customWidth: session.customWidth,
    customHeight: session.customHeight,
    columns: session.columns,
    rows: session.rows,
    imageScale: session.imageScale,
    gapH: session.gapH,
    gapV: session.gapV,
    marginT: session.marginT,
    marginB: session.marginB,
    marginL: session.marginL,
    marginR: session.marginR,
    showFormatSelector: (editingModelCategory || currentCategory) === 'logos',
    layoutType: session.layoutType,
  };

  const settingsPanelHandlers = {
    onNameChange: session.setName,
    onPaperSizeChange: (value: string) => {
      const option = PAPER_OPTIONS.find((candidate) => candidate.id === value);
      if (option) {
        session.setPaperSize(option.id);
        if (option.id !== 'Custom') {
          session.setCustomWidth(option.w);
          session.setCustomHeight(option.h);
        }
      }
    },
    onCustomWidthChange: session.setCustomWidth,
    onCustomHeightChange: session.setCustomHeight,
    onColumnsChange: session.setColumns,
    onRowsChange: session.setRows,
    onDecreaseImageScale: () =>
      session.setImageScale((prev: number) => Math.max(0.1, parseFloat((prev - 0.01).toFixed(2)))),
    onImageScaleChange: session.setImageScale,
    onIncreaseImageScale: () =>
      session.setImageScale((prev: number) => Math.min(10, parseFloat((prev + 0.01).toFixed(2)))),
    onGapHChange: session.setGapH,
    onGapVChange: session.setGapV,
    onMarginTChange: session.setMarginT,
    onMarginBChange: session.setMarginB,
    onMarginLChange: session.setMarginL,
    onMarginRChange: session.setMarginR,
    onLayoutTypeChange: session.setLayoutType,
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 p-2 dark:bg-slate-950 sm:gap-6 sm:p-6 md:p-8 lg:gap-8 flex flex-col gap-4 items-center">
      <LabelGridModelSettingsPanel state={settingsPanelState} handlers={settingsPanelHandlers} />

      {currentCategory !== 'logos' && currentCategory !== 'posts' && (
        <div className="relative group w-full max-w-xl shrink-0">
          <div className="absolute -inset-1 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-[2rem] blur opacity-25 group-hover:opacity-50 transition duration-1000" />
          <button
            onClick={onEnterDesignMode}
            className="relative flex w-full items-center gap-3 rounded-2xl border-2 border-blue-500/20 bg-white p-3 shadow-2xl transition-all hover:scale-[1.01] dark:bg-slate-900 sm:gap-6 sm:rounded-[2rem] sm:px-8 sm:py-6 lg:px-12"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 sm:h-16 sm:w-16 sm:rounded-2xl">
              <i className="bi bi-palette2 text-2xl sm:text-3xl" />
            </div>
            <div className="min-w-0 flex-1 text-left">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none mb-1">
                Aparência da Etiqueta
              </p>
              <h4 className="break-words text-sm font-black uppercase tracking-tight text-slate-800 dark:text-white sm:text-xl sm:tracking-tighter">
                Editar Design Visual
              </h4>
            </div>
            <i className="bi bi-chevron-right ml-auto shrink-0 text-lg text-blue-300 sm:ml-4 sm:text-2xl" />
          </button>
        </div>
      )}

      <div className="flex flex-col items-center gap-4 w-full pb-12">
        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">
          Prévia do modelo em folha inteira
        </p>
        <LabelGridSheetPreview
          disabled={busy}
          ownerKey={JSON.stringify([isOpen, currentCategory, editingModelId ?? 'new'])}
          layout={{
            paperWidth:
              session.paperSize === 'Custom' ? session.customWidth : session.selectedPaper.w,
            paperHeight:
              session.paperSize === 'Custom' ? session.customHeight : session.selectedPaper.h,
            columns: session.columns,
            rows: session.rows,
            margins: {
              top: session.marginT,
              bottom: session.marginB,
              left: session.marginL,
              right: session.marginR,
            },
            gaps: { horizontal: session.gapH, vertical: session.gapV },
            layoutType: session.layoutType,
            backgroundColor: session.bgColor,
            imageScale: session.imageScale,
            previewImage: session.effectivePreviewImage,
            customPreviewImage: session.customPreviewImage,
          }}
          onCustomPreviewImageChange={session.setCustomPreviewImage}
        />
      </div>
    </div>
  );
};
