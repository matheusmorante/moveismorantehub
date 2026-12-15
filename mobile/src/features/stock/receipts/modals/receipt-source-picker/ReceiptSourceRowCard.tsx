import React from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { formatPurchaseNumber } from '../../../../../../../shared-utils/purchaseNumber';
import type { Invoice } from '../../../types/stock.types';
import { invoiceReason, isInvoiceXmlIncomplete } from '../receiptInvoiceEligibility';
import type { ReceiptSourceColors } from '../ReceiptSourceOptions';
import { styles } from '../receiptSourcePicker.styles';
import type { ReceiptSourceRow } from './useReceiptSourcePickerState';

interface ReceiptSourceRowCardProps {
  row: ReceiptSourceRow;
  isDarkMode: boolean;
  colors: ReceiptSourceColors;
  openingId: string | null;
  onSelect: (row: ReceiptSourceRow) => void;
  onManageInUseInvoice: (accessKey: string) => void;
  onOpenXmlImport: (invoice: Invoice) => void;
  onOpenMappings: (invoice: Invoice) => void;
}

/** Renderiza um item da lista de notas fiscais ou pedidos de compra disponíveis para recebimento. */
export const ReceiptSourceRowCard: React.FC<ReceiptSourceRowCardProps> = ({
  row,
  isDarkMode,
  colors,
  openingId,
  onSelect,
  onManageInUseInvoice,
  onOpenXmlImport,
  onOpenMappings,
}) => {
  const value = row.value;
  const invoice = row.kind === 'invoice' ? row.value : null;
  const reason =
    row.kind === 'invoice'
      ? invoiceReason(row.value)
      : row.value.status === 'cancelled'
        ? 'Pedido cancelado'
        : null;
  const inUse = Boolean(!reason && invoice?.isInUse);
  const xmlIncomplete = Boolean(
    !reason && !inUse && invoice && isInvoiceXmlIncomplete(invoice)
  );
  const bindingsIncomplete = Boolean(
    !reason && !inUse && invoice && !xmlIncomplete && invoice.hasPendingBindings
  );
  const hint =
    reason || (xmlIncomplete ? 'NF incompleta' : bindingsIncomplete ? 'Vínculos incompletos' : null);
  const isUnavailableInvoice = Boolean(
    row.kind === 'invoice' && (reason || inUse || xmlIncomplete || bindingsIncomplete)
  );
  const title =
    row.kind === 'invoice'
      ? `NF-e #${row.value.number}`
      : `Pedido #${formatPurchaseNumber(row.value.purchaseNumber) || row.value.id.slice(-6)}`;

  return (
    <View
      testID={row.kind === 'invoice' ? 'receipt-source-invoice-row' : 'receipt-source-purchase-row'}
      style={[
        styles.option,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
        isUnavailableInvoice && (isDarkMode ? styles.unavailableDark : styles.unavailable),
        row.kind !== 'invoice' && reason ? styles.disabled : undefined,
      ]}
    >
      <TouchableOpacity
        onPress={() => onSelect(row)}
        disabled={Boolean(reason || inUse || xmlIncomplete || bindingsIncomplete || openingId)}
        accessibilityRole="button"
        style={styles.optionBody}
      >
        <View style={styles.grow}>
          <View style={isUnavailableInvoice ? styles.dimmedContent : undefined}>
            <Text style={[styles.optionTitle, { color: colors.text }]}>{title}</Text>
            <Text style={[styles.description, { color: colors.muted }]}>{value.supplierName}</Text>
          </View>
          {hint && !xmlIncomplete && <Text style={styles.reason}>{hint}</Text>}
        </View>
        {openingId === value.id ? (
          <ActivityIndicator color="#059669" />
        ) : !inUse && !xmlIncomplete && !bindingsIncomplete ? (
          <ChevronRight size={18} color={colors.muted} />
        ) : null}
      </TouchableOpacity>

      {inUse && invoice ? (
        <View style={styles.actionColumn}>
          <Text style={[styles.inUseText, isDarkMode && styles.inUseTextDark]}>Em uso</Text>
          <TouchableOpacity
            onPress={() => onManageInUseInvoice(invoice.accessKey)}
            accessibilityRole="button"
            accessibilityLabel={`Gerenciar recebimento vinculado à NF-e ${invoice.number}`}
            style={styles.actionButton}
          >
            <Text style={styles.actionButtonText}>Gerenciar</Text>
          </TouchableOpacity>
        </View>
      ) : xmlIncomplete && invoice ? (
        <View style={styles.actionRow}>
          <Text style={[styles.reason, styles.actionReason]} numberOfLines={1}>
            NF incompleta
          </Text>
          <TouchableOpacity
            onPress={() => onOpenXmlImport(invoice)}
            accessibilityRole="button"
            accessibilityLabel={`Obtenha o XML da NF-e ${invoice.number}`}
            style={styles.actionButton}
          >
            <Text style={styles.actionButtonText}>Obtenha o XML</Text>
          </TouchableOpacity>
        </View>
      ) : bindingsIncomplete && invoice ? (
        <TouchableOpacity
          onPress={() => onOpenMappings(invoice)}
          accessibilityRole="button"
          accessibilityLabel={`Gerenciar vínculos da NF-e ${invoice.number}`}
          style={styles.actionButton}
        >
          <Text style={styles.actionButtonText}>Gerenciar vínculos</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
};
