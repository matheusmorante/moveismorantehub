import React, { useEffect, useRef, useState } from 'react';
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
import { flattenFormErrors, useZodForm } from '../../../../hooks/useZodForm';
import {
  inboundInvoiceCatalogSearchFormSchema,
} from '../../../../../../shared-utils/schemas/stock/inboundProductLinkFormSchemas';
import { hasProductAutocompleteTerm, productAutocompleteFormSchema } from '../../../../../../shared-utils/productAutocompleteFormSchema';
import { manualStockAdjustmentFormSchema } from '../../../../../../shared-utils/inventoryMoveSchemas';
import { withTimeout } from '../../../../../../shared-utils/core/withTimeout';
import {
  createManualStockAdjustment,
  fetchManualAdjustmentCurrentStock,
  searchManualAdjustmentProducts,
  searchManualAdjustmentSuppliers,
  type ManualAdjustmentProductOption,
  type ManualAdjustmentSupplierOption,
} from '../../../../services/stockService';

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
  const [supplierQuery, setSupplierQuery] = useState('');
  const [supplier, setSupplier] = useState<ManualAdjustmentSupplierOption | null>(null);
  const [supplierResults, setSupplierResults] = useState<ManualAdjustmentSupplierOption[]>([]);
  const [supplierSearchOpen, setSupplierSearchOpen] = useState(false);
  const [supplierLoading, setSupplierLoading] = useState(false);
  const [supplierError, setSupplierError] = useState('');
  const [productQuery, setProductQuery] = useState('');
  const [products, setProducts] = useState<ManualAdjustmentProductOption[]>([]);
  const [productSearchOpen, setProductSearchOpen] = useState(false);
  const [productLoading, setProductLoading] = useState(false);
  const [productError, setProductError] = useState('');
  const [product, setProduct] = useState<ManualAdjustmentProductOption | null>(null);
  const [currentStock, setCurrentStock] = useState<number | null>(null);
  const [stockLoading, setStockLoading] = useState(false);
  const [newDesiredStock, setNewDesiredStock] = useState('');
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState('');
  const supplierRevision = useRef(0);
  const productRevision = useRef(0);
  const stockRevision = useRef(0);
  const mounted = useRef(false);
  const savingRef = useRef(false);
  const blockedRef = useRef(false);

  const formValues = {
    supplierId: supplier?.id || '',
    supplierName: supplier?.name || '',
    productId: product?.id || '',
    variationId: product?.variationId || '',
    productDescription: product?.name || '',
    currentStock: currentStock ?? 0,
    newDesiredStock,
  };
  const form = useZodForm(manualStockAdjustmentFormSchema, formValues);
  const supplierSearchForm = useZodForm(inboundInvoiceCatalogSearchFormSchema, { query: supplierQuery });
  const productSearchForm = useZodForm(productAutocompleteFormSchema, {
    query: productQuery,
    supplierId: supplier?.id || '',
    parentsOnly: false,
    variationsOnly: true,
    includeDeactivated: false,
    excludeCombos: true,
    compositionsOnly: false,
  });
  const validateSupplierSearch = supplierSearchForm.validateValues;
  const validateProductSearch = productSearchForm.validateValues;

  const colors = {
    surface: isDarkMode ? '#0f172a' : '#ffffff',
    input: isDarkMode ? '#1e293b' : '#ffffff',
    border: isDarkMode ? '#334155' : '#cbd5e1',
    text: isDarkMode ? '#f1f5f9' : '#0f172a',
    muted: isDarkMode ? '#94a3b8' : '#64748b',
    selection: isDarkMode ? '#052e2b' : '#ecfdf5',
  };

  useEffect(() => {
    if (!visible) return;
    mounted.current = true;
    setSupplierQuery('');
    setSupplier(null);
    setSupplierResults([]);
    setSupplierSearchOpen(false);
    setSupplierError('');
    setProductQuery('');
    setProducts([]);
    setProductSearchOpen(false);
    setProductError('');
    setProduct(null);
    setCurrentStock(null);
    setNewDesiredStock('');
    setSaving(false);
    setUncertain(false);
    blockedRef.current = false;
    setError('');
    return () => {
      mounted.current = false;
      supplierRevision.current += 1;
      productRevision.current += 1;
      stockRevision.current += 1;
    };
  }, [visible]);

  useEffect(() => {
    const query = supplierQuery.trim();
    const revision = ++supplierRevision.current;
    setSupplierResults([]);
    setSupplierError('');
    if (!visible || supplier || query.length < 3) {
      setSupplierLoading(false);
      return;
    }
    const timer = setTimeout(() => {
      setSupplierLoading(true);
      void validateSupplierSearch({ query })
        .then((values) => values ? searchManualAdjustmentSuppliers(values.query) : [])
        .then((results) => {
          if (mounted.current && supplierRevision.current === revision) {
            setSupplierResults(results.slice(0, 5));
          }
        })
        .catch((cause) => {
          if (mounted.current && supplierRevision.current === revision) {
            setSupplierError(cause instanceof Error ? cause.message : 'Não foi possível buscar fornecedores.');
          }
        })
        .finally(() => {
          if (mounted.current && supplierRevision.current === revision) setSupplierLoading(false);
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      if (supplierRevision.current === revision) supplierRevision.current += 1;
    };
  }, [visible, supplier, supplierQuery, validateSupplierSearch]);

  useEffect(() => {
    const query = productQuery.trim();
    const supplierId = supplier?.id || '';
    const revision = ++productRevision.current;
    setProducts([]);
    setProductError('');
    if (!visible || !supplierId || product || !productSearchOpen || !hasProductAutocompleteTerm(query)) {
      setProductLoading(false);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setProductLoading(true);
      void validateProductSearch({
        query,
        supplierId,
        parentsOnly: false,
        variationsOnly: true,
        includeDeactivated: false,
        excludeCombos: true,
        compositionsOnly: false,
      })
        .then((values) => values && !controller.signal.aborted
          ? searchManualAdjustmentProducts(values.query, values.supplierId || '', controller.signal)
          : [])
        .then((results) => {
          if (mounted.current && productRevision.current === revision) setProducts(results);
        })
        .catch((cause) => {
          if (mounted.current && productRevision.current === revision) {
            setProductError(cause instanceof Error ? cause.message : 'Não foi possível buscar produtos.');
          }
        })
        .finally(() => {
          if (mounted.current && productRevision.current === revision) setProductLoading(false);
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
      if (productRevision.current === revision) productRevision.current += 1;
    };
  }, [visible, supplier, product, productQuery, productSearchOpen, validateProductSearch]);

  useEffect(() => {
    if (!visible || !product) return;
    const revision = ++stockRevision.current;
    setStockLoading(true);
    setCurrentStock(null);
    setNewDesiredStock('');
    setError('');
    void withTimeout(
      fetchManualAdjustmentCurrentStock(product.id, product.variationId),
      10_000,
      null,
      'mobile:estoque:saldo-ajuste',
    )
      .then((stock) => {
        if (stock === null) throw new Error('Não foi possível consultar o saldo atual.');
        if (mounted.current && stockRevision.current === revision) setCurrentStock(stock);
      })
      .catch((cause) => {
        if (mounted.current && stockRevision.current === revision) {
          setError(cause instanceof Error ? cause.message : 'Não foi possível consultar o saldo atual.');
        }
      })
      .finally(() => {
        if (mounted.current && stockRevision.current === revision) setStockLoading(false);
      });
  }, [visible, product]);

  const selectSupplier = (option: ManualAdjustmentSupplierOption) => {
    setSupplier(option);
    setSupplierQuery(option.name);
    setSupplierSearchOpen(false);
    setSupplierResults([]);
    setProductQuery('');
    setProducts([]);
    setProduct(null);
    setCurrentStock(null);
    setNewDesiredStock('');
    setError('');
  };

  const clearSupplier = () => {
    if (saving) return;
    setSupplier(null);
    setSupplierQuery('');
    setSupplierResults([]);
    setProductQuery('');
    setProducts([]);
    setProduct(null);
    setCurrentStock(null);
    setNewDesiredStock('');
  };

  const selectProduct = (item: ManualAdjustmentProductOption) => {
    setProduct(item);
    setProductQuery('');
    setProducts([]);
    setProductSearchOpen(false);
    setProductError('');
  };

  const clearProduct = () => {
    if (saving) return;
    setProduct(null);
    setProductQuery('');
    setProducts([]);
    setCurrentStock(null);
    setNewDesiredStock('');
  };

  const handleSave = async () => {
    if (savingRef.current || blockedRef.current || !supplier || !product || currentStock === null || stockLoading) return;
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      await form.validateAndRun(formValues, async (values) => {
        try {
          await createManualStockAdjustment(values);
          onSaved();
          onClose();
        } catch (cause) {
          if ((cause as { uncertain?: boolean })?.uncertain) {
            blockedRef.current = true;
            setUncertain(true);
          }
          setError(cause instanceof Error ? cause.message : 'Não foi possível salvar o ajuste.');
        }
      }, (errors) => {
        setError(Object.values(flattenFormErrors(errors))[0] || 'Confira os campos informados.');
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível validar o ajuste.');
    } finally {
      savingRef.current = false;
      if (mounted.current) setSaving(false);
    }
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

            <View>
              <Text style={labelStyle}>Fornecedor</Text>
              {supplier ? (
                <View style={{ ...inputContainerStyle, backgroundColor: colors.selection, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text numberOfLines={1} style={{ color: colors.text, fontSize: 14, fontWeight: '700', flex: 1 }}>{supplier.name}</Text>
                  <TouchableOpacity onPress={clearSupplier} disabled={saving} accessibilityRole="button" accessibilityLabel="Trocar fornecedor" style={{ paddingLeft: 10 }}>
                    <Text style={{ color: '#059669', fontWeight: '800', fontSize: 12 }}>Trocar</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  <TextInput
                    style={inputStyle}
                    value={supplierQuery}
                    onChangeText={(value) => {
                      setSupplierQuery(value);
                      setSupplierSearchOpen(true);
                      setSupplier(null);
                      setProduct(null);
                      setCurrentStock(null);
                      setNewDesiredStock('');
                    }}
                    onFocus={() => setSupplierSearchOpen(true)}
                    placeholder="Digite ao menos 3 caracteres"
                    placeholderTextColor={colors.muted}
                    autoCapitalize="words"
                    editable={!saving}
                    accessibilityLabel="Buscar fornecedor"
                  />
                  {supplierQuery.trim().length > 0 && supplierQuery.trim().length < 3 ? <Text style={{ color: colors.muted, fontSize: 11, marginTop: 5 }}>Digite ao menos 3 caracteres para buscar.</Text> : null}
                  {supplierSearchOpen && supplierQuery.trim().length >= 3 ? (
                    <View style={{ borderColor: colors.border, borderWidth: 1, borderRadius: 12, marginTop: 6, overflow: 'hidden', backgroundColor: colors.surface }}>
                      {supplierLoading ? <ActivityIndicator style={{ padding: 12 }} color="#2563eb" />
                        : supplierError ? <Text accessibilityRole="alert" style={{ color: '#dc2626', padding: 12, fontSize: 12 }}>{supplierError}</Text>
                          : supplierResults.length ? supplierResults.slice(0, 5).map((option) => (
                            <TouchableOpacity key={option.id} onPress={() => selectSupplier(option)} style={{ paddingHorizontal: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.border }} accessibilityRole="button" accessibilityLabel={`Selecionar fornecedor ${option.name}`}>
                              <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{option.name}</Text>
                            </TouchableOpacity>
                          )) : <Text style={{ color: colors.muted, padding: 12, fontSize: 12 }}>Nenhum fornecedor encontrado.</Text>}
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
                  <TouchableOpacity onPress={clearProduct} disabled={saving} accessibilityRole="button" accessibilityLabel="Trocar produto" style={{ paddingLeft: 6 }}>
                    <Text style={{ color: '#059669', fontWeight: '800', fontSize: 12 }}>Trocar</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  <TextInput
                    style={[inputStyle, !supplier ? { opacity: 0.55 } : null]}
                    value={productQuery}
                    onChangeText={(value) => {
                      setProductQuery(value);
                      setProductSearchOpen(true);
                      setProduct(null);
                      setCurrentStock(null);
                    }}
                    onFocus={() => supplier && setProductSearchOpen(true)}
                    placeholder={supplier ? 'Buscar produto ou variação...' : 'Selecione um fornecedor primeiro'}
                    placeholderTextColor={colors.muted}
                    autoCapitalize="words"
                    editable={Boolean(supplier) && !saving}
                    accessibilityLabel="Buscar produto do fornecedor"
                  />
                  {supplier && productQuery.trim().length > 0 && !hasProductAutocompleteTerm(productQuery) ? <Text style={{ color: colors.muted, fontSize: 11, marginTop: 5 }}>Digite ao menos 3 caracteres para buscar.</Text> : null}
                  {supplier && productSearchOpen && hasProductAutocompleteTerm(productQuery) ? (
                    <View style={{ borderColor: colors.border, borderWidth: 1, borderRadius: 12, marginTop: 6, overflow: 'hidden', backgroundColor: colors.surface }}>
                      {productLoading ? <ActivityIndicator style={{ padding: 12 }} color="#2563eb" />
                        : productError ? <Text accessibilityRole="alert" style={{ color: '#dc2626', padding: 12, fontSize: 12 }}>{productError}</Text>
                          : products.length ? products.map((item) => (
                            <TouchableOpacity key={`${item.id}:${item.variationId}`} onPress={() => selectProduct(item)} style={{ paddingHorizontal: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.border }} accessibilityRole="button" accessibilityLabel={`Selecionar produto ${item.name}`}>
                              <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700', flexShrink: 1, flexWrap: 'wrap' }}>{item.name}</Text>
                              <Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>{item.sku ? `SKU: ${item.sku} · ` : ''}Saldo: {item.stock}</Text>
                            </TouchableOpacity>
                          )) : <Text style={{ color: colors.muted, padding: 12, fontSize: 12 }}>Nenhum produto encontrado para este fornecedor.</Text>}
                    </View>
                  ) : null}
                </>
              )}
            </View>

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
            <Text style={{ color: colors.muted, fontSize: 11, lineHeight: 16 }}>O histórico registra um ajuste com a diferença necessária para chegar ao novo saldo.</Text>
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
