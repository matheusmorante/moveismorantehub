import React from 'react';
import type { NavMenuProps } from '../navTypes';
import NavDropdown from '../NavDropdown';
import DropdownGroup from '../DropdownGroup';
import DropdownSeparator from '../DropdownSeparator';
import DropdownItem from '../DropdownItem';
import { useNavMenuClose } from '../useNavMenuClose';

export const ProductsNavMenu: React.FC<Required<NavMenuProps>> = ({
  activeMenu,
  setActiveMenu,
  permissions,
}) => {
  const close = useNavMenuClose(setActiveMenu);
  const hasCatalog =
    permissions.canViewProducts ||
    permissions.canManagePromotions ||
    permissions.canViewProductCharacteristics ||
    permissions.canViewProductCategories;
  const hasIntegration = permissions.canViewProductReconciliation || permissions.canViewMetaCatalog;
  const showGroupHeaders = hasCatalog && hasIntegration;

  return (
    <NavDropdown
      menuKey="products"
      activeMenu={activeMenu}
      setActiveMenu={setActiveMenu}
      icon="bi bi-box-seam"
      label="Produtos"
    >
      {hasCatalog && (
        <DropdownGroup title="Catálogo" storageKey="erp-nav-products-catalog" showHeader={showGroupHeaders}>
          {permissions.canViewProducts && (
            <DropdownItem
              to="/products"
              icon="bi-list-ul"
              title="Cadastros"
              description="Gerenciar Cadastros de Produtos"
              onClick={close}
            />
          )}
          {permissions.canManagePromotions && (
            <DropdownItem
              to="/products/campaigns"
              icon="bi-megaphone-fill"
              title="Campanhas"
              description="Campanhas e descontos por período"
              onClick={close}
            />
          )}
          {permissions.canViewProductCharacteristics && (
            <DropdownItem
              to="/products/characteristics"
              icon="bi-sliders2"
              title="Características"
              description="Cores, medidas e características"
              onClick={close}
            />
          )}
          {permissions.canViewProductCategories && (
            <DropdownItem
              to="/products/categories"
              icon="bi-tag-fill"
              title="Ambientes e categorias"
              description="Agrupamentos de catálogo"
              onClick={close}
            />
          )}
        </DropdownGroup>
      )}
      {hasCatalog && hasIntegration && <DropdownSeparator />}
      {hasIntegration && (
        <DropdownGroup title="Integração" storageKey="erp-nav-products-integration" showHeader={showGroupHeaders}>
          {permissions.canViewProductReconciliation && (
            <DropdownItem
              to="/products/reconciliation/suppliers"
              icon="bi-magic"
              title="Conciliação de fornecedores"
              description="Sincronizar base externa"
              onClick={close}
            />
          )}
          {permissions.canViewMetaCatalog && (
            <DropdownItem
              to="/products/meta-catalog"
              icon="bi-meta"
              title="Sincronizar Catálogo"
              description="Produtos e composições na Meta"
              onClick={close}
            />
          )}
        </DropdownGroup>
      )}
    </NavDropdown>
  );
};

export default ProductsNavMenu;
