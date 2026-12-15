import { supabase } from '@/pages/utils/supabaseConfig';
import { withTimeout } from '../../../../../../../shared-utils/core/withTimeout';
import {
  variationMergeAckSchema,
  variationMergeCommandSchema,
  variationMergeIdentitySchema,
  VariationMergeUnconfirmedError,
} from '../../../../../../../shared-utils/variationMergeFormSchemas';
import { triggerProductMetaCatalogSync } from '../../catalog/productMetaCatalogSync';
import { LOCAL_STORAGE_KEY, notifySubscribers } from '../../drafts/productLocalCache';

/** Mescla uma variação não-canônica dentro da variação canônica de destino com confirmação RPC. */
export const mergeVariationIntoCanonical = async (
  nonCanonicalVariationId: string,
  canonicalVariationId: string,
  context: { sourceParentId?: string; supplierId?: string } = {},
  stillCurrent: () => boolean = () => true
): Promise<{ transferredSupplierIds: string[]; canonicalSupplierIds: string[] }> => {
  const command = variationMergeCommandSchema.parse({
    ...context,
    sourceId: nonCanonicalVariationId,
    targetId: canonicalVariationId,
  });
  const check = () => {
    if (!stillCurrent()) throw new Error('O contexto da mesclagem mudou.');
  };

  const readIdentities = async () => {
    check();
    const response = await withTimeout(
      supabase
        .from('product_variations')
        .select('id, product_id, merged_to_variation_id, active, status')
        .in('id', [command.sourceId, command.targetId]),
      10000,
      null,
      'mesclar-variacao:identidades'
    );
    check();
    if (!response || response.error || !Array.isArray(response.data) || response.data.length !== 2) {
      throw new Error('Não foi possível confirmar as variações. Confira a configuração e recarregue a lista.');
    }
    const rows = response.data.map((row) => variationMergeIdentitySchema.safeParse(row));
    if (rows.some((row) => !row.success)) {
      throw new Error('Não foi possível confirmar os dados das variações. Recarregue a lista.');
    }
    const parsed = rows.flatMap((row) => (row.success ? [row.data] : []));
    const source = parsed.find((row) => row.id === command.sourceId);
    const target = parsed.find((row) => row.id === command.targetId);
    if (!source || !target || !source.product_id || !target.product_id) {
      throw new Error('Não foi possível confirmar a identidade das variações.');
    }
    return { source, target };
  };

  const before = await readIdentities();
  if (before.source.merged_to_variation_id) {
    throw new Error('A origem já foi mesclada. Consulte a variação canônica antes de continuar.');
  }
  if (before.target.merged_to_variation_id) {
    throw new Error('O destino já aponta para outra variação. Atualize a busca.');
  }
  if (command.sourceParentId && before.source.product_id !== command.sourceParentId) {
    throw new Error('A variação mudou de produto pai. Recarregue a lista.');
  }
  if (command.supplierId) {
    check();
    const parent = await withTimeout(
      supabase
        .from('products')
        .select('id, supplier_id, main_supplier_id')
        .eq('id', before.target.product_id)
        .single(),
      10000,
      null,
      'mesclar-variacao:fornecedor'
    );
    check();
    if (
      !parent ||
      parent.error ||
      parent.data?.id !== before.target.product_id ||
      (parent.data.supplier_id !== command.supplierId &&
        parent.data.main_supplier_id !== command.supplierId)
    ) {
      throw new Error('O fornecedor do destino mudou. Atualize a busca.');
    }
  }

  let dispatched = false;
  let linked = false;
  let phase = 'a ocultação da origem';
  try {
    check();
    dispatched = true;
    const response = await withTimeout(
      supabase.rpc('merge_product_variation_into_canonical', {
        p_non_canonical_variation_id: command.sourceId,
        p_canonical_variation_id: command.targetId,
      }),
      20000,
      null,
      'mesclar-variacao:rpc'
    );
    if (!response) throw new VariationMergeUnconfirmedError();
    if (response.error) {
      const { error, status } = response;
      if (status === 0 || status >= 500 || !error.code || error.code === '40003' || error.code.startsWith('08')) {
        throw new VariationMergeUnconfirmedError();
      }
      dispatched = false;
      throw new Error('Não foi possível mesclar as variações. Confira os dados e as permissões.');
    }
    const ack = variationMergeAckSchema.parse(response.data);
    const after = await readIdentities();
    if (after.source.merged_to_variation_id !== command.targetId || after.target.merged_to_variation_id) {
      throw new VariationMergeUnconfirmedError();
    }
    linked = true;
    check();

    if (after.source.active !== false || after.source.status !== 'hidden') {
      const hidden = await withTimeout(
        supabase
          .from('product_variations')
          .update({ active: false, status: 'hidden' })
          .eq('id', command.sourceId)
          .eq('merged_to_variation_id', command.targetId)
          .select('id, merged_to_variation_id, active, status')
          .single(),
        10000,
        null,
        'mesclar-variacao:ocultar'
      );
      const row = hidden?.data;
      if (
        !hidden ||
        hidden.error ||
        row?.id !== command.sourceId ||
        row.merged_to_variation_id !== command.targetId ||
        row.active !== false ||
        row.status !== 'hidden'
      ) {
        throw new VariationMergeUnconfirmedError();
      }
    }

    if (after.source.product_id) void triggerProductMetaCatalogSync(after.source.product_id);
    check();
    phase = 'a atualização da tela';
    localStorage.removeItem(LOCAL_STORAGE_KEY);
    notifySubscribers();
    return ack;
  } catch (error) {
    if (dispatched) {
      throw linked
        ? new VariationMergeUnconfirmedError(
            `Variações mescladas, mas ${phase} não foi confirmada. Confira o cadastro antes de repetir.`
          )
        : new VariationMergeUnconfirmedError();
    }
    throw error;
  }
};
