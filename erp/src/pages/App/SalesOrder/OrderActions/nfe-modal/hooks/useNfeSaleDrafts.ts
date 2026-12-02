import { useEffect, useMemo, useState } from 'react';
import type Order from '@/pages/types/order.type';
import { withTimeout } from '../../../../../../../../shared-utils/core/withTimeout';
import { loadNfeSaleDrafts, type NfeSaleDraftRow } from '../services/nfeDraftService';

export function useNfeSaleDrafts(sourceOrder: Order | null, canOperate: boolean, operatorId?: string) {
  const orderId = sourceOrder?.id;
  const scope = canOperate && orderId ? JSON.stringify([orderId, operatorId]) : null;
  const [load, setLoad] = useState<{
    scope: string;
    rows: NfeSaleDraftRow[] | null;
  } | null>(null);

  useEffect(() => {
    if (!scope || !orderId) {
      setLoad(null);
      return;
    }
    let active = true;
    void withTimeout(loadNfeSaleDrafts(orderId).catch(() => null), 15_000, null, 'nfe:carregar-rascunhos')
      .then((rows) => {
        if (active) setLoad({ scope, rows });
      });
    return () => { active = false; };
  }, [scope, orderId]);

  const current = scope && load?.scope === scope ? load : null;
  const rows = current?.rows;
  const legacyDrafts = sourceOrder?.nfeDraft;
  const fiscalDrafts = useMemo(() => {
    if (!rows?.length) return legacyDrafts;
    const drafts = { ...legacyDrafts };
    for (const row of rows) {
      const key = row.environment === 1 ? '1' : '2';
      if (row.draft === null) delete drafts[key];
      else drafts[key] = row.draft;
    }
    return drafts;
  }, [legacyDrafts, rows]);
  const order = useMemo(() => {
    return sourceOrder && fiscalDrafts !== legacyDrafts
      ? { ...sourceOrder, nfeDraft: fiscalDrafts }
      : sourceOrder;
  }, [sourceOrder, fiscalDrafts, legacyDrafts]);

  return {
    order,
    rows,
    isLoading: Boolean(scope && !current),
    error: current?.rows === null ? 'Não foi possível carregar o rascunho fiscal. Reabra a emissão para tentar novamente.' : null,
  };
}
