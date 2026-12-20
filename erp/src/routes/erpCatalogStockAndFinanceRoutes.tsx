import { Suspense } from 'react';
import { Navigate, Route } from 'react-router-dom';
import { AdminRoute, PermissionRoute } from '../components/auth/RouteAccessGuards';
import AccessAndUsersPage from '../pages/App/AccessAndUsers/Index';
import CustomerDesiresPage from '../pages/App/Customers/CustomerDesiresPage';
import Customers from '../pages/App/Customers/Index';
import Employees from '../pages/App/Employees/Index';
import Payables from '../pages/App/Finance/Payables';
import Receivables from '../pages/App/Finance/Receivables';
import FinanceSettings from '../pages/App/Finance/Settings';
import Transactions from '../pages/App/Finance/Transactions';
import AssemblyListPage from '../pages/App/Logistics/AssemblyListPage';
import ChannelCatalog from '../pages/App/Marketing/ChannelCatalog';
import MarketingPosts from '../pages/App/Marketing/Posts';
import MobileAppLanding from '../pages/App/MobileAppLanding';
import Categories from '../pages/App/Products/Categories/Index';
import Products from '../pages/App/Products/Index';
import MetaCatalog from '../pages/App/Products/MetaCatalog';
import ProductTypes from '../pages/App/Products/ProductTypes/Index';
import PromotionsPage from '../pages/App/Products/Promotions/PromotionsPage';
import SupplierReconciliation from '../pages/App/Products/Reconciliation/SupplierReconciliation';
import WhatsAppMarketplace from '../pages/App/Products/WhatsAppMarketplace';
import ProfilePage from '../pages/App/Profile/Index';
import Stock from '../pages/App/Stock';
import InboundInvoicesPage from '../pages/App/Stock/InboundInvoices/Index';
import ProductIdentificationLabelRoute from '../pages/App/Stock/LabelPrinting/ProductIdentificationLabelRoute';
import NcmCatalogPage from '../pages/App/Stock/NcmCatalogPage';
import PurchasesPage from '../pages/App/Stock/Purchases/Index';
import ReceiptsPage from '../pages/App/Stock/Receipts/Index';
import Suppliers from '../pages/App/Suppliers/Index';
import SystemDocs from '../pages/App/SystemDocs/Index';
import Variations from '../pages/App/Variations/Index';
import {
  AcademiaMorantePage,
  ImageTemplatesPage,
  LabelPrinting,
  SiteElementsPage,
} from './lazyRouteModules';

