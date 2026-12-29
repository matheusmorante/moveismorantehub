import { lazy } from 'react';

export const SiteElementsPage = lazy(() => import('../pages/App/Marketing/SiteElements'));
export const ImageTemplatesPage = lazy(() => import('../pages/App/Marketing/ImageTemplates'));
export const SalesOrderReports = lazy(() => import('../pages/App/SalesOrder/Reports/Index'));
export const LabelPrinting = lazy(() => import('../pages/App/Stock/LabelPrinting/Index'));
export const SalesOrderReportView = lazy(
  () => import('../pages/App/SalesOrder/Reports/components/ReportView')
);
export const CustomerSupport = lazy(() => import('../pages/App/CustomerSupport/Index'));
export const AcademiaMorantePage = lazy(() => import('../pages/App/Academy/Index'));
export const RoomPlannerPage = lazy(() => import('../pages/App/RoomPlanner'));
