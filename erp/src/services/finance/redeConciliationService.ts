import { supabase } from '@/pages/utils/supabaseConfig';
import { toast } from 'react-toastify';

export interface RedeTransactionPayload {
  tid: string;
  order_id?: string | null;
  amount?: number | null;
  payment_method?: string | null;
  returnCode?: string | null;
}

interface RedeTransactionStatusResponse {
  returnCode?: string | null;
}

export const REDE_SYNC_STORAGE_KEY = 'morantehub_rede_sync_state';
export const REDE_SYNC_PENDING_INTERVAL_MS = 5 * 60_000;
export const REDE_SYNC_IDLE_INTERVAL_MS = 30 * 60_000;
export const REDE_SYNC_REQUESTED_EVENT = 'morantehub:rede-sync-requested';

interface RedeSyncState {
  lastCheckAt: number;
  hasPending: boolean;
}

const readRedeSyncState = (): RedeSyncState | null => {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(REDE_SYNC_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RedeSyncState>;
    if (typeof parsed.lastCheckAt !== 'number' || typeof parsed.hasPending !== 'boolean') {
      return null;
    }
    return { lastCheckAt: parsed.lastCheckAt, hasPending: parsed.hasPending };
  } catch {
    return null;
  }
};

const writeRedeSyncState = (state: RedeSyncState): void => {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(REDE_SYNC_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota/access errors
  }
};

export const markRedeTransactionPending = (): void => {
  writeRedeSyncState({ lastCheckAt: 0, hasPending: true });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(REDE_SYNC_REQUESTED_EVENT));
  }
};

export const redeConciliationService = {
  shouldRunSync(now: number = Date.now()): boolean {
    const state = readRedeSyncState();
    if (!state || state.lastCheckAt <= 0) return true;
    const cooldownMs = state.hasPending ? REDE_SYNC_PENDING_INTERVAL_MS : REDE_SYNC_IDLE_INTERVAL_MS;
    return now - state.lastCheckAt >= cooldownMs;
  },

  /**
   * Consulta o status de uma transação específica na Rede
   */
  async checkTransactionStatus(tid: string): Promise<RedeTransactionStatusResponse | null> {
    try {
      const { data, error } = await supabase.functions.invoke('rede-gateway', {
        body: {
          action: 'get-transaction',
          payload: { tid },
        },
      });

      if (error) throw error;
      return (data ?? null) as RedeTransactionStatusResponse | null;
    } catch (err) {
      console.error('Erro ao consultar status na Rede:', err);
      return null;
    }
  },

  /**
   * Processa a conciliação de uma transação aprovada
   */
  async reconcileApprovedTransaction(transaction: RedeTransactionPayload) {
    const { tid, order_id, amount } = transaction;

    console.log(`Conciliando transação ${tid} para o pedido ${order_id}...`);

    try {
      // 1. Atualizar registro na rede_transactions
      await supabase
        .from('rede_transactions')
        .update({ status: 'approved', last_check: new Date().toISOString() })
        .eq('tid', tid);

      if (order_id) {
        // 2. Tentar encontrar e baixar conta a receber vinculada
        const { data: receivables } = await supabase
          .from('accounts_receivable')
          .select('id')
          .eq('order_id', order_id)
          .eq('status', 'pending');

        if (receivables && receivables.length > 0) {
          for (const rec of receivables) {
            await supabase
              .from('accounts_receivable')
              .update({
                status: 'paid',
                paid_at: new Date().toISOString(),
                paid_amount: amount,
              })
              .eq('id', rec.id);
          }
        }

        // 3. Atualizar status do pedido se necessário
        // (Opcional: implementar lógica de "Pago Parcial" vs "Pago Total")

        toast.success(`Pagamento Pix aprovado! Pedido: ${order_id}`);
      }
    } catch (err) {
      console.error('Erro na conciliação:', err);
    }
  },

  /**
   * Busca todas as transações pendentes e atualiza o status
   */
  async syncPendingTransactions() {
    const { data: pending, error } = await supabase
      .from('rede_transactions')
      .select('tid, order_id, amount, payment_method')
      .eq('status', 'pending')
      .eq('payment_method', 'pix');

    if (error) return;

    const rows = pending ?? [];
    if (rows.length === 0) {
      writeRedeSyncState({ lastCheckAt: Date.now(), hasPending: false });
      return;
    }

    let stillHasPending = false;
    for (const tx of rows) {
      const status = await this.checkTransactionStatus(tx.tid);
      if (status && (status.returnCode === '00' || status.returnCode === '0')) {
        await this.reconcileApprovedTransaction({ ...tx, ...status });
      } else {
        stillHasPending = true;
        // Atualiza apenas a data da última checagem
        await supabase
          .from('rede_transactions')
          .update({ last_check: new Date().toISOString() })
          .eq('tid', tx.tid);
      }
    }
    writeRedeSyncState({ lastCheckAt: Date.now(), hasPending: stillHasPending });
  },
};
