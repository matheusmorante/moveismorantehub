import type Order from '@/pages/types/order.type';
import { formatOrderCode } from '@/pages/utils/orderCode';
import { collectOrderImportantNotices } from '../../../../../../../shared-utils/orders/orderNotices';

const escapeHtml = (value: unknown): string =>
  String(value ?? '').replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character] || character;
  });

const buildImportantNoticesSectionHtml = (notices: readonly string[]): string => {
  if (notices.length === 0) return '';

  const tagsHtml = notices
    .map(
      (notice) =>
        `<span style="display: inline-block; margin: 2px 4px 2px 0; border-radius: 8px; border: 1px solid #fee2e2; background: #ffffff; padding: 4px 12px; font-weight: 700; color: #b91c1c; -webkit-print-color-adjust: exact; print-color-adjust: exact;">${escapeHtml(notice)}</span>`,
    )
    .join('');

  return `
    <div style="margin-bottom: 20px; border-radius: 12px; border: 1px solid #fecaca; background: #fef2f2; padding: 12px; -webkit-print-color-adjust: exact; print-color-adjust: exact;">
      <h4 style="margin: 0 0 8px 0; display: flex; align-items: center; gap: 8px; font-size: 10px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.1em; color: #dc2626;">
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true" style="flex-shrink: 0;">
          <polygon points="4.7,0.5 11.3,0.5 15.5,4.7 15.5,11.3 11.3,15.5 4.7,15.5 0.5,11.3 0.5,4.7" fill="#dc2626" />
          <rect x="7.1" y="4" width="1.8" height="5" rx="0.9" fill="#ffffff" />
          <circle cx="8" cy="11.2" r="1" fill="#ffffff" />
        </svg>
        Avisos importantes
      </h4>
      <div style="font-size: 11px; line-height: 2;">
        ${tagsHtml}
      </div>
    </div>
  `;
};

/**
 * Gera o HTML oficial da Ordem de Serviço (Assistência Técnica).
 */
