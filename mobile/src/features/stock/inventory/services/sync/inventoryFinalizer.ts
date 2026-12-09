import { Alert, Platform } from 'react-native';
import { supabase } from '../../../../../services/supabaseClient';
import {
  deleteLocalInventoryDraft,
  markLocalDraftPendingSync,
} from '../../../../../services/sqlite/inventoryDrafts';
import {
  deleteInventorySubmission,
  freezeInventorySubmission,
  getInventorySubmission,
  recordInventorySubmissionFailure,
} from '../../../../../services/sqlite/inventoryOutbox';
import { connectivityService } from '../../../../../services/offline/connectivityService';
import { withTimeout } from '../../../../../../../shared-utils/core/withTimeout';
import { sumInventoryCountedQuantities } from '../../../../../../../shared-utils/inventorySupplierStages';
import {
  buildInventorySubmissionClaimRpcParams,
  buildInventorySubmissionRpcParams,
  getInventoryFinalizationRpcName,
  isInventorySubmissionClaimAcknowledged,
} from '../../../../../../../shared-utils/inventorySubmissionProtocol';
import { syncPendingInventorySubmissions } from '../inventoryOutboxSync';
import {
  buildInventorySubmissionDraft,
  INVENTORY_FINALIZATION_RPC_TIMEOUT_ERROR,
  INVENTORY_FINALIZATION_RPC_TIMEOUT_MS,
  validateInventoryBeforeFinalization,
  type InventoryFinalizerScopeConfig,
} from '../inventoryFinalizerValidation';
import type {
  AuditItem,
  AuditDraftState,
  FinalizeAdjustmentItem,
} from '../../types/inventoryWorkflow.types';

export { syncPendingInventorySubmissions };

interface FinalizeParams {
  items: AuditItem[];
  itemsWithAdjustment: FinalizeAdjustmentItem[];
  scopeConfig: InventoryFinalizerScopeConfig;
  draftRef: React.MutableRefObject<AuditDraftState>;
  userProfile: { id: string; full_name?: string; fullName?: string } | null;
  onClose: () => void;
}

