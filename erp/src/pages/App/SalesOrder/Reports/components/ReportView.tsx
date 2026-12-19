import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import ItemExclusionModal from '../modals/ItemExclusionModal';
import ProductReferenceModal from '../modals/ProductReferenceModal';
import ReportConfigModal from '../modals/ReportConfigModal';
import { useSalesReport } from '../hooks/useSalesReport';
import type { ABCResult } from '../utils/salesReportCalculations';
import { sortSalesReportResults } from '../utils/sortSalesReportResults';
import { ReportAbcChart } from './ReportAbcChart';
import { ReportAbcResultsTable } from './ReportAbcResultsTable';
import { deriveReportAbcChartData } from './reportChartData';
import ReportFiltersSidebar from './ReportFiltersSidebar';
import { ReportHeader } from './ReportHeader';
import { ReportMatrixAnalysis } from './ReportMatrixAnalysis';
import ReportProductDetailModal from './ReportProductDetailModal';
import { deriveReportRefinementMetrics } from './reportSupplierMetrics';
import SupplierPerformanceView from './SupplierPerformanceView';
import { useReportViewSync } from './useReportViewSync';

const ReportView = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const isPublicMode = location.pathname.startsWith('/public/');
  const {
    totalProfit,
    setTotalProfit,
    monthCount,
    setMonthCount,
    avgProfitPerItem,
    setAvgProfitPerItem,
    avgTurnoverPerItem,
    setAvgTurnoverPerItem,
    results,
    setResults,
    rawResults,
    setRawResults,
    applyFilters,
    loading,
    error,
    sessionKey,
    getReport,
    getProductMappings,
    saveReportConfig,
    fetchReportItems,
    updateReport,
    calculateABC,
    reportStartDate,
    reportEndDate,
    setReportStartDate,
    setReportEndDate,
    allProducts,
    setAllProducts,
  } = useSalesReport(id || '', isPublicMode);

  const [reportName, setReportName] = useState('');
  const [viewMode, setViewMode] = useState<'product' | 'supplier'>('product');
  const [reportType, setReportType] = useState<'abc' | 'matrix'>('abc');
  const [showFilters, setShowFilters] = useState(false);
  const [abcBasis, setAbcBasis] = useState<'revenue' | 'profit'>('revenue');
  const [reportSource, setReportSource] = useState<'erp' | 'csv'>('erp');
  const [reportConfig, setReportConfig] = useState<any>(null);

  const [selectedSuppliers, setSelectedSuppliers] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [minProfit, setMinProfit] = useState<number>(0);
  const [maxProfit, setMaxProfit] = useState<number>(0);

  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' }>({
    key: 'accumulatedPercentage',
    direction: 'asc',
  });
  const [hoveredResult, setHoveredResult] = useState<ABCResult | null>(null);
  const [isExclusionOpen, setIsExclusionOpen] = useState(false);
  const [isReferenceOpen, setIsReferenceOpen] = useState(false);

  const {
    updating,
    validationError,
    filterSaveError,
    setFilterRetry,
    updateBusyRef,
    configRef,
    loadReport,
    handleUpdateReport,
  } = useReportViewSync({
    id,
    isPublicMode,
    sessionKey,
    searchParams,
    setSearchParams,
    getReport,
    getProductMappings,
    saveReportConfig,
    fetchReportItems,
    updateReport,
    calculateABC,
    applyFilters,
    monthCount,
    setMonthCount,
    setTotalProfit,
    setAvgProfitPerItem,
    setAvgTurnoverPerItem,
    setResults,
    setRawResults,
    reportStartDate,
    reportEndDate,
    setReportStartDate,
    setReportEndDate,
    allProducts,
    setAllProducts,
    reportName,
    setReportName,
    reportType,
    setReportType,
    abcBasis,
    setAbcBasis,
    reportSource,
    setReportSource,
    reportConfig,
    setReportConfig,
    selectedSuppliers,
    setSelectedSuppliers,
    searchTerm,
    setSearchTerm,
    minProfit,
    setMinProfit,
    maxProfit,
    setMaxProfit,
    sortConfig,
    setSortConfig,
    setIsConfigOpen,
    setIsExclusionOpen,
    setIsReferenceOpen,
  });

  const handleRowClick = (res: ABCResult) => {
    setHoveredResult(res);
  };

  const handleCloseModal = () => {
    setHoveredResult(null);
  };

  const handleShareWhatsApp = () => {
    const REAL_URL = 'https://morantehub.vercel.app';
    const publicUrl = `${REAL_URL}/public/report/${id}${location.search}`;
    const text = `📊 *Análise Estratégica MoranteHub*\n\nConfira o relatório: *${reportName}*\n\n🔗 Acesse aqui: ${publicUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  const sortedResults = useMemo(
    () => sortSalesReportResults(results, sortConfig, monthCount),
    [results, sortConfig, monthCount]
  );

  const handleSort = (key: string) => {
    setSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc',
    }));
  };

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('print') === 'true' && !loading && results.length > 0) {
      const timer = setTimeout(() => {
        window.print();
        navigate(location.pathname, { replace: true });
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [location.search, location.pathname, navigate, loading, results.length]);

  const allSuppliers = useMemo(() => {
    const suppliers = Array.from(new Set(allProducts.map((r) => r.supplier)));
    return suppliers.sort();
  }, [allProducts]);

  const chartData = useMemo(
    () => deriveReportAbcChartData(results, abcBasis, monthCount),
    [results, abcBasis, monthCount]
  );

  const refinementMetrics = useMemo(
    () => deriveReportRefinementMetrics(allProducts, selectedSuppliers, reportConfig?.excludedItems),
    [allProducts, selectedSuppliers, reportConfig?.excludedItems]
  );

  if (loading && !reportName) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-10">
        <div className="w-16 h-16 border-4 border-indigo-600/30 border-t-indigo-600 rounded-full animate-spin mb-6" />
        <p className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400 dark:text-slate-500 animate-pulse">
          Carregando Dados Estratégicos...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      <ReportHeader
        isPublicMode={isPublicMode}
        reportName={reportName}
        reportSource={reportSource}
        totalProfit={totalProfit}
        monthCount={monthCount}
        reportStartDate={reportStartDate}
        reportEndDate={reportEndDate}
        avgTurnoverPerItem={avgTurnoverPerItem}
        avgProfitPerItem={avgProfitPerItem}
        viewMode={viewMode}
        setViewMode={setViewMode}
        reportType={reportType}
        setReportType={setReportType}
        abcBasis={abcBasis}
        setAbcBasis={setAbcBasis}
        showFilters={showFilters}
        onToggleFilters={() => setShowFilters(!showFilters)}
        onShareWhatsApp={handleShareWhatsApp}
        onOpenConfig={() => setIsConfigOpen(true)}
      />

      {(validationError || filterSaveError || error) && (
        <div role="alert" className="px-6 py-3 text-red-600">
          {validationError || filterSaveError || error}{' '}
          {filterSaveError ? (
            <button disabled={updating} onClick={() => setFilterRetry((value) => value + 1)}>
              Tentar salvar filtros
            </button>
          ) : (
            <button disabled={loading || updating} onClick={() => id && loadReport(id)}>
              Carregar relatório
            </button>
          )}
        </div>
      )}
      {(loading || updating) && (
        <p role="status" className="px-6 py-2 text-indigo-600">
          Consultando e confirmando o relatório...
        </p>
      )}
      <main className="flex-1 flex overflow-hidden">
        <div className="flex-1 overflow-y-auto p-6 lg:p-10 custom-scrollbar">
          <div className="max-w-[1600px] mx-auto flex flex-col gap-8">
            {viewMode === 'product' ? (
              reportType === 'abc' ? (
                <>
                  <ReportAbcChart
                    chartData={chartData}
                    analyzedItemCount={refinementMetrics.active}
                  />

                  <ReportAbcResultsTable
                    sortedResults={sortedResults}
                    monthCount={monthCount}
                    sortConfig={sortConfig}
                    onSort={handleSort}
                    onRowClick={handleRowClick}
                  />
                </>
              ) : (
                <ReportMatrixAnalysis
                  results={results}
                  rawResults={rawResults}
                  totalProfit={totalProfit}
                  avgProfitPerItem={avgProfitPerItem}
                  avgTurnoverPerItem={avgTurnoverPerItem}
                  monthCount={monthCount}
                  refinementMetrics={refinementMetrics}
                  onSelectResult={handleRowClick}
                />
              )
            ) : (
              <SupplierPerformanceView results={results} monthCount={monthCount} />
            )}
          </div>
        </div>

        <ReportFiltersSidebar
          showFilters={showFilters}
          onClose={() => setShowFilters(false)}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          minProfit={minProfit}
          setMinProfit={setMinProfit}
          maxProfit={maxProfit}
          setMaxProfit={setMaxProfit}
          selectedSuppliers={selectedSuppliers}
          setSelectedSuppliers={setSelectedSuppliers}
          allSuppliers={allSuppliers}
          refinementMetrics={refinementMetrics}
          onOpenItemExclusion={() => setIsExclusionOpen(true)}
          onOpenProductReference={() => setIsReferenceOpen(true)}
          sortConfig={sortConfig}
          handleSort={handleSort}
        />
      </main>

      <ReportConfigModal
        isOpen={isConfigOpen}
        onClose={() => {
          if (!updateBusyRef.current) setIsConfigOpen(false);
        }}
        onSave={handleUpdateReport}
        initialConfig={reportConfig}
        initialSource={reportSource}
        initialName={reportName}
        initialExcludedItems={reportConfig?.excludedItems || []}
        availableItems={rawResults.map((r) => ({
          product: r.product,
          qty: r.totalQuantity,
          profit: r.totalProfit,
          supplier: r.supplier,
        }))}
        loading={loading || updating}
      />

      <ItemExclusionModal
        isOpen={isExclusionOpen}
        onClose={() => {
          if (!updateBusyRef.current) setIsExclusionOpen(false);
        }}
        items={allProducts.filter(
          (i) => selectedSuppliers.includes(i.supplier || 'N/A') || selectedSuppliers.length === 0
        )}
        initialExcludedItems={reportConfig?.excludedItems || []}
        onConfirm={(nextExcluded: string[]) =>
          handleUpdateReport({
            name: reportName,
            source: reportSource,
            config: { ...configRef.current, excludedItems: nextExcluded },
          })
        }
        loading={updating}
      />

      <ProductReferenceModal
        readOnly={isPublicMode}
        contextKey={sessionKey}
        isOpen={isReferenceOpen}
        onClose={() => setIsReferenceOpen(false)}
        availableProducts={rawResults.map((i) => ({ name: i.product, supplier: i.supplier || '' }))}
      />

      {hoveredResult && (
        <ReportProductDetailModal
          result={hoveredResult}
          monthCount={monthCount}
          onClose={handleCloseModal}
        />
      )}
    </div>
  );
};

export default ReportView;
