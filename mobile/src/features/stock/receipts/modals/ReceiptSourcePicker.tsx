import React from 'react';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { FormTextInput } from '../../../../components/shared/FormTextInput';
import type { Invoice, InvoiceDateFilterMode } from '../../types/stock.types';
import type { MobilePurchase } from '../../purchases/mobilePurchaseService';
import { InboundInvoiceMappingsModal } from '../../invoices/modals/InboundInvoiceMappingsModal';
import { InvoiceImportModal } from '../../invoices/modals/invoice-import/InvoiceImportModal';
import { InvoicePeriodFilterModal } from '../../invoices/screens/invoices-screen/InvoicePeriodFilterModal';
import { MonthYearPickerModal } from './MonthYearPickerModal';
import { ReceiptSourceDateFilterControls } from './ReceiptSourceDateFilterControls';
import { ReceiptSourceOptions, type ReceiptSourceColors } from './ReceiptSourceOptions';
import { ReceiptSourceRowCard } from './receipt-source-picker/ReceiptSourceRowCard';
import { useReceiptSourcePickerState } from './receipt-source-picker/useReceiptSourcePickerState';
import { styles } from './receiptSourcePicker.styles';

export { ReceiptSourceOptions };

interface PickerProps {
  kind: 'invoice' | 'purchase';
  isDarkMode: boolean;
  colors: ReceiptSourceColors;
  onSelectInvoice: (invoice: Invoice) => Promise<void>;
  onSelectPurchase: (purchase: MobilePurchase) => void | Promise<void>;
  onManageInUseInvoice: (fiscalKey: string) => void | Promise<void>;
}