export const executeInventoryFinalization = async ({
  items,
  itemsWithAdjustment,
  scopeConfig,
  draftRef,
  userProfile,
  onClose,
}: FinalizeParams): Promise<boolean> => {
  if (!userProfile?.id) {
    Alert.alert('Sessão indisponível', 'Entre novamente para concluir este inventário.');
    return false;
  }
  const auditId = draftRef.current.id;
  const code = draftRef.current.code;

  if (!auditId || !code) {
    Alert.alert('Erro', 'Identificador de inventário inválido.');
    return false;
  }

  let existingSubmission;
  try {
    existingSubmission = await getInventorySubmission(auditId, userProfile.id);
  } catch {
    Alert.alert(
      'Falha ao recuperar',
      'A submissão salva está inválida. Preserve este inventário e tente novamente.'
    );
    return false;
  }

  const useV2 = process.env.EXPO_PUBLIC_INVENTORY_RPC_V2 === 'true';
  if (!existingSubmission) {
    const validation = await validateInventoryBeforeFinalization({
      items,
      itemsWithAdjustment,
      useV2,
    });
    if (!validation.valid) {
      Alert.alert(validation.alertTitle || 'Atenção', validation.alertMessage || '');
      return false;
    }
  }

  let submission;
  try {
    submission =
      existingSubmission ||
      (await freezeInventorySubmission(
        buildInventorySubmissionDraft({
          auditId,
          code,
          items,
          itemsWithAdjustment,
          scopeConfig,
          userProfile,
          useV2,
        })
      ));
  } catch (error) {
    console.error('[Inventory] Falha ao salvar submissão local:', error);
    Alert.alert(
      'Falha ao salvar',
      'Não foi possível congelar a submissão no aparelho. Tente novamente.'
    );
    return false;
  }

  const isOnline =
    connectivityService.connected &&
    (typeof navigator === 'undefined' || navigator.onLine !== false);
  if (!isOnline) {
    await markLocalDraftPendingSync(auditId, userProfile.id).catch(() => {});
    Alert.alert(
      'Conclusão salva no aparelho',
      'A submissão ficou congelada para envio. Conecte-se à internet e retome este inventário para sincronizar o estoque.',
      [{ text: 'OK', onPress: onClose }]
    );
    if (Platform.OS === 'web') {
      onClose();
    }
    return false;
  }

  try {
    const response = await withTimeout(
      (async () => {
        const claim = await supabase.rpc(
          'claim_inventory_audit_submission',
          buildInventorySubmissionClaimRpcParams(submission)
        );
        if (claim.error) throw claim.error;
        if (!isInventorySubmissionClaimAcknowledged(claim.data, submission.auditId)) {
          throw new Error('O servidor não confirmou a reserva desta submissão de inventário.');
        }
        if (claim.data.status === 'already_processed') {
          return { data: claim.data, error: null };
        }
        return supabase.rpc(
          getInventoryFinalizationRpcName(submission.contractVersion),
          buildInventorySubmissionRpcParams(submission)
        );
      })(),
      INVENTORY_FINALIZATION_RPC_TIMEOUT_MS,
      null,
      'inventario:finalizacao-rpc'
    );
    if (!response) throw new Error(INVENTORY_FINALIZATION_RPC_TIMEOUT_ERROR);
    const { data, error } = response;
    if (error) throw error;
    if (data?.auditId !== auditId || !['processed', 'already_processed'].includes(data?.status)) {
      throw new Error('O servidor não confirmou a conclusão do inventário.');
    }

    try {
      await deleteLocalInventoryDraft(auditId, userProfile.id);
      await deleteInventorySubmission(auditId, userProfile.id);
    } catch (e) {
      console.warn('[SQLite] Erro ao remover rascunho local após finalização:', e);
    }

    const alreadyProcessed = data?.status === 'already_processed';
    if (Platform.OS === 'web') {
      Alert.alert(
        'Sucesso',
        alreadyProcessed
          ? `Inventário #${code} já estava concluído. O envio local foi confirmado.`
          : `Inventário #${code} finalizado!`
      );
      onClose();
    } else {
      const countedQuantityTotal = sumInventoryCountedQuantities(items);
      Alert.alert(
        'Sucesso',
        alreadyProcessed
          ? `Inventário #${code} já estava concluído. O envio local foi confirmado.`
          : `Inventário #${code} finalizado! Total de quantidades contadas: ${countedQuantityTotal.toLocaleString('pt-BR')}. ${data?.moves?.length ?? submission.items.length} ajuste(s) lançados no estoque. ✨`,
        [{ text: 'OK', onPress: onClose }]
      );
    }
    return true;
  } catch (error: any) {
    console.error('[Finalize] Erro ao finalizar inventário no Supabase:', error);
    await recordInventorySubmissionFailure(auditId, error, userProfile.id).catch((e) =>
      console.warn('[SQLite] Falha ao registrar tentativa:', e)
    );
    const timedOut = error?.message === INVENTORY_FINALIZATION_RPC_TIMEOUT_ERROR;
    const isNetworkError =
      timedOut ||
      error?.message?.toLowerCase().includes('network') ||
      error?.message?.toLowerCase().includes('fetch') ||
      error?.message?.toLowerCase().includes('failed to fetch') ||
      !connectivityService.connected;

    if (isNetworkError) {
      await markLocalDraftPendingSync(auditId, userProfile.id).catch(() => {});
      Alert.alert(
        timedOut ? 'Confirmação pendente' : 'Falha de conexão',
        timedOut
          ? 'O servidor não confirmou a conclusão dentro do prazo. A submissão permanece congelada neste aparelho; retome o mesmo inventário para sincronizar com o mesmo identificador.'
          : 'Não foi possível conectar ao servidor. Todas as suas contagens permanecem salvas neste aparelho. Tente novamente assim que sua conexão for restabelecida.'
      );
    } else {
      Alert.alert(
        'Erro na finalização',
        error?.message ||
          'Não foi possível processar o inventário. Suas contagens locais continuam seguras. Tente novamente.'
      );
    }
    return false;
  }
};
