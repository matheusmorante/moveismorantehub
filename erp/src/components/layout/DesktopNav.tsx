import React, { useContext, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import logoMoranteMark from '../../assets/brand-mark.svg';
import { MenuKey } from './types';
import { useDesktopNavPermissions } from './hooks/useDesktopNavPermissions';
import SidebarAccountActions from './SidebarAccountActions';
import SidebarNavTooltip, { SidebarNavTooltipContext } from './nav/SidebarNavTooltip';
import { NavMenuPresentationContext } from './nav/NavMenuPresentationContext';
import {
  ProductsNavMenu,
  StockNavMenu,
  PeopleNavMenu,
  SalesNavMenu,
  LogisticsNavMenu,
  MarketingNavMenu,
  FinanceNavMenu,
} from './nav';

export interface DesktopNavProps {
  activeMenu: MenuKey;
  setActiveMenu: (menu: MenuKey) => void;
  collapsed?: boolean;
  compact?: boolean;
  isMobile?: boolean;
  onToggleSidebar?: () => void;
}

function isPathWithin(pathname: string, basePath: string): boolean {
  return pathname === basePath || pathname.startsWith(`${basePath}/`);
}

function getRouteMenu(pathname: string, search: string): MenuKey {
  if (pathname.startsWith('/finance')) return 'finance';
  if (pathname === '/estoque/etiquetas' && new URLSearchParams(search).get('category') === 'logos') {
    return 'marketing';
  }
  if (
    pathname.startsWith('/marketing') ||
    pathname === '/registrations/whatsapp-marketplace'
  ) return 'marketing';
  if (
    ['/sales-order', '/credit-applications', '/budgets', '/assistance-orders', '/returns', '/fiscal-documents']
      .some((path) => isPathWithin(pathname, path))
  ) return 'salesOrder';
  if (pathname.startsWith('/delivery-schedule') || pathname.startsWith('/logistics')) return 'logistics';
  if (
    pathname.startsWith('/estoque') ||
    pathname.startsWith('/suppliers')
  ) return 'stock';
  if (
    pathname.startsWith('/registrations/customers') ||
    pathname.startsWith('/registrations/employees') ||
    pathname.startsWith('/customers')
  ) return 'registrations';
  if (
    pathname.startsWith('/products') ||
    pathname.startsWith('/registrations/product-categories') ||
    pathname.startsWith('/registrations/product-types') ||
    pathname.startsWith('/registrations/variations')
  ) return 'products';
  return null;
}

interface SidebarShortcutProps {
  to: string;
  label: string;
  icon: string;
  collapsed: boolean;
  active?: boolean;
}

const SidebarShortcut: React.FC<SidebarShortcutProps> = ({
  to,
  label,
  icon,
  collapsed,
  active = false,
}) => {
  const tooltipId = useContext(SidebarNavTooltipContext);
  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      aria-describedby={tooltipId}
      className={`w-full flex items-center gap-3 rounded-lg py-2.5 text-sm font-semibold transition-colors ${
        collapsed ? 'justify-center px-2' : 'justify-start px-3'
      } ${active ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-200 hover:bg-slate-700'}`}
    >
      <i className={`bi ${icon} shrink-0 text-base`} aria-hidden="true" />
      <span className={collapsed ? 'sr-only' : undefined}>{label}</span>
    </Link>
  );
};

