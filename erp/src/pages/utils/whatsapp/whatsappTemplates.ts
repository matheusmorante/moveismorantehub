import Order from '../../types/order.type';
import { getSettings } from '@/pages/utils/settingsService';
import {
  stringifyFullAddressWithObservation,
  stringifyPayments,
  stringifyItemsWithValues,
  formatDate,
  formatCurrency,
  toTitleCase,
} from '../shared/formatters';
import {
  getEffectiveOrderDeliveryAddress,
  getEffectiveOrderDeliveryMapUrl,
} from '../orderDeliveryAddress';
import {
  cleanOrderConfirmationText,
  DEFAULT_ORDER_CONFIRMATION_TEMPLATE,
} from './orderConfirmationText';
import {
  moveLegacyNoticesIntoOperations,
  prepareCustomerOrderTemplate,
  removeLegacyGlobalItemsSection,
  removeLegacyLogisticsHeadings,
  removeLegacyOperationSections,
  removeOptionalRouteUrlSection,
} from './legacyTemplateMigration';
import {
  formatCustomerContact,
  getFormattedCustomerContacts,
  type SavedAdditionalContact,
} from '../../../../../shared-utils/people/customerContacts';
import {
  buildCustomerOrderStagesBlock,
  buildDeliveryOperationsBlock,
} from './orderOperationsMessageBlocks';

export {
  buildAssistanceMessage,
  buildAssistanceOrderDetailsMessage,
  buildAssistanceServiceOrderMessage,
  buildBudgetWhatsappMessage,
  buildGroupInviteMessage,
  buildPersonGroupInviteMessage,
  buildReturnServiceOrderMessage,
} from './assistanceAndBudgetTemplates';

export const stringifyAdditionalContacts = (contacts?: SavedAdditionalContact[]) => {
  if (!contacts || contacts.length === 0) return '';
  return contacts
    .map((contact) => {
      const name = typeof contact?.name === 'string' ? contact.name.trim() : '';
      const phone = typeof contact?.phone === 'string' ? contact.phone.trim() : '';
      const type = contact?.type === 'own' || contact?.type === 'third_party'
        ? contact.type
        : name ? 'third_party' : 'own';
      return formatCustomerContact({ type, phone, name });
    })
    .filter(Boolean)
    .join(', ');
};

const stripEmptyContactLines = (template: string): string =>
  template
    .split(/\r?\n/)
    .filter((line) => !/^\s*(?:📞\s*)?\*{0,2}contatos?:?\*{0,2}\s*{{(?:phone|additionalContacts)}}\s*$/i.test(line))
    .join('\n');

const insertContactBeforeOperations = (template: string, contactLine: string): string => {
  if (template.includes('{{operations}}')) {
    return template.replace('{{operations}}', `${contactLine}\n\n{{operations}}`);
  }
  return `${template.trimEnd()}\n\n${contactLine}`;
};

export const buildDeliveryMessage = (order: Order) => {
  const settings = getSettings();
  const appointments = order.shipping?.scheduling?.appointments || [];
  const operationBlock = buildDeliveryOperationsBlock(order);
  const sched = order.shipping?.scheduling;
  const date =
    sched?.dateType === 'range' && sched?.endDate
      ? `de ${formatDate(sched.date)} até ${formatDate(sched.endDate)}`
      : formatDate(order.shipping.scheduling.date);

  let time = 'Não informado';
  if (sched) {
    if (sched.notInformed) time = 'Não informado';
    else if (sched.type === 'range' && sched.startTime && sched.endTime)
      time = `${sched.startTime} às ${sched.endTime}`;
    else if (sched.startTime) time = sched.startTime;
    else if (sched.time) time = sched.time;
  }
  const customer = order.customerData;
  const customerNameFormatted = toTitleCase(customer?.fullName || 'Cliente');
  const deliveryAddress = getEffectiveOrderDeliveryAddress(order);
  const deliveryAddressText = order.shipping?.noAddress
    ? ''
    : stringifyFullAddressWithObservation(deliveryAddress);

  let message = settings.whatsappTemplates?.deliveryInfo || '';

  if (!message) {
    message =
      order.shipping?.deliveryMethod === 'pickup'
        ? `*Nova venda para retirada de ${customerNameFormatted}* 📦`
        : `*Nova venda para ${customerNameFormatted}* 📦`;
  }

  message = message
    .replace(/^\s*(?:🗓️\s*)?\*{0,2}Programação por operação\*{0,2}:?\*{0,2}\s*$/gim, '')
    .replace(/\n{3,}/g, '\n\n');

  const templateWithOperationNotices = moveLegacyNoticesIntoOperations(message);
  const templateWithoutLegacySections = removeLegacyOperationSections(templateWithOperationNotices);
  const normalizedTemplate = removeLegacyLogisticsHeadings(
    removeLegacyGlobalItemsSection(templateWithoutLegacySections)
  )
    .replace(/novo pedido/gi, 'Nova venda')
    .replace(
      /(?:Google Maps Rota|Rota no Google Maps|Link do Google Maps da Localização|URL manual das coordenadas(?:\s*\([^)]*\))?)/gi,
      'Link da localização exata'
    );
  const formattedContacts = getFormattedCustomerContacts(customer ?? {});
  const contactsText = formattedContacts.join(', ');
  const hasPhonePlaceholder = normalizedTemplate.includes('{{phone}}');
  const hasAdditionalContactsPlaceholder = normalizedTemplate.includes('{{additionalContacts}}');
  const templateWithContacts =
    !hasPhonePlaceholder && !hasAdditionalContactsPlaceholder && contactsText
      ? insertContactBeforeOperations(normalizedTemplate, `📞 *Contato:* ${contactsText}`)
      : normalizedTemplate;

  message = templateWithContacts.includes('{{operations}}')
    ? templateWithContacts.replace(/{{operations}}/g, () => operationBlock)
    : `${templateWithContacts}\n\n${operationBlock}`;

  const hasOperationMapUrl = operationBlock.includes('*Link da localização exata:*');
  const routeUrl = hasOperationMapUrl ? '' : getEffectiveOrderDeliveryMapUrl(order);
  if (!routeUrl) message = removeOptionalRouteUrlSection(message);

  let finalMessage = message
    .replace(/{{customerName}}/g, () => customerNameFormatted)
    .replace(/{{deliveryDate}}/g, () => date)
    .replace(/{{deliveryTime}}/g, () => time)
    .replace(/{{phone}}/g, () => contactsText || 'Não informado')
    .replace(/{{additionalContacts}}/g, () => (hasPhonePlaceholder ? '' : contactsText))
    .replace(/{{customerObservations}}/g, () => customer.observations || '')
    .replace(/{{address}}/g, () => {
      if (order.shipping?.noAddress)
        return order.shipping?.deliveryMethod === 'pickup' ? 'Retirada em loja' : 'Não informado';
      return deliveryAddressText || 'Endereço não informado';
    })
    .replace(/{{items}}/g, '')
    .replace(/{{payments}}/g, () => stringifyPayments(order.payments || []))
    .replace(/{{totalValue}}/g, () => formatCurrency(order.paymentsSummary?.totalOrderValue || 0))
    .replace(/{{observation}}/g, '')
    .replace(/{{seller}}/g, () => order.seller || 'Não informado')
    .replace(/{{routeUrl}}/g, () => routeUrl);

  if (order.shipping?.deliveryMethod === 'pickup' && appointments.length === 0) {
    finalMessage = finalMessage
      .replace(/Entrega/g, 'Retirada')
      .replace(/entrega/g, 'retirada')
      .replace(/ENTREGA/g, 'RETIRADA');
  }

  if (routeUrl && !finalMessage.includes(routeUrl)) {
    finalMessage = `${finalMessage.trimEnd()}\n\n📍 *Link da localização exata:* ${routeUrl}`;
  }

  finalMessage = finalMessage.replace(/R\$\s*R\$/g, 'R$').replace(/\n{3,}/g, '\n\n').trim();

  return finalMessage;
};

