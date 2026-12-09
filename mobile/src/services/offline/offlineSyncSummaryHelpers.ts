import { supabase } from '../supabaseClient';
import { withTimeout } from '../../../../shared-utils/withTimeout';
import { listInventorySubmissions } from '../sqlite/inventoryOutbox';
import { syncPendingInventorySubmissions } from '../../features/stock/inventory/services/inventoryOutboxSync';
import {
  getPendingLocalCalendarEvents,
  syncPendingLocalCalendarEvents,
} from '../scheduleEventsService';
import {
  getPendingGoodsReceiptChecks,
  syncPendingGoodsReceipts,
} from '../stock/stockReceiptsService';

interface AuthSessionClient {
  auth?: {
    getSession?: () => Promise<{ data?: { session?: { user?: { id?: string } } | null } }>;
  };
}

export async function resolveOfflineSessionUserId(
  currentUserId: string | null,
): Promise<string | null> {
  if (currentUserId) return currentUserId;
  try {
    const auth = (supabase as unknown as AuthSessionClient | null)?.auth;
    if (typeof auth?.getSession === 'function') {
      const session = await withTimeout<{ data?: { session?: { user?: { id?: string } } | null } } | null>(
        auth.getSession(),
        5_000,
        null,
        'offline:conferir-sessao',
      );
      const sessionUserId = session?.data?.session?.user?.id || null;
      if (sessionUserId) return String(sessionUserId);
    }
  } catch (error) {
    console.warn('[OfflineSync] Falha ao consultar sessão ativa:', error);
  }
  return null;
}

export async function collectOfflineExtraPendingCount(activeUserId: string | null): Promise<number> {
  try {
    const [invOutbox, calPending, recPending] = await Promise.all([
      activeUserId
        ? listInventorySubmissions(activeUserId).catch((error) => {
            console.warn('[OfflineSync] Falha ao listar fila local de inventário:', error);
            return [];
          })
        : Promise.resolve([]),
      getPendingLocalCalendarEvents().catch((error) => {
        console.warn('[OfflineSync] Falha ao listar agendamentos locais pendentes:', error);
        return [];
      }),
      getPendingGoodsReceiptChecks().catch((error) => {
        console.warn('[OfflineSync] Falha ao listar conferências locais pendentes:', error);
        return [];
      }),
    ]);

    const userCal = calPending.filter(
      (entry) => !entry.created_by || !activeUserId || entry.created_by === activeUserId,
    );
    const userRec = recPending.filter(
      (record) => !record.userId || !activeUserId || record.userId === activeUserId,
    );
    return invOutbox.length + userCal.length + userRec.length;
  } catch (error) {
    console.warn('[OfflineSync] Falha ao consolidar contagens locais pendentes:', error);
    return 0;
  }
}

export async function syncSupplementaryOfflineModules(activeUserId: string | null): Promise<void> {
  await Promise.all([
    syncPendingInventorySubmissions(activeUserId).catch((error) => {
      console.warn('[OfflineSync] Falha ao sincronizar inventário pendente:', error);
      return 0;
    }),
    syncPendingLocalCalendarEvents(activeUserId).catch((error) => {
      console.warn('[OfflineSync] Falha ao sincronizar eventos locais:', error);
      return 0;
    }),
    syncPendingGoodsReceipts(activeUserId).catch((error) => {
      console.warn('[OfflineSync] Falha ao sincronizar recebimentos locais:', error);
      return 0;
    }),
  ]);
}
