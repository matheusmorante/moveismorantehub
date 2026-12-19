import React from 'react';
import type Order from '@/pages/types/order.type';
import { beginFiscalEmissionReplacement } from '@/pages/utils/nfe/nfeEmissionRequestState';
import OrderDetailsModal from '../../DeliverySchedule/OrderDetailsModal';
import NfeEmissionModal from '@/pages/App/SalesOrder/OrderActions/NfeEmissionModal';
import { FiscalCancelModal } from '../modals/FiscalCancelModal';
import { FiscalExportModal } from '../modals/FiscalExportModal';
import NfeOperationDraftModal from '../modals/NfeOperationDraftModal';
import { IssuedFiscalDocumentDetailsModal } from '../modals/IssuedFiscalDocumentDetailsModal';
import type { useFiscalCancelModal } from '../hooks/useFiscalCancelModal';
import type { useFiscalSefazActions } from '../hooks/useFiscalSefazActions';
import type { NfeDocumentRecord } from '../types/fiscalDocuments.types';

interface FiscalDocumentsModalsHostProps {
  accountantView: boolean;
  cancelModal: ReturnType<typeof useFiscalCancelModal>;
  sefaz: ReturnType<typeof useFiscalSefazActions>;
  cancellationEligibility: Record<string, any>;
  orderNumbers: Record<string, number>;
  operationSourceDoc: NfeDocumentRecord | null;
  automaticDraftId: string | null;
  onClearOperationDraft: () => void;
  onReloadAll: () => void;
  selectedDocument: Pick<NfeDocumentRecord, 'id' | 'order_id' | 'ambiente'> | null;
  onCloseSelectedDocument: () => void;
  onOpenEmissionModal: (order: Order, env: 1 | 2) => void;
  linkedOrderDetails: Order | null;
  onCloseLinkedOrderDetails: () => void;
  emissionModalOrder: Order | null;
  emissionModalEnv: 1 | 2;
  onCloseEmissionModal: () => void;
  showFiscalExportModal: boolean;
  onCloseFiscalExportModal: () => void;
}

export const FiscalDocumentsModalsHost: React.FC<FiscalDocumentsModalsHostProps> = ({
  accountantView,
  cancelModal,
  sefaz,
  cancellationEligibility,
  orderNumbers,
  operationSourceDoc,
  automaticDraftId,
  onClearOperationDraft,
  onReloadAll,
  selectedDocument,
  onCloseSelectedDocument,
  onOpenEmissionModal,
  linkedOrderDetails,
  onCloseLinkedOrderDetails,
  emissionModalOrder,
  emissionModalEnv,
  onCloseEmissionModal,
  showFiscalExportModal,
  onCloseFiscalExportModal,
}) => (
  <>
    <FiscalCancelModal
      isOpen={cancelModal.showCancelModal}
      document={cancelModal.selectedDoc}
      eligibility={
        cancelModal.selectedDoc
          ? cancellationEligibility[cancelModal.selectedDoc.id]
          : undefined
      }
      orderNumber={
        cancelModal.selectedDoc?.order_id
          ? orderNumbers[cancelModal.selectedDoc.order_id]
          : undefined
      }
      cancelReason={cancelModal.cancelReason}
      onCancelReasonChange={cancelModal.setCancelReason}
      isCanceling={cancelModal.isCanceling}
      isConsulting={sefaz.isConsulting}
      productionConfirmed={cancelModal.productionCancelConfirmed}
      onProductionConfirmedChange={cancelModal.setProductionCancelConfirmed}
      onClose={cancelModal.closeCancel}
      onConsultSituation={() => {
        if (cancelModal.selectedDoc) {
          sefaz.handleConsultSituation(cancelModal.selectedDoc);
        }
      }}
      onConfirmCancel={() => {
        if (cancelModal.selectedDoc) {
          cancelModal.handleConfirmCancel(cancellationEligibility[cancelModal.selectedDoc.id]);
        }
      }}
    />

    <NfeOperationDraftModal
      sourceDocument={operationSourceDoc}
      initialDraftId={automaticDraftId}
      mode="estorno"
      onClose={onClearOperationDraft}
      onAuthorized={() => {
        onClearOperationDraft();
        onReloadAll();
      }}
    />

    {selectedDocument && (
      <IssuedFiscalDocumentDetailsModal
        documentId={selectedDocument.id}
        initialEnvironment={selectedDocument.ambiente}
        orderNumber={
          selectedDocument.order_id ? orderNumbers[selectedDocument.order_id] : undefined
        }
        onClose={onCloseSelectedDocument}
        onIssueNfe={(targetOrder, env, actionKind, originalDocumentId) => {
          onCloseSelectedDocument();
          if (actionKind === 'awaiting_new_invoice') {
            beginFiscalEmissionReplacement(String(targetOrder.id), env, originalDocumentId);
          }
          onOpenEmissionModal(targetOrder, env);
        }}
      />
    )}

    {linkedOrderDetails && (
      <OrderDetailsModal
        order={linkedOrderDetails}
        isReadOnly
        onClose={onCloseLinkedOrderDetails}
      />
    )}

    {emissionModalOrder && (
      <NfeEmissionModal
        isOpen
        order={emissionModalOrder}
        initialEnvironment={emissionModalEnv}
        onClose={onCloseEmissionModal}
        onSuccess={() => {
          onCloseEmissionModal();
          onReloadAll();
        }}
      />
    )}

    <FiscalExportModal
      isOpen={showFiscalExportModal}
      accountantView={accountantView}
      onClose={onCloseFiscalExportModal}
    />
  </>
);
