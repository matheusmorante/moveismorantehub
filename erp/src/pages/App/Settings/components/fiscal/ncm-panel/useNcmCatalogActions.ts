import { useCallback, useEffect, useState } from 'react';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import {
  ncmCatalogQueryFormSchema,
  ncmStoreActivationFormSchema,
  ncmSyncFormSchema,
} from '../../../../../../../../shared-utils/ncmManagementFormSchemas';
import { searchFormSchema } from '../../../../../../../../shared-utils/lookupFormSchemas';
import {
  applyNcmSyncRun,
  fetchNcmCatalogAdminPage,
  fetchNcmSyncChangesPage,
  getNcmAdminErrorMessage,
  requestNcmSyncPreview,
  setNcmStoreActivation,
} from '@/services/fiscal/ncmAdminService';
import type { NcmSummary, StoreSummary } from '../NcmCatalogSummary';
import type { NcmPreview, NcmPreviewChange } from '../NcmManagementSyncPreview';
import type { NcmRow } from '../NcmCatalogResults';
import type { NcmFilter, StoreFilter } from '../NcmCatalogFilters';

export const NCM_PAGE_SIZE = 15;
export const NCM_PAGE_SIZES = [15] as const;

interface UseNcmCatalogActionsParams {
  setErrorMessage: (message: string) => void;
}

/** Gerencia paginação, filtros, ativação na loja e prévia de sincronização da base NCM. */
export function useNcmCatalogActions({ setErrorMessage }: UseNcmCatalogActionsParams) {
  const [summary, setSummary] = useState<NcmSummary | null>(null);
  const [storeSummary, setStoreSummary] = useState<StoreSummary | null>(null);
  const [rows, setRows] = useState<NcmRow[]>([]);
  const [total, setTotal] = useState(0);
  const [filter, setFilter] = useState<NcmFilter>('all');
  const [storeFilter, setStoreFilter] = useState<StoreFilter>('active');
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(NCM_PAGE_SIZE);
  const [previewPageSize, setPreviewPageSize] = useState(NCM_PAGE_SIZE);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [preview, setPreview] = useState<NcmPreview | null>(null);
  const [previewChangesOpen, setPreviewChangesOpen] = useState(false);
  const [previewChanges, setPreviewChanges] = useState<NcmPreviewChange[]>([]);
  const [previewChangesTotal, setPreviewChangesTotal] = useState(0);
  const [previewChangesPage, setPreviewChangesPage] = useState(0);
  const [isLoadingPreviewChanges, setIsLoadingPreviewChanges] = useState(false);

  const syncForm = useZodForm(ncmSyncFormSchema, { syncRunId: preview?.sync_run_id || '' });
  const { validateValues: validateSearch } = useZodForm(searchFormSchema, { search: searchDraft });
  const { validateValues: validateCatalog } = useZodForm(ncmCatalogQueryFormSchema, {
    search,
    page,
    filter,
    storeFilter,
  });
  const activationForm = useZodForm(ncmStoreActivationFormSchema, { code: '', active: false });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void validateSearch({ search: searchDraft }).then((data) => {
        if (!data) return;
        setPage(0);
        setSearch(data.search.trim());
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchDraft, validateSearch]);

  const loadCatalog = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage('');
    try {
      const values = await validateCatalog({ search, page, filter, storeFilter }, (errors) =>
        setErrorMessage(Object.values(flattenFormErrors(errors))[0])
      );
      if (!values) return;
      const result = await fetchNcmCatalogAdminPage({
        search: values.search,
        storeFilter: values.storeFilter,
        filter: values.filter,
        limit: pageSize,
        offset: values.page * pageSize,
      });
      setSummary(result.summary);
      setStoreSummary(result.storeSummary);
      setRows(result.items);
      setTotal(result.total);
    } catch (error: unknown) {
      setErrorMessage(getNcmAdminErrorMessage(error, 'Não foi possível carregar a base local de NCMs.'));
    } finally {
      setIsLoading(false);
    }
  }, [filter, page, pageSize, search, setErrorMessage, storeFilter, validateCatalog]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const toggleStoreActivation = async (row: NcmRow) =>
    activationForm.validateAndRun(
      { code: row.code, active: !row.is_active },
      async (values) => {
        try {
          setErrorMessage('');
          await setNcmStoreActivation(values.code, values.active);
          await loadCatalog();
        } catch (error: unknown) {
          setErrorMessage(getNcmAdminErrorMessage(error, 'Não foi possível alterar o uso deste NCM na loja.'));
        }
      },
      (errors) => setErrorMessage(Object.values(flattenFormErrors(errors))[0])
    );

  const requestSyncPreview = async () => {
    setIsSyncing(true);
    setPreview(null);
    setPreviewChangesOpen(false);
    setPreviewChanges([]);
    setErrorMessage('');
    try {
      setPreview(await requestNcmSyncPreview());
    } catch (error: unknown) {
      setErrorMessage(getNcmAdminErrorMessage(error, 'Falha ao gerar a prévia da tabela oficial.'));
    } finally {
      setIsSyncing(false);
    }
  };

  const loadPreviewChanges = async (runId: string, nextPage: number, size = previewPageSize) => {
    setIsLoadingPreviewChanges(true);
    setErrorMessage('');
    try {
      const result = await fetchNcmSyncChangesPage(runId, size, nextPage * size);
      setPreviewChanges(result.items);
      setPreviewChangesTotal(result.total);
      setPreviewChangesPage(nextPage);
      setPreviewChangesOpen(true);
    } catch (error: unknown) {
      setErrorMessage(getNcmAdminErrorMessage(error, 'Não foi possível carregar as mudanças da prévia.'));
    } finally {
      setIsLoadingPreviewChanges(false);
    }
  };

  const applySync = async () => {
    if (!preview) return;
    const validated = await syncForm.validateAndRun(
      { syncRunId: preview.sync_run_id },
      (data) => data,
      (errors) => setErrorMessage(Object.values(flattenFormErrors(errors))[0])
    );
    if (!validated) return;
    setIsSyncing(true);
    setErrorMessage('');
    try {
      await applyNcmSyncRun(validated.syncRunId);
      setPreview(null);
      await loadCatalog();
    } catch (error: unknown) {
      setErrorMessage(getNcmAdminErrorMessage(error, 'Falha ao aplicar a sincronização.'));
    } finally {
      setIsSyncing(false);
    }
  };

  return {
    summary,
    storeSummary,
    rows,
    total,
    filter,
    setFilter,
    storeFilter,
    setStoreFilter,
    searchDraft,
    setSearchDraft,
    page,
    setPage,
    pageSize,
    setPageSize,
    previewPageSize,
    setPreviewPageSize,
    isLoading,
    isSyncing,
    preview,
    setPreview,
    previewChangesOpen,
    setPreviewChangesOpen,
    previewChanges,
    previewChangesTotal,
    previewChangesPage,
    isLoadingPreviewChanges,
    loadCatalog,
    toggleStoreActivation,
    requestSyncPreview,
    loadPreviewChanges,
    applySync,
  };
}
