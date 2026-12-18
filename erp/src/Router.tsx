import React, { Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './AppLayout';
import { PermissionRoute, ProtectedRoute } from './components/auth/RouteAccessGuards';
import { PasswordSetupPrompt } from './components/auth/PasswordSetupPrompt';
import { SupabaseHistoryRecorder } from './components/layout/SupabaseHistoryRecorder';
import { ERPListPaginationPreferenceContext } from './components/shared/ERPListPaginationPreferenceContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import Dashboard from './pages/App/Dashboard/Index';
import DeliverySchedule from './pages/App/DeliverySchedule';
import AssemblyListPage from './pages/App/Logistics/AssemblyListPage';
import AssemblyPrintPage from './pages/App/Logistics/AssemblyPrintPage';
import SalesOrder from './pages/App/SalesOrder';
import PublicCreditApplication from './pages/App/CreditApplications/PublicCreditApplication';
import MobileLabelsPage from './pages/App/Stock/LabelPrinting/MobileLabelsPage';
import Login from './pages/Login';
import OrderPage from './pages/OrderPage';
import PromissoryNotePage from './pages/PromissoryNotePage';
import ReceiptPage from './pages/ReceiptPage';
import ResetPassword from './pages/ResetPassword';
import ShippingLabelPage from './pages/ShippingLabelPage';
import Signup from './pages/Signup';
import { getProfileRoles } from './pages/utils/auth/accessRoles';
import { canPerform } from './pages/utils/auth/permissionService';
import { renderErpCatalogStockAndFinanceRoutes } from './routes/erpCatalogStockAndFinanceRoutes';
import { renderErpCommercialAndSystemRoutes } from './routes/erpCommercialAndSystemRoutes';
import { SalesOrderReports, SalesOrderReportView } from './routes/lazyRouteModules';

const LoadingFallback = () => (
  <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4">
    <div className="w-12 h-12 border-4 border-blue-600/30 border-t-blue-600 rounded-full animate-spin" />
    <p className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400 animate-pulse">
      Carregando...
    </p>
  </div>
);

const DashboardRoute = () => {
  const { isAdmin, loading, profile } = useAuth();
  if (loading) return null;

  if (!isAdmin) {
    const roles = profile ? getProfileRoles(profile) : [];
    const landingPath = canPerform('viewOrders', roles)
      ? '/sales-order'
      : canPerform('startDelivery', roles)
        ? '/delivery-schedule'
        : canPerform('viewProducts', roles)
          ? '/products'
          : canPerform('viewFinancials', roles)
            ? '/finance/transactions'
            : '/profile';
    return <Navigate to={landingPath} replace />;
  }

  return <Dashboard />;
};

const PaginationPreferenceScope: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  return (
    <ERPListPaginationPreferenceContext.Provider value={user?.id}>
      {children}
    </ERPListPaginationPreferenceContext.Provider>
  );
};

/** Roteador principal da aplicação ERP, rotas públicas e entradas diretas mobile. */
function Router() {
  const fallback = <LoadingFallback />;
  return (
    <AuthProvider>
      <SupabaseHistoryRecorder />
      <PaginationPreferenceScope>
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/ficha-crediario" element={<PublicCreditApplication />} />
            <Route path="/mobile/etiquetas" element={<MobileLabelsPage />} />

            <Route path="/receipt" element={<ReceiptPage />} />
            <Route path="/promissory-note" element={<PromissoryNotePage />} />
            <Route path="/order" element={<OrderPage />} />
            <Route path="/shipping-label" element={<ShippingLabelPage />} />
            <Route path="/schedule" element={<DeliverySchedule />} />
            <Route path="/assembly-schedule" element={<AssemblyListPage />} />
            <Route path="/logistics/assembly-print" element={<AssemblyPrintPage />} />
            <Route
              path="/public/report/:id"
              element={<Suspense fallback={fallback}><SalesOrderReportView /></Suspense>}
            />

            <Route element={<AppLayout />}>
              <Route
                path="/mobile-orders"
                element={
                  <ProtectedRoute>
                    <PermissionRoute action="viewOrders">
                      <SalesOrder />
                    </PermissionRoute>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/mobile-reports"
                element={
                  <ProtectedRoute>
                    <PermissionRoute action="viewSalesReports">
                      <Suspense fallback={fallback}>
                        <SalesOrderReports />
                      </Suspense>
                    </PermissionRoute>
                  </ProtectedRoute>
                }
              />
            </Route>

            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardRoute />} />
              {renderErpCommercialAndSystemRoutes(fallback)}
              {renderErpCatalogStockAndFinanceRoutes(fallback)}
            </Route>
          </Routes>
          <PasswordSetupPrompt />
        </BrowserRouter>
      </PaginationPreferenceScope>
    </AuthProvider>
  );
}

export default Router;
