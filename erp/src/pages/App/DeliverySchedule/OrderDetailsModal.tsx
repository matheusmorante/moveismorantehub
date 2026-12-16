import Order from '../../types/order.type';
import ModalHeader from './OrderDetailsModalComponents/ModalHeader';
import {
  CustomerSection,
  ShippingSection,
  SchedulingSection,
} from './OrderDetailsModalComponents/CustomerShippingInfo';
import {
  ItemsTable,
  FinancialSummary,
  PaymentDetails,
} from './OrderDetailsModalComponents/ItemsFinancialInfo';
import MapRoute from '../SalesOrder/ShippingComponents/MapRoute';

interface Props {
  order: Order;
  onClose: () => void;
  onEdit?: (order: Order) => void;
  isReadOnly?: boolean;
}

import { autoCalculateRouteDistance } from '../../utils/maps';
import { updateOrder } from '../../utils/orderHistoryService';
import { toast } from 'react-toastify';
import { formatOrderCode } from '../../utils/orderCode';
import { useState, useEffect } from 'react';
import { loadCompleteOrder } from '../../utils/orderDetailsLoader';
import { isOrderSummary } from '../../../../../shared-utils/orderSummaryQuery';
import { expandOrderAppointments } from '../../../../../shared-utils/orderAppointmentOccurrences';
import { collectOrderImportantNotices } from '../../../../../shared-utils/orders/orderNotices';
import { getDetailOperationShippings, resolveOperationAddress } from '../../../../../shared-utils/orders/operationAddress';

