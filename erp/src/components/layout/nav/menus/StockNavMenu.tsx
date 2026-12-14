import React from 'react';
import type { NavMenuProps } from '../navTypes';
import NavDropdown from '../NavDropdown';
import DropdownGroup from '../DropdownGroup';
import DropdownSeparator from '../DropdownSeparator';
import DropdownItem from '../DropdownItem';
import { useNavMenuClose } from '../useNavMenuClose';
import stockGuide from '../../../../../../shared-utils/stockGuide.json';

export const StockNavMenu: React.FC<Required<NavMenuProps>> = ({
  activeMenu,
  setActiveMenu,
  permissions,
}) => {
  const close = useNavMenuClose(setActiveMenu);

  const hasOperations =
    permissions.canViewStockMovements ||
    permissions.canViewStockInventory ||
    permissions.canViewStockReceipts;
  const hasFiscal = permissions.canViewInboundFiscal || permissions.canViewFiscalOutbound;
  const hasPurchases = permissions.canViewStockPurchases || permissions.canViewSuppliers;

  return (
    <NavDropdown
      menuKey="stock"
      activeMenu={activeMenu}
      setActiveMenu={setActiveMenu}
      icon="bi bi-box-seam-fill"
      label="Estoque"
    >
      {hasOperations && (
        <DropdownGroup title="Operação" storageKey="erp-nav-stock-operation">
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
        </DropdownGroup>
      )}

      {hasFiscal && (
        <>
          {hasOperations && <DropdownSeparator />}
          <DropdownGroup title="Fiscal" storageKey="erp-nav-stock-fiscal">
            {permissions.canViewFiscalOutbound && (
              <DropdownItem
                to="/fiscal-documents"
                icon="bi-receipt"
                title="NF de saída"
                description="Notas emitidas e pendências fiscais"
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
          </DropdownGroup>
        </>
      )}

      {hasPurchases && (
        <>
          {(hasOperations || hasFiscal) && <DropdownSeparator />}
          <DropdownGroup title="Compras" storageKey="erp-nav-stock-purchases">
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
          </DropdownGroup>
        </>
      )}

      {permissions.canViewStockLabels && (
        <>
          {(hasOperations || hasFiscal || hasPurchases) && <DropdownSeparator />}
          <DropdownGroup title="Etiquetas" storageKey="erp-nav-stock-labels">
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
          </DropdownGroup>
        </>
      )}

      {(hasOperations || hasFiscal || hasPurchases || permissions.canViewStockLabels) && (
        <DropdownSeparator />
      )}
      <DropdownGroup title="Ajuda" storageKey="erp-nav-stock-help">
        <DropdownItem
          href={stockGuide.path}
          icon="bi-journal-bookmark-fill"
          iconColor="text-emerald-500"
          title={stockGuide.title}
          description="Recebimentos, inventário e movimentações"
          onClick={close}
        />
      </DropdownGroup>
    </NavDropdown>
  );
};

export default StockNavMenu;
