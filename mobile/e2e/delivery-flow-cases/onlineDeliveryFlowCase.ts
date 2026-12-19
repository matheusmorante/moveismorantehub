import { test, expect } from '@playwright/test';
import { slideActionButton } from '../deliveryFlowSwipe';
import { START_URL } from '../deliveryFlowTestConstants';

export function registerOnlineDeliveryFlowCase() {
  test('1. Executa todas as 4 etapas da entrega Online, valida todos os retrocessos (2->1, 3->2, 4->3), pagamentos e finalização', async ({
    page,
  }) => {
    const todayStr = new Date().toLocaleDateString('en-CA');
    const orderId = 'e2e-delivery-online-001';

    let serverOrderState: Record<string, any> = {
      id: orderId,
      order_number: '900101',
      order_index: '900101',
      status: 'scheduled',
      order_type: 'sale',
      customer_name: 'CLIENTE E2E FLUXO ONLINE',
      total_amount: 1250,
      delivery_status: null,
      delivery_started_at: null,
      delivery_arrived_at: null,
      delivery_finished_at: null,
      created_at: `${todayStr}T08:00:00.000Z`,
      updated_at: `${todayStr}T08:00:00.000Z`,
      order_data: {
        id: orderId,
        orderIndex: '900101',
        status: 'scheduled',
        orderType: 'sale',
        customerData: {
          fullName: 'CLIENTE E2E FLUXO ONLINE',
          phone: '41999991111',
          fullAddress: {
            street: 'Rua XV de Novembro',
            number: '500',
            neighborhood: 'Centro',
            city: 'Curitiba',
          },
        },
        shipping: {
          deliveryMethod: 'delivery',
          bringCardMachine: true,
          callBeforeDelivery: true,
          distance: 8.5,
          durationMinutes: 20,
          scheduling: {
            date: todayStr,
            startTime: '08:00',
            endTime: '12:00',
          },
          deliveryAddress: {
            street: 'Rua XV de Novembro',
            number: '500',
            neighborhood: 'Centro',
            city: 'Curitiba',
          },
        },
        items: [
          {
            id: 'item-sofa-1',
            name: 'Sofá Retrátil 3 Lugares',
            quantity: 1,
            unitPrice: 1250,
          },
        ],
        paymentsSummary: {
          totalOrderValue: 1250,
          totalPaid: 0,
          amountRemaining: 1250,
        },
        payments: [
          {
            method: 'Pix',
            amount: 1250,
            status: 'Pendente',
            fee: 0,
            feeType: 'fixed',
          },
        ],
      },
    };

    const patchHistory: any[] = [];

    // Auto-aceitar window.alert / window.confirm disparados no navegador (ex: "🎉 Entrega Finalizada!")
    page.on('dialog', async (dialog) => {
      await dialog.accept();
    });

    // Interceptar consultas e mutações de orders para isolar o teste com segurança total
    await page.route('**/rest/v1/orders*', async (route) => {
      const method = route.request().method();
      const url = route.request().url();

      if (method === 'GET') {
        if (url.includes(`id=eq.${orderId}`)) {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(serverOrderState),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([serverOrderState]),
        });
        return;
      }

      if (method === 'PATCH' || method === 'POST') {
        const body = route.request().postDataJSON() || {};
        patchHistory.push(body);
        serverOrderState = {
          ...serverOrderState,
          ...body,
          order_data: body.order_data || serverOrderState.order_data,
        };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([serverOrderState]),
        });
        return;
      }

      await route.continue();
    });

    await page.route('**/rest/v1/rpc/sync_entity_operation*', async (route) => {
      const args = route.request().postDataJSON() || {};
      const patch = args.p_payload?.order_data_patch || {};
      const mergedData = {
        ...serverOrderState.order_data,
        ...patch,
      };
      for (const [k, v] of Object.entries(patch)) {
        if (v === null) delete mergedData[k];
      }
      serverOrderState = {
        ...serverOrderState,
        status: patch.status || serverOrderState.status,
        delivery_status: mergedData.deliveryStatus ?? null,
        order_data: mergedData,
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          server_version: 2,
          server_state: serverOrderState,
        }),
      });
    });

    await page.goto(START_URL);

    // 1. Verificar aba Cronograma e card da entrega
    const cronogramaTab = page.getByText('Cronograma', { exact: true }).first();
    await expect(cronogramaTab).toBeVisible({ timeout: 60000 });
    await cronogramaTab.click();

    await expect(page.getByText('CLIENTE E2E FLUXO ONLINE').first()).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByText('VER DETALHES').first()).toBeVisible();
    await expect(page.getByText('FLUXO OPERACIONAL').first()).toBeVisible();

    // 2. Testar botão "VER DETALHES" e depois iniciar fluxo pelo botão do modal
    await page.getByText('VER DETALHES').first().click();
    await expect(page.getByText('Iniciar fluxo operacional').first()).toBeVisible({
      timeout: 10000,
    });
    await page.getByText('Iniciar fluxo operacional').first().click();

    // 3. ETAPA 1: Preparar Saída
    await expect(page.getByText(/Pedido #900101 • Preparar Saída/i)).toBeVisible({
      timeout: 10000,
    });
    await expect(
      page.getByText('Confira todos os itens do checklist acima para iniciar a rota')
    ).toBeVisible();

    const startSlider = page.locator('[aria-label*="Deslize para INICIAR ROTA"]').first();
    await expect(startSlider).toHaveAttribute('aria-disabled', 'true');

    // Marcar os 2 primeiros itens: o slider ainda deve permanecer bloqueado até marcar o 3º
    await page.getByText('Carregado: Sofá Retrátil 3 Lugares', { exact: true }).click();
    await page.getByText('Carregado: Máquina de cartão', { exact: true }).click();
    await expect(startSlider).toHaveAttribute('aria-disabled', 'true');

    // Marcar o 3º item: libera o slider
    await page.getByText('Ligar antes de sair', { exact: true }).click();
    await expect(startSlider).not.toHaveAttribute('aria-disabled', 'true');

    // Mensagem de bloqueio deve sumir
    await expect(
      page.getByText('Confira todos os itens do checklist acima para iniciar a rota')
    ).toBeHidden();

    // Deslizar para Iniciar Rota (Etapa 1 -> Etapa 2)
    await slideActionButton(page, 'Deslize para INICIAR ROTA', 'left');

    // 4. ETAPA 2: Em Rota
    await expect(page.getByText(/Pedido #900101 • Em Rota/i)).toBeVisible({ timeout: 10000 });
    expect(serverOrderState.delivery_status).toBe('in_progress');

    // Testar Retrocesso Etapa 2 -> Etapa 1 ("Deslize para VOLTAR AO PREPARO »")
    await slideActionButton(page, 'Deslize para VOLTAR AO PREPARO', 'right');
    await expect(page.getByText(/Pedido #900101 • Preparar Saída/i)).toBeVisible({
      timeout: 10000,
    });
    expect(serverOrderState.delivery_status).toBeNull();

    // Avançar novamente Etapa 1 -> Etapa 2
    await slideActionButton(page, 'Deslize para INICIAR ROTA', 'left');
    await expect(page.getByText(/Pedido #900101 • Em Rota/i)).toBeVisible({ timeout: 10000 });

    // Avançar Etapa 2 -> Etapa 3 ("« Deslize para CHEGUEI NO DESTINO")
    await slideActionButton(page, 'Deslize para CHEGUEI NO DESTINO', 'left');

    // 5. ETAPA 3: Chegada no Local
    await expect(page.getByText(/Pedido #900101 • Chegada no Local/i)).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByText('Não foi possível entregar')).toBeVisible();
    expect(serverOrderState.delivery_status).toBe('arrived');

    // Testar Retrocesso Etapa 3 -> Etapa 2 ("Deslize para VOLTAR PARA EM ROTA »")
    await slideActionButton(page, 'Deslize para VOLTAR PARA EM ROTA', 'right');
    await expect(page.getByText(/Pedido #900101 • Em Rota/i)).toBeVisible({ timeout: 10000 });
    expect(serverOrderState.delivery_status).toBe('in_progress');

    // Avançar novamente Etapa 2 -> Etapa 3
    await slideActionButton(page, 'Deslize para CHEGUEI NO DESTINO', 'left');
    await expect(page.getByText(/Pedido #900101 • Chegada no Local/i)).toBeVisible({
      timeout: 10000,
    });

    // Avançar Etapa 3 -> Etapa 4 ("« Deslize para INICIAR ATENDIMENTO")
    await slideActionButton(page, 'Deslize para INICIAR ATENDIMENTO', 'left');

    // 6. ETAPA 4: Em Atendimento
    await expect(page.getByText(/Pedido #900101 • Em Atendimento/i)).toBeVisible({
      timeout: 10000,
    });
    expect(serverOrderState.delivery_status).toBe('in_service');

    // Verificar bloqueio de finalização enquanto pagamento estiver Pendente
    await expect(
      page.getByText(/Confirme todos os pagamentos acima para liberar a finalização/i)
    ).toBeVisible();
    const finishSlider = page.locator('[aria-label*="Deslize para FINALIZAR"]').first();
    await expect(finishSlider).toHaveAttribute('aria-disabled', 'true');

    // Testar Retrocesso Etapa 4 -> Etapa 3 ("Deslize para VOLTAR À CHEGADA »")
    await slideActionButton(page, 'Deslize para VOLTAR À CHEGADA', 'right');
    await expect(page.getByText(/Pedido #900101 • Chegada no Local/i)).toBeVisible({
      timeout: 10000,
    });
    expect(serverOrderState.delivery_status).toBe('arrived');

    // Avançar novamente Etapa 3 -> Etapa 4
    await slideActionButton(page, 'Deslize para INICIAR ATENDIMENTO', 'left');
    await expect(page.getByText(/Pedido #900101 • Em Atendimento/i)).toBeVisible({
      timeout: 10000,
    });

    // Testar troca de forma de pagamento inline e confirmação como "Pago"
    await page.getByLabel(/Forma de pagamento Pix/i).click();
    await expect(page.getByText('Crédito', { exact: true })).toBeVisible();
    await page.getByText('Crédito', { exact: true }).click();
    await expect(page.getByLabel(/Forma de pagamento Crédito/i)).toBeVisible();

    // Confirmar pagamento clicando em "Pendente - no ato da entrega"
    await page.getByText('Pendente - no ato da entrega').click();
    await expect(page.getByText('Pago', { exact: true })).toBeVisible();

    // Alerta de pagamento pendente deve sumir e slider ficar habilitado
    await expect(
      page.getByText(/Confirme todos os pagamentos acima para liberar a finalização/i)
    ).toBeHidden();
    await expect(finishSlider).not.toHaveAttribute('aria-disabled', 'true');

    // Deslizar para Finalizar Entrega (Etapa 4 -> Concluído)
    await slideActionButton(page, 'Deslize para FINALIZAR', 'left');

    // Verificar que o estado final foi persistido como fulfilled / completed
    await expect
      .poll(() => serverOrderState.status, { timeout: 10000 })
      .toBe('fulfilled');
    expect(serverOrderState.delivery_status).toBe('completed');
    expect(serverOrderState.order_data.payments[0].method).toBe('Crédito');
    expect(serverOrderState.order_data.payments[0].status).toBe('Pago');
  });
}
