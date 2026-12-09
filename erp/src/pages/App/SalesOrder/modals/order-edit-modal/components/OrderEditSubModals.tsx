import React from 'react';
import type Order from '@/pages/types/order.type';
import SellerSearchModal from '../../SellerSearchModal';
import PersonFormModal from '@/pages/App/Registrations/shared/modals/PersonFormModal';
import ItemMovementChangeConfirmModal, {
  getInventorySensitiveItemChanges,
} from '../../ItemMovementChangeConfirmModal';

interface OrderEditSubModalsProps {
  // Seller search & registration
  isSellerSearchOpen: boolean;
  sellerRef: React.RefObject<HTMLButtonElement>;
  onSelectSeller: (name: string) => void;
  onCloseSellerSearch: () => void;
  onAddNewSeller: () => void;
  isSellerRegistrationOpen: boolean;
  onCloseSellerRegistration: () => void;
  onSellerRegistered: (newSeller: any) => void;

  // Customer registration
  isCustomerRegistrationOpen: boolean;
  pendingCustomerData: any;
  onCloseCustomerRegistration: () => void;
  onCustomerRegistered: (person: any) => void;

  // Inventory movement confirm
  effectiveOrder: Order;
  pendingUpdate: Order | null;
  onCancelPendingUpdate: () => void;
  onConfirmPendingUpdate: () => void;

}

export const OrderEditSubModals: React.FC<OrderEditSubModalsProps> = ({
  isSellerSearchOpen,
  sellerRef,
  onSelectSeller,
  onCloseSellerSearch,
  onAddNewSeller,
  isSellerRegistrationOpen,
  onCloseSellerRegistration,
  onSellerRegistered,
  isCustomerRegistrationOpen,
  pendingCustomerData,
  onCloseCustomerRegistration,
  onCustomerRegistered,
  effectiveOrder,
  pendingUpdate,
  onCancelPendingUpdate,
  onConfirmPendingUpdate,
}) => {
  return (
    <>
      {/* Seller Search Modal */}
      {isSellerSearchOpen && (
        <SellerSearchModal
          anchorRef={sellerRef}
          onSelect={onSelectSeller}
          onClose={onCloseSellerSearch}
          onAddNew={onAddNewSeller}
        />
      )}

      {/* Seller Registration Modal */}
      <PersonFormModal
        isOpen={isSellerRegistrationOpen}
        onClose={onCloseSellerRegistration}
        collectionName="employees"
        title="Vendedor"
        onSuccess={onSellerRegistered}
      />

      {/* Customer Registration Modal */}
      <PersonFormModal
        isOpen={isCustomerRegistrationOpen}
        onClose={onCloseCustomerRegistration}
        collectionName="customers"
        title="Cliente"
        person={pendingCustomerData}
        onSuccess={onCustomerRegistered}
      />

      {/* Item Movement Change Confirmation */}
      {pendingUpdate && (
        <ItemMovementChangeConfirmModal
          changes={getInventorySensitiveItemChanges(effectiveOrder, pendingUpdate)}
          onCancel={onCancelPendingUpdate}
          onConfirm={onConfirmPendingUpdate}
        />
      )}

    </>
  );
};
