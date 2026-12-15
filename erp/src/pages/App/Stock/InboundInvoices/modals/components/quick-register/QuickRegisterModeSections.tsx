import React from 'react';
import ProductAutocomplete from '@/components/selectors/ProductAutocomplete';
import type Product from '@/pages/types/product.type';
import type { Variation } from '@/pages/types/product.type';
import {
  QUICK_REGISTER_FIELD_CLASS,
  type QuickRegisterItem,
  type QuickRegisterSelection,
  type SelectedComponent,
  type SelectedParent,
} from './quickRegisterVariationTypes';

interface ExistingParentSectionProps {
  item: QuickRegisterItem;
  supplierId?: string;
  busy: boolean;
  selectedParent: SelectedParent | null;
  parentProduct: Product | null;
  parentLoading: boolean;
  supplierMatches: boolean;
  nameSuffix: string;
  completeVariationName: string;
  variationNameDuplicate: boolean;
  technicalLoading: boolean;
  variationFields: Array<{ name: string; definition: any; required: boolean }>;
  technicalValues: Record<string, unknown>;
  ncm: string;
  ncmMismatch: boolean;
  ncmResolution?: QuickRegisterSelection['ncmResolution'];
  onResetParentSelection: () => void;
  onSelectParent: (parent: SelectedParent | null, suffix: string) => void;
  onNameSuffixChange: (suffix: string) => void;
  onUpdateTechnicalValue: (fieldName: string, value: unknown) => void;
  onSelectNcmResolution: (resolution: QuickRegisterSelection['ncmResolution']) => void;
}