/** Rotas internas de catálogo, marketing, estoque, pessoas, financeiro e utilidades gerais. */
export function renderErpCatalogStockAndFinanceRoutes(fallback: JSX.Element) {
  return (
    <>
      <Route
        path="/products"
        element={
          <PermissionRoute action="viewProducts">
            <Products />
          </PermissionRoute>
        }
      />
      <Route element={<PermissionRoute action="managePromotions" />}>
        <Route path="/products/campaigns" element={<PromotionsPage />} />
        <Route path="/products/campaigns/new" element={<PromotionsPage />} />
        <Route path="/products/campaigns/:id/edit" element={<PromotionsPage />} />
        <Route path="/products/promotions" element={<PromotionsPage />} />
        <Route path="/products/promotions/new" element={<PromotionsPage />} />
        <Route path="/products/promotions/:id/edit" element={<PromotionsPage />} />
      </Route>
      <Route path="/registrations/products" element={<Navigate to="/products" replace />} />
      <Route path="/products/compositions" element={<Navigate to="/products" replace />} />
      <Route element={<PermissionRoute action="viewProductReconciliation" />}>
        <Route path="/products/reconciliation" element={<SupplierReconciliation />} />
        <Route path="/products/reconciliation/suppliers" element={<SupplierReconciliation />} />
      </Route>
      <Route element={<PermissionRoute action="viewProductCategories" />}>
        <Route path="/products/categories" element={<Categories />} />
        <Route path="/products/types" element={<ProductTypes />} />
        <Route
          path="/registrations/product-categories"
          element={<Navigate to="/products/categories" replace />}
        />
        <Route
          path="/registrations/product-types"
          element={<Navigate to="/products/types" replace />}
        />
      </Route>
      <Route element={<PermissionRoute action="viewProductCharacteristics" />}>
        <Route path="/products/characteristics" element={<Variations />} />
        <Route
          path="/registrations/variations"
          element={<Navigate to="/products/characteristics" replace />}
        />
      </Route>
      <Route element={<PermissionRoute action="viewWhatsAppMarketplace" />}>
        <Route path="/registrations/whatsapp-marketplace" element={<WhatsAppMarketplace />} />
      </Route>
      <Route element={<PermissionRoute action="viewMetaCatalog" />}>
        <Route path="/products/meta-catalog" element={<MetaCatalog />} />
        <Route
          path="/registrations/meta-catalog"
          element={<Navigate to="/products/meta-catalog" replace />}
        />
      </Route>
      <Route element={<PermissionRoute action="viewMarketingPosts" />}>
        <Route path="/marketing" element={<MarketingPosts />} />
        <Route path="/marketing/posts" element={<MarketingPosts />} />
        <Route path="/templates/posts" element={<MarketingPosts />} />
      </Route>
      <Route element={<PermissionRoute action="viewChannelCatalog" />}>
        <Route path="/marketing/channel-catalog" element={<ChannelCatalog />} />
      </Route>
      <Route element={<PermissionRoute action="manageSiteElements" />}>
        <Route path="/marketing/site-elements" element={<SiteElementsPage />} />
      </Route>
      <Route element={<PermissionRoute action="manageCatalogImageTemplates" />}>
        <Route
          path="/marketing/image-templates"
          element={<Suspense fallback={fallback}><ImageTemplatesPage /></Suspense>}
        />
      </Route>

      <Route element={<PermissionRoute action="viewStock" />}>
        <Route path="/estoque" element={<Navigate to="/estoque/movimentacoes" replace />} />
      </Route>
      <Route element={<PermissionRoute action="viewStockMovements" />}>
        <Route path="/estoque/movimentacoes" element={<Stock />} />
      </Route>
      <Route element={<PermissionRoute action="viewStockInventory" />}>
        <Route path="/estoque/inventarios" element={<Stock />} />
      </Route>
      <Route element={<PermissionRoute action="viewStockPurchases" />}>
        <Route path="/estoque/pedidos-compra" element={<PurchasesPage />} />
        <Route
          path="/stock/purchases"
          element={<Navigate to="/estoque/pedidos-compra" replace />}
        />
        <Route path="/purchases" element={<Navigate to="/estoque/pedidos-compra" replace />} />
      </Route>
      <Route element={<PermissionRoute action="viewStockReceipts" />}>
        <Route path="/estoque/recebimentos" element={<ReceiptsPage />} />
      </Route>
      <Route path="/estoque/etiquetas" element={<ProductIdentificationLabelRoute />} />
      <Route element={<PermissionRoute action="viewStockLabels" />}>
        <Route
          path="/design/labels"
          element={<Suspense fallback={fallback}><LabelPrinting /></Suspense>}
        />
        <Route
          path="/templates/price-label"
          element={<Suspense fallback={fallback}><LabelPrinting /></Suspense>}
        />
      </Route>
      <Route element={<PermissionRoute action="viewNcmCatalog" />}>
        <Route path="/estoque/ncm" element={<NcmCatalogPage />} />
      </Route>
      <Route element={<PermissionRoute action="viewInboundFiscal" />}>
        <Route path="/estoque/notas-fiscais-entrada" element={<InboundInvoicesPage />} />
      </Route>
      <Route
        path="/estoque/fornecedores"
        element={
          <PermissionRoute action="viewSuppliers">
            <Suppliers />
          </PermissionRoute>
        }
      />
      <Route element={<PermissionRoute action="viewCustomers" />}>
        <Route path="/registrations/customers" element={<Customers />} />
      </Route>
      <Route element={<PermissionRoute action="viewCustomerDesires" />}>
        <Route path="/customers/desires" element={<CustomerDesiresPage />} />
      </Route>
      <Route element={<PermissionRoute action="viewEmployees" />}>
        <Route path="/registrations/employees" element={<Employees />} />
      </Route>
      <Route path="/acessos-e-usuarios" element={<AdminRoute><AccessAndUsersPage /></AdminRoute>} />
      <Route path="/access-and-users" element={<AdminRoute><AccessAndUsersPage /></AdminRoute>} />
      <Route path="/users" element={<AdminRoute><AccessAndUsersPage /></AdminRoute>} />
      <Route path="/profile" element={<ProfilePage />} />

      <Route element={<PermissionRoute action="viewFinancials" />}>
        <Route path="/finance" element={<Navigate to="/finance/transactions" replace />} />
        <Route path="/finance/dashboard" element={<Navigate to="/finance/transactions" replace />} />
      </Route>
      <Route element={<PermissionRoute action="viewFinancePayables" />}>
        <Route path="/finance/payables" element={<Payables />} />
      </Route>
      <Route element={<PermissionRoute action="viewFinanceReceivables" />}>
        <Route path="/finance/receivables" element={<Receivables />} />
      </Route>
      <Route element={<PermissionRoute action="viewFinanceTransactions" />}>
        <Route path="/finance/transactions" element={<Transactions />} />
      </Route>
      <Route element={<PermissionRoute action="viewFinanceSettings" />}>
        <Route path="/finance/settings" element={<FinanceSettings />} />
      </Route>
      <Route
        path="/logistics/assembly-list"
        element={
          <PermissionRoute action="viewAssemblyList">
            <AssemblyListPage />
          </PermissionRoute>
        }
      />
      <Route path="/mobile-app" element={<MobileAppLanding />} />
      <Route path="/system-docs" element={<SystemDocs />} />
      <Route
        path="/academia"
        element={<Suspense fallback={fallback}><AcademiaMorantePage /></Suspense>}
      />
    </>
  );
}
