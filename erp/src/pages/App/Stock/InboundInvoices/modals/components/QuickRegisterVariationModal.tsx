import { FormProvider } from 'react-hook-form';
import {
  QUICK_REGISTER_FIELD_CLASS,
  type QuickRegisterDuplicateCandidate,
  type QuickRegisterItem,
  type QuickRegisterMode,
  type QuickRegisterSelection,
} from './quick-register/quickRegisterVariationTypes';
import { useQuickRegisterVariationState } from './quick-register/useQuickRegisterVariationState';
import {
  QuickRegisterCompositionSection,
  QuickRegisterExistingParentSection,
} from './quick-register/QuickRegisterModeSections';

export type {
  QuickRegisterDuplicateCandidate,
  QuickRegisterItem,
  QuickRegisterMode,
  QuickRegisterSelection,
};

type QuickRegisterVariationModalProps = {
  readonly isOpen: boolean;
  readonly item: QuickRegisterItem | null;
  readonly supplierId?: string;
  readonly supplierName?: string;
  readonly duplicateCandidate?: QuickRegisterDuplicateCandidate | null;
  readonly nameMatches?: readonly string[];
  readonly onClose: () => void;
  readonly onConfirmSelection: (selection: QuickRegisterSelection) => Promise<boolean>;
  readonly onReuseDuplicate?: () => Promise<boolean>;
};

const QUICK_REGISTER_MODES: ReadonlyArray<{
  mode: QuickRegisterMode;
  title: string;
  description: string;
}> = [
  { mode: 'SIMPLE', title: 'Novo produto simples', description: 'Produto independente, com uma variação.' },
  { mode: 'EXISTING_PARENT', title: 'Nova variação de um produto existente', description: 'Herda os dados globais do produto pai.' },
  { mode: 'COMPOSITION', title: 'Novo produto composto', description: 'Selecione os componentes e suas quantidades.' },
];

