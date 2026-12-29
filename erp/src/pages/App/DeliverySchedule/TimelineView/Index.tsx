import React from 'react';
import ReturnIcon from '@/components/shared/ReturnIcon';
import PickupIcon from '@/components/shared/PickupIcon';
import Order from '../../../types/order.type';
import { getSettings } from '@/pages/utils/settingsService';
import { resolveEffectiveSchedule } from '../../../../../../shared-utils/commercialOrderRules';
import { resolveOperationAddress } from '../../../../../../shared-utils/orders/operationAddress';
import { resolveOrderWeatherCoords } from '../../../../../../shared-utils/weather/dailyWeatherService';
import { useDayWeather } from '@/hooks/useDailyWeather';
import { WeatherRainIndicator } from '@/components/shared/WeatherRainIndicator';
import { formatCurrency, formatDate, getLocalISODate, stringifyFullAddressWithObservation } from '../../../utils/shared/formatters';
import {
  getOrderTypeClasses,
  resolveOrderColor,
  translateStatus,
} from '../../../utils/orderTypeColorUtils';
import { Drill } from '@/components/shared/DrillIcon';
import { formatOrderCode, getOrderIndex } from '../../../utils/orderCode';

interface Props {
  schedule: Record<string, Order[]>;
  onOrderClick: (order: Order) => void;
  isReadOnly?: boolean;
  hasInitialScrolled?: React.MutableRefObject<boolean>;
  pendingOrders?: Order[];
}

