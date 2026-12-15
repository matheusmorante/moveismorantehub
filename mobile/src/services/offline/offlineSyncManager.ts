import { SyncQueueRepository } from '../../repositories/SyncQueueRepository';
import { OrderRepository } from '../../repositories/OrderRepository';
import { generateUUID } from '../../utils/uuid';
import { connectivityService } from './connectivityService';
import { eventPatch } from './offlineEventPatch';
import { prepareDeliveryProofs } from './deliveryProofQueuePreparation';
import type { RpcResult } from './offlineOrderDirectFallback';
import {
  applyDeliveryOperationEvent,
  type DeliveryOperationEvent,
} from '../../features/orders/services/deliveryOperationState';
import {
  OfflineSyncSummary,
  SyncEvent,
  SyncEventType,
  SyncQueueItem,
} from './offlineTypes';
import {
  collectOfflineExtraPendingCount,
  resolveOfflineSessionUserId,
  syncSupplementaryOfflineModules,
} from './offlineSyncSummaryHelpers';
import {
  getOperationPatchId,
  hydrateOperationFallbackServerState,
  isConflictReason,
  resolveServerVersion,
  sendOfflineSyncItem,
  updateWorkingSetsFromServerOrder,
  withSyncTimeout,
} from './offlineSyncTransport';

type SyncListener = (summary: OfflineSyncSummary) => void;

class OfflineSyncManager {
  private isProcessing = false;
  private activeProcessPromise: Promise<void> | null = null;
  private pendingRerun = false;
  private initialized = false;
  private listeners = new Set<SyncListener>();
  private completedSyncListeners = new Set<(revision: number) => void>();
  private lastSyncAt?: string;
  private completedSyncRevision = 0;
  private currentUserId: string | null = null;
  private deferredEvents = new Set<string>();

  releaseDeferredEvent(eventId: string): void {
    this.deferredEvents.delete(eventId);
  }

  setCurrentUserId(userId: string | null): void {
    const prev = this.currentUserId;
    this.currentUserId = userId ? String(userId) : null;
    if (prev !== this.currentUserId && this.currentUserId && connectivityService.connected) {
      void this.processQueue();
    }
    void this.emitSummary();
  }

  getCurrentUserId(): string | null {
    return this.currentUserId;
  }

  private async resolveActiveUserId(): Promise<string | null> {
    const resolved = await resolveOfflineSessionUserId(this.currentUserId);
    if (resolved) this.currentUserId = resolved;
    return resolved;
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    await OrderRepository.init();
    await connectivityService.initialize();
    connectivityService.subscribe((online) => {
      if (online) void this.processQueue();
      void this.emitSummary();
    });
    if (connectivityService.connected) void this.processQueue();
  }

  subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    void this.emitSummary();
    return () => this.listeners.delete(listener);
  }

  /** Observe only queue runs completed after this subscription was established. */
  subscribeToCompletedSync(listener: () => void): () => void {
    let observedRevision = this.completedSyncRevision;
    const notify = (revision: number) => {
      if (revision <= observedRevision) return;
      observedRevision = revision;
      try {
        listener();
      } catch {
        console.warn('[OfflineSync] Falha ao notificar uma tela após sincronizar.');
      }
    };
    this.completedSyncListeners.add(notify);
    return () => { this.completedSyncListeners.delete(notify); };
  }

  async getSummary(): Promise<OfflineSyncSummary> {
    const counts = await SyncQueueRepository.getSummary();
    const activeUserId = await this.resolveActiveUserId();
    const extraPending = await collectOfflineExtraPendingCount(activeUserId);

    return {
      pendingCount: counts.pending + counts.failed + extraPending,
      syncingCount: counts.syncing,
      rejectedCount: counts.rejected,
      conflictCount: counts.conflict,
      hasRejections: counts.rejected + counts.conflict > 0,
      isOnline: connectivityService.connected,
      lastSyncAt: this.lastSyncAt,
    };
  }

  async recordEvent<T extends Record<string, unknown>>(
    type: SyncEventType,
    entityType: SyncEvent['entityType'],
    entityId: string,
    payload: T,
    options: { deferProcessing?: boolean; requireActor?: boolean } = {},
  ): Promise<SyncEvent<T>> {
    const now = new Date().toISOString();
    const rawUserId = (payload as { userId?: unknown })?.userId;
    const actorUserId =
      (typeof rawUserId === 'string' && rawUserId) ||
      (await this.resolveActiveUserId()) ||
      undefined;
    if (options.requireActor && !actorUserId) {
      throw new Error('Entre na sua conta para registrar a operação.');
    }

    const event: SyncEvent<T> = {
      eventId: generateUUID(),
      type,
      entityType,
      entityId,
      payload,
      state: 'PENDING',
      occurredAt: now,
      createdAt: now,
      retryCount: 0,
    };
    const local = entityType === 'order' ? await OrderRepository.getById(entityId) : null;
    if (options.deferProcessing) this.deferredEvents.add(event.eventId);
    try {
      await SyncQueueRepository.insert({
        id: event.eventId,
        entityType,
        entityId,
        operation: type === 'CALENDAR_EVENT_CREATE' ? 'create' : 'update',
        payload: { event_type: type, order_data_patch: eventPatch(event) },
        expectedVersion: local?.version ?? 1,
        idempotencyKey: event.eventId,
        userId: actorUserId,
        status: 'pending',
        retryCount: 0,
        createdAt: now,
        updatedAt: now,
      });
    } catch (error) {
      this.deferredEvents.delete(event.eventId);
      throw error;
    }
    // The event is already durable; a summary refresh must not strand it.
    await this.emitSummary().catch((error) => {
      console.warn('[OfflineSync] Falha ao atualizar resumo após registro:', error);
    });
    if (connectivityService.connected && !options.deferProcessing) void this.processQueue();
    return event;
  }

  async processQueue(): Promise<void> {
    if (!connectivityService.connected) return;
    if (this.activeProcessPromise) {
      this.pendingRerun = true;
      await this.activeProcessPromise;
      return;
    }
    this.isProcessing = true;
    let hadNetworkError = false;
    let completedRevision: number | null = null;
    const run = (async () => {
      try {
        const activeUserId = await this.resolveActiveUserId();
        const queuedItems = await SyncQueueRepository.listActive();
        for (let queueIndex = 0; queueIndex < queuedItems.length; queueIndex += 1) {
          const item = queuedItems[queueIndex];
          if (!connectivityService.connected) break;
          if (this.deferredEvents.has(item.id)) break;
          const patchOpId = getOperationPatchId(item.payload.order_data_patch);
          if (patchOpId && (!item.userId || item.userId !== activeUserId)) continue;
          // Segurança multi-usuário: impede sincronizar operação de outro usuário logado no mesmo aparelho
          if (item.userId && activeUserId && item.userId !== activeUserId) {
            continue;
          }
          await SyncQueueRepository.updateStatus(item.id, 'syncing');
          await this.emitSummary();
          try {
            const preparedItem = await prepareDeliveryProofs(item);
            let result = await withSyncTimeout(sendOfflineSyncItem(preparedItem));
            if (!result.success && !result.server_state && patchOpId) {
              result = await hydrateOperationFallbackServerState(item.entityId, result);
            }
            if (result.success) {
              await this.applyServerState(item, result);
              const serverVersion = resolveServerVersion(result, item.expectedVersion);
              await this.rebasePendingOrderEvents(queuedItems, queueIndex, item, serverVersion);
              await SyncQueueRepository.updateStatus(item.id, 'synced');
            } else {
              const reason = isConflictReason(result.reason)
                ? result.reason
                : 'BUSINESS_RULE_REJECTED';
              await this.applyServerState(item, result);
              await SyncQueueRepository.updateStatus(
                item.id,
                reason === 'VERSION_CONFLICT' ? 'conflict' : 'rejected',
                { reason, error: reason },
              );
            }
          } catch (error: unknown) {
            hadNetworkError = true;
            const message = error instanceof Error ? error.message : 'Falha transitória de rede.';
            await SyncQueueRepository.updateStatus(item.id, 'failed', {
              error: message,
              reason: 'NETWORK_ERROR',
              incrementRetry: true,
            });
            break;
          }
        }

        if (connectivityService.connected) {
          await syncSupplementaryOfflineModules(activeUserId);
        }

        this.lastSyncAt = new Date().toISOString();
        this.completedSyncRevision += 1;
        completedRevision = this.completedSyncRevision;
      } finally {
        this.isProcessing = false;
        this.activeProcessPromise = null;
        await this.emitSummary();
        const revisionToNotify = completedRevision;
        if (revisionToNotify !== null) {
          this.completedSyncListeners.forEach((listener) => listener(revisionToNotify));
        }
        if (this.pendingRerun && !hadNetworkError && connectivityService.connected) {
          this.pendingRerun = false;
          await this.processQueue();
        } else {
          this.pendingRerun = false;
        }
      }
    })();
    this.activeProcessPromise = run;
    await run;
  }

  private async rebasePendingOrderEvents(
    queuedItems: SyncQueueItem[],
    currentIndex: number,
    item: SyncQueueItem,
    serverVersion: number,
  ): Promise<void> {
    if (item.entityType !== 'order' || !item.userId) return;

    for (let index = currentIndex + 1; index < queuedItems.length; index += 1) {
      const later = queuedItems[index];
      if (
        later.entityType !== 'order' ||
        later.entityId !== item.entityId ||
        later.userId !== item.userId ||
        later.expectedVersion !== item.expectedVersion
      ) {
        continue;
      }

      await SyncQueueRepository.updateExpectedVersion(later.id, serverVersion);
      queuedItems[index] = { ...later, expectedVersion: serverVersion };
    }
  }

  private async applyServerState(item: SyncQueueItem, result: RpcResult): Promise<void> {
    if (item.entityType !== 'order' || !result.server_state) return;
    const state = result.server_state;
    const status = typeof state.status === 'string' ? state.status : 'scheduled';
    let orderData =
      state.order_data && typeof state.order_data === 'object'
        ? (state.order_data as Record<string, unknown>)
        : {};
    // Preserve later optimistic operations when the server confirms an earlier event.
    const currentOperation = getOperationPatchId(item.payload.order_data_patch);
    const pending = currentOperation ? await SyncQueueRepository.listActive() : [];
    const laterOperations = pending.filter((queued) => {
      const queuedOperationId = getOperationPatchId(queued.payload.order_data_patch);
      return (
        queued.id !== item.id &&
        queued.entityType === 'order' &&
        queued.entityId === item.entityId &&
        (!queued.userId || queued.userId === item.userId) &&
        typeof queuedOperationId === 'string' &&
        (result.success || queuedOperationId !== currentOperation)
      );
    });
    for (const queued of laterOperations) {
      orderData = applyDeliveryOperationEvent(
        orderData,
        queued.payload.order_data_patch as unknown as DeliveryOperationEvent,
      );
    }
    await OrderRepository.saveLocal({
      id: item.entityId,
      status,
      orderData,
      version: resolveServerVersion(result, item.expectedVersion),
      updatedAt: new Date().toISOString(),
      syncedAt: new Date().toISOString(),
      isPendingLocal: laterOperations.length > 0,
    });

    await updateWorkingSetsFromServerOrder(item.entityId, status, orderData);
  }

  private async emitSummary(): Promise<void> {
    const summary = await this.getSummary();
    this.listeners.forEach((listener) => listener(summary));
  }
}

export const offlineSyncManager = new OfflineSyncManager();