const CompleteOrderDetailsModal = ({ order: initialOrder, onClose, onEdit, isReadOnly }: Props) => {
  const [order, setOrder] = useState(initialOrder);
  const [isRecalculating, setIsRecalculating] = useState(false);
  const operationShippings = getDetailOperationShippings(order);
  const importantNotices = collectOrderImportantNotices(order);
  const isReturn = order.orderType === 'return' ||
    (order as any).type === 'return' ||
    (order as any).is_return === true;

  const handleRecalculate = async () => {
    if (!order.customerData?.fullAddress) return;
    setIsRecalculating(true);
    try {
      const res = await autoCalculateRouteDistance(order.customerData.fullAddress);
      if (res) {
        const updatedOrder = {
          ...order,
          shipping: {
            ...order.shipping!,
            distance: res.distanceKm,
            durationMinutes: res.durationMinutes,
            destinationCoords: res.destinationCoords,
            routeGeoJSON: res.routeGeoJSON,
          },
        };
        await updateOrder(order.id!, updatedOrder);
        setOrder(updatedOrder);
        // No toast on automatic success to avoid cluttering, but keeping for manual if needed
      }
    } catch (e) {
      console.error('Erro no cálculo automático de rota:', e);
    } finally {
      setIsRecalculating(false);
    }
  };

  // Recálculo acionado sob demanda pelo operador através do botão correspondente

  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[999999] flex items-center justify-center bg-slate-900/70 p-0 backdrop-blur-md animate-fade-in transition-colors duration-300 xl:p-6"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full flex-col overflow-hidden border-0 bg-white shadow-2xl animate-slide-up transition-colors duration-300 dark:bg-slate-900 xl:h-auto xl:max-h-[92vh] xl:w-[min(94vw,1280px)] xl:rounded-[2.5rem] xl:border xl:border-slate-100 xl:dark:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        <ModalHeader
          reference={formatOrderCode(order)}
          orderDate={order.date}
          seller={order.seller}
          onClose={onClose}
          onEdit={onEdit ? () => onEdit(order) : undefined}
        />

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 xl:p-8 custom-scrollbar">
          <div className="space-y-6 sm:space-y-8">
            {/* Avisos importantes sobre o pedido */}
            {importantNotices.length > 0 && (
              <section>
                <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-red-600 dark:text-red-400 mb-3 flex items-center gap-2">
                  <i className="bi bi-megaphone-fill text-red-500" /> Avisos importantes sobre o pedido
                </h3>
                <div className="flex flex-wrap gap-2.5 p-4 sm:p-5 bg-red-50/40 dark:bg-red-950/20 border border-red-100 dark:border-red-900/30 rounded-2xl transition-colors duration-300">
                  {importantNotices.map((tag: string, idx: number) => (
                    <span
                      key={idx}
                      className="inline-flex items-center px-3.5 py-1.5 rounded-xl text-xs font-black bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/40 shadow-sm shadow-red-100/50 dark:shadow-none"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </section>
            )}

            {/* 1. Cliente, Endereço e Agendamento */}
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2 xl:gap-8">
              <CustomerSection
                fullName={order.customerData?.fullName}
                phone={order.customerData?.phone}
                noPhone={order.customerData?.noPhone}
                email={order.customerData?.email}
                cpfCnpj={order.customerData?.cpfCnpj}
                observations={order.customerData?.observations}
                additionalContacts={order.customerData?.additionalContacts}
              />

              <div className="space-y-6">
                {operationShippings.map(({ id, label, shipping }) => {
                  const isPickup = shipping.deliveryMethod === 'pickup';
                  return (
                    <div key={id} className="space-y-6">
                      {label && <h3 className="text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">{label}</h3>}
                      {!isPickup && (
                        <div className="relative group/shipping">
                          <ShippingSection
                            fullAddress={resolveOperationAddress(shipping, order.customerData)}
                            distance={shipping.distance}
                            durationMinutes={shipping.durationMinutes}
                            deliveryResponsibleName={
                              order.deliveryResponsibleName ||
                              (order as any).shipping?.deliveryResponsibleName
                            }
                            deliveryResponsibles={
                              order.deliveryResponsibles ||
                              (order as any).shipping?.deliveryResponsibles
                            }
                            isReadOnly={isReadOnly}
                          />
                          {isRecalculating && (
                            <div className="absolute top-0 right-0 p-2 text-[10px] font-black uppercase tracking-widest text-blue-500 transition-colors flex items-center gap-2">
                              <div className="w-3 h-3 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                              Calculando Dados Logísticos...
                            </div>
                          )}
                        </div>
                      )}
                      <SchedulingSection scheduling={shipping.scheduling} isPickup={isPickup} />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 2. Lista de Itens (abaixo do agendamento da entrega) */}
            <ItemsTable
              items={[
                ...(order.items || []),
                ...(order.assistanceItems || []).map((ai) => ({
                  ...ai,
                  unitPrice: 0,
                  isAssistanceItem: true,
                })),
              ]}
              fallbackHandling={(order as any).scheduleAppointment ? undefined : (order as any).handlingType}
              isReturn={isReturn}
              assemblyKind={
                (order as any).taskType === 'assembly' && order.orderType === 'showroom'
                  ? 'depot'
                  : undefined
              }
            />

            {/* 3. Resumo Financeiro Minimalista (abaixo dos itens) */}
            <FinancialSummary
              itemsSummary={order.itemsSummary}
              shippingValue={order.shipping?.value || 0}
              totalValue={order.paymentsSummary?.totalOrderValue || 0}
            />

            {/* 4. Pagamentos */}
            <PaymentDetails
              payments={order.payments}
              totalPaid={order.paymentsSummary?.totalAmountPaid}
              amountRemaining={order.paymentsSummary?.amountRemaining}
            />

          </div>
        </div>

        <div className="px-4 py-4 sm:px-10 sm:py-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/20 flex justify-center transition-colors duration-300">
          <p className="text-[9px] font-black uppercase text-slate-300 dark:text-slate-500 tracking-[0.3em]">
            ERP Móveis Morante • Logística v2.0
          </p>
        </div>
      </div>

      <style
        dangerouslySetInnerHTML={{
          __html: `
                @keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
                @keyframes slide-up { from { transform: translateY(30px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
                .animate-fade-in { animation: fade-in 0.3s ease-out forwards; }
                .animate-slide-up { animation: slide-up 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
                .custom-scrollbar::-webkit-scrollbar { width: 6px; }
                .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
                .custom-scrollbar::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 10px; }
                .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #cbd5e1; }
            `,
        }}
      />
    </div>
  );
};

export default function OrderDetailsModal(props: Props) {
  const [full, setFull] = useState<Order | null>(() => isOrderSummary(props.order) ? null : props.order);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setError(''); setFull(isOrderSummary(props.order) ? null : props.order);
    void loadCompleteOrder(props.order).then((order) => {
      const appointmentId = (props.order as any).scheduleAppointment?.appointmentId;
      if (appointmentId && isOrderSummary(props.order)) {
        const occurrence = expandOrderAppointments(order).find(
          (candidate: any) => candidate.scheduleAppointment?.appointmentId === appointmentId,
        );
        if (!occurrence) throw new Error('Esta operação mudou ou não possui mais itens. Atualize a agenda.');
        if (active) setFull(occurrence);
      } else if (active) setFull(order);
    }).catch((cause) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Não foi possível carregar o pedido.');
    });
    return () => { active = false; };
  }, [props.order, attempt]);
  if (full && full.id === props.order.id) return <CompleteOrderDetailsModal key={`${full.id}-${full.updatedAt}-${(full as any).scheduleAppointment?.appointmentId || 'order'}`} {...props} order={full} />;
  return <div className="fixed inset-0 z-[350] bg-slate-900/40 flex items-center justify-center p-4">
    <div role="dialog" aria-modal="true" aria-label="Detalhes do pedido" className="rounded-2xl bg-white dark:bg-slate-900 p-6 space-y-4">
      <p role="status">{error || 'Carregando pedido…'}</p>
      {error && <button type="button" onClick={() => setAttempt((value) => value + 1)}>Tentar novamente</button>}
      <button type="button" onClick={props.onClose}>Fechar</button>
    </div>
  </div>;
}
