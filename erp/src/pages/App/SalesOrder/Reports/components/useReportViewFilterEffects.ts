import type React from 'react';
import { useEffect, useRef } from 'react';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import { salesReportViewFormSchema } from '../../../../../../../shared-utils/salesReportFormSchemas';

interface UseReportViewFilterEffectsParams {
  id: string | undefined;
  isPublicMode: boolean;
  updating: boolean;
  sessionKey: string;
  searchParams: URLSearchParams;
  setSearchParams: (next: Record<string, string>, options?: { replace?: boolean }) => void;
  saveReportConfig: (reportId: string, config: any, isCurrent: () => boolean) => Promise<any>;
  applyFilters: (values: any, config: any) => void;
  reportConfig: any;
  setReportConfig: (value: any) => void;
  selectedSuppliers: string[];
  minProfit: number;
  maxProfit: number;
  searchTerm: string;
  reportType: 'abc' | 'matrix';
  abcBasis: 'revenue' | 'profit';
  sortConfig: { key: string; direction: 'asc' | 'desc' };
  filterRetry: number;
  currentSession: React.MutableRefObject<string>;
  mountedRef: React.MutableRefObject<boolean>;
  updateBusyRef: React.MutableRefObject<boolean>;
  filterJobRef: React.MutableRefObject<Promise<unknown>>;
  configRef: React.MutableRefObject<any>;
  confirmedFiltersRef: React.MutableRefObject<string>;
  urlRef: React.MutableRefObject<URLSearchParams>;
  setValidationError: (value: string) => void;
  setFilterSaveError: (value: string) => void;
}

export function useReportViewFilterEffects(params: UseReportViewFilterEffectsParams) {
  const {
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
  } = params;

  const setSearchRef = useRef(setSearchParams);
  setSearchRef.current = setSearchParams;
  urlRef.current = searchParams;

  const { enqueueAndRun: validateView } = useZodForm(salesReportViewFormSchema, {
    suppliers: selectedSuppliers,
    minProfit,
    maxProfit,
    search: searchTerm,
    reportType,
    abcBasis,
    sortConfig,
  });

  useEffect(() => {
    let cancelled = false;
    void validateView(
      {
        suppliers: selectedSuppliers,
        minProfit,
        maxProfit,
        search: searchTerm,
        reportType,
        abcBasis,
        sortConfig,
      },
      (values) => {
        if (cancelled) return;
        applyFilters(values, reportConfig);
        const nextParams: Record<string, string> = {};
        if (values.reportType !== 'abc') nextParams.type = values.reportType;
        if (values.abcBasis !== 'revenue') nextParams.basis = values.abcBasis;
        if (values.search) nextParams.q = values.search;
        if (values.suppliers.length) nextParams.s = values.suppliers.join(',');
        if (values.minProfit > 0) nextParams.minP = String(values.minProfit);
        if (values.maxProfit > 0) nextParams.maxP = String(values.maxProfit);
        if (values.sortConfig.key !== 'accumulatedPercentage') nextParams.sortK = values.sortConfig.key;
        if (values.sortConfig.direction !== 'desc') nextParams.sortD = values.sortConfig.direction;
        if (urlRef.current.get('print') === 'true') nextParams.print = 'true';
        if (new URLSearchParams(nextParams).toString() !== urlRef.current.toString()) {
          setSearchRef.current(nextParams, { replace: true });
        }
      },
      (errors) =>
        setValidationError(Object.values(flattenFormErrors(errors))[0] || 'Confira os filtros.')
    );
    return () => {
      cancelled = true;
    };
  }, [
    selectedSuppliers,
    minProfit,
    maxProfit,
    searchTerm,
    reportType,
    abcBasis,
    sortConfig,
    reportConfig,
    validateView,
    applyFilters,
    urlRef,
    setValidationError,
  ]);

  useEffect(() => {
    if (!id || !reportConfig || isPublicMode || updating) return;
    const filters = { suppliers: selectedSuppliers, minProfit, maxProfit, search: searchTerm };
    const signature = JSON.stringify(filters);
    if (signature === confirmedFiltersRef.current) return;
    const submittedSession = sessionKey;
    let cancelled = false;
    const isCurrent = () =>
      !cancelled && mountedRef.current && currentSession.current === submittedSession;
    const timer = setTimeout(() => {
      const job = filterJobRef.current.then(async () => {
        if (!isCurrent() || updateBusyRef.current) return;
        const saved = await saveReportConfig(id, { ...configRef.current, filters }, isCurrent);
        if (!isCurrent()) return;
        if (!saved) {
          setFilterSaveError(
            'Não foi possível confirmar o salvamento dos filtros. Os valores digitados foram preservados.'
          );
          return;
        }
        confirmedFiltersRef.current = signature;
        configRef.current = saved.config;
        setReportConfig(saved.config);
        setFilterSaveError('');
      });
      filterJobRef.current = job.catch(() => {
        if (isCurrent()) setFilterSaveError('Não foi possível salvar os filtros.');
      });
    }, 1000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    id,
    reportConfig,
    isPublicMode,
    updating,
    sessionKey,
    selectedSuppliers,
    minProfit,
    maxProfit,
    searchTerm,
    filterRetry,
    saveReportConfig,
    setReportConfig,
    confirmedFiltersRef,
    mountedRef,
    currentSession,
    filterJobRef,
    updateBusyRef,
    configRef,
    setFilterSaveError,
  ]);
}