/** Seção para vincular e detalhar uma nova variação em um produto pai já existente. */
export const QuickRegisterExistingParentSection: React.FC<ExistingParentSectionProps> = ({
  item,
  supplierId,
  busy,
  selectedParent,
  parentProduct,
  parentLoading,
  supplierMatches,
  nameSuffix,
  completeVariationName,
  variationNameDuplicate,
  technicalLoading,
  variationFields,
  technicalValues,
  ncm,
  ncmMismatch,
  ncmResolution,
  onResetParentSelection,
  onSelectParent,
  onNameSuffixChange,
  onUpdateTechnicalValue,
  onSelectNcmResolution,
}) => (
  <section className="space-y-4 rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
    <div className="space-y-1.5">
      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
        Produto pai <span className="text-rose-600">*</span>
      </label>
      <ProductAutocomplete
        disabled={busy}
        supplierId={supplierId}
        parentsOnly
        value={selectedParent?.name || ''}
        isSelected={Boolean(selectedParent)}
        placeholder="Digite pelo menos 3 caracteres para buscar o produto pai..."
        onChange={onResetParentSelection}
        onSelect={(product) => {
          const id = String(product.id || '').trim();
          const parentName = product.name || product.title || '';
          const description = item.productDescription.trim();
          const suffix = description.toLocaleLowerCase('pt-BR').startsWith(parentName.toLocaleLowerCase('pt-BR'))
            ? description.slice(parentName.length).replace(/^[\s\-_:]+/u, '').trim()
            : description;
          onSelectParent(id ? { id, name: parentName } : null, suffix);
        }}
      />
      {parentLoading && <p role="status" className="text-[11px] text-indigo-600">Carregando dados herdados do produto pai...</p>}
      {parentProduct && !supplierMatches && (
        <p role="alert" className="text-[11px] text-rose-700">
          O produto pai não está associado ao fornecedor desta NF-e.
        </p>
      )}
    </div>
    {parentProduct && (
      <>
        <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
          <p className="font-bold text-slate-700 dark:text-slate-200">Dados globais herdados</p>
          <p className="mt-1 text-slate-500">
            Categoria: {parentProduct.category || 'do produto pai'} · Marca e modelo:{' '}
            {parentProduct.brand || '—'} / {parentProduct.model || '—'} · NCM:{' '}
            {parentProduct.fiscal?.ncm || 'não informado'}
          </p>
        </div>
        <label className="block space-y-1 text-xs font-bold text-slate-700 dark:text-slate-300">
          Complemento do nome <span className="text-rose-600">*</span>
          <input
            value={nameSuffix}
            onChange={(event) => onNameSuffixChange(event.target.value)}
            placeholder="Ex.: Branco, 120 cm"
            className={QUICK_REGISTER_FIELD_CLASS}
          />
        </label>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Nome completo sugerido: <strong>{completeVariationName || '—'}</strong>
        </p>
        {variationNameDuplicate && (
          <p role="alert" className="text-xs text-rose-700">
            Esse nome completo já existe entre as variações do produto pai.
          </p>
        )}
        <p className="text-[11px] text-slate-500">
          GTIN: {item.ean || item.eanTrib || 'não informado'} · As características variáveis usam apenas os campos configurados no produto pai.
        </p>
        {technicalLoading ? (
          <p role="status" className="text-[11px] text-indigo-600">Carregando características configuradas...</p>
        ) : variationFields.length > 0 && (
          <div className="space-y-3">
            <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">Características da variação</p>
            {variationFields.map(({ name: fieldName, definition, required }) => (
              <label key={fieldName} className="block space-y-1 text-xs font-bold text-slate-700 dark:text-slate-300">
                {fieldName}{required && <span className="ml-1 text-rose-600">*</span>}
                {definition?.options?.length ? (
                  <select
                    value={String(technicalValues[fieldName] || '')}
                    onChange={(event) => onUpdateTechnicalValue(fieldName, event.target.value)}
                    className={QUICK_REGISTER_FIELD_CLASS}
                  >
                    <option value="">Selecione</option>
                    {definition.options.map((option: { id: string; value: string }) => (
                      <option key={option.id} value={option.value}>{option.value}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={['integer', 'decimal', 'number', 'measure', 'weight', 'percentage'].includes(definition?.dataType || '') ? 'number' : 'text'}
                    value={String(technicalValues[fieldName] || '')}
                    onChange={(event) => onUpdateTechnicalValue(fieldName, event.target.value)}
                    className={QUICK_REGISTER_FIELD_CLASS}
                  />
                )}
              </label>
            ))}
          </div>
        )}
        {ncmMismatch && (
          <fieldset className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950/30">
            <legend className="px-1 text-xs font-black text-amber-900 dark:text-amber-200">NCM diferente do produto pai</legend>
            <p className="text-[11px] text-amber-800 dark:text-amber-300">
              NF-e: {ncm} · Produto pai: {parentProduct.fiscal?.ncm || 'não informado'}
            </p>
            {([
              ['variation', 'Usar o NCM da NF-e apenas nesta variação'],
              ['update-parent', 'Usar o NCM da NF-e e atualizar o produto pai'],
              ['keep-parent', 'Manter o NCM do produto pai'],
            ] as const).map(([value, label]) => (
              <label key={value} className="flex items-start gap-2 text-[11px] text-amber-950 dark:text-amber-100">
                <input
                  type="radio"
                  name="quick-register-ncm-resolution"
                  checked={ncmResolution === value}
                  onChange={() => onSelectNcmResolution(value)}
                  className="mt-0.5"
                />
                {label}
              </label>
            ))}
          </fieldset>
        )}
      </>
    )}
  </section>
);

interface CompositionSectionProps {
  supplierId?: string;
  busy: boolean;
  components: SelectedComponent[];
  onAddComponent: (product: Product, variation?: Variation) => void;
  onChangeQuantity: (key: string, quantity: number) => void;
  onRemoveComponent: (key: string) => void;
}

/** Seção para montar os componentes e quantidades de um produto composto no cadastro rápido. */
export const QuickRegisterCompositionSection: React.FC<CompositionSectionProps> = ({
  supplierId,
  busy,
  components,
  onAddComponent,
  onChangeQuantity,
  onRemoveComponent,
}) => (
  <section className="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
    <h4 className="text-xs font-black uppercase tracking-wide text-slate-700 dark:text-slate-200">
      Componentes do produto composto <span className="text-rose-600">*</span>
    </h4>
    <p className="text-[11px] text-slate-500">
      Use para kits ou conjuntos de peças cadastradas separadamente. Escolha cada peça e quantidade manualmente, mesmo se a NF-e trouxer o conjunto em uma só linha; no pedido de venda, o ERP inclui automaticamente esses componentes.
    </p>
    <ProductAutocomplete
      disabled={busy}
      supplierId={supplierId}
      variationsOnly
      value=""
      placeholder="Buscar produto ou variação componente..."
      onSelect={onAddComponent}
      onChange={() => {}}
    />
    {components.map((component) => (
      <div
        key={component.key}
        className="grid grid-cols-[1fr_90px_auto] items-center gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60"
      >
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{component.description}</span>
        <label className="text-[10px] font-bold text-slate-500">
          Quantidade
          <input
            type="number"
            min="1"
            value={component.quantity}
            onChange={(event) => onChangeQuantity(component.key, Number(event.target.value))}
            className={`mt-1 ${QUICK_REGISTER_FIELD_CLASS} px-0 py-1`}
          />
        </label>
        <button
          type="button"
          aria-label={`Remover ${component.description}`}
          onClick={() => onRemoveComponent(component.key)}
          className="rounded-lg px-2 py-1 text-rose-600 hover:bg-rose-50"
        >
          Remover
        </button>
      </div>
    ))}
    {components.length < 2 && <p className="text-xs text-slate-500">Selecione pelo menos dois componentes distintos.</p>}
  </section>
);