export const buildAssistanceOsHtml = (order: Order): string => {
  const assistanceItemsHtml = order.assistanceItems?.length
    ? order.assistanceItems
        .map(
          (item) => `
            <div style="padding: 6px 0; font-size: 12px; font-weight: 800; color: #1e293b;">
              ${escapeHtml(item.description)}
              <span style="font-size: 10px; color: #64748b;"> · Qtd.: ${item.quantity}</span>
              ${item.observation?.trim() ? `<div style="font-size: 10px; font-weight: 600; color: #64748b;">${escapeHtml(item.observation.trim())}</div>` : ''}
            </div>
          `,
        )
        .join('')
    : '<div style="font-size: 11px; color: #64748b;">Item não informado.</div>';

  const importantNoticesHtml = buildImportantNoticesSectionHtml(
    collectOrderImportantNotices(order),
  );

  const addressHtml = order.customerData?.fullAddress
    ? `
        ${escapeHtml(order.customerData.fullAddress.street)}, ${escapeHtml(order.customerData.fullAddress.number)}
        ${order.customerData.fullAddress.complement ? ` - ${escapeHtml(order.customerData.fullAddress.complement)}` : ''}<br>
        ${escapeHtml(order.customerData.fullAddress.neighborhood)} - ${escapeHtml(order.customerData.fullAddress.city)}/${escapeHtml(order.customerData.fullAddress.state || '')}<br>
        CEP: ${escapeHtml(order.customerData.fullAddress.cep || '')}
        ${order.customerData.fullAddress.observation ? `<br><div style="margin-top: 5px; font-size: 11px; color: #64748b;"><strong>Obs:</strong> ${escapeHtml(order.customerData.fullAddress.observation)}</div>` : ''}
      `
    : 'Endereço não informado';

  const scheduleDateHtml =
    order.shipping?.scheduling?.dateType === 'range' && order.shipping?.scheduling?.endDate
      ? `${new Date(order.shipping.scheduling.date).toLocaleDateString('pt-BR')} até ${new Date(order.shipping.scheduling.endDate).toLocaleDateString('pt-BR')}`
      : order.shipping?.scheduling?.date
        ? new Date(order.shipping.scheduling.date).toLocaleDateString('pt-BR')
        : 'A combinar';

  const scheduleTimeHtml =
    order.shipping?.scheduling?.type === 'range' &&
    order.shipping?.scheduling?.startTime &&
    order.shipping?.scheduling?.endTime
      ? `${escapeHtml(order.shipping.scheduling.startTime)} às ${escapeHtml(order.shipping.scheduling.endTime)}`
      : escapeHtml(order.shipping?.scheduling?.startTime || order.shipping?.scheduling?.time || 'A combinar');

  return `
          <html>
              <head>
                  <title>ORDEM DE SERVIÇO - ${escapeHtml(formatOrderCode(order))}</title>
                  <style>
                      body { font-family: sans-serif; padding: 20px; color: #333; line-height: 1.5; }
                      .ticket { max-width: 800px; margin: 0 auto; border: 2px solid #eee; padding: 30px; border-radius: 20px; }
                      .info-box { background: #f8fafc; padding: 15px; border-radius: 12px; border: 1px solid #e2e8f0; }
                      .label { font-size: 9px; font-weight: 900; text-transform: uppercase; color: #64748b; margin-bottom: 4px; }
                      .value { font-size: 13px; font-weight: 800; color: #1e293b; }
                  </style>
              </head>
              <body>
                  <div class="ticket">
                      <div class="header" style="background: #ea580c; color: white; padding: 30px; border-radius: 15px; display: flex; justify-content: space-between; align-items: center; -webkit-print-color-adjust: exact; print-color-adjust: exact; margin-bottom: 25px;">
                          <div style="display: flex; gap: 20px; align-items: center;">
                              <img src="/lizandro.png" style="width: 90px; height: 90px; border-radius: 15px; border: 3px solid rgba(255,255,255,0.3);" />
                              <div>
                                  <h1 style="color: white; margin: 0; font-size: 22px; font-weight: 900; text-transform: uppercase; letter-spacing: -0.5px;">Ordem de Serviço</h1>
                                  <div style="color: rgba(255,255,255,0.9); font-size: 13px; font-weight: 800;">ASSISTÊNCIA #${escapeHtml(formatOrderCode(order))}</div>
                              </div>
                          </div>
                          <div style="text-align: right;">
                              <div style="font-size: 10px; font-weight: 900; text-transform: uppercase; opacity: 0.8;">Data Emissão</div>
                              <div style="font-size: 15px; font-weight: 900;">${new Date(order.date).toLocaleDateString('pt-BR')}</div>
                          </div>
                      </div>

                      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 20px;">
                          <div class="info-box">
                              <div class="label">Cliente</div>
                              <div class="value">${escapeHtml(order.customerData?.fullName || 'Não informado')}</div>
                              <div style="font-size: 12px; font-weight: 600; color: #ea580c; margin-top: 2px;">${escapeHtml(order.customerData?.phone || 'Sem telefone')}</div>
                          </div>
                          <div class="info-box">
                              <div class="label">Vendedor / Atendente</div>
                              <div class="value">${escapeHtml(order.seller || 'Não informado')}</div>
                          </div>
                      </div>

                      <div class="info-box" style="margin-bottom: 20px;">
                          <div class="label">Endereço de Assistência</div>
                          <div class="value">
                              ${addressHtml}
                          </div>
                      </div>
                      
                      <div style="margin-bottom: 20px; padding: 15px; border: 1px solid #fed7aa; background: #fff7ed; border-radius: 12px;">
                          <div class="label" style="color: #c2410c;">Logística da Assistência</div>
                          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px 30px; align-items: start;">
                              <div>
                                  <span style="font-size: 10px; font-weight: 700; color: #9a3412;">Data:</span> 
                                  <span style="font-size: 15px; font-weight: 900; color: #7c2d12;">
                                      ${scheduleDateHtml}
                                  </span>
                              </div>
                              <div>
                                  <span style="font-size: 10px; font-weight: 700; color: #9a3412;">Horário:</span> 
                                  <span style="font-size: 15px; font-weight: 900; color: #7c2d12;">
                                      ${scheduleTimeHtml}
                                  </span>
                              </div>
                              <div style="grid-column: 1 / -1; border-top: 1px solid #fed7aa; padding-top: 10px;">
                                  <div class="label" style="color: #c2410c;">Item da Assistência</div>
                                  ${assistanceItemsHtml}
                              </div>
                          </div>
                      </div>

                      ${importantNoticesHtml}
                      
                      <div style="margin-bottom: 25px; padding: 20px; border: 2px solid #e2e8f0; border-radius: 15px; background: #fff;">
                          <div class="label">Descrição do Problema / Solicitação</div>
                          <div style="font-size: 14px; color: #334155; font-weight: 500; white-space: pre-wrap;">${escapeHtml(order.assistanceDescription || 'Nenhuma descrição informada.')}</div>
                      </div>

                      <div style="margin-top: 30px; border-top: 2px dashed #e2e8f0; padding-top: 20px; text-align: right;">
                          <span style="font-size: 12px; font-weight: 900; text-transform: uppercase; color: #64748b; margin-right: 10px;">Total do Serviço:</span>
                          <span style="font-size: 24px; font-weight: 900; color: #ea580c;">R$ ${(order.assistanceServiceValue || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                      </div>
                  </div>
                  <script>window.onload = function() { window.print(); window.close(); };</script>
              </body>
          </html>
      `;
};

/**
 * Renderiza e imprime o documento oficial de Ordem de Serviço (Assistência Técnica).
 */
export const printAssistanceServiceOrder = (order: Order): void => {
  sessionStorage.setItem('order', JSON.stringify(order));

  const printWindow = window.open('', '_blank');
  if (!printWindow) return;

  printWindow.document.write(buildAssistanceOsHtml(order));
  printWindow.document.close();
};
