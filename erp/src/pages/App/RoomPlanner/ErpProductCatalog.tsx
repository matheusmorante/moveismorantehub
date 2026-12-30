import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Search } from 'lucide-react';
import { z } from 'zod';
import { fetchErpFurnitureProducts, type ErpFurnitureProduct } from './erpProducts';
import { FurnitureSymbol } from './FurnitureSymbol';
import { meters, type ItemPreset } from './plan';

const searchSchema = z.object({
  query: z.string().trim().max(80, 'Use até 80 caracteres na busca.'),
});

export default function ErpProductCatalog({
  activeProductId,
  onSelect,
}: {
  activeProductId?: string;
  onSelect: (preset: ItemPreset) => void;
}) {
  const [items, setItems] = useState<ErpFurnitureProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [appliedQuery, setAppliedQuery] = useState('');

  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(searchSchema),
    defaultValues: { query: '' },
  });

  const load = useCallback(async (search: string, nextPage: number, append: boolean) => {
    setLoading(true);
    setError('');
    try {
      const result = await fetchErpFurnitureProducts({ search, page: nextPage, pageSize: 20 });
      setItems(prev => (append ? [...prev, ...result.items] : result.items));
      setHasMore(result.hasMore);
      setPage(nextPage);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao buscar móveis do ERP.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load('', 1, false);
  }, [load]);

  const onSubmit = handleSubmit(({ query }) => {
    setAppliedQuery(query);
    void load(query, 1, false);
  });

  return (
    <div className="rp-erp">
      <form className="rp-erp-search" onSubmit={onSubmit} noValidate>
        <input
          type="search"
          placeholder="Buscar móvel ou SKU…"
          aria-label="Buscar móvel cadastrado no ERP"
          maxLength={80}
          {...register('query')}
        />
        <button type="submit" aria-label="Buscar"><Search /></button>
      </form>
      {errors.query && <p className="rp-erp-status" role="alert">{errors.query.message}</p>}
      {error && <p className="rp-erp-status" role="alert">{error}</p>}
      {loading && !items.length && (
        <p className="rp-erp-status" role="status"><Loader2 className="rp-spin" /> Carregando móveis do ERP…</p>
      )}
      {!loading && !error && !items.length && (
        <p className="rp-erp-status">Nenhum móvel encontrado.</p>
      )}
      <div className="rp-erp-list">
        {items.map(item => {
          const ratio = Math.min(34 / item.w, 26 / item.d);
          return (
            <button
              key={item.id}
              type="button"
              className="rp-erp-item"
              aria-pressed={activeProductId === item.id}
              title={`${item.name} — ${meters(item.w)} × ${meters(item.d)} m`}
              onClick={() => onSelect({
                kind: item.kind,
                w: item.w,
                d: item.d,
                h: item.h,
                label: item.name,
                productId: item.id,
                ...(item.modelId ? { modelId: item.modelId } : {}),
              })}
            >
              <span className="rp-erp-icon">
                <span style={{ width: Math.max(12, item.w * ratio), height: Math.max(12, item.d * ratio) }}>
                  <FurnitureSymbol kind={item.kind} modelId={item.modelId} />
                </span>
              </span>
              <span className="rp-erp-meta">
                <strong>{item.name}</strong>
                <small>
                  {meters(item.w)} × {meters(item.d)} m{item.hasRealMeasures ? '' : ' (padrão)'}
                  {item.code ? ` · ${item.code}` : ''}
                  {item.modelId?.startsWith('florenca:') ? ' · 3D Florença' : ''}
                </small>
              </span>
            </button>
          );
        })}
      </div>
      {hasMore && (
        <button
          type="button"
          className="rp-erp-more"
          disabled={loading}
          onClick={() => void load(appliedQuery, page + 1, true)}
        >
          {loading ? <><Loader2 className="rp-spin" /> Carregando…</> : 'Carregar mais móveis'}
        </button>
      )}
    </div>
  );
}
