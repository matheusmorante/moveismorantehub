import { Fragment } from 'react';
import { NumericFormat as NumericFormatBase } from 'react-number-format';
import ExactLocationLink from '../ExactLocationLink';
import type { PrintedOperationDetails } from './shippingOperationDetails';

const NumericFormat = NumericFormatBase as any;

interface ShippingOperationsDocumentViewProps {
  operationDetails: PrintedOperationDetails[];
  noAddress?: boolean;
  isOperationInfo?: boolean;
  isSalesDocument?: boolean;
}

/** Exibe os cartões detalhados de logística para documento comercial e ficha de operação. */
export const ShippingOperationsDocumentView = ({
  operationDetails,
  noAddress,
  isOperationInfo,
  isSalesDocument,
}: ShippingOperationsDocumentViewProps) => {
  const operationCount = operationDetails.length;

  return (
    <div className="flex w-full flex-col gap-3 text-xs">
      {operationDetails.map((operation) => {
        const isDelivery = operation.deliveryMethod === 'delivery';
        const freightValue = operation.freightValue;

        return (
          <section
            key={operation.id}
            className={`overflow-hidden border ${
              isOperationInfo
                ? 'rounded-3xl border-slate-300'
                : 'rounded-2xl border-slate-200'
            } bg-white shadow-sm print-exact-bg`}
          >
            <div className="space-y-3 p-3 sm:p-4">
              {isSalesDocument && operationCount > 1 && (
                <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-600">
                  Operação {operation.index + 1} — {operation.deliveryMethod === 'pickup' ? 'Retirada' : 'Entrega'}
                </h4>
              )}
              {isDelivery && (
                <section>
                  {noAddress ? (
                    <div className="flex flex-col">
                      <span className="whitespace-nowrap text-[9px] font-black uppercase tracking-widest text-slate-500">Endereço</span>
                      <span className="mt-1 whitespace-nowrap text-xs font-medium text-slate-800">Endereço não informado</span>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                      {operation.addressFields.map(({ label, value }) => (
                        <div key={`${operation.id}-address-${label}`} className="flex min-w-0 flex-col">
                          <span className="whitespace-nowrap text-[9px] font-black uppercase tracking-widest text-slate-500">{label}</span>
                          <span className="mt-1 whitespace-nowrap text-xs font-medium text-slate-800">{value}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {isOperationInfo && isDelivery && operation.mapsUrl && (
                <ExactLocationLink url={operation.mapsUrl} />
              )}

              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
                {isDelivery && (
                  <>
                    <div className="flex min-w-0 flex-col">
                      <span className="whitespace-nowrap text-[9px] font-black uppercase tracking-widest text-slate-500">Distância</span>
                      <span className="mt-1 whitespace-nowrap text-sm font-bold text-slate-900">
                        {operation.distance != null ? `${operation.distance} km` : '—'}
                      </span>
                    </div>
                    <div className="flex min-w-0 flex-col">
                      <span className="whitespace-nowrap text-[9px] font-black uppercase tracking-widest text-slate-500">Tempo estimado</span>
                      <span className="mt-1 whitespace-nowrap text-sm font-bold text-slate-900">
                        {operation.durationMinutes != null ? `${operation.durationMinutes} min` : '—'}
                      </span>
                    </div>
                    <div className="flex min-w-0 flex-col">
                      <span className="whitespace-nowrap text-[9px] font-black uppercase tracking-widest text-slate-500">Valor do frete</span>
                      <span className={`mt-1 whitespace-nowrap text-sm font-bold ${freightValue === 0 ? 'text-emerald-600' : 'text-slate-900'}`}>
                        {freightValue == null ? '—' : freightValue === 0 ? 'Frete grátis' : (
                          <NumericFormat
                            value={freightValue}
                            allowNegative={false}
                            thousandSeparator="."
                            prefix="R$ "
                            decimalScale={2}
                            decimalSeparator=","
                            displayType="text"
                            fixedDecimalScale
                          />
                        )}
                      </span>
                    </div>
                  </>
                )}

                <div className={`flex min-w-0 flex-col ${isOperationInfo ? '' : 'rounded-xl border border-slate-200 bg-white p-2'}`}>
                  <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">
                    {isOperationInfo ? 'Agendamento' : 'Agendamentos'}
                  </span>
                  <span className="mt-1 text-sm font-bold text-slate-900">{operation.mainSchedule}</span>
                  {operation.alternatives.length > 0 && (
                    <span className="mt-1 text-xs font-medium text-slate-600">
                      Alternativas: {operation.alternatives.join(' · ')}
                    </span>
                  )}
                </div>
              </div>

              {isSalesDocument && operationCount > 1 && (
                <section className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <h4 className="text-[9px] font-black uppercase tracking-widest text-slate-500">
                    Itens desta operação
                  </h4>
                  {operation.items.length > 0 ? (
                    <ul className="mt-1 space-y-1 text-xs font-semibold text-slate-800">
                      {operation.items.map((item) => (
                        <li key={item.orderItemId || item.description}>
                          {item.description} · {item.quantity} UN
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-xs font-medium text-slate-500">
                      Nenhum item vinculado a esta operação.
                    </p>
                  )}
                </section>
              )}

              {operation.notices.length > 0 && (
                <div className="rounded-xl border border-red-200 bg-red-50/40 p-3 print-exact-bg-light">
                  <h4 className="mb-2 flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-red-600">
                    <i className="bi bi-exclamation-octagon-fill" /> Avisos importantes
                  </h4>
                  <div className="text-[11px] leading-8">
                    {operation.notices.map((notice, index) => (
                      <Fragment key={`${operation.id}-notice-${index}`}>
                        {index > 0 ? ' ' : null}
                        <span
                          className="inline whitespace-normal break-words rounded-lg border border-red-100 bg-white px-3 py-1 font-bold text-red-700 box-decoration-clone print-exact-bg"
                          style={{ boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' }}
                        >
                          {notice}
                        </span>
                      </Fragment>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
};
