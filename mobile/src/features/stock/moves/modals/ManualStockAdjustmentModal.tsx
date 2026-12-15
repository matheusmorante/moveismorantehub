import React from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StockAdjustmentLookupFields } from './manual-adjustment/StockAdjustmentLookupFields';
import { useManualStockAdjustmentState } from './manual-adjustment/useManualStockAdjustmentState';

interface Props {
  visible: boolean;
  isDarkMode: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export const ManualStockAdjustmentModal: React.FC<Props> = ({
  visible,
  isDarkMode,
  onClose,
  onSaved,
}) => {
  const insets = useSafeAreaInsets();
  const state = useManualStockAdjustmentState({ visible, onClose, onSaved });
  const {
    supplierQuery,
    supplier,
    supplierResults,
    supplierSearchOpen,
    setSupplierSearchOpen,
    supplierLoading,
    supplierError,
    productQuery,
    products,
    productSearchOpen,
    setProductSearchOpen,
    productLoading,
    productError,
    product,
    currentStock,
    stockLoading,
    newDesiredStock,
    setNewDesiredStock,
    saving,
    uncertain,
    error,
    selectSupplier,
    clearSupplier,
    selectProduct,
    clearProduct,
    handleSupplierQueryChange,
    handleProductQueryChange,
    handleSave,
  } = state;

  const colors = {
    surface: isDarkMode ? '#0f172a' : '#ffffff',
    input: isDarkMode ? '#1e293b' : '#ffffff',
    border: isDarkMode ? '#334155' : '#cbd5e1',
    text: isDarkMode ? '#f1f5f9' : '#0f172a',
    muted: isDarkMode ? '#94a3b8' : '#64748b',
    selection: isDarkMode ? '#052e2b' : '#ecfdf5',
  };

  const labelStyle = { color: colors.muted, fontSize: 12, fontWeight: '800' as const, marginBottom: 6 };
  const inputStyle = {
    backgroundColor: colors.input,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: colors.text,
    fontSize: 14,
  };
  const inputContainerStyle = {
    backgroundColor: colors.input,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  };
  const cardStyle = {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 24,
    padding: 18,
    width: '100%' as const,
    maxWidth: 560,
    maxHeight: '100%' as const,
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => !saving && onClose()}>
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: 'rgba(2,6,23,0.7)', justifyContent: 'center', paddingHorizontal: 14, paddingTop: Math.max(insets.top, 18), paddingBottom: Math.max(insets.bottom, 18) }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={cardStyle}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 15 }}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={{ color: colors.text, fontSize: 17, fontWeight: '900' }}>Novo ajuste manual</Text>
              <Text style={{ color: colors.muted, fontSize: 12, marginTop: 3 }}>Defina o saldo correto para uma variação.</Text>
            </View>
            <TouchableOpacity onPress={onClose} disabled={saving} accessibilityRole="button" accessibilityLabel="Fechar ajuste manual" style={{ padding: 7 }}>
              <X size={19} color={colors.muted} />
            </TouchableOpacity>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14, paddingBottom: 3 }}>
            {error ? <Text accessibilityRole="alert" style={{ color: '#dc2626', fontSize: 13, fontWeight: '700' }}>{error}</Text> : null}

            <StockAdjustmentLookupFields
              colors={colors}
              labelStyle={labelStyle}
              inputStyle={inputStyle}
              inputContainerStyle={inputContainerStyle}
              saving={saving}
              supplierQuery={supplierQuery}
              supplier={supplier}
              supplierResults={supplierResults}
              supplierSearchOpen={supplierSearchOpen}
              supplierLoading={supplierLoading}
              supplierError={supplierError}
              onSupplierQueryChange={handleSupplierQueryChange}
              onOpenSupplierSearch={() => setSupplierSearchOpen(true)}
              onSelectSupplier={selectSupplier}
              onClearSupplier={clearSupplier}
              productQuery={productQuery}
              products={products}
              productSearchOpen={productSearchOpen}
              productLoading={productLoading}
              productError={productError}
              product={product}
              onProductQueryChange={handleProductQueryChange}
              onOpenProductSearch={() => setProductSearchOpen(true)}
              onSelectProduct={selectProduct}
              onClearProduct={clearProduct}
            />

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={labelStyle}>Saldo atual</Text>
                <View style={{ ...inputContainerStyle, backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9' }}>
                  {stockLoading ? <ActivityIndicator color="#2563eb" /> : <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>{currentStock === null ? '—' : currentStock}</Text>}
                </View>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={labelStyle}>Novo saldo</Text>
                <TextInput
                  style={inputStyle}
                  value={newDesiredStock}
                  onChangeText={setNewDesiredStock}
                  keyboardType="number-pad"
                  placeholder="Ex.: 12"
                  placeholderTextColor={colors.muted}
                  editable={Boolean(product) && currentStock !== null && !stockLoading && !saving}
                  accessibilityLabel="Novo saldo"
                />
              </View>
            </View>
            <Text style={{ color: colors.muted, fontSize: 11, lineHeight: 16 }}>
              O histórico registra um ajuste com a diferença necessária para chegar ao novo saldo.
            </Text>
          </ScrollView>

          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, paddingTop: 14, marginTop: 10, borderTopWidth: 1, borderTopColor: colors.border }}>
            <TouchableOpacity onPress={onClose} disabled={saving} style={{ paddingHorizontal: 14, paddingVertical: 11, borderRadius: 12, borderWidth: 1, borderColor: colors.border }} accessibilityRole="button">
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => void handleSave()} disabled={saving || uncertain || !supplier || !product || currentStock === null || stockLoading} style={{ minWidth: 125, alignItems: 'center', paddingHorizontal: 14, paddingVertical: 11, borderRadius: 12, backgroundColor: saving || uncertain || !supplier || !product || currentStock === null || stockLoading ? '#94a3b8' : '#2563eb' }} accessibilityRole="button" accessibilityLabel="Salvar ajuste manual">
              {saving ? <ActivityIndicator size="small" color="#ffffff" /> : <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 13 }}>Salvar ajuste</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

export default ManualStockAdjustmentModal;
