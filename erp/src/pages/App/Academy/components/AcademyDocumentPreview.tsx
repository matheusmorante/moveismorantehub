import React, { useId } from 'react';
import { keepCurrencyTogether } from '../academyCourse';
import type { AcademyDocumentPreview, AcademyDocumentVariant } from '../types';
import './academyDiagrams.css';

const VARIANT_HEADER_STYLE: Record<AcademyDocumentVariant, { bg: string; badge: string }> = {
  'sale-info': {
    bg: 'bg-blue-700 text-white',
    badge: 'Uso interno · Venda completa',
  },
  'operation-delivery': {
    bg: 'bg-emerald-700 text-white',
    badge: 'Uso interno · Ficha da operação',
  },
  'operation-pickup': {
    bg: 'bg-purple-700 text-white',
    badge: 'Uso interno · Ficha da operação',
  },
  receipt: {
    bg: 'border-b border-slate-200 bg-slate-50 text-slate-900',
    badge: 'Comprovante do cliente',
  },
};

function DecorativeQrCode({ label }: { label: string }) {
  return (
    <div
      className="grid size-14 shrink-0 place-items-center rounded-lg border border-slate-300 bg-white p-1.5 text-slate-800"
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="size-full fill-current">
        <path d="M2 2h7v7H2V2zm2 2v3h3V4H4zm11-2h7v7h-7V2zm2 2v3h3V4h-3zM2 15h7v7H2v-7zm2 2v3h3v-3H4zm8-6h2v2h-2v-2zm3 0h2v2h-2v-2zm-3 3h2v2h-2v-2zm3 2h2v2h-2v-2zm3-2h2v4h-2v-4zm-6 4h2v2h-2v-2zm4 2h4v2h-4v-2zm2-8h2v2h-2v-2z" />
      </svg>
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function AcademyDocumentPreviewView({ document: doc }: { document: AcademyDocumentPreview }) {
  const headingId = useId();
  const isReceipt = doc.variant === 'receipt';
  const hasPaymentStatus = doc.payments.some((payment) => Boolean(payment.status));
  const headerTone = VARIANT_HEADER_STYLE[doc.variant];

  return (
    <figure aria-labelledby={headingId} className="academy-doc-figure space-y-3">
      <figcaption id={headingId} className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-slate-900 dark:text-white">
            {keepCurrencyTogether(doc.title)}
          </span>
          <span className="rounded-md bg-slate-200/80 px-2 py-0.5 text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
            {headerTone.badge}
          </span>
        </div>
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {keepCurrencyTogether(doc.caption)}
        </p>
      </figcaption>

      {/* Simulação fiel de folha impressa (papel branco com alto contraste em ambos os temas). */}
      <div className="academy-doc-sheet overflow-hidden rounded-xl border border-slate-300 bg-white text-slate-900 shadow-sm dark:border-slate-600">
        {/* Cabeçalho */}
        <div className={`academy-doc-header flex flex-wrap items-start justify-between gap-3 px-4 py-3 ${headerTone.bg}`}>
          <div className="space-y-0.5">
            <p className={`text-sm font-black uppercase tracking-tight ${isReceipt ? 'text-blue-900' : 'text-white'}`}>
              Móveis Morante
            </p>
            <p className={`text-[11px] font-semibold ${isReceipt ? 'text-slate-600' : 'text-white/90'}`}>
              Exemplo ilustrativo · dados fictícios
            </p>
          </div>

          <div className="space-y-0.5 text-right text-xs">
            <p className={`text-sm font-black uppercase tracking-tight ${isReceipt ? 'text-slate-900' : 'text-white'}`}>
              {doc.headerTitle}
            </p>
            <p className={`font-semibold ${isReceipt ? 'text-blue-800' : 'text-white/95'}`}>
              Responsável: {doc.responsible}
            </p>
            {doc.operationLabel && (
              <p className="font-bold uppercase tracking-wide text-white/95">{doc.operationLabel}</p>
            )}
            {doc.orderCode && (
              <p className="font-bold text-white/95">Pedido #{doc.orderCode}</p>
            )}
            {doc.issueDate && (
              <p className="text-[11px] text-white/90">Emissão: {doc.issueDate}</p>
            )}
            {doc.companyDetails && doc.companyDetails.length > 0 && (
              <dl className="mt-1 space-y-0.5 text-[11px] text-slate-700">
                {doc.companyDetails.map(({ label, detail }) => (
                  <div key={label} className="flex flex-wrap justify-end gap-1">
                    <dt className="font-bold text-slate-900">{label}:</dt>
                    <dd>{keepCurrencyTogether(detail)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </div>

        <div className="space-y-4 p-4 text-xs leading-relaxed">
          {/* Cliente */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <h4 className="mb-1.5 text-[11px] font-black uppercase tracking-wider text-slate-600">
              {isReceipt ? 'Informações do Cliente' : 'Cliente'}
            </h4>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-slate-900">{doc.customerName}</p>
                <p className="font-medium text-slate-700">{doc.customerContacts}</p>
              </div>
              {doc.customerDocument && (
                <div>
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Documento
                  </span>
                  <span className="font-bold text-slate-900">{doc.customerDocument}</span>
                </div>
              )}
            </div>
            {doc.customerAddress && doc.customerAddress.length > 0 && (
              <dl className="mt-2.5 flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-200 pt-2.5">
                {doc.customerAddress.map(({ label, detail }) => (
                  <div key={label}>
                    <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {label}
                    </dt>
                    <dd className="font-semibold text-slate-800">{detail}</dd>
                  </div>
                ))}
              </dl>
            )}
            {doc.customerObservation && (
              <p className="mt-2 border-t border-slate-200 pt-2 text-[11px] text-slate-800">
                <strong className="uppercase text-slate-600">Observações sobre o cliente: </strong>
                {doc.customerObservation}
              </p>
            )}
          </div>

          {/* Itens */}
          <div className="space-y-1.5">
            <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-600">
              {doc.itemsHeading}
            </h4>
            <div
              tabIndex={0}
              role="region"
              aria-label={`Tabela de ${doc.itemsHeading.toLowerCase()} em ${doc.title}`}
              className="overflow-x-auto rounded-lg border border-slate-200"
            >
              <table className="w-full min-w-[26rem] border-collapse text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                  <tr>
                    <th scope="col" className="px-2.5 py-1.5">Descrição</th>
                    <th scope="col" className="px-2 py-1.5 text-center">Qtd</th>
                    <th scope="col" className="px-2 py-1.5 text-right">Unit.</th>
                    <th scope="col" className="px-2 py-1.5 text-right">Desc.</th>
                    <th scope="col" className="px-2.5 py-1.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {doc.items.map((item) => (
                    <tr key={item.description} className="align-top">
                      <th scope="row" className="px-2.5 py-2 font-bold text-slate-900">
                        <span>{keepCurrencyTogether(item.description)}</span>
                        {item.handling && (
                          <span className="mt-1 block w-fit rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-900">
                            Manuseio: {item.handling}
                          </span>
                        )}
                      </th>
                      <td className="whitespace-nowrap px-2 py-2 text-center font-semibold text-slate-700 tabular-nums">
                        {item.quantity}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-right text-slate-700 tabular-nums">
                        {keepCurrencyTogether(item.unitPrice)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-right text-slate-600 tabular-nums">
                        {keepCurrencyTogether(item.discount)}
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2 text-right font-bold text-slate-900 tabular-nums">
                        {keepCurrencyTogether(item.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className={isReceipt ? 'bg-slate-900 text-white' : 'border-t-2 border-slate-400 bg-slate-100 text-slate-900'}>
                  <tr className="font-bold">
                    <th scope="row" className="px-2.5 py-1.5 text-[11px] uppercase">
                      Totais dos itens
                    </th>
                    <td className="whitespace-nowrap px-2 py-1.5 text-center tabular-nums">
                      {doc.itemsSummary.quantity}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                      {keepCurrencyTogether(doc.itemsSummary.subtotal)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                      {keepCurrencyTogether(doc.itemsSummary.discount)}
                    </td>
                    <td className={`whitespace-nowrap px-2.5 py-1.5 text-right font-black tabular-nums ${isReceipt ? 'text-amber-300' : 'text-slate-950'}`}>
                      {keepCurrencyTogether(doc.itemsSummary.total)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Logística / Agendamentos + Pagamentos */}
          <div className={isReceipt ? 'academy-doc-split grid gap-4' : 'space-y-4'}>
            {((doc.operations && doc.operations.length > 0) || doc.digitalSignature) && (
              <div className="space-y-2">
                {doc.operations && doc.operations.length > 0 && doc.operationsHeading && (
                  <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                    {doc.operationsHeading}
                  </h4>
                )}
                {doc.operations?.map((op, index) => (
                  <div
                    key={op.heading ?? `op-${index}`}
                    className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3"
                  >
                    {op.heading && (
                      <p className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                        {op.heading}
                      </p>
                    )}

                    {op.address && op.address.length > 0 && (
                      <dl className="flex flex-wrap gap-x-5 gap-y-2">
                        {op.address.map(({ label, detail }) => (
                          <div key={label}>
                            <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              {label}
                            </dt>
                            <dd className="font-semibold text-slate-800">{detail}</dd>
                          </div>
                        ))}
                      </dl>
                    )}

                    {op.locationLink && (
                      <div className="flex items-center gap-3 rounded-lg border border-blue-200 bg-blue-50 p-2.5">
                        <DecorativeQrCode label="QR Code ilustrativo do link da localização exata" />
                        <div className="min-w-0">
                          <span className="block text-[10px] font-black uppercase tracking-wider text-blue-900">
                            Link da localização exata (com QR Code)
                          </span>
                          <span className="break-all font-semibold text-blue-800">
                            {op.locationLink}
                          </span>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-start gap-x-5 gap-y-2">
                      {op.metrics?.map(({ label, detail }) => (
                        <div key={label}>
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            {label}
                          </span>
                          <span className="font-bold text-slate-900">{keepCurrencyTogether(detail)}</span>
                        </div>
                      ))}

                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Agendamento
                        </span>
                        <span className="font-bold text-slate-900">{op.schedule}</span>
                        {op.alternatives && (
                          <span className="block text-[11px] font-medium text-slate-600">
                            Alternativas: {op.alternatives}
                          </span>
                        )}
                      </div>
                    </div>

                    {op.items && op.items.length > 0 && (
                      <div className="rounded-md border border-slate-200 bg-slate-50 p-2">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Itens desta operação
                        </span>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4 font-semibold text-slate-800">
                          {op.items.map((itemText) => (
                            <li key={itemText}>{itemText}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {op.notices && op.notices.length > 0 && (
                      <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-2.5">
                        <p className="mb-1.5 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-rose-800">
                          <i className="bi bi-exclamation-octagon-fill" aria-hidden="true" />
                          Avisos importantes
                        </p>
                        <ul className="flex flex-wrap gap-1.5">
                          {op.notices.map((notice) => (
                            <li
                              key={notice}
                              className="rounded-md border border-rose-200 bg-white px-2 py-0.5 text-[11px] font-bold text-rose-800"
                            >
                              {notice}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ))}

                {doc.digitalSignature && (
                  <div className="mt-2 rounded-xl border-2 border-emerald-600/60 bg-emerald-50/50 p-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-emerald-600/20 pb-1.5">
                      <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-900">
                        <i className="bi bi-shield-check" aria-hidden="true" />
                        Documento Assinado Digitalmente
                      </span>
                      <span className="rounded bg-emerald-700 px-1.5 py-0.5 text-[9px] font-black uppercase text-white">
                        {doc.digitalSignature.badge}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <DecorativeQrCode label="QR Code ilustrativo para consultar o recibo" />
                      <div className="min-w-0 space-y-0.5 text-[11px] text-slate-700">
                        <p className="font-bold text-slate-900">{doc.digitalSignature.company}</p>
                        <p>CNPJ: <strong>{doc.digitalSignature.cnpj}</strong></p>
                        <p>Emissor: <strong>{doc.digitalSignature.issuer}</strong></p>
                        <p>Data: <strong>{doc.digitalSignature.issuedAt}</strong></p>
                        <p className="font-mono text-[10px] text-slate-600">
                          Cód.: {doc.digitalSignature.validationCode} · Pedido #{doc.digitalSignature.orderCode}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Pagamentos */}
            <div className="space-y-1.5">
              <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                Pagamentos
              </h4>
              <div className="overflow-hidden rounded-lg border border-slate-200">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                    <tr>
                      <th scope="col" className="px-2.5 py-1.5">Forma</th>
                      <th scope="col" className="px-2.5 py-1.5 text-right">Valor</th>
                      {hasPaymentStatus && (
                        <th scope="col" className="px-2.5 py-1.5 text-center">Status</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {doc.payments.map((payment) => (
                      <tr key={`${payment.method}-${payment.amount}`}>
                        <th scope="row" className="px-2.5 py-1.5 font-semibold text-slate-800">
                          {payment.method}
                        </th>
                        <td className="whitespace-nowrap px-2.5 py-1.5 text-right font-bold text-slate-900 tabular-nums">
                          {keepCurrencyTogether(payment.amount)}
                        </td>
                        {hasPaymentStatus && (
                          <td className="px-2.5 py-1.5 text-center font-semibold text-slate-700">
                            {payment.status ?? '—'}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className={isReceipt ? 'bg-slate-900 text-white' : 'border-t-2 border-slate-400 bg-slate-100 text-slate-900'}>
                    <tr>
                      <td className="px-2.5 py-1.5">
                        <span className={`block text-[10px] font-bold uppercase ${isReceipt ? 'text-slate-300' : 'text-slate-600'}`}>
                          Total taxas
                        </span>
                        <span className="font-bold tabular-nums">{keepCurrencyTogether(doc.totalFees)}</span>
                      </td>
                      <td colSpan={hasPaymentStatus ? 2 : 1} className="px-2.5 py-1.5 text-right">
                        <span className={`block text-[10px] font-bold uppercase ${isReceipt ? 'text-slate-300' : 'text-slate-600'}`}>
                          Total do pedido
                        </span>
                        <span className={`text-sm font-black tabular-nums ${isReceipt ? 'text-amber-300' : 'text-slate-950'}`}>
                          {keepCurrencyTogether(doc.totalOrder)}
                        </span>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>

          {doc.mascotQuote && (
            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <div
                aria-hidden="true"
                className="grid size-11 shrink-0 place-items-center rounded-xl bg-blue-100 text-blue-800"
              >
                <i className="bi bi-emoji-smile-fill text-xl" />
              </div>
              <div>
                <p className="text-sm font-black italic text-blue-900">
                  “{doc.mascotQuote.quote}”
                </p>
                <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
                  {doc.mascotQuote.thanks}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {doc.highlights && doc.highlights.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm dark:border-slate-700 dark:bg-slate-800/60">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            O que observar neste exemplo
          </p>
          <ul className="space-y-1.5">
            {doc.highlights.map(({ label, detail }) => (
              <li key={label} className="leading-relaxed">
                <strong className="text-slate-900 dark:text-slate-100">{label}: </strong>
                {keepCurrencyTogether(detail)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </figure>
  );
}

export default AcademyDocumentPreviewView;
