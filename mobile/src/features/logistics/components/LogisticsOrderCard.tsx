import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Clock, MapPin, Navigation, Package, Truck, Wrench } from 'lucide-react-native';
import { MobileDrill } from '../../../components/shared/MobileDrill';
import { OperationItemsList } from '../../../components/orders/OperationItemsList';
import { formatFullAddress, formatOrderCode } from '../../../utils/orderUtils';
import type { AssemblyHandlingOption } from '../../../utils/aiSummaryHelper';
import { OrderCardDeliveryFooter } from '../../../components/cards/OrderCardDeliveryFooter';
import { getOperationalScheduleDate } from '../../../utils/operationalSchedule';
import { presentOperationCardItems } from '../../../../../shared-utils/orders/operationCardItems';

export interface LogisticsOrderCardProps {
  order: any;
  handlingOptions: AssemblyHandlingOption[];
  isDarkMode: boolean;
  onSelectOrder?: (order: any) => void;
  onRequestMarkFulfilled?: (order: any) => void;
}

const formatDisplayTime = (sched: any, order: any): string => {
  if (order?.order_type === 'assistance' && order?.scheduled_time) {
    return order.scheduled_time;
  }
  if (sched?.startTime && sched?.endTime && sched.startTime !== sched.endTime) {
    return `${sched.startTime} - ${sched.endTime}`;
  }
  if (sched?.startTime) return sched.startTime;
  if (sched?.time) return sched.time;
  if (order?.scheduled_time) return order.scheduled_time;
  return 'Horário não definido';
};

const formatDisplayDate = (value: unknown): string => {
  const raw = String(value || '').trim();
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  return raw || 'Data não definida';
};