/** Seletor paginado e filtrável de NF-e de entrada ou pedidos de compra para novo recebimento. */
export const ReceiptSourcePicker: React.FC<PickerProps> = ({
  kind,
  isDarkMode,
  colors,
  onSelectInvoice,
  onSelectPurchase,
  onManageInUseInvoice,
}) => {
  const state = useReceiptSourcePickerState({ kind, onSelectInvoice, onSelectPurchase });

  return (
    <View style={styles.grow}>
      <View style={styles.searchRow}>
        <FormTextInput
          value={state.search}
          onChangeText={state.setSearch}
          placeholder={
            kind === 'invoice' ? 'Fornecedor, número ou chave' : 'Fornecedor ou número do pedido'
          }
          placeholderTextColor={colors.muted}
          returnKeyType="search"
          accessibilityLabel={
            kind === 'invoice' ? 'Filtrar notas fiscais' : 'Pesquisar pedidos de compra'
          }
          accessibilityHint={
            kind === 'invoice'
              ? 'Digite ao menos três caracteres para filtrar automaticamente.'
              : undefined
          }
          onSubmitEditing={() => {
            state.setPage(0);
            if (kind === 'invoice') {
              const term = state.search.trim();
              state.setDebouncedInvoiceSearch(term.length >= 3 ? term : '');
              return;
            }
            state.setSubmittedSearch(state.search);
          }}
          style={[
            styles.searchInput,
            {
              color: colors.text,
              borderColor: colors.border,
              backgroundColor: colors.surface,
            },
          ]}
        />
        {kind === 'purchase' && (
          <TouchableOpacity
            onPress={() => {
              state.setPage(0);
              state.setSubmittedSearch(state.search);
            }}
            accessibilityRole="button"
            style={styles.searchButton}
          >
            <Text style={styles.searchButtonText}>Buscar</Text>
          </TouchableOpacity>
        )}
      </View>

      {kind === 'invoice' && (
        <ReceiptSourceDateFilterControls
          dateFilter={state.dateFilter}
          colors={colors}
          onOpenPeriodPicker={() => state.setIsPeriodModalVisible(true)}
          onOpenMonthPicker={() => state.setIsCustomMonthModalVisible(true)}
          onChangeStartMonth={(startMonth) => {
            state.setPage(0);
            state.setDateFilter((current) => ({ ...current, startMonth }));
          }}
          onChangeEndMonth={(endMonth) => {
            state.setPage(0);
            state.setDateFilter((current) => ({ ...current, endMonth }));
          }}
        />
      )}

      {state.loading ? (
        <ActivityIndicator color="#059669" style={styles.loading} />
      ) : state.error ? (
        <View style={styles.message}>
          <Text style={{ color: '#dc2626', textAlign: 'center' }}>{state.error}</Text>
          <TouchableOpacity
            onPress={() => void state.load(state.page, state.appliedSearch)}
            accessibilityRole="button"
          >
            <Text style={styles.retry}>Tentar novamente</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          style={styles.grow}
          contentContainerStyle={[
            styles.content,
            state.rows.length === 0 && styles.emptyContent,
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {state.rows.length === 0 && (
            <Text style={[styles.intro, styles.emptyText, { color: colors.muted }]}>
              {kind === 'invoice'
                ? state.appliedSearch
                  ? 'Nenhuma nota fiscal encontrada para a busca e o período selecionados.'
                  : 'Nenhuma nota fiscal neste período. A busca é opcional; altere o período para consultar outras notas.'
                : 'Nenhuma compra encontrada.'}
            </Text>
          )}
          {state.rows.map((row) => (
            <ReceiptSourceRowCard
              key={row.value.id}
              row={row}
              isDarkMode={isDarkMode}
              colors={colors}
              openingId={state.opening}
              onSelect={(selected) => void state.choose(selected)}
              onManageInUseInvoice={(key) => void onManageInUseInvoice(key)}
              onOpenXmlImport={state.setSummaryInvoiceForXmlImport}
              onOpenMappings={state.setMappingInvoice}
            />
          ))}
        </ScrollView>
      )}

      <View style={styles.pagination}>
        <TouchableOpacity
          disabled={state.page === 0 || state.loading}
          onPress={() => state.setPage((value) => value - 1)}
          accessibilityRole="button"
        >
          <Text style={[styles.pageAction, (state.page === 0 || state.loading) && styles.disabled]}>
            Anterior
          </Text>
        </TouchableOpacity>
        <Text style={{ color: colors.muted }}>Página {state.page + 1}</Text>
        <TouchableOpacity
          disabled={(state.page + 1) * 15 >= state.count || state.loading}
          onPress={() => state.setPage((value) => value + 1)}
          accessibilityRole="button"
        >
          <Text
            style={[
              styles.pageAction,
              ((state.page + 1) * 15 >= state.count || state.loading) && styles.disabled,
            ]}
          >
            Próxima
          </Text>
        </TouchableOpacity>
      </View>

      <InvoicePeriodFilterModal
        visible={state.isPeriodModalVisible}
        isDarkMode={isDarkMode}
        currentMode={state.dateFilter.mode}
        onClose={() => state.setIsPeriodModalVisible(false)}
        onSelectMode={(mode: InvoiceDateFilterMode) => {
          state.setPage(0);
          state.setDateFilter((current) => ({ ...current, mode }));
          state.setIsPeriodModalVisible(false);
        }}
      />
      <MonthYearPickerModal
        visible={state.isCustomMonthModalVisible}
        isDarkMode={isDarkMode}
        value={state.dateFilter.customMonth}
        onClose={() => state.setIsCustomMonthModalVisible(false)}
        onSelect={(customMonth) => {
          state.setPage(0);
          state.setDateFilter((current) => ({ ...current, customMonth }));
          state.setIsCustomMonthModalVisible(false);
        }}
      />
      <InboundInvoiceMappingsModal
        visible={Boolean(state.mappingInvoice)}
        invoice={state.mappingInvoice}
        isDarkMode={isDarkMode}
        onClose={() => {
          state.setMappingInvoice(null);
          void state.load(state.page, state.appliedSearch);
        }}
        onSaved={() => void state.load(state.page, state.appliedSearch)}
      />
      <InvoiceImportModal
        visible={Boolean(state.summaryInvoiceForXmlImport)}
        isDarkMode={isDarkMode}
        summaryInvoice={state.summaryInvoiceForXmlImport}
        onClose={() => state.setSummaryInvoiceForXmlImport(null)}
        onConsultSefaz={(key) => void state.consultSummaryInvoice(key)}
        onUploadXml={state.uploadSummaryInvoiceXml}
      />
    </View>
  );
};
