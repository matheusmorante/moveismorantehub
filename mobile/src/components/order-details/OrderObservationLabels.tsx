import { StyleSheet, Text, View } from 'react-native';
import { AlertCircle } from 'lucide-react-native';
import {
  collectOrderImportantNotices,
  normalizeNoticeKey,
  splitNoticeTags,
} from '../../../../shared-utils/orders/orderNotices';

type Observation = {
  title: string;
  text: string;
  type: 'general' | 'address' | 'delivery' | 'customer';
};

export function buildOrderObservations(order: any): Observation[] {
  if (!order || typeof order !== 'object') return [];
  const data = order.order_data || order;
  const shipping = data.shipping || order.shipping || {};
  const customer = data.customerData || data.customer || {};
  const address = shipping.deliveryAddress || shipping.address || customer.address || {};

  const importantNotices: Observation[] = collectOrderImportantNotices(order).map((text) => ({
    title: 'Aviso do pedido',
    text,
    type: 'general',
  }));

  const addressNotices: Observation[] = splitNoticeTags(
    address.observation ||
      address.notes ||
      shipping.observation ||
      shipping.deliveryObservation ||
      '',
  ).map((text) => ({
    title: 'Endereço / referência',
    text,
    type: 'address',
  }));

  const customerNotices: Observation[] = splitNoticeTags(
    customer.notes || customer.observation || '',
  ).map((text) => ({
    title: 'Aviso do cliente',
    text,
    type: 'customer',
  }));

  const seen = new Set<string>();
  return [...importantNotices, ...addressNotices, ...customerNotices].filter((item) => {
    const key = normalizeNoticeKey(item.text);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function OrderObservationLabels({
  observations,
  dark,
}: {
  observations: Observation[];
  dark: boolean;
}) {
  if (!observations.length) return null;

  return (
    <View style={[styles.container, dark && styles.dark]}>
      <View style={styles.heading}>
        <AlertCircle size={16} color={dark ? '#fca5a5' : '#dc2626'} />
        <Text style={[styles.title, dark && styles.titleDark]}>
          Avisos importantes sobre o pedido
        </Text>
      </View>
      <View style={styles.labels}>
        {observations.map((item, index) => (
          <View key={`${item.type}-${index}`} style={[styles.label, dark && styles.labelDark]}>
            <Text style={[styles.labelText, dark && styles.labelTextDark]}>{item.text}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    gap: 10,
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  dark: { backgroundColor: '#1e293b', borderColor: '#ef4444' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  title: { fontSize: 11, fontWeight: '900', color: '#dc2626', textTransform: 'uppercase' },
  titleDark: { color: '#fca5a5' },
  labels: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  label: {
    maxWidth: '100%',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  labelDark: { backgroundColor: '#0f172a', borderColor: '#7f1d1d' },
  labelText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#991b1b',
    lineHeight: 17,
    flexShrink: 1,
  },
  labelTextDark: { color: '#f8fafc' },
});
