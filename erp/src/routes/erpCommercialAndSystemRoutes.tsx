import { Suspense } from 'react';
import { Navigate, Route } from 'react-router-dom';
import { AdminRoute, PermissionRoute } from '../components/auth/RouteAccessGuards';
import ApiUsagePage from '../pages/App/ApiUsage/Index';
import DeliverySchedule from '../pages/App/DeliverySchedule';
import FiscalDocumentsPage from '../pages/App/FiscalDocuments';
import SalesOrder from '../pages/App/SalesOrder';
import CreditApplicationsPage from '../pages/App/CreditApplications';
import OrderRouteMap from '../pages/App/SalesOrder/components/maps/OrderRouteMap';
import OrderEditModal from '../pages/App/SalesOrder/modals/OrderEditModal';
import NewSaleOrder from '../pages/App/SalesOrder/pages/NewSaleOrder';
import Settings from '../pages/App/Settings';
import SupabaseMonitorDashboard from '../pages/App/Settings/SupabaseMonitor/Index';
import WarrantyTermPage from '../pages/WarrantyTermPage';
import {
  CustomerSupport,
  RoomPlannerPage,
  SalesOrderReports,
  SalesOrderReportView,
} from './lazyRouteModules';

/** Rotas internas de vendas, operações comerciais, fiscal, atendimento, agenda e configurações. */
export function renderErpCommercialAndSystemRoutes(fallback: JSX.Element) {
  return (
    <>
      <Route
        path="/ambientes"
        element={<Suspense fallback={fallback}><RoomPlannerPage /></Suspense>}
      />
      <Route
        path="/ambientes/:projectId"
        element={<Suspense fallback={fallback}><RoomPlannerPage /></Suspense>}
      />
      <Route element={<PermissionRoute action="viewOrders" />}>
        <Route path="/sales-order" element={<SalesOrder />} />
        <Route path="/credit-applications" element={<CreditApplicationsPage />} />
        <Route path="/sales-order/freight-calculation" element={<OrderRouteMap />} />
        <Route path="/warranty-term" element={<WarrantyTermPage />} />
      </Route>
      <Route element={<PermissionRoute action="createEditOrders" />}>
        <Route path="/sales-order/new" element={<NewSaleOrder />} />
        <Route path="/sales-order/edit/:id" element={<OrderEditModal />} />
      </Route>
      <Route element={<PermissionRoute action="viewBudgets" />}>
        <Route path="/budgets" element={<SalesOrder />} />
      </Route>
      <Route element={<PermissionRoute action="viewAssistanceOrders" />}>
        <Route path="/assistance-orders" element={<SalesOrder />} />
      </Route>
      <Route element={<PermissionRoute action="viewReturns" />}>
        <Route path="/returns" element={<SalesOrder />} />
      </Route>
      <Route element={<PermissionRoute action="viewSalesReports" />}>
        <Route
          path="/sales-order/reports"
          element={<Suspense fallback={fallback}><SalesOrderReports /></Suspense>}
        />
        <Route
          path="/sales-order/reports/:id"
          element={<Suspense fallback={fallback}><SalesOrderReportView /></Suspense>}
        />
      </Route>
      <Route
        path="/fiscal-documents"
        element={
          <PermissionRoute action="viewFiscal">
            <FiscalDocumentsPage />
          </PermissionRoute>
        }
      />
      <Route
        path="/atendimento"
        element={
          <PermissionRoute action="viewCustomerSupport" allowRealAdministrator>
            <Suspense fallback={fallback}>
              <CustomerSupport />
            </Suspense>
          </PermissionRoute>
        }
      />
      <Route
        path="/delivery-schedule"
        element={
          <PermissionRoute action="viewDeliverySchedule">
            <DeliverySchedule />
          </PermissionRoute>
        }
      />
      <Route
        path="/settings"
        element={
          <AdminRoute>
            <Settings />
          </AdminRoute>
        }
      />
      <Route
        path="/settings/fiscal"
        element={
          <AdminRoute>
            <Navigate to="/settings#fiscal" replace />
          </AdminRoute>
        }
      />
      <Route
        path="/settings/stock"
        element={
          <AdminRoute>
            <Navigate to="/settings#scanner" replace />
          </AdminRoute>
        }
      />
      <Route
        path="/settings/sales"
        element={
          <AdminRoute>
            <Navigate to="/settings#bandeiras" replace />
          </AdminRoute>
        }
      />
      <Route
        path="/settings/logistics"
        element={
          <AdminRoute>
            <Navigate to="/settings#logistica" replace />
          </AdminRoute>
        }
      />
      <Route
        path="/settings/supabase-monitor"
        element={
          <AdminRoute>
            <SupabaseMonitorDashboard />
          </AdminRoute>
        }
      />
      <Route
        path="/api-usage"
        element={
          <AdminRoute>
            <ApiUsagePage />
          </AdminRoute>
        }
      />
    </>
  );
}
