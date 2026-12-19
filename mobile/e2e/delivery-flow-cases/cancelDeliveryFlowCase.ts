import { test, expect } from '@playwright/test';
import { slideActionButton } from '../deliveryFlowSwipe';
import { START_URL } from '../deliveryFlowTestConstants';

export function registerCancelDeliveryFlowCase() {
  test('3. Valida Cancelamento da Entrega (CancelDeliveryConfirmModal) e abertura pelo Mapa / BottomSheet', async ({
    page,
  }) => {
    const todayStr = new Date().toLocaleDateString('en-CA');
    const orderId = 'e2e-delivery-cancel-003';

    let serverOrderState: Record<string, any> = {
      id: orderId,
      order_number: '900303',
      order_index: '900303',
      status: 'in_progress',
      order_type: 'sale',
      customer_name: 'CLIENTE E2E CANCELAMENTO',
      total_amount: 640,
      delivery_status: 'in_progress',
      delivery_started_at: `${todayStr}T10:00:00.000Z`,
      created_at: `${todayStr}T09:30:00.000Z`,
      updated_at: `${todayStr}T10:00:00.000Z`,
      order_data: {
        id: orderId,
        orderIndex: '900303',
        status: 'in_progress',
        orderType: 'sale',
        deliveryStatus: 'in_progress',
        deliveryStartedAt: `${todayStr}T10:00:00.000Z`,
        customerData: {
          fullName: 'CLIENTE E2E CANCELAMENTO',
          phone: '41977773333',
          fullAddress: {
            street: 'Rua Marechal Deodoro',
            number: '300',
            neighborhood: 'Centro',
            city: 'Curitiba',
          },
        },
        shipping: {
          deliveryMethod: 'delivery',
          scheduling: {
            date: todayStr,
            startTime: '09:00',
            endTime: '12:00',
          },
          deliveryAddress: {
            street: 'Rua Marechal Deodoro',
            number: '300',
            neighborhood: 'Centro',
            city: 'Curitiba',
            latitude: -25.4284,
            longitude: -49.2733,
          },
        },
        items: [
          {
            id: 'item-poltrona-1',
            name: 'Poltrona Decorativa',
            quantity: 1,
            unitPrice: 640,
          },
        ],
      },
    };

    page.on('dialog', async (dialog) => {
      await dialog.accept();
    });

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

    // 1. Abrir aba Mapa no Hub de Operações, selecionar o marcador e clicar em "CONTINUAR ETAPAS DA ENTREGA" no BottomSheet
    const mapaTab = page.getByText('Mapa', { exact: true }).first();
    await expect(mapaTab).toBeVisible({ timeout: 60000 });
    await mapaTab.click();

    await expect(page.locator('iframe').first()).toBeVisible({ timeout: 10000 });
    await page.evaluate((id) => {
      window.postMessage({ type: 'MARKER_CLICK', id }, '*');
    }, orderId);

    await expect(
      page.getByText('CONTINUAR ETAPAS DA ENTREGA').first()
    ).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('Detalhes do pedido').first()).toBeVisible();
    await page.getByText('CONTINUAR ETAPAS DA ENTREGA').first().click();

    // Deve abrir direto na Etapa 2 (Em Rota)
    await expect(page.getByText(/Pedido #900303 • Em Rota/i)).toBeVisible({ timeout: 10000 });

    // 2. Clicar em "Cancelar Entrega" e confirmar no modal CancelDeliveryConfirmModal
    await page.getByText('Cancelar Entrega').first().click();
    await expect(page.getByText('Cancelar Fluxo Operacional')).toBeVisible({ timeout: 5000 });
    await page.getByText('Sim, Cancelar').click();

    // 3. Verificar que o pedido retornou ao status 'scheduled' e limpou delivery_status
    await expect
      .poll(() => serverOrderState.status, { timeout: 10000 })
      .toBe('scheduled');
    expect(serverOrderState.delivery_status).toBeNull();
  });
}
