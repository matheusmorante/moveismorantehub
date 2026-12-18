import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import type { CategoryType } from '../hooks/label-printing/useLabelCategory';
import type { GridModel } from '../types/LabelGridModelTypes';
import type { LabelConfig } from '../utils/LabelConstants';
import { calculateLabelDimensions } from '../utils/calculateLabelDimensions';
import { requestConfirmation } from '@/components/shared/confirmationService';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import { labelModelSelectionFormSchema } from '../../../../../../../shared-utils/labelLayoutFormSchemas';

interface LabelModelManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCategory: CategoryType | null;
  layoutModels: GridModel[];
  customLayouts: GridModel[];
  config: LabelConfig;
  selectLayout: (model: GridModel) => void | Promise<boolean>;
  ensureLayoutModel?: (model: GridModel) => Promise<GridModel>;
  setEditingGridModel: (model: GridModel | null) => void;
  setGridModalOpen: (open: boolean) => void;
  handleDeleteLayout: (id: string, stillCurrent?: () => boolean) => Promise<boolean>;
  defaultLayoutIds?: Record<string, string>;
  toggleDefaultLayout?: (modelId: string, category: string) => Promise<boolean>;
  isSaving?: boolean;
  error?: string;
  blocked?: boolean;
}

const LabelModelManagerDialog: React.FC<LabelModelManagerModalProps> = ({
  onClose,
  selectedCategory,
  layoutModels,
  customLayouts,
  config,
  selectLayout,
  ensureLayoutModel = async (model) => model,
  setEditingGridModel,
  setGridModalOpen,
  handleDeleteLayout,
  defaultLayoutIds = {},
  toggleDefaultLayout,
  isSaving = false,
  error = '',
  blocked = false,
}) => {
  const mounted = useRef(false), locked = useRef(false);
  const [pending, setPending] = useState(false), [localError, setLocalError] = useState('');
  const [shapeFilter, setShapeFilter] = useState<'all' | 'rect' | 'round'>('all');
  const selectionForm = useZodForm(labelModelSelectionFormSchema, { modelId: '', action: 'select' });
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { setShapeFilter('all'); }, [selectedCategory]);
  const showShapeFilter = selectedCategory === 'logos';
  const pinnedModelId = selectedCategory
    ? selectedCategory === 'precos'
      ? defaultLayoutIds['precos_rect'] || defaultLayoutIds['precos'] || ''
      : selectedCategory === 'identificacao'
        ? defaultLayoutIds['identificacao_rect'] || defaultLayoutIds['identificacao'] || ''
        : defaultLayoutIds[selectedCategory] ||
          defaultLayoutIds[`${selectedCategory}_${config.type || 'rect'}`] ||
          defaultLayoutIds['logos_round'] ||
          defaultLayoutIds['logos_rect'] ||
          ''
    : '';
  const visibleModels = showShapeFilter && shapeFilter !== 'all'
    ? layoutModels.filter((model) => (model.type || 'rect') === shapeFilter)
    : layoutModels;
  const busy = pending || isSaving;
  const close = () => { if (!locked.current && !isSaving) onClose(); };
  const choose = async (model: GridModel, action: 'select' | 'edit') => {
    if (locked.current || isSaving) return;
    locked.current = true; setPending(true); setLocalError('');
    try {
      await selectionForm.validateAndRun({ modelId: model.id, action }, async (values) => {
        const selected = layoutModels.find((entry) => entry.id === values.modelId);
        if (!selected || !mounted.current) throw new Error('O modelo não está mais disponível.');
        if (values.action === 'edit') {
          const full = await ensureLayoutModel(selected);
          if (!mounted.current) return;
          setEditingGridModel(full); setGridModalOpen(true);
        } else {
          const confirmed = await selectLayout(selected);
          if (!mounted.current) return;
          if (confirmed === false) throw new Error('Não foi possível carregar a arte do modelo. Tente novamente.');
          setGridModalOpen(false); onClose(); toast.success(`Modelo "${selected.name}" selecionado!`);
        }
      }, (errors) => setLocalError(Object.values(flattenFormErrors(errors))[0] || 'Selecione um modelo válido.'));
    } catch (cause) { if (mounted.current) setLocalError(cause instanceof Error ? cause.message : 'Não foi possível carregar o modelo.'); }
    finally { locked.current = false; if (mounted.current) setPending(false); }
  };
  const pin = async (model: GridModel) => {
    if (!toggleDefaultLayout || !selectedCategory || locked.current || isSaving || blocked) return;
    locked.current = true; setPending(true); setLocalError('');
    try {
      const confirmed = await toggleDefaultLayout(model.id, selectedCategory);
      if (mounted.current && !confirmed) {
        setLocalError('Não foi possível confirmar a fixação deste modelo.');
      }
    } catch (cause) {
      if (mounted.current) {
        setLocalError(cause instanceof Error ? cause.message : 'Não foi possível fixar o modelo.');
      }
    } finally {
      locked.current = false;
      if (mounted.current) setPending(false);
    }
  };
  const remove = async (model: GridModel) => {
    if (locked.current || isSaving || blocked) return;
    locked.current = true; setPending(true); setLocalError('');
    try {
      if (!await requestConfirmation({
        title: 'Excluir modelo de etiqueta?',
        message: `Deseja excluir o modelo "${model.name}"?`,
        confirmLabel: 'Excluir',
        type: 'danger',
      })) return;
      const confirmed = await handleDeleteLayout(model.id, () => mounted.current);
      if (mounted.current && !confirmed) setLocalError('A exclusão não foi confirmada. Confira o modelo.');
    } catch (cause) { if (mounted.current) setLocalError(cause instanceof Error ? cause.message : 'Não foi possível excluir o modelo.'); }
    finally { locked.current = false; if (mounted.current) setPending(false); }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Modelos de Papel e Etiquetas" onKeyDown={(event) => { if (event.key === 'Escape') close(); }} className="fixed inset-0 z-[100] flex items-center justify-center p-0 md:p-6 bg-slate-950/70 backdrop-blur-md animate-fade-in">
      <div className="bg-white dark:bg-slate-950 w-full h-full md:w-[95vw] md:h-[92vh] rounded-none md:rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-slide-up border-0 md:border border-white/20 dark:border-slate-800/50">
        {/* Header do Modal */}
        <div className="px-6 py-5 bg-slate-50/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-lg shadow-blue-500/20">
              <i className="bi bi-grid-3x3-gap-fill text-xl" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base md:text-lg font-black uppercase tracking-tight text-slate-800 dark:text-white">
                  Modelos de Papel e Etiquetas
                </h2>
                <span className="px-2.5 py-0.5 bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 text-[10px] font-black uppercase rounded-full">
                  {selectedCategory === 'precos'
                    ? 'Etiquetas de Preço'
                    : selectedCategory === 'identificacao'
                      ? 'Etiquetas de Identificação'
                      : 'Logotipos e Artes'}
                </span>
              </div>
              <p className="text-xs font-bold text-slate-400">
                Escolha um modelo de grade, crie novos formatos customizados ou edite as
                especificações da folha
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setEditingGridModel(null);
                setGridModalOpen(true);
              }}
              className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-black text-xs uppercase tracking-wider shadow-lg shadow-blue-500/20 transition-all hover:scale-105 active:scale-95 flex items-center gap-2 cursor-pointer"
            >
              <i className="bi bi-plus-lg text-sm" />
              <span>Novo Modelo</span>
            </button>
            <button
              type="button"
              onClick={close}
              disabled={busy}
              aria-label="Fechar Modelos de Papel e Etiquetas"
              className="w-10 h-10 rounded-2xl bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 flex items-center justify-center transition-colors cursor-pointer"
            >
              <i className="bi bi-x-lg text-base" />
            </button>
          </div>
        </div>

        {(error || localError) && <p role="alert" className="px-6 pt-3 text-sm text-red-600">{error || localError}</p>}
        {busy && <p role="status" className="flex items-center gap-2 px-6 pt-3 text-sm text-blue-600"><span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />Atualizando modelos…</p>}
        {/* Conteúdo / Lista de Modelos em Grid */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar bg-slate-50/50 dark:bg-slate-900/30">
          {showShapeFilter && (
            <div role="group" aria-label="Filtrar por formato" className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', label: 'Todos', icon: 'bi-grid' },
                  { id: 'rect', label: 'Retangular', icon: 'bi-square' },
                  { id: 'round', label: 'Redonda', icon: 'bi-circle' },
                ] as const
              ).map((option) => {
                const active = shapeFilter === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setShapeFilter(option.id)}
                    className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer border ${
                      active
                        ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-300'
                    }`}
                  >
                    <i className={`bi ${option.icon}`} aria-hidden="true" />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleModels.length === 0 ? (
              <p className="col-span-full text-sm font-semibold text-slate-500 dark:text-slate-400">
                Nenhum modelo encontrado para este formato.
              </p>
            ) : visibleModels.map((model) => {
              const dims = calculateLabelDimensions(model);
              const isActive = config.layoutId === model.id;
              const isPinned = Boolean(pinnedModelId && pinnedModelId === model.id);
              const isCustom = customLayouts.some((c) => c.id === model.id);

              return (
                <div
                  key={model.id}
                  className={`p-5 rounded-3xl border-2 transition-all flex flex-col justify-between gap-4 bg-white dark:bg-slate-900 ${
                    isActive
                      ? 'border-blue-500 shadow-xl shadow-blue-500/10 ring-4 ring-blue-500/10 dark:ring-blue-500/20'
                      : 'border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-slate-700 hover:shadow-lg'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-10 h-10 rounded-2xl flex items-center justify-center ${isActive ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}
                        >
                          <i className={`bi ${model.icon || 'bi-grid-1x2-fill'} text-lg`} />
                        </div>
                        <div>
                          <h4 className="text-sm font-black uppercase text-slate-800 dark:text-slate-100 tracking-tight">
                            {model.name}
                          </h4>
                          <span className="text-[10px] font-bold text-slate-400">
                            {model.paperSize} &bull; {dims.width} x {dims.height} mm
                            {showShapeFilter && (
                              <> &bull; {model.type === 'round' ? 'Redonda' : 'Retangular'}</>
                            )}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {isActive && (
                          <span className="px-2.5 py-1 bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 text-[9px] font-black uppercase rounded-lg flex items-center gap-1">
                            <i className="bi bi-check-circle-fill text-[10px]" /> Ativo
                          </span>
                        )}
                        {isPinned && (
                          <span className="px-2.5 py-1 bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 text-[9px] font-black uppercase rounded-lg flex items-center gap-1">
                            <i className="bi bi-pin-angle-fill text-[10px]" /> Fixado
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-2xl space-y-1 text-[10px] font-bold text-slate-500 dark:text-slate-400 border border-slate-100 dark:border-slate-800">
                      <div className="flex justify-between">
                        <span>Capacidade:</span>
                        <strong className="text-slate-700 dark:text-slate-200">
                          {model.columns * model.rows} etiquetas/folha
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span>Grade:</span>
                        <strong className="text-slate-700 dark:text-slate-200">
                          {model.columns} colunas x {model.rows} linhas
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span>Margens T/B/L/R:</span>
                        <span className="text-slate-600 dark:text-slate-300">
                          {model.marginT}/{model.marginB}/{model.marginL}/{model.marginR} mm
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void choose(model, 'select')}
                      className={`flex-1 py-2.5 px-3 rounded-2xl font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer ${
                        isActive
                          ? 'bg-emerald-600 text-white shadow-md'
                          : 'bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-500/20 active:scale-95'
                      }`}
                    >
                      <i className={`bi ${isActive ? 'bi-check-lg' : 'bi-check2-circle'}`} />
                      {isActive ? 'Selecionado' : 'Usar Modelo'}
                    </button>

                    {toggleDefaultLayout && selectedCategory && (
                      <button
                        type="button"
                        disabled={busy || blocked}
                        aria-pressed={isPinned}
                        aria-label={
                          isPinned
                            ? `Desafixar modelo ${model.name}`
                            : `Fixar modelo ${model.name} como padrão`
                        }
                        onClick={() => void pin(model)}
                        className={`p-2.5 rounded-2xl transition-colors cursor-pointer ${
                          isPinned
                            ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 hover:bg-amber-200 dark:hover:bg-amber-900/60'
                            : 'bg-slate-100 dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 hover:text-amber-700'
                        }`}
                        title={
                          isPinned
                            ? 'Desafixar modelo padrão'
                            : 'Fixar para sempre começar com este modelo'
                        }
                      >
                        <i className={`bi ${isPinned ? 'bi-pin-angle-fill' : 'bi-pin-angle'} text-xs`} />
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void choose(model, 'edit')}
                      className="p-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 dark:text-slate-300 rounded-2xl transition-colors cursor-pointer"
                      title="Editar Especificações"
                    >
                      <i className="bi bi-pencil-fill text-xs" />
                    </button>

                    {isCustom && (
                      <button
                        type="button"
                        disabled={busy || blocked}
                        onClick={() => void remove(model)}
                        className="p-2.5 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 text-red-600 rounded-2xl transition-colors cursor-pointer"
                        title="Excluir Modelo"
                      >
                        <i className="bi bi-trash3-fill text-xs" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export const LabelModelManagerModal: React.FC<LabelModelManagerModalProps> = (props) => props.isOpen
  ? <LabelModelManagerDialog key={props.selectedCategory ?? 'none'} {...props} /> : null;

export default LabelModelManagerModal;
