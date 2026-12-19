import { useCallback, useEffect, useRef, useState } from 'react';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import {
  erpReportPrepareFormSchema,
  salesReportSaleItemsSchema,
} from '../../../../../../../shared-utils/salesReportFormSchemas';
import { mappedCsvItems } from '../utils/reportCsvInput';
import type { SaleItem } from '../utils/salesReportCalculations';
import {
  normalizeSavedReportProducts,
  normalizeSavedReportResults,
} from '../utils/savedSalesReportHydration';
import { useReportViewFilterEffects } from './useReportViewFilterEffects';

interface UseReportViewSyncParams {
  id: string | undefined;
  isPublicMode: boolean;
  sessionKey: string;
  searchParams: URLSearchParams;
  setSearchParams: (next: Record<string, string>, options?: { replace?: boolean }) => void;
  getReport: (reportId: string) => Promise<any>;
  getProductMappings: () => Promise<Record<string, string> | false>;
  saveReportConfig: (reportId: string, config: any, isCurrent: () => boolean) => Promise<any>;
  fetchReportItems: (config: any, mappings: Record<string, string>) => Promise<SaleItem[] | false>;
  updateReport: (
    reportId: string,
    name: string,
    source: 'erp' | 'csv',
    config: any,
    reportData?: any
  ) => Promise<any>;
  calculateABC: (...args: any[]) => any;
  applyFilters: (values: any, config: any) => void;
  monthCount: number;
  setMonthCount: (value: number) => void;
  setTotalProfit: (value: number) => void;
  setAvgProfitPerItem: (value: number) => void;
  setAvgTurnoverPerItem: (value: number) => void;
  setResults: (value: any[]) => void;
  setRawResults: (value: any[]) => void;
  reportStartDate: Date | null;
  reportEndDate: Date | null;
  setReportStartDate: (value: Date | null) => void;
  setReportEndDate: (value: Date | null) => void;
  allProducts: any[];
  setAllProducts: (value: any[]) => void;
  reportName: string;
  setReportName: (value: string) => void;
  reportType: 'abc' | 'matrix';
  setReportType: (value: 'abc' | 'matrix') => void;
  abcBasis: 'revenue' | 'profit';
  setAbcBasis: (value: 'revenue' | 'profit') => void;
  reportSource: 'erp' | 'csv';
  setReportSource: (value: 'erp' | 'csv') => void;
  reportConfig: any;
  setReportConfig: (value: any) => void;
  selectedSuppliers: string[];
  setSelectedSuppliers: (value: string[]) => void;
  searchTerm: string;
  setSearchTerm: (value: string) => void;
  minProfit: number;
  setMinProfit: (value: number) => void;
  maxProfit: number;
  setMaxProfit: (value: number) => void;
  sortConfig: { key: string; direction: 'asc' | 'desc' };
  setSortConfig: (value: { key: string; direction: 'asc' | 'desc' }) => void;
  setIsConfigOpen: (value: boolean) => void;
  setIsExclusionOpen: (value: boolean) => void;
  setIsReferenceOpen: (value: boolean) => void;
}