const TimelineNode = ({
  order,
  scheduleDate,
  onOrderClick,
}: {
  order: Order;
  scheduleDate?: string;
  onOrderClick: (order: Order) => void;
}) => {
  const settings = getSettings();
  const orderCode = getOrderIndex(order) ? formatOrderCode(order) : null;
  const colors = settings.orderTypeColors ?? {
    delivery: 'green',
    pickup: 'purple',
    assistance: 'orange',
  };

  const isAssistance = order.orderType === 'assistance' || (order as any).taskType === 'assistance';
  const isAssemblyTask = (order as any).taskType === 'assembly';
  const isPickupTask = (order as any).taskType === 'pickup';

  const colorKey = isAssemblyTask
    ? 'rose'
    : resolveOrderColor(order.orderType, order.shipping?.deliveryMethod, colors);
  const cls = getOrderTypeClasses(colorKey);

  const scheduling = order.shipping?.scheduling;
  const scheduleRes = resolveEffectiveSchedule(order);
  const activeOption = scheduleRes.effective;
  const weatherDate = scheduling?.pendingScheduling
    ? null
    : scheduleDate || activeOption?.date || scheduling?.date || null;
  const weatherForecast = useDayWeather(weatherDate, resolveOrderWeatherCoords(order));

  let displayTime = 'N/D';
  if (isAssistance) {
    displayTime = (order as any).scheduledTime || activeOption?.formattedTime || 'N/D';
  } else if (activeOption?.formattedTime) {
    displayTime = activeOption.formattedTime;
  } else if (scheduling) {
    displayTime =
      scheduling.type === 'range'
        ? `${scheduling.startTime} - ${scheduling.endTime}`
        : scheduling.startTime || scheduling.time || 'N/D';
  }

  const typeLabel = isAssemblyTask
    ? 'Montagem'
    : isAssistance
      ? 'Assistência'
      : isPickupTask
        ? 'Retirada'
        : 'Entrega';

  const allOptions = [
    ...(settings.deliveryHandlingOptions || []),
    ...(settings.pickupHandlingOptions || []),
  ];

  const allItems = [...(order.items || []), ...((order.assistanceItems as any) || [])];

  const isReturn =
    order.orderType === 'return' ||
    (order as any).type === 'return' ||
    (order as any).is_return === true;

  const isAssemblyOutside =
    !isReturn &&
    allItems.some((item) => {
      if (!item) return false;
      const hLabel = (item.handlingType || '').trim().toLowerCase();
      if (!hLabel) return false;
      const foundOpt = allOptions.find((opt) => (opt?.label || '').trim().toLowerCase() === hLabel);
      return foundOpt?.isAssemblyOutside === true;
    });

  const isOnlyInternalAssembly =
    !isReturn &&
    allItems.some((item) => {
      if (!item) return false;
      const hLabel = (item.handlingType || '').trim().toLowerCase();
      if (!hLabel) return false;
      const foundOpt = allOptions.find((opt) => (opt?.label || '').trim().toLowerCase() === hLabel);
      return foundOpt?.includeInAssemblySchedule === true && !foundOpt?.isAssemblyOutside;
    });

  return (
    <div className="relative pl-16 pb-16 group last:pb-8" onClick={() => onOrderClick(order)}>
      {/* The Dot on the timeline - Centered with the first row of the card */}
      <div
        className={`absolute left-0 top-8 w-6 h-6 -ml-3 rounded-full border-4 border-white dark:border-slate-900 z-10 shadow-lg transition-all duration-300 group-hover:scale-125 ${isAssemblyTask ? 'bg-rose-500' : cls.dotBg}`}
      />

      {/* Connecting line segment (vertical) */}
      <div className="absolute left-0 top-14 bottom-0 w-0.5 bg-slate-100 dark:bg-slate-800 -ml-0.25 group-last:hidden" />

      <div
        className={`p-8 rounded-[2.5rem] border transition-all duration-300 cursor-pointer ${cls.cardBg} ${cls.cardBorder} hover:shadow-premium-lg group-hover:border-blue-300 dark:group-hover:border-blue-800 relative overflow-hidden`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-7 w-7 items-center justify-center ${order.orderType === 'return' ? '' : `rounded-md text-white border border-white/20 shadow-2xs ${
                isAssistance
                  ? 'bg-orange-500 border-orange-600'
                  : isPickupTask
                    ? 'bg-purple-600 border-purple-700'
                    : 'bg-emerald-600 border-emerald-700'
              }`}`}
              title={
                isAssistance
                  ? 'Assistência Técnica'
                  : isPickupTask
                    ? 'Retirada na Loja'
                    : order.orderType === 'return'
                      ? 'Devolução'
                      : 'Entrega'
              }
            >
              {order.orderType === 'return' ? (
                <ReturnIcon className="h-7 w-7" />
              ) : (
                isAssistance ? (
                  <i className="bi bi-wrench-adjustable text-[15px] text-white" />
                ) : isPickupTask ? (
                  <PickupIcon white className="h-4 w-4" />
                ) : (
                  <i className="bi bi-truck text-[13px] text-white" />
                )
              )}
            </div>
            <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200">
              {orderCode && <span className="text-[10px] font-black tracking-wide">#{orderCode}</span>}
              <i className="bi bi-clock-fill text-xs opacity-50" />
              <span className="text-xs font-black tracking-tight">{displayTime}</span>
              {(order as any).scheduleAppointment?.total > 1 && (
                <span className="rounded-full border border-blue-100 bg-blue-50 px-2 py-0.5 text-[9px] font-black uppercase tracking-wide text-blue-700 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300">
                  Operação {(order as any).scheduleAppointment.index}/{(order as any).scheduleAppointment.total}
                </span>
              )}
              {scheduleRes.isUsingAlternative && activeOption && (
                <span className="text-[9px] font-black text-amber-900 bg-amber-400 dark:bg-amber-500 dark:text-slate-950 uppercase ml-2 px-2 py-0.5 rounded-md border border-amber-500 shadow-2xs inline-flex items-center gap-1">
                  <i className="bi bi-arrow-repeat text-[10px]" />
                  ALTERNATIVO • {activeOption.label} ({activeOption.formattedDate})
                </span>
              )}
              {!scheduleRes.isUsingAlternative && scheduleRes.alternatives.length > 0 && (
                <span
                  className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase ml-2 px-2 py-0.5 bg-slate-100 dark:bg-slate-800/60 rounded-md border border-slate-200 dark:border-slate-700"
                  title={scheduleRes.alternativesSummaryText}
                >
                  +{scheduleRes.alternatives.length} alt.
                </span>
              )}
              {scheduling?.dateType === 'range' && scheduling?.endDate && !scheduleRes.isUsingAlternative && (
                <span className="text-[9px] font-bold text-blue-500 uppercase ml-2 px-2 py-0.5 bg-blue-50 dark:bg-blue-900/20 rounded-md border border-blue-100 dark:border-blue-900/30">
                  Até {formatDate(scheduling.endDate)}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <WeatherRainIndicator forecast={weatherForecast} size="sm" align="right" />
            <div
              className={`px-3 py-1 rounded-xl text-[9px] font-black uppercase tracking-widest border ${
                order.status === 'fulfilled'
                  ? 'bg-emerald-50 text-emerald-600 border-emerald-100'
                  : order.status === 'scheduled'
                    ? 'bg-amber-50 text-amber-600 border-amber-100'
                    : 'bg-slate-50 text-slate-500 border-slate-100'
              }`}
            >
              {translateStatus(order.status, order)}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <h4 className="text-xl font-black text-slate-900 dark:text-slate-100 uppercase tracking-tighter leading-none">
            {order.customerData?.fullName || 'Consumidor'}
          </h4>
          <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-2">
            <i className="bi bi-geo-alt-fill text-red-500" />
            {stringifyFullAddressWithObservation(resolveOperationAddress(order.shipping, order.customerData)) || 'Endereço não informado'}
          </p>
        </div>

        {/* Assembly Badges */}
        <div className="flex items-center gap-1.5 flex-wrap mt-3">
          {isOnlyInternalAssembly && (
            <div
              className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-500 text-white border border-amber-600 shadow-2xs"
              title="Montagem Depósito (antes da entrega/retirada)"
            >
              <Drill size={14} className="text-white fill-white" />
            </div>
          )}

          {isAssemblyOutside && (
            <div
              className="flex h-7 w-7 items-center justify-center rounded-md bg-red-600 text-white border border-red-700 shadow-2xs"
              title="Montagem Fora (na casa do cliente)"
            >
              <Drill size={14} className="text-white fill-white" />
            </div>
          )}
        </div>

        {/* Items Summary */}
        <div className="mt-4 flex flex-wrap gap-2">
          {[...(order.items || []), ...(order.assistanceItems || [])]
            .filter(Boolean)
            .slice(0, 4)
            .map((item, i) => (
              <div
                key={i}
                className="px-2.5 py-1 bg-white/50 dark:bg-slate-900/50 border border-slate-200/50 dark:border-slate-800/50 rounded-lg text-[9px] font-black text-slate-600 dark:text-slate-400 uppercase tracking-widest"
              >
                {item.quantity}x {item.description}
              </div>
            ))}
          {[...(order.items || []), ...(order.assistanceItems || [])].filter(Boolean).length >
            4 && (
            <div className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-[9px] font-black text-slate-400 uppercase tracking-widest">
              +{' '}
              {[...(order.items || []), ...(order.assistanceItems || [])].filter(Boolean).length -
                4}{' '}
              itens
            </div>
          )}
        </div>

        {/* Accent shape */}
        <div
          className={`absolute top-0 right-0 w-24 h-24 rotate-45 translate-x-12 -translate-y-12 opacity-5 pointer-events-none ${isAssemblyTask ? 'bg-rose-500' : cls.dotBg}`}
        />
      </div>
    </div>
  );
};

const ScheduleTimelineView = ({
  schedule,
  onOrderClick,
  hasInitialScrolled,
  pendingOrders = [],
}: Props) => {
  React.useEffect(() => {
    if (hasInitialScrolled?.current) return;

    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    // Find the closest date (today or future)
    const availableDates = Object.keys(schedule).sort();
    const targetDate = availableDates.find((d) => d >= todayStr) || availableDates[0];

    if (!targetDate) return;

    setTimeout(() => {
      const element = document.getElementById(`timeline-date-${targetDate}`);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (hasInitialScrolled) hasInitialScrolled.current = true;
      }
    }, 300);
  }, [schedule, hasInitialScrolled]);

  return (
    <div className="max-h-[80vh] overflow-y-auto pr-4 custom-scrollbar py-12">
      <div className="max-w-[95%] mx-auto px-4 sm:px-10">
        {pendingOrders.length > 0 && (
          <div className="mb-24">
            <div className="sticky top-0 z-20 flex items-center gap-6 mb-12 bg-orange-50/90 dark:bg-orange-900/90 backdrop-blur-xl px-8 py-6 rounded-[2rem] border border-orange-100 dark:border-orange-800 shadow-premium-sm">
              <div className="flex flex-col">
                <span className="text-[10px] font-black text-orange-600 dark:text-orange-400 uppercase tracking-[0.3em]">
                  Aguardando Definição
                </span>
                <h3 className="text-3xl font-black text-orange-800 dark:text-orange-100 uppercase tracking-tight">
                  Entregas a Agendar
                </h3>
              </div>
              <div className="h-px flex-1 bg-gradient-to-r from-orange-200 to-transparent dark:from-orange-800"></div>
              <div className="px-6 py-3 bg-orange-100 dark:bg-orange-800 rounded-2xl border border-orange-200 dark:border-orange-700 text-[10px] font-black text-orange-500 uppercase tracking-widest">
                {pendingOrders.length} {pendingOrders.length === 1 ? 'Pedido' : 'Pedidos'}
              </div>
            </div>

            <div className="relative border-l-2 border-orange-100 dark:border-orange-800 ml-3">
              {pendingOrders.map((order, i) => (
                <TimelineNode key={(order as any)._taskKey || order.id || i} order={order} onOrderClick={onOrderClick} />
              ))}
            </div>
          </div>
        )}

        {Object.entries(schedule).map(([date, orders]) => {
          const isToday = date === getLocalISODate();
          const dateObj = new Date(date + 'T00:00:00');
          const formattedDate = dateObj.toLocaleDateString('pt-BR', {
            day: '2-digit',
            month: 'long',
          });
          return (
            <div key={date} id={`timeline-date-${date}`} className="mb-24">
              {/* Date Header */}
              <div className={`sticky top-0 z-20 flex items-center gap-6 mb-12 backdrop-blur-xl px-8 py-6 rounded-[2rem] border shadow-premium-sm ${
                isToday
                  ? 'bg-blue-700 border-blue-800 dark:bg-blue-800 dark:border-blue-600'
                  : 'bg-white/90 border-slate-100 dark:bg-slate-900/90 dark:border-slate-800'
              }`}>
                <div className="flex flex-col">
                  {isToday ? (
                    <h3 className="text-3xl font-black tracking-tight text-white">
                      Hoje, {formattedDate}
                    </h3>
                  ) : (
                    <>
                      <span className="text-[10px] font-black text-blue-600 uppercase tracking-[0.3em] dark:text-blue-400">
                        {dateObj.toLocaleDateString('pt-BR', { weekday: 'long' })}
                      </span>
                      <h3 className="text-3xl font-black uppercase tracking-tight text-slate-800 dark:text-slate-100">
                        {formattedDate}
                      </h3>
                    </>
                  )}
                </div>
                <div className={`h-px flex-1 bg-gradient-to-r ${
                  isToday
                    ? 'from-blue-300/70 to-transparent'
                    : 'from-slate-200 to-transparent dark:from-slate-800'
                }`}></div>
                <div className={`px-6 py-3 rounded-2xl border text-[10px] font-black uppercase tracking-widest ${
                  isToday
                    ? 'bg-white/15 border-white/20 text-blue-50'
                    : 'bg-slate-50 border-slate-100 text-slate-400 dark:bg-slate-800 dark:border-slate-700'
                }`}>
                  {orders.length} {orders.length === 1 ? 'Pedido' : 'Pedidos'}
                </div>
              </div>

              <div className="relative border-l-2 border-slate-100 dark:border-slate-800 ml-3">
                {orders.map((order, i) => (
                  <TimelineNode
                    key={(order as any)._taskKey || order.id || i}
                    order={order}
                    scheduleDate={date}
                    onOrderClick={onOrderClick}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ScheduleTimelineView;
