import React from 'react';
import type { NavMenuProps } from '../navTypes';
import NavDropdown from '../NavDropdown';
import DropdownItem from '../DropdownItem';
import { useNavMenuClose } from '../useNavMenuClose';

export const SalesNavMenu: React.FC<Required<NavMenuProps>> = ({
  activeMenu,
  setActiveMenu,
  permissions,
}) => {
  const close = useNavMenuClose(setActiveMenu);

  return (
    <NavDropdown
      menuKey="salesOrder"
      activeMenu={activeMenu}
      setActiveMenu={setActiveMenu}
      icon="bi bi-cart-fill"
      label="Vendas"
    >
      {permissions.canViewOrdersList && (
        <DropdownItem
          to="/sales-order"
          icon="bi-cart-fill"
          title="Vendas"
          description="Gerenciar pedidos"
          onClick={close}
        />
      )}
      {permissions.canViewOrdersList && (
        <DropdownItem to="/credit-applications" icon="bi-clipboard2-check" title="Fichas de crediário" description="Formulários dos clientes" onClick={close} />
      )}
      {permissions.canViewBudgets && (
        <DropdownItem
          to="/budgets"
          icon="bi-file-text"
          title="Orçamentos"
          description="Propostas e negociações"
          onClick={close}
        />
      )}
      {permissions.canViewAssistanceOrders && (
        <DropdownItem
          to="/assistance-orders"
          icon="bi bi-wrench-adjustable"
          iconColor="text-orange-500"
          title="Assistências"
          description="Garantias e reparos"
          onClick={close}
        />
      )}
      {permissions.canViewReturns && (
        <DropdownItem
          to="/returns"
          icon="bi-arrow-return-left"
          iconColor="text-orange-500"
          title="Devoluções"
          description="Trocas e devoluções"
          onClick={close}
        />
      )}
      {permissions.canViewFiscalOutbound && (
        <DropdownItem
          to="/fiscal-documents"
          icon="bi-receipt"
          title="NF de saída"
          description="Notas emitidas e pendências fiscais"
          onClick={close}
        />
      )}
    </NavDropdown>
  );
};

export default SalesNavMenu;
