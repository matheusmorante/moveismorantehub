import { expect, it, vi } from 'vitest';
import { toast } from 'react-toastify';
import {
  sendDirectCustomerOrderViaMetaApi,
  customerOrderWhatsappUrl,
} from '../../whatsapp/whatsapp';
import { whatsappGraphService } from '../../whatsapp/whatsappGraphService';
import { getSettings } from '../../settingsService';
import type Order from '../../../types/order.type';

export function registerMetaSendValidationAndFallbackCases(baseOrder: Order): void {
  it('retorna false e alerta se o cliente não tiver telefone', async () => {
    const orderNoPhone = {
      ...baseOrder,
      customerData: { fullName: 'Sem Telefone' },
    } as Order;

    const result = await sendDirectCustomerOrderViaMetaApi(orderNoPhone);
    expect(result).toBe(false);
    expect(toast.error).toHaveBeenCalledWith('Cliente sem telefone cadastrado.');
    expect(whatsappGraphService.sendTemplateMessage).not.toHaveBeenCalled();
  });

  it('retorna false e avisa se as credenciais da Meta não estiverem configuradas', async () => {
    vi.mocked(getSettings).mockReturnValue({
      whatsappConfig: {
        accessToken: '',
        phoneNumberId: '',
      },
    } as any);

    const result = await sendDirectCustomerOrderViaMetaApi(baseOrder as Order);
    expect(result).toBe(false);
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining('Configuração da Meta incompleta')
    );
    expect(whatsappGraphService.sendTemplateMessage).not.toHaveBeenCalled();
  });

  it('dispara exatamente o mesmo texto gerado para o WhatsApp Web ao enviar diretamente via API Meta', async () => {
    vi.mocked(getSettings).mockReturnValue({
      whatsappConfig: {
        accessToken: 'EAAB...',
        phoneNumberId: '100200300',
        templateNameOrderConfirmation: '',
      },
    } as any);

    vi.mocked(whatsappGraphService.sendTextMessage).mockResolvedValue({ success: true } as any);

    const result = await sendDirectCustomerOrderViaMetaApi(baseOrder as Order);
    expect(result).toBe(true);
    const message = new URL(customerOrderWhatsappUrl(baseOrder)).searchParams.get('text');
    expect(whatsappGraphService.sendTextMessage).toHaveBeenCalledWith('41999998888', message);
    expect(message).toContain('*Olá Consumidor Teste, seu pedido foi confirmado!*');
    expect(message).toContain('\n*Entrega:*\n*Agendamento:* domingo, 25/10/2026 | 10:00');
    expect(message).toContain('\n*Itens:*\nMesa de Jantar | 1 UN | R$');
    expect(message).not.toMatch(/[\p{Emoji_Presentation}\uFE0F\uFFFD]/u);
    expect(toast.success).toHaveBeenCalledWith(
      expect.stringContaining('enviado diretamente ao cliente via Cloud WhatsApp')
    );
  });

  it('remove emojis de modelo personalizado e dos dados sem perder o texto da venda', () => {
    vi.mocked(getSettings).mockReturnValue({
      whatsappTemplates: {
        orderConfirmation:
          '*Olá {{customerName}}!* 📦\n\n\uFFFD 🛒 *Itens:*\n{{items}}\n\n*💳 Pagamento:*\n{{payments}}\n\nObrigado! 🇧🇷 1️⃣',
      },
    } as any);
    const pickupOrder = {
      ...baseOrder,
      shipping: { ...baseOrder.shipping, deliveryMethod: 'pickup' },
      items: [
        {
          ...baseOrder.items[0],
          description: 'Mesa® de Jantar 👍🏽',
          observation: 'Ref. #2 • Azul 👨‍👩‍👧',
        },
      ],
    } as Order;

    const message = new URL(customerOrderWhatsappUrl(pickupOrder)).searchParams.get('text');
    expect(message).toContain('*Olá Consumidor Teste!*\n\n');
    expect(message).toContain('\n*Retirada:*\n*Agendamento:* domingo, 25/10/2026 | 10:00');
    expect(message).toContain('\n*Itens:*\nMesa® de Jantar - Ref. #2 • Azul | 1 UN | R$');
    expect(message).toContain('\n*Pagamento:*\n\nObrigado!');
    expect(message).not.toMatch(/\p{Emoji_Presentation}|\uFE0F|\u20E3|\u200D|\uFFFD/u);
  });

  it('realiza fallback para modelo aprovado quando a janela de 24h expira e há template cadastrado', async () => {
    vi.mocked(getSettings).mockReturnValue({
      whatsappConfig: {
        accessToken: 'EAAB...',
        phoneNumberId: '100200300',
        templateNameOrderConfirmation: 'confirmacao_pedido_entrega',
        templateLanguage: 'pt_BR',
        templateVariableCount: 7,
      },
    } as any);

    vi.mocked(whatsappGraphService.sendTextMessage).mockRejectedValue(
      new Error('Meta API: (#131047) Re-engagement message: More than 24 hours have elapsed')
    );
    vi.mocked(whatsappGraphService.sendTemplateMessage).mockResolvedValue({ success: true } as any);

    const order = {
      ...baseOrder,
      customerData: { ...baseOrder.customerData, fullName: 'Consumidor Teste 👋' },
    };
    const result = await sendDirectCustomerOrderViaMetaApi(order);
    expect(result).toBe(true);
    expect(whatsappGraphService.sendTemplateMessage).toHaveBeenCalledWith(
      '41999998888',
      'confirmacao_pedido_entrega',
      expect.arrayContaining(['Consumidor Teste']),
      'pt_BR'
    );
    expect(toast.success).toHaveBeenCalledWith(
      expect.stringContaining('enviado diretamente ao cliente via modelo aprovado do Cloud WhatsApp')
    );
  });

  it('trata erro de janela de 24h da Meta (#131047) com instrução clara para cadastrar modelo quando não há template', async () => {
    vi.mocked(getSettings).mockReturnValue({
      whatsappConfig: {
        accessToken: 'EAAB...',
        phoneNumberId: '100200300',
        templateNameOrderConfirmation: '',
      },
    } as any);

    vi.mocked(whatsappGraphService.sendTextMessage).mockRejectedValue(
      new Error('Meta API: (#131047) Re-engagement message: More than 24 hours have elapsed')
    );

    const result = await sendDirectCustomerOrderViaMetaApi(baseOrder as Order);
    expect(result).toBe(false);
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining('Meta API (Regra 24h)')
    );
  });

  it('trata erro de parâmetros inválidos da Meta (#132018) com aviso claro', async () => {
    vi.mocked(getSettings).mockReturnValue({
      whatsappConfig: {
        accessToken: 'EAAB...',
        phoneNumberId: '100200300',
        templateNameOrderConfirmation: 'confirmacao_pedido_entrega',
      },
    } as any);

    vi.mocked(whatsappGraphService.sendTextMessage).mockRejectedValue(
      new Error('Meta API: (#131047) Re-engagement message: More than 24 hours have elapsed')
    );
    vi.mocked(whatsappGraphService.sendTemplateMessage).mockRejectedValue(
      new Error("Meta API (Código 132018): (#132018) There's an issue with the parameters in your template: Param text cannot have new-line/tab characters or more than 4 consecutive spaces")
    );

    const result = await sendDirectCustomerOrderViaMetaApi(baseOrder as Order);
    expect(result).toBe(false);
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining('Meta API (Erro 132018)')
    );
  });
}
