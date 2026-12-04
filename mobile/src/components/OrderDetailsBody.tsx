import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { supabase } from '../services/supabaseClient';
import { getOrderTotalValue } from '../utils/orderUtils';
import { isAssemblyInternalType, isAssemblyOutsideType } from '../utils/aiSummaryHelper';
import { classifyDeliveryService } from '../features/logistics/domain/deliveryServiceClassification';
import { OrderDeliveryStartFooter } from './order-details/OrderDeliveryStartFooter';
import {
  buildOrderObservations,
  OrderObservationLabels,
} from './order-details/OrderObservationLabels';
import {
  AddressSection,
  CustomerSection,
  ItemsSection,
  OrderTypeBadges,
} from './order-details/OrderDetailsSections';
import { getPendingPaymentTotal, OrderPaymentSection } from './order-details/OrderPaymentSection';
import { getDetailOperationShippings } from '../../../shared-utils/orders/operationAddress';

interface Props {
  order: any;
  isDarkMode: boolean;
  onStartDelivery?: () => void;
  canStartDelivery?: boolean;
  onViewDelivery?: () => void;
}

export function OrderDetailsBody({
  order,
  isDarkMode,
  onStartDelivery,
  canStartDelivery = true,
  onViewDelivery,
}: Props) {
  const [handlingOptions, setHandlingOptions] = useState<any[]>([]);
  const [handlingOptionsLoaded, setHandlingOptionsLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    const loadHandlingOptions = async () => {
      try {
        const { data, error } = await supabase
          .from('settings')
          .select('delivery:data->deliveryHandlingOptions,pickup:data->pickupHandlingOptions')
          .eq('id', 'app')
          .maybeSingle();
        if (error) throw error;
        const settings = data || {};
        if (!active) return;
        setHandlingOptions([
          ...(settings.delivery || []),
          ...(settings.pickup || []),
        ]);
      } catch (error) {
        console.warn('[OrderDetailsBody] Falha ao carregar opções de montagem:', error);
      } finally {
        if (active) setHandlingOptionsLoaded(true);
      }
    };
    void loadHandlingOptions();

    return () => {
      active = false;
    };
  }, []);
  if (!order) return null;

  const data = order.order_data || order;
  const customer = data.customerData || data.customer || {};
  const shipping = data.shipping || {};
  const items = data.items || order.items || data.assistanceItems || order.assistance_items || [];
  const operationShippings = getDetailOperationShippings(order);
  const payments = Array.isArray(data.payments) ? data.payments : [];
  const deliveryMethod = String(shipping.deliveryMethod || data.deliveryMethod || '').toLowerCase();
  const pickup = /pickup|retirada/.test(deliveryMethod);
  const isDeliveryOrder = classifyDeliveryService(order).isDelivery && !pickup;
  const assistance =
    String(order.order_type || data.orderType || '').toLowerCase() === 'assistance';
  const handling = String(
    data.handlingType ||
      data.handling ||
      data.deliveryType ||
      shipping.handlingType ||
      shipping.handling ||
      order.handling ||
      ''
  );
  const outside =
    handlingOptionsLoaded &&
    (isAssemblyOutsideType(handling, handlingOptions) ||
      items.some((item: any) =>
        isAssemblyOutsideType(String(item.handlingType || item.handling || ''), handlingOptions)
      ));
  const internal =
    handlingOptionsLoaded &&
    (isAssemblyInternalType(handling, handlingOptions) ||
      items.some((item: any) =>
        isAssemblyInternalType(String(item.handlingType || item.handling || ''), handlingOptions)
      ));

  const seller = data.seller || order.seller || data.sellerName || data.sellerData?.fullName;
  const totalValue = getOrderTotalValue(order);
  const itemsSummary = data.itemsSummary || order.items_summary || {};
  const shippingValue = Number(shipping.value || data.shippingValue || order.shipping_value || 0);
  const paymentsSummary = data.paymentsSummary || order.payments_summary || {};
  const totalPaid =
    paymentsSummary.totalAmountPaid != null ? Number(paymentsSummary.totalAmountPaid) : undefined;
  const amountRemaining =
    paymentsSummary.amountRemaining != null ? Number(paymentsSummary.amountRemaining) : undefined;

  const isReturn =
    String(order.order_type || data.orderType || '').toLowerCase() === 'return';

  return (
    <ScrollView
      style={{ flex: 1, paddingHorizontal: 16, paddingTop: 16 }}
      contentContainerStyle={{ gap: 16, paddingBottom: 160 }}
    >
      <OrderObservationLabels observations={buildOrderObservations(order)} dark={isDarkMode} />
      <OrderTypeBadges
        isReturn={isReturn}
        assistance={assistance}
        pickup={pickup}
        internal={internal}
        outside={outside}
      />
      <CustomerSection customer={customer} seller={seller} dark={isDarkMode} />
      {operationShippings.map((operation) => (
        <View key={operation.id} style={{ gap: 8 }}>
          {operation.label && <Text style={{ color: isDarkMode ? '#cbd5e1' : '#475569', fontSize: 12, fontWeight: '800' }}>{operation.label}</Text>}
          <AddressSection
            shipping={operation.shipping}
            customer={customer}
            schedule={operation.shipping.scheduling || data.schedule || {}}
            order={order}
            isPickup={/pickup|retirada/.test(String(operation.shipping.deliveryMethod || operation.shipping.deliveryType || '').toLowerCase())}
            dark={isDarkMode}
          />
        </View>
      ))}
      <ItemsSection
        items={items}
        itemsSummary={itemsSummary}
        shippingValue={shippingValue}
        total={totalValue}
        dark={isDarkMode}
        handlingOptions={handlingOptions}
        fallbackHandling={order.scheduleAppointment ? undefined : handling}
        isReturn={isReturn}
        assemblyKind={
          order.taskType === 'assembly' &&
          String(data.orderType || order.order_type || '').toLowerCase() === 'showroom'
            ? 'depot'
            : undefined
        }
      />
      <OrderPaymentSection
        payments={payments}
        fallbackMethod={data.paymentMethod || data.payment_method}
        totalPaid={totalPaid}
        amountRemaining={amountRemaining}
        totalOrderValue={totalValue}
        dark={isDarkMode}
      />
      <OrderDeliveryStartFooter
        order={order}
        onStart={onStartDelivery}
        onViewDelivery={onViewDelivery}
        allowed={canStartDelivery && isDeliveryOrder}
      />
    </ScrollView>
  );
}
