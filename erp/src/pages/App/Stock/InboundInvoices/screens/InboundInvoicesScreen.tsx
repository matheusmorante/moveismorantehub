import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useAuth } from '@/context/AuthContext';
import { canPerform } from '@/pages/utils/auth/permissionService';
import { canPrintProductIdentificationLabels, getProfileRoles } from '@/pages/utils/auth/accessRoles';
import { InboundInvoicesHeader, DateFilterConfig } from '../components/InboundInvoicesHeader';
import { InboundInvoicesTable } from '../components/InboundInvoicesTable';
import { InboundInvoiceDetailsModal } from '../modals/InboundInvoiceDetailsModal';
import { InboundDocumentImportModal } from '../modals/InboundDocumentImportModal';
import { ManageInboundInvoiceMappingsModal } from '../modals/ManageInboundInvoiceMappingsModal';
import { InboundPostImportActionModal } from '../modals/InboundPostImportActionModal';
import {
  InboundInvoicesPagination,
  INBOUND_INVOICES_PAGE_SIZE,
} from '../components/InboundInvoicesPagination';
import {
  fetchInboundInvoicesPage,
  subscribeToInboundInvoiceListRefresh,
} from '@/pages/utils/inboundNfe/inboundInvoicesService';
import { InboundInvoice } from '@/pages/utils/inboundNfe/inboundNfeTypes';
import { prepareIdentificationLabelProducts } from '@/pages/App/Stock/LabelPrinting/services/identificationLabelPrefillService';
import { LabelPrintSelectionModal } from '@/pages/App/Products/components/modals/product/LabelPrintSelectionModal';
import type { IdentificationLabelProduct } from '@/pages/App/Stock/LabelPrinting/services/identificationLabelPrefillService';
import { isSalvadosOnlySupplier } from '../../../../../../../shared-utils/productSupplierStockOrigin';

const getCurrentYearMonth = (): string => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
};

const getPreviousYearMonth = (): string => {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
};

const INITIAL_INVOICE_LIST_FALLBACK_MS = 1_500;