export const DesktopNav: React.FC<DesktopNavProps> = ({
  activeMenu,
  setActiveMenu,
  collapsed = false,
  compact = false,
  isMobile = false,
  onToggleSidebar = () => undefined,
}) => {
  const { profile } = useAuth();
  const location = useLocation();
  const permissions = useDesktopNavPermissions(profile);
  const activeRouteMenu = getRouteMenu(location.pathname, location.search);

  useEffect(() => {
    setActiveMenu(isMobile || !collapsed ? activeRouteMenu : null);
  }, [activeRouteMenu, collapsed, isMobile, setActiveMenu]);

  // The drawer shares the route selection, but owns its own bell while open.
  if (isMobile) return null;

  return (
    <aside
      aria-label="Navegação principal"
      className={`sticky top-0 z-40 hidden h-dvh shrink-0 flex-col bg-slate-800 text-white shadow-xl transition-[width] duration-200 md:flex ${
        collapsed ? 'w-[68px]' : 'w-64'
      }`}
    >
      <div
        className={`flex h-16 shrink-0 items-center justify-between border-b border-slate-700 ${collapsed ? 'px-2' : 'px-4'}`}
      >
        {!collapsed && <span className="text-sm font-black tracking-tight">Menu</span>}
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label={collapsed ? 'Expandir menu de navegação' : 'Recolher menu de navegação'}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expandir menu' : 'Recolher menu'}
          className="ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-200 transition-colors hover:bg-slate-700 hover:text-white"
        >
          <i className={`bi ${collapsed ? 'bi-chevron-right' : 'bi-chevron-left'} text-xl`} aria-hidden="true" />
        </button>
      </div>

      <NavMenuPresentationContext.Provider
        value={{
          sidebar: true,
          collapsed,
          activeRouteMenu,
          closeOnNavigation: collapsed,
        }}
      >
        <nav className="scrollbar-none min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-2 py-3">
          {permissions.canViewDashboard && (
            <SidebarNavTooltip label="Dashboard" collapsed={collapsed}>
              <SidebarShortcut to="/" label="Dashboard" icon="bi-grid-fill" collapsed={collapsed} active={location.pathname === '/'} />
            </SidebarNavTooltip>
          )}
          {permissions.canViewCustomerSupport && (
            <SidebarNavTooltip label="Central de Atendimento" collapsed={collapsed}>
              <SidebarShortcut
                to="/atendimento"
                label="Central de Atendimento"
                icon="bi-chat-dots-fill"
                collapsed={collapsed}
                active={location.pathname.startsWith('/atendimento')}
              />
            </SidebarNavTooltip>
          )}

          <SidebarNavTooltip label="Ambientes 2D/3D" collapsed={collapsed}>
            <SidebarShortcut
              to="/ambientes"
              label="Ambientes 2D/3D"
              icon="bi-box"
              collapsed={collapsed}
              active={isPathWithin(location.pathname, '/ambientes')}
            />
          </SidebarNavTooltip>

          <div className="space-y-1 pt-1">
            {permissions.canViewProductMenu && (
              <SidebarNavTooltip label="Produtos" collapsed={collapsed} disabled={activeMenu === 'products'}>
                <ProductsNavMenu activeMenu={activeMenu} setActiveMenu={setActiveMenu} permissions={permissions} />
              </SidebarNavTooltip>
            )}
            {(permissions.canViewStock || permissions.canViewSuppliers || permissions.canViewInboundFiscal) && (
              <SidebarNavTooltip label="Estoque" collapsed={collapsed} disabled={activeMenu === 'stock'}>
                <StockNavMenu activeMenu={activeMenu} setActiveMenu={setActiveMenu} permissions={permissions} />
              </SidebarNavTooltip>
            )}
            {permissions.canViewPeople && (
              <SidebarNavTooltip label="Pessoas" collapsed={collapsed} disabled={activeMenu === 'registrations'}>
                <PeopleNavMenu activeMenu={activeMenu} setActiveMenu={setActiveMenu} permissions={permissions} />
              </SidebarNavTooltip>
            )}
            {(permissions.canViewOrders || permissions.canViewFiscalOutbound) && (
              <SidebarNavTooltip label="Vendas" collapsed={collapsed} disabled={activeMenu === 'salesOrder'}>
                <SalesNavMenu activeMenu={activeMenu} setActiveMenu={setActiveMenu} permissions={permissions} />
              </SidebarNavTooltip>
            )}
            {permissions.canViewLogistics && (
              <SidebarNavTooltip label="Logística" collapsed={collapsed} disabled={activeMenu === 'logistics'}>
                <LogisticsNavMenu activeMenu={activeMenu} setActiveMenu={setActiveMenu} permissions={permissions} />
              </SidebarNavTooltip>
            )}
            {(permissions.canViewMarketing || permissions.canViewStockLabels) && (
              <SidebarNavTooltip label="Marketing" collapsed={collapsed} disabled={activeMenu === 'marketing'}>
                <MarketingNavMenu activeMenu={activeMenu} setActiveMenu={setActiveMenu} permissions={permissions} />
              </SidebarNavTooltip>
            )}
            {(permissions.canUseFinance || permissions.canSeeFinanceBeta) && (
              <SidebarNavTooltip label="Financeiro" collapsed={collapsed} disabled={activeMenu === 'finance'}>
                <FinanceNavMenu activeMenu={activeMenu} setActiveMenu={setActiveMenu} permissions={permissions} />
              </SidebarNavTooltip>
            )}
          </div>
        </nav>
      </NavMenuPresentationContext.Provider>

      <footer className={`shrink-0 border-t border-slate-700 ${collapsed ? 'px-2 py-2' : 'px-2 py-3'}`}>
        <Link
          to="/"
          aria-label="Móveis Morante, início"
          title={collapsed ? 'Móveis Morante, início' : undefined}
          className={`mb-2 flex h-10 items-center rounded-lg text-white transition-colors hover:bg-slate-700 ${collapsed ? 'justify-center' : 'gap-2 px-3'}`}
        >
          <img src={logoMoranteMark} alt="" className="h-8 w-8 shrink-0 object-contain" />
          {!collapsed && <span className="text-sm font-black tracking-tight">Móveis Morante</span>}
        </Link>
        <SidebarAccountActions collapsed={collapsed} compact={compact} />
      </footer>
    </aside>
  );
};

export default DesktopNav;