export const LogisticsOrderCard: React.FC<LogisticsOrderCardProps> = ({
  order: o,
  handlingOptions,
  isDarkMode,
  onSelectOrder,
  onRequestMarkFulfilled,
}) => {
  const oData = o?.order_data || {};
  const customerName = (
    oData.customerData?.fullName ||
    o?.customer_name ||
    'Consumidor'
  ).toUpperCase();
  const shipping = oData.shipping || {};
  const fullAddress = formatFullAddress(shipping, oData.customerData);
  const sched = shipping.scheduling || oData.schedule || {};
  const isDraft = ['draft', 'rascunho', 'drafts'].includes(String(o?.status || oData.status || '').toLowerCase());
  const isPending = Boolean(sched.pendingScheduling || oData.pendingScheduling || o?.pending_scheduling || o?.pendingScheduling);
  const operationalDate = getOperationalScheduleDate(o) || sched.date || sched.startDate;
  const displayTime = formatDisplayTime(sched, o);
  const displayDate = formatDisplayDate(operationalDate);
  const orderCode = formatOrderCode(o);
  const items = [...(oData.items || o?.items || []), ...(oData.assistanceItems || o?.assistance_items || [])];

  const orderType = (o?.order_type || oData.orderType || '').toLowerCase();
  const taskType = (o?.task_type || oData.taskType || '').toLowerCase();
  const deliveryMethod = (shipping.deliveryMethod || oData.deliveryMethod || '').toLowerCase();

  const isAssistance = orderType === 'assistance' || taskType === 'assistance';
  const isPickup =
    deliveryMethod === 'pickup' || deliveryMethod === 'retirada' || taskType === 'pickup';

  const orderHandling = (
    oData.handlingType ||
    oData.handling ||
    oData.deliveryType ||
    shipping.handlingType ||
    shipping.handling ||
    o?.handling ||
    ''
  ).toString();

  const itemList = presentOperationCardItems(items, {
    handlingOptions,
    fallbackHandling: o?.scheduleAppointment ? undefined : orderHandling,
    isReturn: orderType === 'return' || o?.is_return === true,
  });

  const distanceKm = shipping.distance != null ? Number(shipping.distance).toFixed(1) : null;
  const durationMin =
    shipping.durationMinutes != null ? Math.round(Number(shipping.durationMinutes)) : null;

  let cardBorderColor = '#10b981';
  if (o?.scheduleAppointment) cardBorderColor = '#2563eb';
  else if (isAssistance) cardBorderColor = '#f59e0b';
  else if (isPickup) cardBorderColor = '#a855f7';

  const primaryBadgeConfig = isAssistance
    ? { style: styles.badgeAssistance, Icon: Wrench, label: 'ASSISTÊNCIA' }
    : isPickup
      ? { style: styles.badgePickup, Icon: Package, label: 'RETIRADA' }
      : { style: styles.badgeDelivery, Icon: Truck, label: 'ENTREGA' };

  return (
    <TouchableOpacity
      key={o?.id}
      onPress={() => onSelectOrder && onSelectOrder(o)}
      style={[styles.card, { borderColor: cardBorderColor }, isDarkMode && styles.cardDark]}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={`Pedido ${orderCode}, ${customerName}${o?.scheduleAppointment?.total > 1 ? `, operação ${o.scheduleAppointment.index} de ${o.scheduleAppointment.total}` : ''}`}
    >
      {/* Top Badges Row */}
      <View style={styles.cardHeaderTop}>
        <View style={styles.cardHeaderBadges}>
          <View style={[styles.handlingBadge, primaryBadgeConfig.style]}>
            <primaryBadgeConfig.Icon size={12} color="#ffffff" />
            <Text style={styles.handlingBadgeText}>{primaryBadgeConfig.label}</Text>
          </View>

          {itemList.legend.includes('depot') && (
            <View style={[styles.handlingBadge, styles.badgeInternal]}>
              <MobileDrill size={12} color="#ffffff" />
              <Text style={styles.handlingBadgeText}>MONTAGEM DEPÓSITO</Text>
            </View>
          )}

          {itemList.legend.includes('outside') && (
            <View style={[styles.handlingBadge, styles.badgeOutside]}>
              <MobileDrill size={12} color="#ffffff" />
              <Text style={styles.handlingBadgeText}>MONTAGEM FORA</Text>
            </View>
          )}

          {o?.scheduleAppointment?.total > 1 && (
            <View style={[styles.handlingBadge, styles.badgeAppointment]}>
              <Text style={styles.handlingBadgeText}>
                OPERAÇÃO {o.scheduleAppointment.index}/{o.scheduleAppointment.total}
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Time & Status Row */}
      <View style={[styles.timeRow, isDarkMode && styles.timeRowDark]}>
        <View style={styles.timeLabelContainer}>
          <Clock size={15} color={cardBorderColor} />
          <Text style={[styles.timeText, isDarkMode && styles.textDark]}>
            {o?.scheduleAppointment ? `${displayDate} · ${displayTime}` : displayTime}
          </Text>
        </View>
        <View style={styles.statusBadges}>
          {isDraft && <View style={styles.statusBadge}><Text style={styles.statusBadgeText}>RASCUNHO</Text></View>}
          {(() => {
            const rawStatus = String(o?.status || oData.status || '').trim().toLowerCase();
            const isCompleted =
              ['fulfilled', 'atendido', 'delivered', 'entregue', 'retirado', 'completed'].includes(rawStatus) ||
              ['completed', 'delivered', 'entregue', 'retirado'].includes(
                String(o?.deliveryStatus || o?.delivery_status || oData.deliveryStatus || '').toLowerCase()
              ) ||
              Boolean(o?.deliveryFinishedAt || o?.delivery_finished_at || oData.deliveryFinishedAt);
            const isImmediatePickup = isPickup && Boolean(sched.immediatePickup);
            const badgeText = isPending
              ? 'AGENDAMENTO PENDENTE'
              : isImmediatePickup
                ? 'RETIRADA IMEDIATA'
                : isCompleted
                  ? 'ATENDIDO'
                  : 'AGENDADO';
            const canMarkFulfilled =
              !isDraft &&
              !isPending &&
              !isImmediatePickup &&
              !isCompleted &&
              !['showroom', 'return'].includes(orderType) &&
              Boolean(o?.id) &&
              Boolean(onRequestMarkFulfilled);

            return canMarkFulfilled ? (
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={(event) => {
                  event.stopPropagation?.();
                  onRequestMarkFulfilled?.(o);
                }}
                style={styles.statusBadge}
                accessibilityRole="button"
                accessibilityLabel="Status: Agendado. Toque para alterar para atendido"
              >
                <Text style={styles.statusBadgeText}>{badgeText}</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.statusBadge}>
                <Text style={styles.statusBadgeText}>{badgeText}</Text>
              </View>
            );
          })()}
        </View>
      </View>

      {/* Customer Name */}
      <Text style={[styles.customerName, isDarkMode && styles.textDark]}>{customerName}</Text>
      {orderCode !== '—' && <Text style={[styles.orderCode, isDarkMode && styles.textDark]}>#{orderCode}</Text>}

      {/* Address Box */}
      <View style={[styles.addressBox, isDarkMode && styles.addressBoxDark]}>
        <MapPin size={15} color="#ef4444" style={styles.addressPin} />
        <Text style={[styles.addressText, isDarkMode && styles.textDark]}>{fullAddress}</Text>
      </View>

      {/* Distance & Time Box */}
      {distanceKm || durationMin ? (
        <View style={[styles.routeMetricsBox, isDarkMode && styles.routeMetricsBoxDark]}>
          {distanceKm ? (
            <View style={styles.metricItemRow}>
              <Navigation size={13} color={cardBorderColor} />
              <Text style={[styles.metricKmText, { color: cardBorderColor }]}>
                {distanceKm} KM
              </Text>
            </View>
          ) : null}
          {distanceKm && durationMin ? <Text style={styles.metricDivider}>|</Text> : null}
          {durationMin ? (
            <Text style={styles.metricDurationText}>
              ~ {durationMin} MIN
            </Text>
          ) : null}
        </View>
      ) : null}

      <OperationItemsList
        content={itemList}
        title={isAssistance ? 'Peças / Materiais' : undefined}
        dark={isDarkMode}
      />

      {/* Rodapé de Etapas da Entrega */}
      <OrderCardDeliveryFooter
        order={o}
        dark={isDarkMode}
        onlyActiveStages
        onPress={() => onSelectOrder && onSelectOrder(o)}
      />
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#10b981',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  cardDark: {
    backgroundColor: '#1e293b',
    borderColor: '#334155',
  },
  cardHeaderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  cardHeaderBadges: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  handlingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    maxWidth: '100%',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 4,
  },
  badgeDelivery: { backgroundColor: '#10b981' },
  badgePickup: { backgroundColor: '#a855f7' },
  badgeAssistance: { backgroundColor: '#f59e0b' },
  badgeAppointment: { backgroundColor: '#2563eb' },
  badgeInternal: { backgroundColor: '#f59e0b', borderColor: '#d97706', borderWidth: 1 },
  badgeOutside: { backgroundColor: '#dc2626', borderColor: '#b91c1c', borderWidth: 1 },
  handlingBadgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
    lineHeight: 11,
    flexShrink: 1,
    minWidth: 0,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 6,
  },
  timeRowDark: { backgroundColor: '#0f172a' },
  timeLabelContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  timeText: { fontSize: 12, fontWeight: '800', color: '#1e293b', flexShrink: 1 },
  textDark: { color: '#f8fafc' },
  statusBadges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 6, flexShrink: 1 },
  statusBadge: {
    backgroundColor: '#e2e8f0',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  statusBadgeText: {
    color: '#475569',
    fontSize: 9,
    fontWeight: '900',
  },
  customerName: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 4,
    flexShrink: 1,
  },
  orderCode: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748b',
  },
  addressBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: '#f8fafc',
    padding: 8,
    borderRadius: 8,
    marginBottom: 6,
  },
  addressBoxDark: { backgroundColor: '#0f172a' },
  addressPin: {
    marginTop: 2,
  },
  addressText: { fontSize: 12, color: '#334155', flex: 1, lineHeight: 16 },
  routeMetricsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f0fdf4',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginBottom: 6,
    alignSelf: 'flex-start',
  },
  routeMetricsBoxDark: { backgroundColor: '#064e3b' },
  metricItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metricKmText: {
    fontSize: 11,
    fontWeight: '800',
  },
  metricDivider: {
    color: '#cbd5e1',
  },
  metricDurationText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748b',
  },
});
