import { expect, it, vi } from 'vitest';
import { toast } from 'react-toastify';
import {
  sendDirectCustomerOrderViaMetaApi,
  buildOrderMetaTemplateParams,
} from '../../whatsapp/whatsapp';
import { whatsappGraphService } from '../../whatsapp/whatsappGraphService';
import { getSettings } from '../../settingsService';
import type Order from '../../../types/order.type';

export function registerMetaTemplateParamsAndProtectionCases(baseOrder: Order): void {
  it('garante que os parâmetros montados para o modelo nunca contenham quebras de linha ou caracteres proibidos (#132018)', async () => {
    vi.mocked(getSettings).mockReturnValue({
      whatsappConfig: {
        accessToken: 'EAAB...',
        phoneNumberId: '100200300',
        templateNameOrderConfirmation: 'confirmacao_pedido_entrega',
        templateVariableCount: 7,
      },
    } as any);

    vi.mocked(whatsappGraphService.sendTextMessage).mockRejectedValue(
      new Error('Meta API: (#131047) Re-engagement message: More than 24 hours have elapsed')
    );
    vi.mocked(whatsappGraphService.sendTemplateMessage).mockResolvedValue({ success: true } as any);

    const orderWithMultilineData = {
      ...baseOrder,
      items: [
        { id: '1', description: 'Item 1\nCom quebra', quantity: 1, unitPrice: 100, observation: 'Obs linha 1\nObs linha 2' },
        { id: '2', description: 'Item 2', quantity: 2, unitPrice: 50 },
      ],
      payments: [
        { method: 'Cartão de Crédito', value: 100 },
        { method: 'Pix', value: 100 },
      ],
      shipping: {
        ...baseOrder.shipping,
        value: 20,
      },
    } as unknown as Order;

    await sendDirectCustomerOrderViaMetaApi(orderWithMultilineData);

    const calls = vi.mocked(whatsappGraphService.sendTemplateMessage).mock.calls;
    expect(calls.length).toBe(1);
    const params: string[] = calls[0][2];

    for (const param of params) {
      expect(param).not.toContain('\n');
      expect(param).not.toContain('\r');
      expect(param).not.toContain('\t');
      expect(param).not.toMatch(/\s{4,}/);
    }
  });

  it('impede o envio direto e alerta o usuário quando o telefone do cliente for o mesmo número da loja', async () => {
    vi.mocked(getSettings).mockReturnValue({
      companyPhone: '(41) 99749-3547',
      whatsappConfig: {
        accessToken: 'EAAB...',
        phoneNumberId: '100200300',
        templateNameOrderConfirmation: 'confirmacao_pedido_entrega',
        templateVariableCount: 7,
      },
    } as any);

    const orderSelfPhone = {
      ...baseOrder,
      customerData: {
        fullName: 'Matheus Morante',
        phone: '(41) 99749-3547',
      },
    } as unknown as Order;

    const result = await sendDirectCustomerOrderViaMetaApi(orderSelfPhone);
    expect(result).toBe(false);
    expect(toast.warning).toHaveBeenCalledWith(
      expect.stringContaining('é o mesmo número do WhatsApp Business da empresa')
    );
    expect(whatsappGraphService.sendTemplateMessage).not.toHaveBeenCalled();
  });

  it('formata agendamento pendente como "A combinar" nos parâmetros do modelo', () => {
    const orderPendingScheduling = {
      ...baseOrder,
      shipping: {
        deliveryMethod: 'delivery',
        scheduling: {
          pendingScheduling: true,
          date: '',
          time: ' às ',
        },
      },
    } as unknown as Order;

    const params = buildOrderMetaTemplateParams(orderPendingScheduling);
    expect(params[1]).toBe('A combinar');
    expect(params[2]).toBe('A combinar');
  });

  it('trata erro 100 (Invalid parameter) com mensagem orientativa e amigável', async () => {
    vi.mocked(getSettings).mockReturnValue({
      companyPhone: '(41) 99749-3547',
      whatsappConfig: {
        accessToken: 'EAAB...',
        phoneNumberId: '100200300',
        templateNameOrderConfirmation: 'envio_de_pedido',
        templateVariableCount: 7,
      },
    } as any);

    vi.mocked(whatsappGraphService.sendTextMessage).mockRejectedValue(
      new Error('Meta API (Código 100): (#100) Invalid parameter: Invalid parameter')
    );
    vi.mocked(whatsappGraphService.sendTemplateMessage).mockRejectedValue(
      new Error('Meta API (Código 100): (#100) Invalid parameter: Invalid parameter')
    );

    const orderOtherPhone = {
      ...baseOrder,
      customerData: {
        fullName: 'Outro Cliente',
        phone: '41988887777',
      },
    } as unknown as Order;

    const result = await sendDirectCustomerOrderViaMetaApi(orderOtherPhone);
    expect(result).toBe(false);
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining('Meta API (Erro 100 - Parâmetro Inválido)')
    );
  });

  it('trata erro de número remetente pendente de verificação (NOT_VERIFIED) exibindo toast de erro e nunca abrindo WhatsApp Web indevidamente', async () => {
    const originalWindow = (globalThis as any).window;
    const mockOpen = vi.fn();
    (globalThis as any).window = { open: mockOpen };

    try {
      vi.mocked(getSettings).mockReturnValue({
        companyPhone: '(41) 99749-3547',
        whatsappConfig: {
          accessToken: 'EAAB...',
          phoneNumberId: '100200300',
          templateNameOrderConfirmation: 'envio_de_pedido',
          templateVariableCount: 7,
        },
      } as any);

      vi.mocked(whatsappGraphService.sendTextMessage).mockRejectedValue(
        new Error(
          "Meta WhatsApp API: O número remetente da empresa está com status 'Não Verificado' (code_verification_status: NOT_VERIFIED) no WhatsApp Cloud API."
        )
      );
      vi.mocked(whatsappGraphService.sendTemplateMessage).mockRejectedValue(
        new Error(
          "Meta WhatsApp API: O número remetente da empresa está com status 'Não Verificado' (code_verification_status: NOT_VERIFIED) no WhatsApp Cloud API."
        )
      );

      const orderMotherPhone = {
        ...baseOrder,
        customerData: {
          fullName: 'Mãe do Matheus',
          phone: '41992244631',
        },
      } as unknown as Order;

      const result = await sendDirectCustomerOrderViaMetaApi(orderMotherPhone);

      expect(result).toBe(false);
      expect(toast.success).not.toHaveBeenCalled();
      expect(toast.error).toHaveBeenCalledWith(
        expect.stringContaining('NOT_VERIFIED'),
        expect.any(Object)
      );
      // Garante que o botão de envio direto NUNCA abre WhatsApp Web
      expect(mockOpen).not.toHaveBeenCalled();
      expect(toast.info).not.toHaveBeenCalled();
    } finally {
      (globalThis as any).window = originalWindow;
    }
  });

  it('bloqueia reenvio consecutivo em menos de 1 minuto para o mesmo número e exibe toast de erro de proteção contra spam', async () => {
    vi.mocked(getSettings).mockReturnValue({
      whatsappConfig: {
        accessToken: 'EAAB...',
        phoneNumberId: '100200300',
        templateNameOrderConfirmation: '',
      },
    } as any);

    vi.mocked(whatsappGraphService.sendTextMessage).mockResolvedValue({ success: true } as any);

    // 1º Envio: Sucesso
    const firstResult = await sendDirectCustomerOrderViaMetaApi(baseOrder as Order);
    expect(firstResult).toBe(true);
    expect(toast.success).toHaveBeenCalledTimes(1);

    // 2º Envio Imediato com a MESMA mensagem: Deve ser bloqueado pelo cooldown anti-spam do sistema
    const secondResult = await sendDirectCustomerOrderViaMetaApi(baseOrder as Order);
    expect(secondResult).toBe(false);
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining('Envio repetido bloqueado'),
      expect.any(Object)
    );
    // Garante que a 2ª chamada não foi enviada para a Meta para evitar descarte silencioso
    expect(whatsappGraphService.sendTextMessage).toHaveBeenCalledTimes(1);

    // 3º Envio com mensagem DIFERENTE (ex: data de entrega alterada no pedido): Deve ser PERMITIDO
    const updatedOrder = {
      ...baseOrder,
      shipping: {
        ...baseOrder.shipping,
        scheduling: {
          date: '2026-11-01',
          type: 'fixed',
          time: '14:00',
        },
      },
    } as unknown as Order;

    const thirdResult = await sendDirectCustomerOrderViaMetaApi(updatedOrder);
    expect(thirdResult).toBe(true);
    expect(whatsappGraphService.sendTextMessage).toHaveBeenCalledTimes(2);
  });

  it('trata erro de spam/rate limit da Meta (#131056) exibindo toast de erro claro', async () => {
    vi.mocked(getSettings).mockReturnValue({
      whatsappConfig: {
        accessToken: 'EAAB...',
        phoneNumberId: '100200300',
        templateNameOrderConfirmation: '',
      },
    } as any);

    vi.mocked(whatsappGraphService.sendTextMessage).mockRejectedValue(
      new Error('Meta API (Código 131056): (#131056) Too many messages sent to this recipient')
    );

    const result = await sendDirectCustomerOrderViaMetaApi(baseOrder as Order);
    expect(result).toBe(false);
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining('Cloud WhatsApp (Proteção Anti-Spam da Meta)'),
      expect.any(Object)
    );
  });

  it('monta parâmetros de 8 variáveis com tipo "entrega" e estilo idêntico ao wa.me', () => {
    const config = { templateVariableCount: 8 };
    const params = buildOrderMetaTemplateParams(baseOrder as Order, config);
    expect(params).toHaveLength(8);
    expect(params[0]).toBe('Consumidor Teste');
    expect(params[1]).toBe('entrega');
    expect(params[2]).toBe('domingo, 25/10/2026');
    expect(params[3]).toBe('10:00');
    expect(params[4]).toBe('Rua das Flores, 123, Centro, Curitiba');
    expect(params[5]).toContain('Mesa de Jantar | 1 UN');
    expect(params[5]).toContain('1.500,00');
    expect(params[6]).toBe('1.500,00');
    expect(params[7]).toBe('Não informado');
  });

  it('monta parâmetros de 8 variáveis com tipo "retirada" e endereço "Retirada em loja"', () => {
    const pickupOrder = {
      ...baseOrder,
      shipping: {
        deliveryMethod: 'pickup',
        noAddress: true,
        scheduling: {
          date: '2026-10-25',
          time: '10:00 às 12:00',
        },
      },
    } as unknown as Order;

    const config = { templateVariableCount: 8 };
    const params = buildOrderMetaTemplateParams(pickupOrder, config);
    expect(params).toHaveLength(8);
    expect(params[0]).toBe('Consumidor Teste');
    expect(params[1]).toBe('retirada');
    expect(params[4]).toBe('Retirada em loja');
  });
}
