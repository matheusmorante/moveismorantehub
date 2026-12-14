import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import { useTheme } from './context/ThemeContext';
import { useAuth } from './context/AuthContext';
import {
  MenuKey,
  AppHeader,
  DesktopNav,
  MobileNav,
  SupabaseAnomalyBanner,
  ActiveRoleBanner,
  useLayoutRoutes,
  useGlobalAppEvents,
} from './components/layout';
import FloatingActionsHub from './components/shared/FloatingActionsHub';
import AIChatAssistant from './components/shared/AIChatAssistant';
import AssistanceOrderModal from './pages/App/SalesOrder/modals/AssistanceOrderModal';
import { registerErpPageWebVitals } from './services/monitoring/salesOrderCompletionTelemetry';

export type { MenuKey } from './components/layout/types';

const SIDEBAR_PREFERENCE_KEY = 'erp-sidebar-collapsed-v1';

function readSidebarPreference(): boolean | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = window.localStorage.getItem(SIDEBAR_PREFERENCE_KEY);
    if (saved === 'collapsed') return true;
    if (saved === 'expanded') return false;
  } catch {
    // Keep the responsive default when browser storage is unavailable.
  }
  return null;
}

function getViewportWidth(): number {
  return typeof window === 'undefined' ? 0 : window.innerWidth;
}

export default function AppLayout() {
  const [activeMenu, setActiveMenu] = useState<MenuKey>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(getViewportWidth);
  const [sidebarPreference, setSidebarPreference] = useState(readSidebarPreference);
  const { theme } = useTheme();
  const { isAdmin, activeRoleMode, setActiveRoleMode, user } = useAuth();

  useEffect(() => {
    if (user?.id) registerErpPageWebVitals();
  }, [user?.id]);

  const { isMobileAppView, isTemplateEditor, isCustomerSupport, mainContentClassName } =
    useLayoutRoutes();
  const isSidebarCollapsed = sidebarPreference ?? viewportWidth < 1280;
  const showNavigation = !isMobileAppView && !isTemplateEditor;

  const toggleSidebar = () => {
    const next = !isSidebarCollapsed;
    setSidebarPreference(next);
    try {
      window.localStorage.setItem(SIDEBAR_PREFERENCE_KEY, next ? 'collapsed' : 'expanded');
    } catch {
      // The in-memory preference still applies for this session.
    }
  };

  useEffect(() => {
    const handleResize = () => {
      const nextWidth = window.innerWidth;
      setViewportWidth(nextWidth);
      if (nextWidth >= 768) setIsMobileMenuOpen(false);
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const {
    isAgentOpen,
    setIsAgentOpen,
    isAssistanceModalOpen,
    setIsAssistanceModalOpen,
    assistanceInitialData,
    anomaly,
    setAnomaly,
  } = useGlobalAppEvents({ isAdmin });

  return (
    <div className={`flex flex-col bg-slate-50 dark:bg-slate-950 ${isCustomerSupport ? 'h-dvh overflow-hidden' : 'min-h-screen'} font-['Inter',_sans-serif] transition-colors duration-300`}>
      <ToastContainer
        position="top-right"
        autoClose={3000}
        hideProgressBar={false}
        newestOnTop={false}
        closeOnClick
        theme={theme === 'dark' ? 'dark' : 'colored'}
        style={{ marginTop: '65px', zIndex: 9999999 }}
        className="!z-[9999999]"
        draggable
      />

      {/* Top Banner Alertas Supabase (Admin Only) */}
      {isAdmin && !isMobileAppView && !isTemplateEditor && (
        <SupabaseAnomalyBanner anomaly={anomaly} onDismiss={() => setAnomaly(null)} />
      )}

      <div className={`flex min-h-0 flex-1 ${isCustomerSupport ? 'overflow-hidden' : ''}`}>
        {showNavigation && (
          <DesktopNav
            activeMenu={activeMenu}
            setActiveMenu={setActiveMenu}
            collapsed={isSidebarCollapsed}
            compact={viewportWidth < 1280}
            isMobile={viewportWidth < 768}
            onToggleSidebar={toggleSidebar}
          />
        )}

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {/* Mantém o botão que abre a navegação somente em telas móveis. */}
          {!isMobileAppView && !isTemplateEditor && viewportWidth < 768 && (
            <AppHeader onToggleMobileMenu={() => setIsMobileMenuOpen((prev) => !prev)} />
          )}

          {/* Drawer de navegação para telas menores */}
          {showNavigation && (
            <MobileNav
              isOpen={isMobileMenuOpen}
              onClose={() => setIsMobileMenuOpen(false)}
              activeMenu={activeMenu}
              setActiveMenu={setActiveMenu}
            />
          )}

          {/* Banner de Simulação de Cargo */}
          <ActiveRoleBanner
            activeRoleMode={activeRoleMode}
            onExitRoleMode={() => setActiveRoleMode(null)}
          />

          {/* Conteúdo Principal das Rotas */}
          <main className={`flex-1 ${isCustomerSupport ? 'min-h-0' : ''} ${mainContentClassName} overflow-x-clip`}>
            <Outlet />
          </main>
        </div>
      </div>

      {/* Hub de Ações Flutuantes (oculto no Atendimento para não sobrepor chat) */}
      {!isCustomerSupport && <FloatingActionsHub />}

      {/* Drawer Lateral Global do Assistente IA */}
      <AIChatAssistant isOpen={isAgentOpen} onClose={() => setIsAgentOpen(false)} mode="drawer" />

      {/* Modal Global de Ordem de Assistência Técnica */}
      {isAssistanceModalOpen && (
        <AssistanceOrderModal
          onClose={() => setIsAssistanceModalOpen(false)}
          onSaveSuccess={() => setIsAssistanceModalOpen(false)}
          initialData={assistanceInitialData}
        />
      )}

      <style
        dangerouslySetInnerHTML={{
          __html: `
        @keyframes slide-up { from { transform: translateY(10px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        @keyframes slide-right { from { transform: translateX(-100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
        .animate-slide-up { animation: slide-up 0.2s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        .animate-slide-right { animation: slide-right 0.2s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
      `,
        }}
      />
    </div>
  );
}
