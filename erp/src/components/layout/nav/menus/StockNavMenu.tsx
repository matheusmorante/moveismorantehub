import React from 'react';
import type { NavMenuProps } from '../navTypes';
import NavDropdown from '../NavDropdown';
import DropdownItem from '../DropdownItem';
import { useNavMenuClose } from '../useNavMenuClose';
import stockGuide from '../../../../../../shared-utils/stockGuide.json';

export const StockNavMenu: React.FC<Required<NavMenuProps>> = ({
  activeMenu,
  setActiveMenu,
  permissions,
}) => {
  const close = useNavMenuClose(setActiveMenu);

  return (
    <NavDropdown
      menuKey="stock"
      activeMenu={activeMenu}
      setActiveMenu={setActiveMenu}
      icon="bi bi-box-seam-fill"
      label="Estoque"
    >
      {permissions.canViewStockMovements && (
        <DropdownItem
          to="/estoque/movimentacoes"
          icon="bi-arrow-left-right"
          title="Movimentações"
          description="Entradas e saídas manuais"
          onClick={close}
        />
      )}
      {permissions.canViewStockInventory && (
        <DropdownItem
          to="/estoque/inventarios"
          icon="bi-journal-check"
          title="Inventário"
          description="Contagem e ajustes"
          onClick={close}
        />
      )}
      {permissions.canViewStockReceipts && (
        <DropdownItem
          to="/estoque/recebimentos"
          icon="bi-clipboard-check"
          title="Recebimentos"
          description="Conferência de mercadorias"
          onClick={close}
        />
      )}
      {permissions.canViewInboundFiscal && (
        <DropdownItem
          to="/estoque/notas-fiscais-entrada"
          icon="bi-receipt-cutoff"
          title="NF de entrada"
          description="Notas recebidas e importadas"
          onClick={close}
        />
      )}
      {permissions.canViewStockPurchases && (
        <DropdownItem
          to="/estoque/pedidos-compra"
          icon="bi-cart-fill"
          title="Pedidos de compra"
          description="Gestão de pedidos"
          onClick={close}
        />
      )}
      {permissions.canViewSuppliers && (
        <DropdownItem
          to="/estoque/fornecedores"
          icon="bi-truck"
          title="Fornecedores"
          description="Cadastro e gestão"
          onClick={close}
        />
      )}
      {permissions.canViewStockLabels && (
        <>
          <DropdownItem
            to="/estoque/etiquetas?category=identificacao"
            icon="bi-upc-scan"
            title="Identificação"
            description="Códigos de barras e caixas"
            onClick={close}
          />
          <DropdownItem
            to="/estoque/etiquetas?category=precos"
            icon="bi-tag-fill"
            title="Preços"
            description="Gôndolas e mostruários"
            onClick={close}
          />
        </>
      )}
      <DropdownItem
        href={stockGuide.path}
        icon="bi-journal-bookmark-fill"
        iconColor="text-emerald-500"
        title={stockGuide.title}
        description="Recebimentos, inventário e movimentações"
        onClick={close}
      />
    </NavDropdown>
  );
};

export default StockNavMenu;