export const buildCustomerOrderMessage = (order: Order) => {
  const settings = getSettings();
  const customer = order.customerData;
  const formattedContacts = getFormattedCustomerContacts(customer ?? {});
  const contactsText = formattedContacts.join(', ');
  const contactLabel = formattedContacts.length > 1 ? 'Contatos' : 'Contato';
  const configuredTemplate = cleanOrderConfirmationText(
    settings.whatsappTemplates?.orderConfirmation || ''
  ).trim();
  const hasMultipleOperations =
    (order.shipping?.scheduling?.appointments?.length || 0) > 1;
  const preparedTemplate = prepareCustomerOrderTemplate(
    configuredTemplate || DEFAULT_ORDER_CONFIRMATION_TEMPLATE
  );
  let message = hasMultipleOperations
    ? removeLegacyGlobalItemsSection(preparedTemplate)
    : preparedTemplate;
  const hasPhonePlaceholder = message.includes('{{phone}}');
  const hasAdditionalContactsPlaceholder = message.includes('{{additionalContacts}}');

  if (!contactsText) {
    message = stripEmptyContactLines(message);
  } else if (!hasPhonePlaceholder && !hasAdditionalContactsPlaceholder) {
    const sellerLineMatch = message.match(/^(\*Vendedor:\*[^\r\n]*)$/m);
    if (sellerLineMatch) {
      message = message.replace(sellerLineMatch[1], `${sellerLineMatch[1]}\n*${contactLabel}:* ${contactsText}`);
    } else {
      message = insertContactBeforeOperations(message, `*${contactLabel}:* ${contactsText}`);
    }
  }

  const operationsBlock = buildCustomerOrderStagesBlock(order);

  let itemsBlock = hasMultipleOperations ? '' : stringifyItemsWithValues(order.items || []);
  if (!hasMultipleOperations && order.shipping?.value && order.shipping.value > 0) {
    itemsBlock += `\n*Frete:* ${formatCurrency(order.shipping.value)}`;
  }

  const finalMessage = message
    .replace(/{{customerName}}/g, () => customer.fullName || 'Cliente')
    .replace(/{{phone}}/g, () => contactsText)
    .replace(/{{additionalContacts}}/g, () => (hasPhonePlaceholder ? '' : contactsText))
    .replace(/{{operations}}/g, () => operationsBlock)
    .replace(/{{deliveryDate}}|{{deliveryTime}}|{{address}}/g, '')
    .replace(/{{items}}/g, () => itemsBlock)
    .replace(/{{totalValue}}/g, () => formatCurrency(order.paymentsSummary?.totalOrderValue || 0))
    .replace(/{{seller}}/g, () => order.seller || 'Não informado')
    .replace(/{{payments}}/g, () => stringifyPayments(order.payments || []));

  return cleanOrderConfirmationText(finalMessage)
    .replace(/R\$\s*R\$/g, 'R$')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};
