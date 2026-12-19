import React from 'react';
import OrderHistoryRow from './OrderHistoryRow';
import OrderHistoryCard from './OrderHistoryCard';
import Order, { AssistanceItem, VisibilitySettings } from '../../../../types/order.type';
import { Item } from '../../../../types/items.type';
import { getSettings } from '@/pages/utils/settingsService';
import { useAutoScroll } from '../../../../utils/shared/useAutoScroll';
import { useWindowSize } from '../../../../../hooks/useWindowSize';

import { OrderTableHeader, OrderHistoryFilters } from './OrderTableHeader';
import type {
  OrderFiscalBadgeStatus,
  OrderFiscalBadgeStatuses,
} from '@/pages/utils/nfe/orderFiscalBadgeRules';
import { extractOrderFiscalBadgeProps } from './extractOrderFiscalBadgeProps';
import { useOrderTableColumns } from './useOrderTableColumns';

export interface OrderHistoryTableProps {
  readonly orders: readonly Order[];
  readonly fiscalBadgeStatusByOrderId?: Partial<
    Record<string, OrderFiscalBadgeStatuses | OrderFiscalBadgeStatus>
  >;
  readonly fiscalBadgeLoadingByOrderId?: Partial<Record<string, boolean>>;
  readonly onEdit: (
    order: Order,
    initialStep?: number,
    highlightTemporary?: boolean,
    reconciliationMode?: boolean
  ) => void;
  readonly onViewDetails?: (order: Order) => void;
  readonly onViewFiscalDocument?: (documentId: string, environment: 1 | 2) => void;
  readonly onDelete: (id: string) => void;
  readonly onRestore: (id: string) => void;
  readonly onPermanentDelete: (id: string) => void;
  readonly onAction: (actionKey: string, order: Order) => void;
  readonly onStatusUpdate: (id: string, newStatus: Order['status']) => void;
  readonly visibilitySettings: VisibilitySettings;
  readonly onToggleColumn?: (column: keyof VisibilitySettings) => void;
  readonly showTrash?: boolean;
  readonly filters?: OrderHistoryFilters;
  readonly onSort?: (sortBy: string, sortOrder: 'asc' | 'desc', isMulti: boolean) => void;
  readonly selectedOrders: readonly string[];
  readonly onToggleSelection: (id: string) => void;
  readonly onSelectAll?: () => void;
  readonly onBulkTrash?: () => void;
  readonly onBulkRestore?: () => void;
  readonly onBulkPermanentDelete?: () => void;
  readonly onClearSelection?: () => void;
  readonly onStockCheckUpdate?: (
    id: string,
    value: boolean,
    updatedItems?: readonly Item[],
    updatedAssistanceItems?: readonly AssistanceItem[]
  ) => void;
  readonly highlightOrderId?: string | null;
  readonly onFilterByOrderId?: (id: string) => void;
  readonly onShowPostSaleActions?: (order: Order) => void;
  readonly onIssueNfe?: (order: Order, environment: 1 | 2) => void;
}

