import { useState } from 'react';
import { formatNcmDate } from '@/services/fiscal/ncmAdminService';
import { useAuth } from '@/context/AuthContext';
import { ERPListPagination } from '@/components/shared/ERPListPagination';
import { NcmCatalogSummary } from './NcmCatalogSummary';
import { NcmManagementSyncPreview } from './NcmManagementSyncPreview';
import { NcmCatalogResults } from './NcmCatalogResults';
import { NcmDetailsModal } from './NcmDetailsModal';
import { NcmCatalogFilters } from './NcmCatalogFilters';
import { NCM_PAGE_SIZES, useNcmCatalogActions } from './ncm-panel/useNcmCatalogActions';
import { useNcmDetailsActions } from './ncm-panel/useNcmDetailsActions';

export function NcmManagementPanel() {
  const { profile } = useAuth();
  const canManage = profile?.role === 'administrator';
  const [errorMessage, setErrorMessage] = useState('');

  const catalog = useNcmCatalogActions({ setErrorMessage });
  const details = useNcmDetailsActions({ setErrorMessage, reloadCatalog: catalog.loadCatalog });

  return (
    <section className="mt-6 overflow-hidden rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <NcmCatalogSummary
        canManage={canManage}
        isSyncing={catalog.isSyncing}
        summary={catalog.summary}
        storeSummary={catalog.storeSummary}
        lastSyncLabel={
          catalog.summary?.last_sync?.completed_at
            ? `${formatNcmDate(catalog.summary.last_sync.completed_at)} · ${catalog.summary.last_sync.source_updated_at}`
            : 'Ainda não sincronizada'
        }
        onRequestSync={catalog.requestSyncPreview}
      />

      {errorMessage && (
        <div
          role="alert"
          className="mx-5 mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300"
        >
          {errorMessage}
        </div>
      )}

      {catalog.preview && (
        <NcmManagementSyncPreview
          preview={catalog.preview}
          lastSyncLabel={
            catalog.summary?.last_sync?.completed_at
              ? formatNcmDate(catalog.summary.last_sync.completed_at)
              : 'sem sincronização anterior'
          }
          previewChangesOpen={catalog.previewChangesOpen}
          previewChanges={catalog.previewChanges}
          previewChangesPage={catalog.previewChangesPage}
          previewPageSize={catalog.previewPageSize}
          previewChangesTotal={catalog.previewChangesTotal}
          pageSizeOptions={NCM_PAGE_SIZES}
          isSyncing={catalog.isSyncing}
          isLoadingPreviewChanges={catalog.isLoadingPreviewChanges}
          onToggleChanges={() => {
            if (catalog.previewChangesOpen) catalog.setPreviewChangesOpen(false);
            else void catalog.loadPreviewChanges(catalog.preview!.sync_run_id, 0);
          }}
          onCancel={() => catalog.setPreview(null)}
          onApply={catalog.applySync}
          onPageChange={(nextPage) =>
            void catalog.loadPreviewChanges(catalog.preview!.sync_run_id, nextPage - 1)
          }
          onPageSizeChange={(size) => {
            catalog.setPreviewPageSize(size);
            void catalog.loadPreviewChanges(catalog.preview!.sync_run_id, 0, size);
          }}
        />
      )}

      <div className="p-5 md:p-7">
        <NcmCatalogFilters
          searchDraft={catalog.searchDraft}
          onSearchDraftChange={catalog.setSearchDraft}
          filter={catalog.filter}
          onFilterChange={(nextFilter) => {
            catalog.setPage(0);
            catalog.setFilter(nextFilter);
          }}
          storeFilter={catalog.storeFilter}
          onStoreFilterChange={(nextFilter) => {
            catalog.setPage(0);
            catalog.setStoreFilter(nextFilter);
          }}
        />

        <NcmCatalogResults
          rows={catalog.rows}
          isLoading={catalog.isLoading}
          canManage={canManage}
          onOpenDetails={(row) => void details.loadDetails(row)}
          onToggleStoreActivation={(row) => void catalog.toggleStoreActivation(row)}
        />
        <ERPListPagination
          ariaLabel="Paginação da tabela NCM"
          page={catalog.page + 1}
          pageSize={catalog.pageSize}
          totalItems={catalog.total}
          onPageChange={(nextPage) => catalog.setPage(nextPage - 1)}
          onPageSizeChange={(size) => {
            catalog.setPage(0);
            catalog.setPageSize(size);
          }}
          pageSizeOptions={NCM_PAGE_SIZES}
          preferenceKey="ncm-catalog"
          itemLabel="resultados"
          loading={catalog.isLoading}
          className="mt-3"
        />
      </div>

      {details.selectedRow && (
        <NcmDetailsModal
          selectedRow={details.selectedRow}
          detailStatus={details.detailStatus}
          canManage={canManage}
          products={details.products}
          productsTotal={details.productsTotal}
          productPage={details.productPage}
          productPageSize={details.productPageSize}
          pageSizeOptions={NCM_PAGE_SIZES}
          selectedProducts={details.selectedProducts}
          destinationQuery={details.destinationQuery}
          destinationResults={details.destinationResults}
          destination={details.destination}
          isReviewing={details.isReviewing}
          isAddingCorrelation={details.isAddingCorrelation}
          correlationType={details.correlationType}
          correlationVersion={details.correlationVersion}
          isSavingCorrelation={details.isSavingCorrelation}
          correlations={details.correlations}
          events={details.events}
          onClose={() => details.setSelectedRow(null)}
          onToggleProduct={(productId, checked) =>
            details.setSelectedProducts((current) =>
              checked ? [...current, productId] : current.filter((id) => id !== productId)
            )
          }
          onChangeProductPage={(nextPage, size) => void details.changeProductPage(nextPage, size)}
          onChangeProductPageSize={(size) => {
            details.setProductPageSize(size);
            void details.changeProductPage(0, size);
          }}
          onDestinationQueryChange={(value) => {
            details.setDestinationQuery(value);
            details.setDestination(null);
          }}
          onSelectDestinationResult={(result) => {
            details.setDestination(result);
            details.setDestinationQuery(`${result.code} · ${result.official_description}`);
            details.setDestinationResults([]);
          }}
          onApplyProductReview={() => void details.applyProductReview()}
          onToggleAddingCorrelation={() => details.setIsAddingCorrelation((value) => !value)}
          onCorrelationTypeChange={details.setCorrelationType}
          onCorrelationVersionChange={details.setCorrelationVersion}
          onSaveCorrelation={() => void details.saveCorrelation()}
          onSelectSuccessor={(code) => void details.selectDocumentedSuccessor(code)}
        />
      )}
    </section>
  );
}
