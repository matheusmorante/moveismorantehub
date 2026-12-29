import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import logoMorante from '../../assets/brand-mark.svg';
import type { MenuKey } from './types';
import { mobileNavMenuItems as menuItems } from './mobileNavMenuItems';
import { useAuth } from '../../context/AuthContext';
import { canPerform } from '../../pages/utils/auth/permissionService';
import { getProfileRoles } from '../../pages/utils/auth/accessRoles';
import { canSeeFinanceModuleBeta, canUseFinanceModule } from '../../pages/utils/auth/permissionConfig';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import SidebarAccountActions from './SidebarAccountActions';
import { isNavigationRouteActive } from './nav/navRouteMatch';
import stockGuide from '../../../../shared-utils/stockGuide.json';

interface MobileNavProps {
  isOpen: boolean;
  onClose: () => void;
  activeMenu: MenuKey;
  setActiveMenu: (menu: MenuKey) => void;
}

type MobileMenuEntry =
  | { type: 'section'; key: string; label: string; links: any[] }
  | { type: 'link'; key: string; link: any };

function groupMobileMenuLinks(links: any[]): MobileMenuEntry[] {
  const entries: MobileMenuEntry[] = [];
  let currentSection: Extract<MobileMenuEntry, { type: 'section' }> | null = null;

  links.forEach((link, index) => {
    if (link.type === 'header') {
      currentSection = {
        type: 'section',
        key: `section-${index}`,
        label: link.label,
        links: [],
      };
      entries.push(currentSection);
      return;
    }
    if (currentSection) currentSection.links.push(link);
    else entries.push({ type: 'link', key: link.to || `link-${index}`, link });
  });

  return entries;
}