export default function InboundInvoicesPage() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const canAccessReceipts = canPerform(
    'viewStockReceipts',
    profile ? getProfileRoles(profile) : []
  );
  const canPrintLabels = canPrintProductIdentificationLabels(profile);
  const [invoices, setInvoices] = useState<InboundInvoice[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState<DateFilterConfig>(() => ({
    mode: 'current_month',
    customMonth: getCurrentYearMonth(),
    startMonth: getPreviousYearMonth(),
    endMonth: getCurrentYearMonth(),
  }));

  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const requestRevision = useRef(0);
  const pendingVisibleLoad = useRef(false);
  const initialLoadStarted = useRef(false);
  const initialLoadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentPageRef = useRef(currentPage);
  currentPageRef.current = currentPage;

  const [selectedInvoice, setSelectedInvoice] = useState<InboundInvoice | null>(null);
  const [selectedMappingInvoice, setSelectedMappingInvoice] = useState<InboundInvoice | null>(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [summaryInvoiceForXmlImport, setSummaryInvoiceForXmlImport] = useState<InboundInvoice | null>(null);
  const [postImportInvoice, setPostImportInvoice] = useState<InboundInvoice | null>(null);
  const [labelPrintProducts, setLabelPrintProducts] = useState<IdentificationLabelProduct[] | null>(null);
  const handleCloseLabelPrintModal = useCallback(() => setLabelPrintProducts(null), []);

  // Global Drag & Drop State
  const [globalDragging, setGlobalDragging] = useState(false);
  const [droppedFile, setDroppedFile] = useState<File | null>(null);

  const loadInvoices = useCallback(
    async (pageToLoad = 1, silent = false) => {
      const revision = ++requestRevision.current;
      if (!silent) {
        pendingVisibleLoad.current = true;
        setIsLoading(true);
      }
      try {
        const res = await fetchInboundInvoicesPage({
          page: pageToLoad,
          pageSize: INBOUND_INVOICES_PAGE_SIZE,
          searchTerm,
          dateFilter,
        });
        if (revision !== requestRevision.current) return;
        setInvoices(res.invoices);
        setTotalCount(res.totalCount);
        setTotalPages(res.totalPages);
        setCurrentPage(res.page);
      } catch (err) {
        if (revision !== requestRevision.current) return;
        console.error('Erro ao carregar notas fiscais de entrada:', err);
        if (!silent) toast.error('Erro ao carregar lista de notas fiscais.');
      } finally {
        if (revision === requestRevision.current && pendingVisibleLoad.current) {
          pendingVisibleLoad.current = false;
          setIsLoading(false);
        }
      }
    },
    [searchTerm, dateFilter]
  );

  const loadInvoicesRef = useRef(loadInvoices);
  loadInvoicesRef.current = loadInvoices;

  useEffect(() => {
    setCurrentPage(1);
    if (initialLoadStarted.current) {
      void loadInvoices(1);
    } else {
      pendingVisibleLoad.current = true;
      setIsLoading(true);
      if (initialLoadTimer.current) clearTimeout(initialLoadTimer.current);
      initialLoadTimer.current = setTimeout(() => {
        initialLoadTimer.current = null;
        if (initialLoadStarted.current) return;
        initialLoadStarted.current = true;
        void loadInvoicesRef.current(1);
      }, INITIAL_INVOICE_LIST_FALLBACK_MS);
    }
    return () => {
      if (initialLoadTimer.current) clearTimeout(initialLoadTimer.current);
      initialLoadTimer.current = null;
      requestRevision.current += 1;
    };
  }, [searchTerm, dateFilter, loadInvoices]);

  useEffect(() => {
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (document.visibilityState === 'hidden') return;
      if (!initialLoadStarted.current) {
        initialLoadStarted.current = true;
        if (initialLoadTimer.current) clearTimeout(initialLoadTimer.current);
        initialLoadTimer.current = null;
        void loadInvoicesRef.current(1);
        return;
      }
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        refreshTimer = null;
        void loadInvoicesRef.current(currentPageRef.current, true);
      }, 450);
    };
    const startInitialLoadOrRefresh = () => {
      if (initialLoadStarted.current) {
        scheduleRefresh();
        return;
      }
      initialLoadStarted.current = true;
      if (initialLoadTimer.current) clearTimeout(initialLoadTimer.current);
      initialLoadTimer.current = null;
      void loadInvoicesRef.current(1);
    };
    const unsubscribe = subscribeToInboundInvoiceListRefresh(scheduleRefresh, startInitialLoadOrRefresh);
    window.addEventListener('focus', scheduleRefresh);
    document.addEventListener('visibilitychange', scheduleRefresh);

    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      unsubscribe();
      window.removeEventListener('focus', scheduleRefresh);
      document.removeEventListener('visibilitychange', scheduleRefresh);
    };
  }, []);

  const handlePageChange = (newPage: number) => {
    if (newPage < 1 || newPage > totalPages || newPage === currentPage) return;
    void loadInvoices(newPage);
  };

  const handleCloseMappingModal = () => {
    setSelectedMappingInvoice(null);
    void loadInvoices(currentPage);
  };

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.types.includes('Files')) {
      setGlobalDragging(true);
    }
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget === e.target) {
      setGlobalDragging(false);
    }
  }, []);

  const cancelGlobalDrag = useCallback(() => {
    setGlobalDragging(false);
    setDroppedFile(null);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setGlobalDragging(false);

    const file = e.dataTransfer.files?.[0];
    if (file && (file.name.toLowerCase().endsWith('.xml') || file.type.includes('xml'))) {
      setSummaryInvoiceForXmlImport(null);
      setDroppedFile(file);
      setIsImportModalOpen(true);
    } else if (file) {
      toast.error('Formato inválido. Arraste apenas o arquivo XML da NF-e.');
    }
  }, []);

  const handleDownloadXml = (invoice: InboundInvoice) => {
    if (!invoice.rawXml) return toast.info('XML completo não armazenado para esta nota.');
    const blob = new Blob([invoice.rawXml], { type: 'application/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NFe_${invoice.nfeKey}.xml`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleGenerateReceipt = (invoice: InboundInvoice) => {
    if (isSalvadosOnlySupplier(invoice.supplierStockOrigins)) return;
    const params = new URLSearchParams({ inboundKey: invoice.nfeKey });
    navigate(`/estoque/recebimentos?${params.toString()}`);
  };

  const handlePrintIdentificationLabels = async (invoice: InboundInvoice) => {
    if (!canPrintLabels) return toast.error('Seu usuário não tem acesso à impressão de etiquetas.');
    try {
      const references = (invoice.items || []).flatMap((item) => {
        if (item.linkMode === 'not_applicable') return [];
        if (item.linkMode === 'composition' && item.compositionLinks?.length) {
          return item.compositionLinks.map((link) => ({
            productId: link.productId,
            variationId: link.variationId,
            quantity: item.quantity * link.quantityMultiplier,
          }));
        }
        return item.matchedProductId
          ? [
              {
                productId: item.matchedProductId,
                variationId: item.matchedVariationId,
                quantity: item.quantity,
              },
            ]
          : [];
      });
      const batchProducts = await prepareIdentificationLabelProducts(references);
      setLabelPrintProducts(batchProducts);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível preparar as etiquetas desta NF-e.'
      );
    }
  };

  return (
    <div
      className="flex flex-col relative min-h-screen"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {globalDragging && (
        <div className="pointer-events-auto fixed inset-0 z-[999999] flex items-center justify-center bg-blue-900/40 backdrop-blur-sm animate-in fade-in">
          <button
            type="button"
            aria-label="Cancelar arraste do XML"
            onClick={cancelGlobalDrag}
            className="absolute inset-0 z-0 cursor-default border-0 bg-transparent p-0 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-4 rounded-3xl border-[6px] border-dashed border-blue-500"
          />
          <div className="relative z-10 flex flex-col items-center justify-center bg-white dark:bg-slate-900 p-8 rounded-2xl shadow-2xl">
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-blue-100 text-blue-600 dark:bg-blue-900/50 dark:text-blue-400 mb-4 animate-bounce">
              <i className="bi bi-cloud-arrow-up-fill text-4xl" />
            </div>
            <h2 className="text-2xl font-black text-slate-800 dark:text-slate-100 mb-2">
              Solte o XML da Nota Fiscal Aqui
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Solte o XML para importar ou clique no fundo azul para cancelar.
            </p>
          </div>
        </div>
      )}

      <InboundInvoicesHeader
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        dateFilter={dateFilter}
        onDateFilterChange={setDateFilter}
        onOpenAddInvoice={() => {
          setSummaryInvoiceForXmlImport(null);
          setIsImportModalOpen(true);
        }}
        onSyncSuccess={() => void loadInvoices(currentPage)}
      />

      <InboundInvoicesTable
        invoices={invoices}
        onViewDetails={setSelectedInvoice}
        onDownloadXml={handleDownloadXml}
        onImportSummaryXml={(invoice) => {
          setSummaryInvoiceForXmlImport(invoice);
          setIsImportModalOpen(true);
        }}
        onManageMappings={setSelectedMappingInvoice}
        canAccessReceipts={canAccessReceipts}
        onGenerateReceipt={handleGenerateReceipt}
        canPrintIdentificationLabels={canPrintLabels}
        onPrintIdentificationLabels={handlePrintIdentificationLabels}
      />

      <InboundInvoicesPagination
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={totalCount}
        onPageChange={handlePageChange}
        loading={isLoading}
      />

      <InboundInvoiceDetailsModal
        invoice={selectedInvoice}
        onClose={() => setSelectedInvoice(null)}
      />

      <ManageInboundInvoiceMappingsModal
        isOpen={Boolean(selectedMappingInvoice)}
        invoice={selectedMappingInvoice}
        canAccessReceipts={canAccessReceipts}
        onClose={handleCloseMappingModal}
        onSaveSuccess={() => undefined}
        onGenerateReceipt={(invoice) => {
          handleCloseMappingModal();
          handleGenerateReceipt(invoice);
        }}
      />

      <InboundDocumentImportModal
        isOpen={isImportModalOpen}
        initialFile={droppedFile}
        summaryInvoice={summaryInvoiceForXmlImport}
        onClose={() => {
          setIsImportModalOpen(false);
          setDroppedFile(null);
          setSummaryInvoiceForXmlImport(null);
        }}
        onImportSuccess={(savedInvoice) => {
          void loadInvoices(currentPage);
          setPostImportInvoice(savedInvoice);
          setDroppedFile(null);
        }}
      />

      <InboundPostImportActionModal
        isOpen={Boolean(postImportInvoice)}
        invoice={postImportInvoice}
        onClose={() => setPostImportInvoice(null)}
        onManageMappings={() => {
          const targetInvoice = postImportInvoice;
          setPostImportInvoice(null);
          if (targetInvoice) {
            setSelectedMappingInvoice(targetInvoice);
          }
        }}
      />

      {labelPrintProducts?.length ? (
        <LabelPrintSelectionModal
          isOpen
          onClose={handleCloseLabelPrintModal}
          initialProduct={labelPrintProducts[0]}
          initialProducts={labelPrintProducts}
          labelType="identification"
        />
      ) : null}
    </div>
  );
}