export function useReportViewSync(params: UseReportViewSyncParams) {
  const {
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
  } = params;

  const [updating, setUpdating] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [filterSaveError, setFilterSaveError] = useState('');
  const [filterRetry, setFilterRetry] = useState(0);
  const [, setProductMappings] = useState<Record<string, string>>({});

  const updateBusyRef = useRef(false);
  const currentSession = useRef(sessionKey);
  currentSession.current = sessionKey;
  const mountedRef = useRef(true);
  const filterJobRef = useRef<Promise<unknown>>(Promise.resolve());
  const configRef = useRef(reportConfig);
  configRef.current = reportConfig;
  const filterRef = useRef({ suppliers: selectedSuppliers, minProfit, maxProfit, search: searchTerm });
  filterRef.current = { suppliers: selectedSuppliers, minProfit, maxProfit, search: searchTerm };
  const confirmedFiltersRef = useRef('');
  const urlRef = useRef(searchParams);
  urlRef.current = searchParams;

  const updateForm = useZodForm(erpReportPrepareFormSchema, {
    name: reportName,
    source: reportSource,
    config: reportConfig || {},
    csvData: [],
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchProductMappings = useCallback(async () => {
    const submittedSession = sessionKey;
    const mappings = await getProductMappings();
    if (mappings && mountedRef.current && currentSession.current === submittedSession) {
      setProductMappings(mappings);
    }
    return mappings;
  }, [getProductMappings, sessionKey]);

  useEffect(() => {
    void fetchProductMappings();
  }, [fetchProductMappings]);

  const loadReport = useCallback(
    async (reportId: string) => {
      const submittedSession = sessionKey;
      const data = await getReport(reportId);
      if (!mountedRef.current || currentSession.current !== submittedSession) return false;
      if (data) {
        const rd = data.report_data;
        setValidationError('');
        setFilterSaveError('');
        setReportName(data.name);
        if (data.source === 'erp' || data.source === 'csv') setReportSource(data.source);
        configRef.current = data.config;
        setReportConfig(data.config);
        const {
          monthCount: mCount,
          avgProfitPerItem: aProfit,
          avgTurnoverPerItem: aTurnover,
          results: resultsWithMonthly,
        } = normalizeSavedReportResults(rd);

        setRawResults(resultsWithMonthly);
        setResults(resultsWithMonthly);
        setMonthCount(mCount);
        setAvgProfitPerItem(aProfit);
        setAvgTurnoverPerItem(aTurnover);

        const enrichedAllProducts = normalizeSavedReportProducts(
          rd.allProducts,
          resultsWithMonthly,
          mCount,
          aProfit,
          aTurnover
        );

        setAllProducts(enrichedAllProducts);
        setTotalProfit(rd.totalProfit);
        setAbcBasis(data.config?.abcBasis || 'revenue');

        const savedFilters = data.config.filters || {};
        const urlParams = urlRef.current;
        const nextFilters = {
          suppliers: urlParams.has('s')
            ? (urlParams.get('s') || '').split(',').filter(Boolean)
            : savedFilters.suppliers ||
              (Array.from(new Set(resultsWithMonthly.map((row: any) => row.supplier))) as string[]),
          minProfit: urlParams.has('minP') ? Number(urlParams.get('minP')) : savedFilters.minProfit ?? 0,
          maxProfit: urlParams.has('maxP') ? Number(urlParams.get('maxP')) : savedFilters.maxProfit ?? 0,
          search: urlParams.has('q') ? urlParams.get('q') || '' : savedFilters.search || '',
        };
        confirmedFiltersRef.current = JSON.stringify({
          suppliers: savedFilters.suppliers || nextFilters.suppliers,
          minProfit: savedFilters.minProfit ?? 0,
          maxProfit: savedFilters.maxProfit ?? 0,
          search: savedFilters.search || '',
        });
        filterRef.current = nextFilters;
        setSelectedSuppliers(nextFilters.suppliers);
        setMinProfit(nextFilters.minProfit);
        setMaxProfit(nextFilters.maxProfit);
        setSearchTerm(nextFilters.search);
        setReportType(urlParams.has('type') ? (urlParams.get('type') as 'abc' | 'matrix') : 'abc');
        setAbcBasis(
          urlParams.has('basis')
            ? (urlParams.get('basis') as 'revenue' | 'profit')
            : data.config.abcBasis || 'revenue'
        );
        setSortConfig({
          key: urlParams.get('sortK') || 'accumulatedPercentage',
          direction: (urlParams.get('sortD') as 'asc' | 'desc') || 'asc',
        });

        setReportStartDate(rd.reportStartDate ? new Date(rd.reportStartDate) : null);
        setReportEndDate(rd.reportEndDate ? new Date(rd.reportEndDate) : null);
      }
      return data;
    },
    [
      getReport,
      sessionKey,
      setRawResults,
      setResults,
      setMonthCount,
      setAvgProfitPerItem,
      setAvgTurnoverPerItem,
      setAllProducts,
      setTotalProfit,
      setReportStartDate,
      setReportEndDate,
      setReportName,
      setReportSource,
      setReportConfig,
      setAbcBasis,
      setSelectedSuppliers,
      setMinProfit,
      setMaxProfit,
      setSearchTerm,
      setReportType,
      setSortConfig,
    ]
  );

  useEffect(() => {
    setReportName('');
    setReportConfig(null);
    setRawResults([]);
    setResults([]);
    setAllProducts([]);
    setTotalProfit(0);
    setIsConfigOpen(false);
    setIsExclusionOpen(false);
    setIsReferenceOpen(false);
    if (id) void loadReport(id);
  }, [
    id,
    loadReport,
    setRawResults,
    setResults,
    setAllProducts,
    setTotalProfit,
    setReportName,
    setReportConfig,
    setIsConfigOpen,
    setIsExclusionOpen,
    setIsReferenceOpen,
  ]);

  useEffect(() => {
    if (
      reportStartDate &&
      reportEndDate &&
      !isNaN(reportStartDate.getTime()) &&
      !isNaN(reportEndDate.getTime())
    ) {
      const months =
        (reportEndDate.getFullYear() - reportStartDate.getFullYear()) * 12 +
        (reportEndDate.getMonth() - reportStartDate.getMonth()) +
        1;
      if (months !== monthCount && months > 0) {
        setMonthCount(months);
      }
    }
  }, [reportStartDate, reportEndDate, monthCount, setMonthCount]);

  const handleUpdateReport = async (newConfig: any) => {
    if (updateBusyRef.current || isPublicMode || !id) return false;
    updateBusyRef.current = true;
    setUpdating(true);
    setValidationError('');
    const submittedSession = sessionKey;
    const isCurrent = () => mountedRef.current && currentSession.current === submittedSession;
    try {
      await filterJobRef.current;
      if (!isCurrent()) return false;
      return await updateForm.validateAndRun(
        { ...newConfig, config: { ...newConfig.config, filters: filterRef.current } },
        async (parsed) => {
          const mappings = await fetchProductMappings();
          if (!isCurrent() || mappings === false) return false;
          let items: SaleItem[] | false;
          if (parsed.source === 'erp') items = await fetchReportItems(parsed.config, mappings);
          else if (parsed.csvData.length) items = mappedCsvItems(parsed.csvData, parsed.config);
          else {
            const receipt = salesReportSaleItemsSchema.safeParse(
              allProducts.map((product) => ({
                date: reportStartDate || reportEndDate || new Date(),
                product: product.product,
                supplier: product.supplier || 'N/A',
                quantity: product.qty,
                salesValue: product.rev,
                cost: product.cost,
                profit: product.profit,
              }))
            );
            if (!receipt.success) {
              setValidationError(
                'O relatório antigo não possui todos os valores de origem. Anexe o CSV para recalcular.'
              );
              return false;
            }
            items = receipt.data;
          }
          if (!isCurrent() || items === false) return false;
          if (!items.length) {
            setValidationError('Nenhum dado encontrado para recalcular o relatório.');
            return false;
          }
          const reportData = calculateABC(
            items,
            parsed.config.abcBasis,
            true,
            parsed.config,
            mappings,
            monthCount
          );
          const saved = await updateReport(id, parsed.name, parsed.source, parsed.config, reportData);
          if (!isCurrent() || !saved) return false;
          setReportName(saved.name);
          setReportConfig(saved.config);
          configRef.current = saved.config;
          setRawResults(saved.report_data.results);
          setResults(saved.report_data.results);
          setAllProducts(saved.report_data.allProducts);
          setTotalProfit(saved.report_data.totalProfit);
          setMonthCount(saved.report_data.monthCount || 1);
          setAvgProfitPerItem(saved.report_data.avgProfitPerItem);
          setAvgTurnoverPerItem(saved.report_data.avgTurnoverPerItem);
          setReportStartDate(
            saved.report_data.reportStartDate ? new Date(saved.report_data.reportStartDate) : null
          );
          setReportEndDate(
            saved.report_data.reportEndDate ? new Date(saved.report_data.reportEndDate) : null
          );
          confirmedFiltersRef.current = JSON.stringify(parsed.config.filters);
          setIsConfigOpen(false);
          setIsExclusionOpen(false);
          return true;
        },
        (errors) =>
          setValidationError(Object.values(flattenFormErrors(errors))[0] || 'Confira a configuração.')
      );
    } catch (failure) {
      if (isCurrent())
        setValidationError(
          failure instanceof Error ? failure.message : 'Não foi possível atualizar o relatório.'
        );
      return false;
    } finally {
      updateBusyRef.current = false;
      if (mountedRef.current) setUpdating(false);
    }
  };

  useReportViewFilterEffects({
    id,
    isPublicMode,
    updating,
    sessionKey,
    searchParams,
    setSearchParams,
    saveReportConfig,
    applyFilters,
    reportConfig,
    setReportConfig,
    selectedSuppliers,
    minProfit,
    maxProfit,
    searchTerm,
    reportType,
    abcBasis,
    sortConfig,
    filterRetry,
    currentSession,
    mountedRef,
    updateBusyRef,
    filterJobRef,
    configRef,
    confirmedFiltersRef,
    urlRef,
    setValidationError,
    setFilterSaveError,
  });

  return {
    updating,
    validationError,
    filterSaveError,
    setFilterRetry,
    updateBusyRef,
    configRef,
    loadReport,
    handleUpdateReport,
  };
}