const MobileNav = ({ isOpen, onClose, activeMenu, setActiveMenu }: MobileNavProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile } = useAuth();
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  useBodyScrollLock(isOpen);
  const roles = profile ? getProfileRoles(profile) : [];
  const canViewDashboard = roles.some((role) => role === 'administrator' || role === 'manager');
  const canViewProducts = canPerform('viewProducts', roles);
  const canViewStock = [
    'viewStockMovements',
    'viewStockInventory',
    'viewStockPurchases',
    'viewStockReceipts',
    'viewStockLabels',
  ].some((action) => canPerform(action, roles));
  const canViewSuppliers = canPerform('viewSuppliers', roles);
  const canViewInboundFiscal = canPerform('viewInboundFiscal', roles);
  const canViewFiscalOutbound = canPerform('viewFiscal', roles);
  const canViewStockOperations = [
    'viewStockMovements',
    'viewStockInventory',
    'viewStockReceipts',
  ].some((action) => canPerform(action, roles));
  const canViewStockPurchases = canPerform('viewStockPurchases', roles);
  const canViewStockLabels = canPerform('viewStockLabels', roles);
  const canViewProductSubmodules = [
    'managePromotions',
    'viewProductCharacteristics',
    'viewProductCategories',
    'viewProductReconciliation',
    'viewMetaCatalog',
  ].some((action) => canPerform(action, roles));
  const canViewPeople = [
    'viewCustomers',
    'viewEmployees',
    'viewCustomerDesires',
  ].some((action) => canPerform(action, roles));
  const canViewOrders = [
    'viewOrders',
    'viewBudgets',
    'viewAssistanceOrders',
    'viewReturns',
  ].some((action) => canPerform(action, roles));
  const canUseFinance = canUseFinanceModule(roles);
  const canSeeFinanceBeta = canSeeFinanceModuleBeta(roles);
  const canViewMarketing = [
    'viewMarketingPosts',
    'manageSiteElements',
    'viewMetaCatalog',
    'viewWhatsAppMarketplace',
  ].some((action) => canPerform(action, roles));
  const canViewLogistics = ['viewDeliverySchedule', 'viewAssemblyList'].some((action) =>
    canPerform(action, roles)
  );
  const canViewCustomerSupport = canPerform('viewCustomerSupport', roles);
  const visibleMenuItems = menuItems.filter((item) => {
    switch (item.key) {
      case 'products':
        return canViewProducts || canViewProductSubmodules;
      case 'stock':
        return canViewStock || canViewSuppliers || canViewInboundFiscal;
      case 'registrations':
        return canViewPeople;
      case 'salesOrder':
        return canViewOrders || canViewFiscalOutbound;
      case 'finance':
        return canUseFinance || canSeeFinanceBeta;
      case 'marketing':
        return canViewMarketing;
      case 'logistics':
        return canViewLogistics;
      default:
        return true;
    }
  });

  const canSeeLink = (to?: string) => {
    if (!to) return true;
    const path = to.split('?')[0];
    const permissionByPath: Record<string, string> = {
      '/products': 'viewProducts',
      '/products/campaigns': 'managePromotions',
      '/products/promotions': 'managePromotions',
      '/products/characteristics': 'viewProductCharacteristics',
      '/products/categories': 'viewProductCategories',
      '/products/reconciliation/suppliers': 'viewProductReconciliation',
      '/registrations/product-categories': 'viewProductCategories',
      '/registrations/product-types': 'viewProductCategories',
      '/registrations/variations': 'viewProductCharacteristics',
      '/registrations/customers': 'viewCustomers',
      '/registrations/employees': 'viewEmployees',
      '/customers/desires': 'viewCustomerDesires',
      '/estoque/movimentacoes': 'viewStockMovements',
      '/estoque/inventarios': 'viewStockInventory',
      '/estoque/recebimentos': 'viewStockReceipts',
      '/estoque/pedidos-compra': 'viewStockPurchases',
      '/estoque/fornecedores': 'viewSuppliers',
      '/estoque/etiquetas': 'viewStockLabels',
      '/sales-order': 'viewOrders',
      '/credit-applications': 'viewOrders',
      '/budgets': 'viewBudgets',
      '/assistance-orders': 'viewAssistanceOrders',
      '/returns': 'viewReturns',
      '/fiscal-documents': 'viewFiscal',
      '/estoque/notas-fiscais-entrada': 'viewInboundFiscal',
      '/estoque/ncm': 'viewNcmCatalog',
      '/delivery-schedule': 'viewDeliverySchedule',
      '/logistics/assembly-list': 'viewAssemblyList',
      '/finance/transactions': 'viewFinanceTransactions',
      '/finance/payables': 'viewFinancePayables',
      '/finance/receivables': 'viewFinanceReceivables',
      '/finance/settings': 'viewFinanceSettings',
      '/marketing/posts': 'viewMarketingPosts',
      '/marketing/site-elements': 'manageSiteElements',
      '/marketing/image-templates': 'manageCatalogImageTemplates',
      '/products/meta-catalog': 'viewMetaCatalog',
      '/registrations/whatsapp-marketplace': 'viewWhatsAppMarketplace',
      '/atendimento': 'viewCustomerSupport',
    };

    if (path === '/estoque/etiquetas' && to.includes('category=logos')) {
      return canPerform('viewStockLabels', roles);
    }
    const action = permissionByPath[path];
    return action ? canPerform(action, roles) : true;
  };

  const isCurrentLink = (to?: string) => {
    if (!to) return false;
    return isNavigationRouteActive(to, location.pathname, location.search);
  };

  useEffect(() => {
    const activeSections = visibleMenuItems.flatMap((item) =>
      groupMobileMenuLinks(item.links)
        .filter((entry): entry is Extract<MobileMenuEntry, { type: 'section' }> => entry.type === 'section')
        .filter((entry) => entry.links.some((link) => canSeeLink(link.to) && isCurrentLink(link.to)))
        .map((entry) => `${item.key}-${entry.key}`)
    );
    if (!activeSections.length) return;
    setExpandedSections((current) => {
      const next = { ...current };
      let changed = false;
      activeSections.forEach((key) => {
        if (next[key] !== true) {
          next[key] = true;
          changed = true;
        }
      });
      return changed ? next : current;
    });
  }, [location.pathname, location.search, profile?.id]);

  const renderMenuLink = (link: any) => {
    const active = isCurrentLink(link.to);
    return (
      <button
        key={link.to}
        type="button"
        aria-current={active ? 'page' : undefined}
        onClick={() => handleLink(link.to as string)}
        className={`w-full flex items-center gap-3 px-4 py-2.5 max-[480px]:px-3 max-[480px]:py-2 rounded-xl transition-all text-sm font-semibold text-left ${
          active ? 'bg-blue-600 text-white' : 'text-slate-200 hover:bg-slate-700 hover:text-white'
        }`}
      >
        <span className={link.shortLabel ? 'max-[480px]:hidden' : ''}>
          {link.label}
        </span>
        {link.shortLabel && (
          <span className="hidden max-[480px]:inline">{link.shortLabel}</span>
        )}
      </button>
    );
  };

  const canViewMobileSection = (itemKey: MenuKey, label: string) => {
    if (itemKey !== 'stock') return true;
    if (label === 'OPERAÇÃO') return canViewStockOperations;
    if (label === 'FISCAL') return canViewInboundFiscal;
    if (label === 'COMPRAS') return canViewStockPurchases || canViewSuppliers;
    if (label === 'IMPRESSÃO DE ETIQUETAS') return canViewStockLabels;
    return true;
  };

  if (!isOpen) return null;

  const toggle = (key: MenuKey) => setActiveMenu(activeMenu === key ? null : key);

  const handleLink = (to: string) => {
    navigate(to);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100000] flex md:hidden">
      <button
        type="button"
        aria-label="Fechar menu de navegação"
        onClick={onClose}
        className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
      />

      {/* Drawer lateral com rolagem independente */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Menu de navegação"
        className="relative flex h-dvh max-h-dvh w-[320px] max-w-full flex-col overflow-y-auto overscroll-contain bg-slate-800 text-white shadow-2xl animate-slide-right"
        style={{ maxWidth: 'calc(100vw - 32px)' }}
      >
        {/* Cabeçalho do menu */}
        <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-slate-700 bg-slate-800/95 px-5 py-4 shadow-sm backdrop-blur-xl">
          <Link to="/" onClick={onClose} className="flex items-center gap-2.5 group">
            <img
              src={logoMorante}
              alt="ERP Móveis Morante"
              className="h-8 w-8 object-contain drop-shadow-sm group-hover:scale-105 transition-transform duration-300"
            />
            <h3 className="text-sm font-black text-white tracking-tight uppercase leading-none">
              ERP
            </h3>
          </Link>

          <button
            type="button"
            aria-label="Fechar menu de navegação"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-200 transition-colors hover:bg-slate-700 hover:text-white"
          >
            <i className="bi bi-x-lg text-xl" aria-hidden="true"></i>
          </button>
        </div>

        {/* Atalho: Dashboard, Atendimento & Documentação */}
        <div className="flex flex-col gap-2 px-4 pt-4">
          <div className={`grid gap-2 ${canViewDashboard ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {canViewDashboard && (
              <button
                onClick={() => handleLink('/')}
                className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-3 py-3 text-xs font-black text-white shadow-md transition-all hover:bg-blue-500 active:scale-95"
              >
                <i className="bi bi-grid-fill text-base"></i>
                Dashboard
              </button>
            )}
            <button
              onClick={() => handleLink('/system-docs')}
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-700 px-3 py-3 text-xs font-black text-slate-100 shadow-sm transition-all hover:bg-slate-600 active:scale-95"
            >
              <i className="bi bi-book-half text-base text-indigo-300"></i>
              Documentação
            </button>
          </div>
          {canViewCustomerSupport && (
            <button
              onClick={() => handleLink('/atendimento')}
              className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-3 text-xs font-black text-white shadow-md transition-all hover:bg-emerald-500 active:scale-95"
            >
              <i className="bi bi-chat-dots-fill text-base"></i>
              Central de Atendimento
            </button>
          )}
          <Link
            to="/ambientes"
            onClick={onClose}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-700 px-3 py-3 text-xs font-black text-white hover:bg-slate-600"
          >
            <i className="bi bi-box text-base" aria-hidden="true" />
            Ambientes 2D/3D
          </Link>
        </div>

        {/* Seções de Menu */}
        <nav className="flex flex-col gap-1 px-4 pb-6 pt-4">
          {visibleMenuItems.map((item) => {
            const isLockedFinance = item.key === 'finance' && !canUseFinance;
            const isActive = !isLockedFinance && activeMenu === item.key;
            return (
              <div
                key={item.key}
                className="overflow-hidden border-b border-slate-700/70 last:border-b-0"
              >
                {/* Cabeçalho da Seção */}
                <button
                  type="button"
                  disabled={isLockedFinance}
                  aria-disabled={isLockedFinance}
                  aria-expanded={!isLockedFinance && isActive}
                  aria-controls={isActive ? `${item.key}-mobile-submenu` : undefined}
                  title={isLockedFinance ? 'Em beta: disponível somente para administradores.' : undefined}
                  onClick={() => {
                    if (!isLockedFinance) toggle(item.key);
                  }}
                  className={`w-full flex items-center justify-between px-4 py-3.5 rounded-2xl transition-all duration-200 font-bold text-sm ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-200 hover:bg-slate-700'
                  } ${isLockedFinance ? 'cursor-not-allowed opacity-55' : ''}`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center ${isActive ? 'bg-blue-500' : 'bg-slate-700'}`}
                    >
                      <i
                        className={`bi ${item.icon} text-lg ${isActive ? 'text-white' : 'text-slate-300'}`}
                      ></i>
                    </div>
                    <span>{item.label}</span>
                    {(item.beta || isLockedFinance) && (
                      <span className="text-[7px] font-black bg-slate-700 text-slate-300 px-1.5 py-0.5 rounded-full tracking-tighter uppercase">
                        BETA
                      </span>
                    )}
                  </div>
                  {!isLockedFinance && (
                    <i
                      className={`bi bi-chevron-down transition-transform duration-200 ${isActive ? 'rotate-180 text-white' : 'text-slate-400'}`}
                    ></i>
                  )}
                </button>

                {/* Sub-links expandíveis */}
                {isActive && (() => {
                  const entries = groupMobileMenuLinks(item.links).map((entry) => {
                    if (entry.type === 'link') {
                      return canSeeLink(entry.link.to) ? entry : null;
                    }
                    if (!canViewMobileSection(item.key, entry.label)) return null;
                    const visibleLinks = entry.links.filter((link) => canSeeLink(link.to));
                    if (!visibleLinks.length) return null;
                    return { ...entry, links: visibleLinks };
                  }).filter((entry): entry is NonNullable<typeof entry> => entry !== null);

                  const visibleSectionCount = entries.filter((entry) => entry.type === 'section').length;
                  const showSectionHeaders = visibleSectionCount > 1;

                  return (
                    <div id={`${item.key}-mobile-submenu`} className="space-y-1 px-2 pb-4 pt-2 animate-slide-up">
                      {entries.map((entry) => {
                        if (entry.type === 'link') {
                          return renderMenuLink(entry.link);
                        }
                        if (!showSectionHeaders) {
                          return entry.links.map(renderMenuLink);
                        }

                        const sectionId = `${item.key}-${entry.key}`;
                        const expanded = expandedSections[sectionId] ?? true;
                        const sectionIsActive = entry.links.some((link) => isCurrentLink(link.to));

                        return (
                          <div key={sectionId} className="w-full">
                            <button
                              type="button"
                              aria-expanded={expanded}
                              aria-controls={expanded ? `${sectionId}-links` : undefined}
                              onClick={() => setExpandedSections((current) => ({ ...current, [sectionId]: !expanded }))}
                              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wider transition-colors duration-200 hover:bg-slate-700 ${sectionIsActive ? 'text-blue-300' : 'text-slate-400 hover:text-slate-200'}`}
                            >
                              <span>{entry.label}</span>
                              <i className={`bi bi-chevron-down text-[9px] transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
                            </button>
                            <div
                              id={`${sectionId}-links`}
                              aria-hidden={!expanded}
                              className={`grid transition-[grid-template-rows,opacity,visibility] duration-200 ${expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
                              style={{ visibility: expanded ? 'visible' : 'hidden' }}
                            >
                              <div className="min-h-0 space-y-1 overflow-hidden border-l border-slate-600 pl-2">
                                {entry.links.map(renderMenuLink)}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      {item.key === 'stock' && (
                        <a
                          href={stockGuide.path}
                          target="_blank"
                          rel="noreferrer"
                          onClick={onClose}
                          className="md:col-span-2 flex w-full items-center rounded-xl px-4 py-2.5 text-left text-sm font-semibold text-slate-200 hover:bg-slate-700"
                        >
                          <span className="min-w-0 flex-1">{stockGuide.title}</span>
                        </a>
                      )}
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </nav>

        <footer className="sticky bottom-0 z-20 mt-auto shrink-0 border-t border-slate-700 bg-slate-800/95 px-4 py-2 backdrop-blur-xl">
          <SidebarAccountActions mobileSidebar onNavigate={onClose} />
        </footer>
      </aside>
    </div>
  );
};

export default MobileNav;
