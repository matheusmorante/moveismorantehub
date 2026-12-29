import React from 'react';
import { createPortal } from 'react-dom';
import ConfirmModal from './ConfirmModal';
import { getFulfillmentLabels } from '@/pages/utils/orderStatusPresentation';

interface MarkFulfilledConfirmModalProps {
  isOpen: boolean;
  order: Parameters<typeof getFulfillmentLabels>[0];
  onClose: () => void;
  onConfirm: () => void;
}

/** Modal de confirmação Sim/Não para alterar uma operação agendada para atendido (Entregue/Retirado). */
export const MarkFulfilledConfirmModal: React.FC<MarkFulfilledConfirmModalProps> = ({
  isOpen,
  order,
  onClose,
  onConfirm,
}) => {
  if (!isOpen) return null;

  const labels = getFulfillmentLabels(order, 'Atendido');
  const modal = (
    <ConfirmModal
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={onConfirm}
      title={`Alterar para ${labels.status}?`}
      message={`${labels.confirmationQuestion} Deseja alterar esta operação para ${labels.status}?`}
      confirmLabel="Sim"
      cancelLabel="Não"
      type="info"
    />
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
};

export default MarkFulfilledConfirmModal;
