import { useEffect, useMemo, useRef, useState } from 'react';
import { subscribeToInventoryMoveMutationCompletions } from '@/pages/utils/inventoryService';
import {
  listWebInventoryDrafts,
  subscribeWebInventoryDrafts,
  type WebInventoryDraft,
} from '../services/inventoryLocalDrafts';
import {
  fetchInventoryAuditSessionPage,
  mapWebInventoryDraftToSession,
  type InventoryAuditSessionPageEntry,
} from '../services/inventoryAuditSessionQuery';
import { repairDuplicateLocalInventoryDraftCodes } from './audit-sessions/repairLocalInventoryDraftCodes';
import { useInventoryAuditActions } from './audit-sessions/useInventoryAuditActions';

export const useInventoryAuditSessions = () => {
  const [sessionEntries, setSessionEntries] = useState<readonly InventoryAuditSessionPageEntry[]>(
    []
  );
  const [totalItems, setTotalItems] = useState(0);
  const [reservedInventoryCodes, setReservedInventoryCodes] = useState<string[]>([]);
  const [localDrafts, setLocalDrafts] = useState<WebInventoryDraft[]>([]);
  const [localDraftsLoaded, setLocalDraftsLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [periodDays, setPeriodDaysState] = useState(30);
  const [periodAnchorMs, setPeriodAnchorMs] = useState(() => Date.now());
  const [page, setPage] = useState(1);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const repairingDraftCodes = useRef(false);
  const suppressInventoryRefresh = useRef(false);
  const suppressLocalDraftRefresh = useRef(false);

  const triggerRefresh = () => setRefreshVersion((current) => current + 1);

  const actions = useInventoryAuditActions({
    suppressInventoryRefreshRef: suppressInventoryRefresh,
    suppressLocalDraftRefreshRef: suppressLocalDraftRefresh,
    setLocalDrafts,
    onRefresh: triggerRefresh,
  });

  const periodStart = useMemo(
    () =>
      periodDays === 0
        ? null
        : new Date(periodAnchorMs - periodDays * 24 * 60 * 60 * 1000).toISOString(),
    [periodAnchorMs, periodDays]
  );
  const periodStartMs = periodStart ? Date.parse(periodStart) : null;
  const eligibleLocalDrafts = useMemo(
    () =>
      periodStartMs === null
        ? localDrafts
        : localDrafts.filter((draft) => Date.parse(draft.date) >= periodStartMs),
    [localDrafts, periodStartMs]
  );
  const eligibleLocalDraftsRef = useRef(eligibleLocalDrafts);
  eligibleLocalDraftsRef.current = eligibleLocalDrafts;
  const localDraftsRef = useRef(localDrafts);
  localDraftsRef.current = localDrafts;
  const localDraftsQueryKey = useMemo(
    () => JSON.stringify(localDrafts.map(({ id, date }) => [id, date])),
    [localDrafts]
  );

  useEffect(
    () =>
      subscribeToInventoryMoveMutationCompletions(() => {
        if (!suppressInventoryRefresh.current) {
          setRefreshVersion((current) => current + 1);
        }
      }),
    []
  );

  useEffect(() => {
    if (!localDraftsLoaded || !localDrafts.length || repairingDraftCodes.current) return;
    let cancelled = false;
    repairingDraftCodes.current = true;

    void repairDuplicateLocalInventoryDraftCodes(localDrafts, reservedInventoryCodes)
      .then(async (repaired) => {
        if (repaired && !cancelled) setLocalDrafts(await listWebInventoryDrafts());
      })
      .catch((error) => {
        console.warn('Não foi possível corrigir códigos repetidos de inventário:', error);
      })
      .finally(() => {
        repairingDraftCodes.current = false;
      });

    return () => {
      cancelled = true;
    };
  }, [localDrafts, localDraftsLoaded, reservedInventoryCodes]);

  useEffect(() => {
    let cancelled = false;
    let refreshTimer: number | undefined;

    const loadDrafts = async () => {
      try {
        const drafts = await listWebInventoryDrafts();
        if (cancelled) return;
        setLocalDrafts(drafts);
      } catch (error) {
        if (!cancelled) {
          console.error('Falha ao listar inventários locais:', error);
          setLocalDrafts([]);
        }
      } finally {
        if (!cancelled) setLocalDraftsLoaded(true);
      }
    };

    const refresh = () => {
      if (suppressLocalDraftRefresh.current) return;
      if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        refreshTimer = undefined;
        void loadDrafts();
      }, 100);
    };

    void loadDrafts();
    const unsubscribe = subscribeWebInventoryDrafts(refresh);
    return () => {
      cancelled = true;
      if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!localDraftsLoaded) return;
    let cancelled = false;
    let timedOut = false;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15_000);

    setLoading(true);
    void fetchInventoryAuditSessionPage({
      page,
      periodStart,
      localDrafts: localDraftsRef.current,
      signal: controller.signal,
    })
      .then((result) => {
        if (cancelled) return;
        setSessionEntries(result.entries);
        setTotalItems(result.totalItems);
        setReservedInventoryCodes((current) => {
          const next = [...result.reservedCodes];
          return current.length === next.length &&
            current.every((code, index) => code === next[index])
            ? current
            : next;
        });
        setLoading(false);
      })
      .catch((error) => {
        if (cancelled) return;
        if (timedOut) {
          console.warn('A consulta das sessões de inventário excedeu 15 segundos.');
        } else {
          console.error('Erro ao buscar sessões de inventário:', error);
        }
        const localSessions = eligibleLocalDraftsRef.current
          .map(mapWebInventoryDraftToSession)
          .sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime());
        const start = (page - 1) * 15;
        setSessionEntries(
          localSessions.slice(start, start + 15).map((session) => ({ kind: 'local', id: session.id }))
        );
        setTotalItems(localSessions.length);
        setReservedInventoryCodes([]);
        setLoading(false);
      })
      .finally(() => window.clearTimeout(timeoutId));

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [localDraftsLoaded, localDraftsQueryKey, page, periodStart, refreshVersion]);

  const localDraftsById = useMemo(
    () => new Map(eligibleLocalDrafts.map((draft) => [draft.id, draft])),
    [eligibleLocalDrafts]
  );
  const sessions = useMemo(
    () =>
      sessionEntries.flatMap((entry) => {
        if (entry.kind === 'remote') return [entry.session];
        const draft = localDraftsById.get(entry.id);
        return draft ? [mapWebInventoryDraftToSession(draft)] : [];
      }),
    [localDraftsById, sessionEntries]
  );
  const pageCount = Math.max(1, Math.ceil(totalItems / 15));

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const setPeriodDays = (days: number) => {
    setPage(1);
    setPeriodAnchorMs(Date.now());
    setPeriodDaysState(days);
  };

  return {
    sessions,
    periodDays,
    setPeriodDays,
    page,
    setPage,
    pageCount,
    totalItems,
    itemsPerPage: 15,
    loading,
    ...actions,
  };
};
