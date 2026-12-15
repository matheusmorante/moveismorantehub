import type React from 'react';
import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import {
  deleteInventoryMove,
  reverseInventoryMove,
  unreverseInventoryMove,
} from '@/pages/utils/inventoryService';
import { supabase } from '@/pages/utils/supabaseConfig';
import { requestConfirmation } from '@/components/shared/confirmationService';
import type { InventoryAuditSession } from '../../types/inventoryAudit.types';
import {
  deleteWebInventoryDraft,
  listWebInventoryDrafts,
  type WebInventoryDraft,
} from '../../services/inventoryLocalDrafts';

const isInventoryMoveReversed = (move: { observation?: string | null; reason?: string | null }) => {
  let observationStatus = '';
  try {
    observationStatus = JSON.parse(move.observation || '{}').status || '';
  } catch {
    /* observation legacy */
  }
  return (
    ['reversed', 'cancelled'].includes(observationStatus) ||
    String(move.reason || '').startsWith('Estorno')
  );
};

interface UseInventoryAuditActionsParams {
  suppressInventoryRefreshRef: React.MutableRefObject<boolean>;
  suppressLocalDraftRefreshRef: React.MutableRefObject<boolean>;
  setLocalDrafts: React.Dispatch<React.SetStateAction<WebInventoryDraft[]>>;
  onRefresh: () => void;
}

export const useInventoryAuditActions = ({
  suppressInventoryRefreshRef,
  suppressLocalDraftRefreshRef,
  setLocalDrafts,
  onRefresh,
}: UseInventoryAuditActionsParams) => {
  const [activeSession, setActiveSession] = useState<InventoryAuditSession | null>(null);
  const [menuPos, setMenuPos] = useState<{ top?: number; bottom?: number; right: number } | null>(
    null
  );
  const [confirmAction, setConfirmAction] = useState<{
    session: InventoryAuditSession;
    type: 'reverse' | 'apply';
  } | null>(null);

  useEffect(() => {
    if (!activeSession) return;
    const handleClose = () => {
      setActiveSession(null);
      setMenuPos(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleClose, true);
    window.addEventListener('resize', handleClose);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleClose, true);
      window.removeEventListener('resize', handleClose);
    };
  }, [activeSession]);

  const handleOpenMenu = (
    e: React.MouseEvent<HTMLButtonElement>,
    session: InventoryAuditSession
  ) => {
    e.stopPropagation();
    if (activeSession?.id === session.id) {
      setActiveSession(null);
      setMenuPos(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    if (spaceBelow < 180) {
      setMenuPos({
        bottom: window.innerHeight - rect.top + 4,
        right: window.innerWidth - rect.right,
      });
    } else {
      setMenuPos({ top: rect.bottom + 4, right: window.innerWidth - rect.right });
    }
    setActiveSession(session);
  };

  const deleteDraft = async (session: InventoryAuditSession) => {
    if (
      !(await requestConfirmation({
        title: 'Excluir contagem em andamento?',
        message: `Deseja excluir a contagem #${session.inventoryCode}?`,
        confirmLabel: 'Excluir contagem',
        type: 'danger',
      }))
    ) {
      return;
    }
    let remoteMarkerDeleted = false;
    let localDraftDeleted = false;
    suppressInventoryRefreshRef.current = true;
    suppressLocalDraftRefreshRef.current = true;
    try {
      if (session.markerMoveId) {
        await deleteInventoryMove(session.markerMoveId, false, true);
        remoteMarkerDeleted = true;
      }
      await deleteWebInventoryDraft(session.id);
      localDraftDeleted = true;
      setLocalDrafts(await listWebInventoryDrafts());
      toast.success('Contagem em andamento excluída.');
    } catch (error: unknown) {
      console.error('Erro ao excluir contagem:', error);
      toast.error('Não foi possível excluir a contagem.');
    } finally {
      suppressInventoryRefreshRef.current = false;
      suppressLocalDraftRefreshRef.current = false;
      if (remoteMarkerDeleted || localDraftDeleted) {
        onRefresh();
      }
      setActiveSession(null);
      setMenuPos(null);
    }
  };

  const handleToggleAdjustments = async () => {
    if (!confirmAction) return;
    const { session, type } = confirmAction;
    let shouldRefreshSessions = false;
    suppressInventoryRefreshRef.current = true;

    try {
      const { data: auditMoves, error: fetchError } = await supabase
        .from('inventory_moves')
        .select('id, observation, reason')
        .or(`order_id.eq.${session.id},related_entity_id.eq.${session.id}`)
        .like('label', 'Ajuste lançado pelo inventário #%');
      if (fetchError) throw fetchError;
      if (!auditMoves?.length) {
        throw new Error(
          `Nenhuma movimentação de ajuste foi encontrada para o inventário #${session.inventoryCode}.`
        );
      }
      shouldRefreshSessions = true;

      for (const move of auditMoves) {
        const isReversed = isInventoryMoveReversed(move);
        if (type === 'reverse' && !isReversed) {
          await reverseInventoryMove(move.id!, 'Estorno de inventário');
        } else if (type === 'apply' && isReversed) {
          await unreverseInventoryMove(move.id!);
        }
      }

      const { data: verifiedMoves, error: verifyError } = await supabase
        .from('inventory_moves')
        .select('observation, reason')
        .or(`order_id.eq.${session.id},related_entity_id.eq.${session.id}`)
        .like('label', 'Ajuste lançado pelo inventário #%');
      if (verifyError) throw verifyError;
      const allInExpectedState = (verifiedMoves || []).every((move) => {
        const isReversed = isInventoryMoveReversed(move);
        return type === 'reverse' ? isReversed : !isReversed;
      });
      if (!verifiedMoves?.length || !allInExpectedState) {
        throw new Error('O status das movimentações não foi confirmado após a operação.');
      }
      toast.success(
        type === 'reverse' ? 'Inventário estornado com sucesso!' : 'Ajustes aplicados com sucesso!'
      );
    } catch (error) {
      console.error('Erro ao processar movimentações:', error);
      toast.error('Ocorreu um erro ao processar sua solicitação.');
    } finally {
      suppressInventoryRefreshRef.current = false;
      if (shouldRefreshSessions) {
        onRefresh();
      }
      setConfirmAction(null);
    }
  };

  return {
    activeSession,
    menuPos,
    confirmAction,
    setConfirmAction,
    handleOpenMenu,
    closeMenu: () => {
      setActiveSession(null);
      setMenuPos(null);
    },
    deleteDraft,
    handleToggleAdjustments,
  };
};
