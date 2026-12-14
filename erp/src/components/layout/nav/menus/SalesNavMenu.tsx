import React from 'react';
import type { NavMenuProps } from '../navTypes';
import NavDropdown from '../NavDropdown';
import DropdownGroup from '../DropdownGroup';
import DropdownItem from '../DropdownItem';
import { useNavMenuClose } from '../useNavMenuClose';

export const SalesNavMenu: React.FC<Required<NavMenuProps>> = ({
  activeMenu,
  setActiveMenu,
  permissions,
}) => {
  const close = useNavMenuClose(setActiveMenu);
  const hasOperations =
    permissions.canViewOrdersList ||
    permissions.canViewBudgets ||
    permissions.canViewAssistanceOrders ||
    permissions.canViewReturns;

  return (
    <NavDropdown
      menuKey="salesOrder"
      activeMenu={activeMenu}
      setActiveMenu={setActiveMenu}
      icon="bi bi-cart-fill"
      label="Vendas"
    >
      {hasOperations && (
        <DropdownGroup title="Operação" storageKey="erp-nav-sales-operation">
          {permissions.canViewOrdersList && (
            <DropdownItem
              to="/sales-order"
              icon="bi-cart-fill"
              title="Pedidos de venda"
              description="Gerenciar pedidos"
              onClick={close}
            />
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
        </DropdownGroup>
      )}

    </NavDropdown>
  );
};

export default SalesNavMenu;
