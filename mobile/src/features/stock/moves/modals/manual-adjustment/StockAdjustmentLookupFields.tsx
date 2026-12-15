import React from 'react';
import { ActivityIndicator, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { hasProductAutocompleteTerm } from '../../../../../../../shared-utils/productAutocompleteFormSchema';
import type {
  ManualAdjustmentProductOption,
  ManualAdjustmentSupplierOption,
} from '../../../../../services/stockService';

interface StockAdjustmentLookupFieldsProps {
  colors: {
    surface: string;
    input: string;
    border: string;
    text: string;
    muted: string;
    selection: string;
  };
  labelStyle: { color: string; fontSize: number; fontWeight: '800'; marginBottom: number };
  inputStyle: object;
  inputContainerStyle: object;
  saving: boolean;
  supplierQuery: string;
  supplier: ManualAdjustmentSupplierOption | null;
  supplierResults: ManualAdjustmentSupplierOption[];
  supplierSearchOpen: boolean;
  supplierLoading: boolean;
  supplierError: string;
  onSupplierQueryChange: (value: string) => void;
  onOpenSupplierSearch: () => void;
  onSelectSupplier: (option: ManualAdjustmentSupplierOption) => void;
  onClearSupplier: () => void;
  productQuery: string;
  products: ManualAdjustmentProductOption[];
  productSearchOpen: boolean;
  productLoading: boolean;
  productError: string;
  product: ManualAdjustmentProductOption | null;
  onProductQueryChange: (value: string) => void;
  onOpenProductSearch: () => void;
  onSelectProduct: (item: ManualAdjustmentProductOption) => void;
  onClearProduct: () => void;
}

/** Campos de autocomplete para selecionar fornecedor e variação no ajuste manual de estoque. */
export const StockAdjustmentLookupFields: React.FC<StockAdjustmentLookupFieldsProps> = ({
  colors,
  labelStyle,
  inputStyle,
  inputContainerStyle,
  saving,
  supplierQuery,
  supplier,
  supplierResults,
  supplierSearchOpen,
  supplierLoading,
  supplierError,
  onSupplierQueryChange,
  onOpenSupplierSearch,
  onSelectSupplier,
  onClearSupplier,
  productQuery,
  products,
  productSearchOpen,
  productLoading,
  productError,
  product,
  onProductQueryChange,
  onOpenProductSearch,
  onSelectProduct,
  onClearProduct,
}) => (
  <>
    <View>
      <Text style={labelStyle}>Fornecedor</Text>
      {supplier ? (
        <View style={{ ...inputContainerStyle, backgroundColor: colors.selection, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text numberOfLines={1} style={{ color: colors.text, fontSize: 14, fontWeight: '700', flex: 1 }}>{supplier.name}</Text>
          <TouchableOpacity onPress={onClearSupplier} disabled={saving} accessibilityRole="button" accessibilityLabel="Trocar fornecedor" style={{ paddingLeft: 10 }}>
            <Text style={{ color: '#059669', fontWeight: '800', fontSize: 12 }}>Trocar</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <TextInput
            style={inputStyle}
            value={supplierQuery}
            onChangeText={onSupplierQueryChange}
            onFocus={onOpenSupplierSearch}
            placeholder="Digite ao menos 3 caracteres"
            placeholderTextColor={colors.muted}
            autoCapitalize="words"
            editable={!saving}
            accessibilityLabel="Buscar fornecedor"
          />
          {supplierQuery.trim().length > 0 && supplierQuery.trim().length < 3 ? (
            <Text style={{ color: colors.muted, fontSize: 11, marginTop: 5 }}>
              Digite ao menos 3 caracteres para buscar.
            </Text>
          ) : null}
          {supplierSearchOpen && supplierQuery.trim().length >= 3 ? (
            <View style={{ borderColor: colors.border, borderWidth: 1, borderRadius: 12, marginTop: 6, overflow: 'hidden', backgroundColor: colors.surface }}>
              {supplierLoading ? (
                <ActivityIndicator style={{ padding: 12 }} color="#2563eb" />
              ) : supplierError ? (
                <Text accessibilityRole="alert" style={{ color: '#dc2626', padding: 12, fontSize: 12 }}>{supplierError}</Text>
              ) : supplierResults.length ? (
                supplierResults.slice(0, 5).map((option) => (
                  <TouchableOpacity
                    key={option.id}
                    onPress={() => onSelectSupplier(option)}
                    style={{ paddingHorizontal: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.border }}
                    accessibilityRole="button"
                    accessibilityLabel={`Selecionar fornecedor ${option.name}`}
                  >
                    <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{option.name}</Text>
                  </TouchableOpacity>
                ))
              ) : (
                <Text style={{ color: colors.muted, padding: 12, fontSize: 12 }}>Nenhum fornecedor encontrado.</Text>
              )}
            </View>
          ) : null}
        </>
      )}
    </View>

    <View>
      <Text style={labelStyle}>Produto</Text>
      {product ? (
        <View style={{ ...inputContainerStyle, backgroundColor: colors.selection, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text numberOfLines={1} style={{ color: colors.text, fontSize: 14, fontWeight: '700' }}>{product.name}</Text>
            {product.sku ? <Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>SKU: {product.sku}</Text> : null}
          </View>
          <TouchableOpacity onPress={onClearProduct} disabled={saving} accessibilityRole="button" accessibilityLabel="Trocar produto" style={{ paddingLeft: 6 }}>
            <Text style={{ color: '#059669', fontWeight: '800', fontSize: 12 }}>Trocar</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <TextInput
            style={[inputStyle, !supplier ? { opacity: 0.55 } : null]}
            value={productQuery}
            onChangeText={onProductQueryChange}
            onFocus={() => supplier && onOpenProductSearch()}
            placeholder={supplier ? 'Buscar produto ou variação...' : 'Selecione um fornecedor primeiro'}
            placeholderTextColor={colors.muted}
            autoCapitalize="words"
            editable={Boolean(supplier) && !saving}
            accessibilityLabel="Buscar produto do fornecedor"
          />
          {supplier && productQuery.trim().length > 0 && !hasProductAutocompleteTerm(productQuery) ? (
            <Text style={{ color: colors.muted, fontSize: 11, marginTop: 5 }}>
              Digite ao menos 3 caracteres para buscar.
            </Text>
          ) : null}
          {supplier && productSearchOpen && hasProductAutocompleteTerm(productQuery) ? (
            <View style={{ borderColor: colors.border, borderWidth: 1, borderRadius: 12, marginTop: 6, overflow: 'hidden', backgroundColor: colors.surface }}>
              {productLoading ? (
                <ActivityIndicator style={{ padding: 12 }} color="#2563eb" />
              ) : productError ? (
                <Text accessibilityRole="alert" style={{ color: '#dc2626', padding: 12, fontSize: 12 }}>{productError}</Text>
              ) : products.length ? (
                products.map((item) => (
                  <TouchableOpacity
                    key={`${item.id}:${item.variationId}`}
                    onPress={() => onSelectProduct(item)}
                    style={{ paddingHorizontal: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.border }}
                    accessibilityRole="button"
                    accessibilityLabel={`Selecionar produto ${item.name}`}
                  >
                    <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700', flexShrink: 1, flexWrap: 'wrap' }}>{item.name}</Text>
                    <Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>{item.sku ? `SKU: ${item.sku} · ` : ''}Saldo: {item.stock}</Text>
                  </TouchableOpacity>
                ))
              ) : (
                <Text style={{ color: colors.muted, padding: 12, fontSize: 12 }}>Nenhum produto encontrado para este fornecedor.</Text>
              )}
            </View>
          ) : null}
        </>
      )}
    </View>
  </>
);