const OrderHistoryTable = ({
  orders,
  fiscalBadgeStatusByOrderId,
  fiscalBadgeLoadingByOrderId,
  onEdit,
  onViewDetails,
  onViewFiscalDocument,
  onDelete,
  onRestore,
  onPermanentDelete,
  onAction,
  onStatusUpdate,
  visibilitySettings,
  showTrash,
  filters,
  onSort,
  selectedOrders,
  onToggleSelection,
  onStockCheckUpdate,
  highlightOrderId,
  onFilterByOrderId,
  onShowPostSaleActions,
  onIssueNfe,
}: OrderHistoryTableProps) => {
  const { width } = useWindowSize();
  const isMobile =
    width < 1024 ||
    window.location.search.includes('auth_email') ||
    window.location.pathname.includes('/mobile') ||
    Boolean((window as Window & { ReactNativeWebView?: unknown }).ReactNativeWebView);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const settings = getSettings();

  useAutoScroll(containerRef, {
    direction: 'horizontal',
    threshold:
      (settings as { autoScroll?: { threshold?: number; speed?: number; orderTable?: boolean } })
        .autoScroll?.threshold || 100,
    maxSpeed:
      (settings as { autoScroll?: { threshold?: number; speed?: number; orderTable?: boolean } })
        .autoScroll?.speed || 1,
    enabled: settings.autoScroll?.orderTable ?? false,
  });

  const {
    columnsToRender,
    visibleColumns,
    draggedColumn,
    setDraggedColumn,
    handleDragStart,
    handleDragOver,
    handleDrop,
    getColumnWidth,
  } = useOrderTableColumns(containerRef, visibilitySettings, isMobile);

  // Scroll to highlighted order
  React.useEffect(() => {
    if (highlightOrderId) {
      const element = document.getElementById(`order-row-${highlightOrderId}`);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [highlightOrderId]);

  const isReturnOnly = orders.length > 0 && orders.every((order) => order.orderType === 'return');

  return (
    <div className="flex flex-col gap-4 flex-1 min-h-0">
      {/* View Switcher based on isMobile */}
      {!isMobile ? (
        <div
          ref={containerRef}
          className="overflow-x-auto rounded-xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900/50 transition-colors"
        >
          <table
            className="w-full table-fixed text-left border-collapse"
          >
            <colgroup>
              {visibleColumns.map((column) => (
                <col key={column.key} style={{ width: getColumnWidth(column.key) }} />
              ))}
            </colgroup>
            <OrderTableHeader
              columns={columnsToRender}
              visibilitySettings={visibilitySettings}
              showTrash={showTrash}
              filters={filters}
              onSort={onSort}
              draggedColumn={draggedColumn}
              onDragStart={handleDragStart}
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              onDragEnd={() => setDraggedColumn(null)}
              isReturnOnly={isReturnOnly}
            />
            <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
              {orders.map((order) => {
                const { fiscalCancellationDocuments: _ignored, ...badgeProps } =
                  extractOrderFiscalBadgeProps(
                    fiscalBadgeStatusByOrderId?.[order.id!],
                    Boolean(fiscalBadgeLoadingByOrderId?.[order.id!])
                  );

                return (
                  <OrderHistoryRow
                    key={order.id}
                    order={order}
                    {...badgeProps}
                    onEdit={onEdit}
                    onViewDetails={onViewDetails}
                    onViewFiscalDocument={onViewFiscalDocument}
                    onIssueNfe={onIssueNfe}
                    onDelete={onDelete}
                    onRestore={onRestore}
                    onPermanentDelete={onPermanentDelete}
                    onAction={onAction}
                    onStatusUpdate={onStatusUpdate}
                    visibilitySettings={visibilitySettings}
                    showTrash={showTrash}
                    orderedColumnKeys={columnsToRender.map((c) => c.key as string)}
                    isSelected={selectedOrders.includes(order.id!)}
                    onToggleSelection={() => onToggleSelection(order.id!)}
                    onStockCheckUpdate={onStockCheckUpdate}
                    isHighlighted={highlightOrderId === order.id}
                    id={`order-row-${order.id}`}
                    onFilterByOrderId={onFilterByOrderId}
                    onShowPostSaleActions={onShowPostSaleActions}
                  />
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 auto-rows-max gap-4 pb-4">
          {orders.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-slate-400">
              <i className="bi bi-search text-4xl mb-3 opacity-20" />
              <p className="text-sm font-bold uppercase tracking-widest">
                Nenhum pedido encontrado
              </p>
            </div>
          ) : (
            orders.map((order) => {
              const {
                fiscalReadyToReissueHml: _hml,
                fiscalReadyToReissueProd: _prod,
                ...cardBadgeProps
              } = extractOrderFiscalBadgeProps(
                fiscalBadgeStatusByOrderId?.[order.id!],
                Boolean(fiscalBadgeLoadingByOrderId?.[order.id!])
              );

              return (
                <OrderHistoryCard
                  key={order.id}
                  order={order}
                  {...cardBadgeProps}
                  onEdit={onEdit}
                  onViewDetails={onViewDetails}
                  onViewFiscalDocument={onViewFiscalDocument}
                  onIssueNfe={onIssueNfe}
                  onDelete={onDelete}
                  onRestore={onRestore}
                  onPermanentDelete={onPermanentDelete}
                  onAction={onAction}
                  onStatusUpdate={onStatusUpdate}
                  showTrash={showTrash}
                  isSelected={selectedOrders.includes(order.id!)}
                  onToggleSelection={() => onToggleSelection(order.id!)}
                  onStockCheckUpdate={onStockCheckUpdate}
                  isHighlighted={highlightOrderId === order.id}
                  id={`order-card-${order.id}`}
                  onFilterByOrderId={onFilterByOrderId}
                  onShowPostSaleActions={onShowPostSaleActions}
                />
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

export default OrderHistoryTable;