export function QuickRegisterVariationModal({
  isOpen,
  item,
  supplierId,
  supplierName,
  duplicateCandidate,
  nameMatches = [],
  onClose,
  onConfirmSelection,
  onReuseDuplicate,
}: QuickRegisterVariationModalProps) {
  const state = useQuickRegisterVariationState({
    isOpen,
    item,
    supplierId,
    duplicateCandidate,
    nameMatches,
    onClose,
    onConfirmSelection,
    onReuseDuplicate,
  });

  if (!isOpen || !item) return null;

  return (
    <div className="fixed inset-0 z-[1000005] flex items-center justify-center p-3 backdrop-blur-xs animate-in fade-in duration-200" role="dialog" aria-modal="true" aria-labelledby="quick-register-title">
      <button type="button" aria-label="Fechar cadastro rápido" onClick={onClose} disabled={state.busy} className="absolute inset-0 h-full w-full cursor-default border-0 bg-slate-950/60 p-0" />
      <div className="relative flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <header className="flex items-center justify-between border-b border-slate-100 bg-slate-50/50 px-6 py-4 dark:border-slate-800 dark:bg-slate-900/40">
          <div>
            <h3 id="quick-register-title" className="text-sm font-black text-slate-800 dark:text-slate-100">Cadastro rápido</h3>
            <p className="text-xs text-slate-500">NF-e de entrada · Item {item.productCode || 'selecionado'}</p>
          </div>
          <button type="button" aria-label="Fechar" onClick={onClose} disabled={state.busy} className="rounded-full p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><i className="bi bi-x-lg" aria-hidden="true" /></button>
        </header>
        <FormProvider {...state.form}>
          <form noValidate onSubmit={state.handleSubmit} className="flex min-h-0 flex-1 flex-col" aria-busy={state.busy}>
            <div className="min-h-0 space-y-4 overflow-y-auto p-5">
              {state.error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{state.error}</p>}
              {state.busy && <p role="status" className="flex items-center gap-2 text-sm text-indigo-600"><i className="bi bi-arrow-repeat animate-spin" aria-hidden="true" />Cadastrando o produto e confirmando o vínculo...</p>}
              <section className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/20">
                <p className="text-[10px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300">Produto da nota fiscal</p>
                <h4 className="mt-1 font-bold text-slate-800 dark:text-slate-100">{item.productDescription}</h4>
                <p className="mt-1 text-xs text-slate-500">{supplierName || 'Fornecedor da NF-e'} · NCM {item.ncm || 'não informado'} · Unidade {item.unit || 'UN'}</p>
              </section>
              {duplicateCandidate && (
                <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/30">
                  <p className="text-xs font-black text-amber-900 dark:text-amber-200">Cadastro correspondente encontrado</p>
                  <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">{duplicateCandidate.variationName || duplicateCandidate.productName} · correspondente por {duplicateCandidate.reason === 'supplier-code' ? 'código do fornecedor' : 'GTIN'}.</p>
                  <p className="mt-1 text-[11px] text-amber-800 dark:text-amber-300">A criação de outro cadastro com este identificador foi bloqueada. Você pode reutilizar o cadastro encontrado.</p>
                  {onReuseDuplicate && <button type="button" disabled={state.busy} onClick={() => void state.handleReuseDuplicate()} className="mt-3 rounded-xl bg-amber-700 px-4 py-2 text-xs font-black text-white disabled:opacity-50">Reutilizar e vincular</button>}
                </section>
              )}
              {nameMatches.length > 0 && (
                <section className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/30">
                  <p className="text-xs font-black text-amber-900 dark:text-amber-200">Confira possíveis cadastros semelhantes</p>
                  <ul className="list-disc space-y-1 pl-5 text-[11px] text-amber-900 dark:text-amber-200">{nameMatches.map((match) => <li key={match}>{match}</li>)}</ul>
                  <label className="flex items-start gap-2 text-[11px] text-amber-950 dark:text-amber-100"><input type="checkbox" checked={state.nameMatchesConfirmed} onChange={(event) => state.setNameMatchesConfirmed(event.target.checked)} className="mt-0.5" />Revisei os cadastros localizados e confirmo que devo criar um novo produto.</label>
                </section>
              )}
              <fieldset disabled={state.busy || Boolean(duplicateCandidate)} className="space-y-4">
                <div className="space-y-2">
                  <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">Como deseja cadastrar?</p>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {QUICK_REGISTER_MODES.map((option) => (
                      <button
                        key={option.mode}
                        type="button"
                        onClick={() => state.setMode(option.mode)}
                        aria-pressed={state.mode === option.mode}
                        className={`rounded-2xl border p-3 text-left transition-colors ${state.mode === option.mode ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200' : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'}`}
                      >
                        <span className="block text-xs font-black">{option.title}</span>
                        <span className="mt-1 block text-[10px]">{option.description}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {(state.mode === 'SIMPLE' || state.mode === 'COMPOSITION') && (
                  <section className="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
                    <div className="flex items-center justify-between gap-3">
                      <h4 className="text-xs font-black uppercase tracking-wide text-slate-700 dark:text-slate-200">Dados do produto</h4>
                      <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">Pré-preenchido pela NF-e</span>
                    </div>
                    <label className="block space-y-1 text-xs font-bold text-slate-700 dark:text-slate-300">
                      Nome do produto <span className="text-rose-600">*</span>
                      <input value={state.name} onChange={(event) => state.setName(event.target.value)} className={`${QUICK_REGISTER_FIELD_CLASS} font-medium`} />
                    </label>
                    <p className="text-[11px] text-slate-500">Fornecedor: {supplierName || 'fornecedor vinculado à NF-e'} · Unidade: {item.unit || 'UN'} · GTIN: {item.ean || item.eanTrib || 'não informado'} · Preço de venda e fotos podem ser definidos depois.</p>
                    <div className="space-y-2">
                      <label htmlFor="quick-register-category" className="block text-xs font-bold text-slate-700 dark:text-slate-300">Categoria <span className="text-rose-600">*</span></label>
                      <select id="quick-register-category" value={state.categoryId} onChange={(event) => state.setCategoryId(event.target.value)} disabled={state.categoryLoading} className={QUICK_REGISTER_FIELD_CLASS}>
                        <option value="">Selecione uma categoria</option>
                        {state.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                      </select>
                      {state.categoryLoading && <p role="status" className="text-[11px] text-indigo-600">Carregando categorias...</p>}
                    </div>
                  </section>
                )}

                {state.mode === 'EXISTING_PARENT' && (
                  <QuickRegisterExistingParentSection
                    item={item}
                    supplierId={supplierId}
                    busy={state.busy}
                    selectedParent={state.selectedParent}
                    parentProduct={state.parentProduct}
                    parentLoading={state.parentLoading}
                    supplierMatches={state.supplierMatches}
                    nameSuffix={state.nameSuffix}
                    completeVariationName={state.completeVariationName}
                    variationNameDuplicate={state.variationNameDuplicate}
                    technicalLoading={state.technicalLoading}
                    variationFields={state.variationFields}
                    technicalValues={state.technicalValues}
                    ncm={state.ncm}
                    ncmMismatch={state.ncmMismatch}
                    ncmResolution={state.ncmResolution}
                    onResetParentSelection={() => {
                      state.setSelectedParent(null);
                      state.setParentProduct(null);
                      state.setNameSuffix('');
                      state.setTechnicalValues({});
                      state.setNcmResolution(undefined);
                    }}
                    onSelectParent={(parent, suffix) => {
                      state.setSelectedParent(parent);
                      state.setNameSuffix(suffix);
                      state.setTechnicalValues({});
                      state.setNcmResolution(undefined);
                    }}
                    onNameSuffixChange={state.setNameSuffix}
                    onUpdateTechnicalValue={state.updateTechnicalValue}
                    onSelectNcmResolution={state.setNcmResolution}
                  />
                )}

                {state.mode === 'COMPOSITION' && (
                  <QuickRegisterCompositionSection
                    supplierId={supplierId}
                    busy={state.busy}
                    components={state.components}
                    onAddComponent={state.handleAddComponent}
                    onChangeQuantity={(key, quantity) =>
                      state.setComponents((current) => current.map((row) => (row.key === key ? { ...row, quantity } : row)))
                    }
                    onRemoveComponent={(key) =>
                      state.setComponents((current) => current.filter((row) => row.key !== key))
                    }
                  />
                )}
              </fieldset>
            </div>
            <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/30">
              <button type="button" onClick={onClose} disabled={state.busy} className="rounded-xl px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800">Cancelar</button>
              <button type="submit" disabled={state.busy || Boolean(duplicateCandidate) || state.categoryLoading || (state.mode === 'EXISTING_PARENT' && (state.parentLoading || state.technicalLoading))} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-black text-white shadow-md shadow-indigo-600/20 hover:bg-indigo-700 disabled:opacity-50"><i className="bi bi-check-lg" aria-hidden="true" />Cadastrar e vincular</button>
            </footer>
          </form>
        </FormProvider>
      </div>
    </div>
  );
}

export default QuickRegisterVariationModal;
