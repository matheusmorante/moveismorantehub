import React from 'react';
import type { VisibilitySettings } from '../../../../types/order.type';
import { COLUMNS_DEF, type ColumnDef } from './OrderTableHeader';

const FIXED_COLUMN_WIDTHS: Record<string, string> = {
  id: '6rem',
  orderDate: '7rem',
  deliveryDate: '16rem',
  totalValue: '8rem',
  actions: '4rem',
};

const FALLBACK_COLUMN_WIDTH_SHARES: Record<string, number> = {
  id: 10,
  orderDate: 14,
  customer: 26,
  totalValue: 14,
  actions: 8,
};

export function useOrderTableColumns(
  containerRef: React.RefObject<HTMLDivElement | null>,
  visibilitySettings: VisibilitySettings,
  isMobile: boolean
) {
  const [tableDimensions, setTableDimensions] = React.useState({ containerWidth: 0, remSize: 16 });

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateDimensions = () => {
      const next = {
        containerWidth: container.clientWidth,
        remSize: Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16,
      };
      setTableDimensions((current) =>
        current.containerWidth === next.containerWidth && current.remSize === next.remSize
          ? current
          : next
      );
    };

    updateDimensions();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateDimensions);
      return () => window.removeEventListener('resize', updateDimensions);
    }

    const observer = new ResizeObserver(updateDimensions);
    observer.observe(container);
    return () => observer.disconnect();
  }, [containerRef, isMobile]);

  const [orderedColumns, setOrderedColumns] = React.useState<ColumnDef[]>(() => {
    const savedOrder = localStorage.getItem('order_table_column_order');
    if (savedOrder) {
      try {
        const keys = JSON.parse(savedOrder) as string[];
        const savedColumns = keys
          .map((key) => COLUMNS_DEF.find((c) => c.key === key)!)
          .filter(Boolean);
        const savedKeys = new Set(savedColumns.map((column) => column.key));
        const missingColumns = COLUMNS_DEF.filter((column) => !savedKeys.has(column.key));
        return savedColumns.length > 0 ? [...savedColumns, ...missingColumns] : COLUMNS_DEF;
      } catch {
        return COLUMNS_DEF;
      }
    }
    return COLUMNS_DEF;
  });

  const [draggedColumn, setDraggedColumn] = React.useState<string | null>(null);
  const columnsToRender = orderedColumns.length > 0 ? orderedColumns : COLUMNS_DEF;
  const visibleColumns = columnsToRender.filter(
    (column) => visibilitySettings[column.key] !== false
  );
  const flexibleColumnKey = visibleColumns.some((column) => column.key === 'customer')
    ? 'customer'
    : visibleColumns[visibleColumns.length - 1]?.key;
  const fixedColumnWidthPx = visibleColumns
    .filter((column) => column.key !== flexibleColumnKey)
    .reduce(
      (total, column) =>
        total +
        (Number.parseFloat(FIXED_COLUMN_WIDTHS[column.key] || '0') || 0) * tableDimensions.remSize,
      0
    );
  const flexibleColumnWidthPx = Math.max(0, tableDimensions.containerWidth - fixedColumnWidthPx);
  const hasScheduleColumn = visibleColumns.some((column) => column.key === 'deliveryDate');
  const fallbackWidthTotal = visibleColumns.reduce(
    (total, column) => total + (FALLBACK_COLUMN_WIDTH_SHARES[column.key] ?? 12),
    0
  );

  React.useEffect(() => {
    localStorage.setItem(
      'order_table_column_order',
      JSON.stringify(columnsToRender.map((c) => c.key))
    );
  }, [orderedColumns, columnsToRender]);

  const handleDragStart = (e: React.DragEvent, key: string) => {
    setDraggedColumn(key);
    e.dataTransfer.setData('columnKey', key);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e: React.DragEvent, targetKey: string) => {
    e.preventDefault();
    const draggedKey = e.dataTransfer.getData('columnKey');
    if (draggedKey === targetKey) return;

    const newOrder = [...orderedColumns];
    const draggedIdx = newOrder.findIndex((c) => c.key === draggedKey);
    const targetIdx = newOrder.findIndex((c) => c.key === targetKey);

    const [removed] = newOrder.splice(draggedIdx, 1);
    newOrder.splice(targetIdx, 0, removed);

    setOrderedColumns(newOrder);
    setDraggedColumn(null);
  };

  const getColumnWidth = (key: string) =>
    hasScheduleColumn
      ? key === flexibleColumnKey
        ? `${flexibleColumnWidthPx}px`
        : FIXED_COLUMN_WIDTHS[key]
      : `${((FALLBACK_COLUMN_WIDTH_SHARES[key] ?? 12) / fallbackWidthTotal) * 100}%`;

  return {
    columnsToRender,
    visibleColumns,
    draggedColumn,
    setDraggedColumn,
    handleDragStart,
    handleDragOver,
    handleDrop,
    getColumnWidth,
  };
}
