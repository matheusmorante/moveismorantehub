import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Minus, Plus, Trash2 } from 'lucide-react-native';
import { FormTextInput } from '../../../../../../components/shared/FormTextInput';
import { compositionTabStyles as styles } from './compositionTab.styles';

interface CompositionItemCardProps {
  item: any;
  dark: boolean;
  quantityText: string;
  onStepQuantity: (quantity: number) => void;
  onUpdateQuantity: (value: string) => void;
  onCommitQuantity: () => void;
  onRemove: () => void;
}

/** Cartão de um item componente com ajuste de quantidade, subtotal e remoção. */
export const CompositionItemCard: React.FC<CompositionItemCardProps> = ({
  item,
  dark,
  quantityText,
  onStepQuantity,
  onUpdateQuantity,
  onCommitQuantity,
  onRemove,
}) => (
  <View style={[styles.varItem, dark && styles.darkCard]}>
    <View style={styles.varHeader}>
      <View style={styles.varHeaderLeft}>
        <Text style={[styles.varSku, dark && styles.lightText]}>
          {item.productCode || item.productId?.slice(0, 8)}
        </Text>
        <Text style={[styles.varAttr, dark && styles.dimText]}>
          {item.description || item.productName || 'Produto'}
        </Text>
        <Text style={[styles.varStock, dark && styles.dimText]}>
          Unit.: R$ {Number(item.unitPrice || 0).toFixed(2)} · Estoque:{' '}
          {Number(item.stock ?? 0)}
        </Text>
      </View>
    </View>

    <View style={styles.varEdit}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.label, dark && styles.dimText]}>Quantidade</Text>
          <View style={styles.quantityControl}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Diminuir quantidade"
              onPress={() => onStepQuantity(Number(item.quantity || 1) - 1)}
              style={styles.quantityButton}
            >
              <Minus size={14} color="#64748b" />
            </TouchableOpacity>
            <FormTextInput
              value={quantityText}
              onChangeText={onUpdateQuantity}
              onBlur={onCommitQuantity}
              keyboardType="decimal-pad"
              style={[
                styles.input,
                styles.quantityInput,
                dark && styles.darkInput,
                dark && styles.lightText,
              ]}
            />
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Aumentar quantidade"
              onPress={() => onStepQuantity(Number(item.quantity || 1) + 1)}
              style={styles.quantityButton}
            >
              <Plus size={14} color="#64748b" />
            </TouchableOpacity>
          </View>
        </View>
      </View>
      <TouchableOpacity onPress={onRemove} style={styles.removeBtn}>
        <Trash2 size={14} color="#ef4444" />
        <Text style={styles.removeBtnText}>Remover Item</Text>
      </TouchableOpacity>
      <Text style={[styles.itemSubtotal, dark && styles.dimText]}>
        Subtotal: R${' '}
        {(Number(item.unitPrice || 0) * Math.max(1, Number(item.quantity || 1))).toFixed(2)}
      </Text>
    </View>
  </View>
);
