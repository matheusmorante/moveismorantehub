import { useEffect, useMemo, useRef, useState } from 'react';
import type Order from '@/pages/types/order.type';
import { resolveMissingDeliveryDurationForPrint } from './estimatedDeliveryTimeForPrint';
import OrderPrintDocument from './OrderPrintDocument';

const OrderPage = () => {
  const storedOrder = sessionStorage.getItem('order');
  const order = useMemo(() => {
    if (!storedOrder) return null;
    try {
      return JSON.parse(storedOrder);
    } catch {
      return null;
    }
  }, [storedOrder]);
  const queryParams = new URLSearchParams(window.location.search);
  const isBudget = queryParams.get('type') === 'budget' || order?.orderType === 'budget';
  const isOperationInfo = queryParams.get('type') === 'operation-info';
  const isSilent = queryParams.get('silent') === '1';
  const hasPrintedRef = useRef(false);
  const [printOrder, setPrintOrder] = useState<Order | null>(order);
  const [isPreparingEstimate, setIsPreparingEstimate] = useState(Boolean(order && isOperationInfo));

  useEffect(() => {
    let active = true;
    let timeout: ReturnType<typeof setTimeout> | undefined;

    if (!order || !isOperationInfo) {
      setPrintOrder(order);
      setIsPreparingEstimate(false);
      return;
    }

    setPrintOrder(order);
    setIsPreparingEstimate(true);
    timeout = setTimeout(() => {
      active = false;
      setIsPreparingEstimate(false);
    }, 25_000);

    void resolveMissingDeliveryDurationForPrint(order)
      .then((resolvedOrder) => {
        if (!active) return;
        if (timeout) clearTimeout(timeout);
        setPrintOrder(resolvedOrder);
        setIsPreparingEstimate(false);
      })
      .catch(() => {
        if (!active) return;
        if (timeout) clearTimeout(timeout);
        setIsPreparingEstimate(false);
      });

    return () => {
      active = false;
      if (timeout) clearTimeout(timeout);
    };
  }, [order, isOperationInfo]);

  useEffect(() => {
    if (printOrder && !isPreparingEstimate && !isSilent && !hasPrintedRef.current) {
      hasPrintedRef.current = true;
      const timer = setTimeout(() => window.print(), 500);
      return () => clearTimeout(timer);
    }
  }, [printOrder, isPreparingEstimate, isSilent]);

  if (!order) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen p-10 text-center bg-white text-slate-800">
        <i className="bi bi-exclamation-triangle-fill text-5xl text-amber-500 mb-4"></i>
        <h1 className="text-2xl font-black italic">Nenhum pedido encontrado no armazenamento</h1>
        <p className="text-slate-500 mt-2">Por favor, acesse através da lista de pedidos.</p>
        <button
          onClick={() => window.close()}
          className="mt-6 px-6 py-3 bg-blue-600 text-white rounded-xl font-bold uppercase tracking-widest text-xs"
        >
          Fechar Janela
        </button>
      </div>
    );
  }

  return (
    <>
      {isPreparingEstimate && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-3 top-3 z-50 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-lg print:hidden"
        >
          <i className="bi bi-arrow-repeat animate-spin" aria-hidden="true" />
          Calculando o tempo estimado da rota…
        </div>
      )}
      <OrderPrintDocument
        order={printOrder || order}
        isBudget={isBudget}
        isOperationInfo={isOperationInfo}
      />
    </>
  );
};

export default OrderPage;
