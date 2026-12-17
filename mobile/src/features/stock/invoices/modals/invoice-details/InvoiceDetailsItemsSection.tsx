import React, { useEffect, useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Search, X } from 'lucide-react-native';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import type { InvoiceDetail } from '../../../types/stock.types';
import { money } from './invoiceDetailsFormatters';
import { styles } from './invoiceDetailsModal.styles';
import { hasInboundItemCommercialData } from '../../../../../../../shared-utils/inboundInvoiceCompleteness';
import {
  hasEnoughInboundInvoiceItemSearchCharacters,
  INBOUND_INVOICE_ITEM_SEARCH_DEBOUNCE_MS,
  inboundInvoiceItemSearchFormSchema,
  matchesInboundInvoiceItemSearch,
} from '../../../../../../../shared-utils/inboundInvoiceItemSearch';

interface InvoiceDetailsItemsSectionProps {
  invoice: InvoiceDetail;
  isDarkMode: boolean;
  compactLayout: boolean;
}

export const InvoiceDetailsItemsSection: React.FC<InvoiceDetailsItemsSectionProps> = ({
  invoice,
  isDarkMode,
  compactLayout,
}) => {
  const [activeItemSearch, setActiveItemSearch] = useState('');
  const {
    control: itemSearchControl,
    handleSubmit: handleItemSearchSubmit,
    setValue: setItemSearchValue,
    formState: { errors: itemSearchErrors, isValid: isItemSearchValid },
  } = useForm({
    resolver: zodResolver(inboundInvoiceItemSearchFormSchema),
    defaultValues: { query: '' },
    mode: 'onChange',
  });
  const itemSearchQuery = useWatch({ control: itemSearchControl, name: 'query' }) ?? '';
  const hasCommercialItemData = hasInboundItemCommercialData(invoice.items);
  const visibleItems = useMemo(
    () => invoice.items.filter((item) => matchesInboundInvoiceItemSearch(item, activeItemSearch)),
    [activeItemSearch, invoice.items]
  );

  useEffect(() => {
    const query = itemSearchQuery.trim();
    if (!hasEnoughInboundInvoiceItemSearchCharacters(query)) {
      setActiveItemSearch('');
      return;
    }
    if (!isItemSearchValid) return;

    const timer = setTimeout(
      () => setActiveItemSearch(query),
      INBOUND_INVOICE_ITEM_SEARCH_DEBOUNCE_MS
    );
    return () => clearTimeout(timer);
  }, [isItemSearchValid, itemSearchQuery]);

  const submitSearch = handleItemSearchSubmit(({ query }) => setActiveItemSearch(query.trim()));

  return (
    <View style={[styles.itemSection, isDarkMode && styles.itemSectionDark]}>
      {hasCommercialItemData && (
        <View style={styles.itemSearch}>
          <Text style={[styles.itemSearchLabel, isDarkMode && styles.textMutedDark]}>
            Buscar itens por nome ou observação
          </Text>
          <View style={[styles.itemSearchInputRow, isDarkMode && styles.itemSearchInputRowDark]}>
            <Search size={16} color={isDarkMode ? '#94a3b8' : '#64748b'} />
            <Controller
              control={itemSearchControl}
              name="query"
              render={({ field: { onBlur, onChange, value } }) => (
                <TextInput
                  accessibilityLabel="Buscar itens da NF por nome ou observação"
                  accessibilityHint="A busca começa após três caracteres e uma pausa breve."
                  placeholder="Digite pelo menos 3 caracteres"
                  placeholderTextColor={isDarkMode ? '#64748b' : '#94a3b8'}
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  onSubmitEditing={() => { void submitSearch(); }}
                  returnKeyType="search"
                  autoCorrect={false}
                  style={[styles.itemSearchInput, isDarkMode && styles.itemSearchInputDark]}
                />
              )}
            />
            {itemSearchQuery.length > 0 && (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Limpar busca de itens"
                onPress={() => setItemSearchValue('query', '', { shouldDirty: true, shouldValidate: true })}
                style={styles.itemSearchClear}
              >
                <X size={15} color={isDarkMode ? '#94a3b8' : '#64748b'} />
              </TouchableOpacity>
            )}
          </View>
          {itemSearchErrors.query?.message && (
            <Text accessibilityLiveRegion="polite" style={styles.itemSearchError}>
              {itemSearchErrors.query.message}
            </Text>
          )}
        </View>
      )}
      <Text style={[styles.itemsHeader, isDarkMode && styles.textDark]}>
        Itens da Nota Fiscal ({activeItemSearch ? `${visibleItems.length} de ${invoice.items.length}` : invoice.items.length})
      </Text>
      {!hasCommercialItemData ? (
        <View style={styles.emptyItemsBox}>
          <Text style={[styles.emptyText, isDarkMode && styles.textMutedDark]}>
            Os itens desta nota ainda não foram carregados (resumo da SEFAZ ou itens sem valores comerciais). Com a Ciência automática ativa, o sistema busca o XML completo automaticamente; se preferir, baixe o XML no Portal da NF-e e importe-o pelo botão Obter XML.
          </Text>
        </View>
      ) : visibleItems.length === 0 ? (
        <View style={styles.emptyItemsBox}>
          <Text accessibilityLiveRegion="polite" style={[styles.emptyText, isDarkMode && styles.textMutedDark]}>
            Nenhum item encontrado por esse nome ou observação.
          </Text>
        </View>
      ) : (
        visibleItems.map((item, index) => (
          <View
            key={`${item.productCode}-${index}`}
            style={[styles.item, compactLayout && styles.itemCompact, isDarkMode && styles.itemDark]}
          >
            <View style={styles.itemDescription}>
              <Text style={[styles.itemTitle, isDarkMode && styles.textDark]}>
                {item.description}
              </Text>
              {item.additionalDescription?.trim() ? (
                <Text style={[styles.itemObservation, isDarkMode && styles.textMutedDark]}>
                  Observação: {item.additionalDescription}
                </Text>
              ) : null}
              <Text style={styles.itemMeta}>
                Cód: {item.productCode || 'S/C'} · EAN: {item.ean || '—'}
              </Text>
              <Text style={styles.itemMeta}>
                NCM: {item.ncm || '—'} · CEST: {item.cest || '—'} · CFOP:{' '}
                {item.cfop || '—'}
              </Text>
            </View>
            <View style={[styles.itemValue, compactLayout && styles.itemValueCompact]}>
              <Text style={[styles.itemTitle, isDarkMode && styles.textDark]}>
                {item.quantity} {item.unit} × {money(item.unitCost)}
              </Text>
              <Text style={styles.totalItem}>{money(item.totalCost)}</Text>
              <Text style={styles.itemMeta}>
                Frete {money(item.freightValue)} · IPI {money(item.ipiValue)} (
                {item.ipiPercent.toFixed(2)}%)
              </Text>
              <Text style={styles.itemMeta}>
                ICMS {money(item.icmsValue)} ({item.icmsPercent.toFixed(2)}%) · ST{' '}
                {money(item.icmsStValue)}
              </Text>
            </View>
          </View>
        ))
      )}
    </View>
  );
};
