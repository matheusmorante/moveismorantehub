import { test, expect } from '@playwright/test';
import { slideActionButton } from '../deliveryFlowSwipe';
import { START_URL } from '../deliveryFlowTestConstants';

export function registerOfflineDeliveryFlowCase() {
  test('2. Executa o Fluxo Offline (sem rede), persiste ao fechar e reabrir o pedido, registra Insucesso e sincroniza ao reconectar', async ({
    page,
  }) => {
    const todayStr = new Date().toLocaleDateString('en-CA');
    const orderId = 'e2e-delivery-offline-002';

    let isNetworkOffline = false;
    let proofCredentialRequests = 0;
    let proofFileUploads = 0;
    let serverOrderState: Record<string, any> = {
      id: orderId,
      order_number: '900202',
      order_index: '900202',
      status: 'scheduled',
      order_type: 'sale',
      customer_name: 'CLIENTE E2E MODO OFFLINE',
      total_amount: 1780,
      delivery_status: null,
      created_at: `${todayStr}T09:00:00.000Z`,
      updated_at: `${todayStr}T09:00:00.000Z`,
      order_data: {
        id: orderId,
        orderIndex: '900202',
        status: 'scheduled',
        orderType: 'sale',
        customerData: {
          fullName: 'CLIENTE E2E MODO OFFLINE',
          phone: '41988882222',
          fullAddress: {
            street: 'Av. Sete de Setembro',
            number: '1200',
            neighborhood: 'Batel',
            city: 'Curitiba',
          },
        },
        shipping: {
          deliveryMethod: 'delivery',
          scheduling: {
            date: todayStr,
            startTime: '13:00',
            endTime: '18:00',
          },
          deliveryAddress: {
            street: 'Av. Sete de Setembro',
            number: '1200',
            neighborhood: 'Batel',
            city: 'Curitiba',
          },
        },
        items: [
          {
            id: 'item-mesa-1',
            name: 'Mesa de Jantar 6 Cadeiras',
            quantity: 2,
            unitPrice: 890,
          },
        ],
        paymentsSummary: {
          totalOrderValue: 1780,
        },
      },
    };

    page.on('dialog', async (dialog) => {
      await dialog.accept();
    });

    await page.route('**/rest/v1/orders*', async (route) => {
      if (isNetworkOffline) {
        await route.abort('internetdisconnected');
        return;
      }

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
      if (isNetworkOffline) {
        await route.abort('internetdisconnected');
        return;
      }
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

    await page.route('**/api/upload*', async (route) => {
      if (isNetworkOffline) {
        await route.abort('internetdisconnected');
        return;
      }
      proofCredentialRequests += 1;
      const uploadRequest = route.request().postDataJSON() || {};
      expect(uploadRequest.fileName).toContain('delivery-proofs/');
      expect(uploadRequest.contentType).toBe('image/png');
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          uploadUrl: 'https://storage.test/delivery-proof-upload',
          fileUrl: 'https://storage.test/delivery-proof.png',
        }),
      });
    });

    await page.route('https://storage.test/**', async (route) => {
      expect(route.request().method()).toBe('PUT');
      expect(route.request().postDataBuffer()?.length || 0).toBeGreaterThan(0);
      proofFileUploads += 1;
      await route.fulfill({ status: 200, body: 'ok' });
    });

    await page.goto(START_URL);

    // Ir para aba Cronograma
    const cronogramaTab = page.getByText('Cronograma', { exact: true }).first();
    await expect(cronogramaTab).toBeVisible({ timeout: 60000 });
    await cronogramaTab.click();

    await expect(page.getByText('CLIENTE E2E MODO OFFLINE').first()).toBeVisible({
      timeout: 15000,
    });

    // Ativar MODO OFFLINE (cortar rede do Supabase e avisar navegador)
    isNetworkOffline = true;
    await page.evaluate(() => {
      window.dispatchEvent(new Event('offline'));
    });

    // Clicar diretamente no botão "FLUXO OPERACIONAL" do card no Cronograma
    await page.getByText('FLUXO OPERACIONAL').first().click();

    // Deve abrir direto na Etapa 1: Preparar Saída mesmo sem rede!
    await expect(page.getByText(/Pedido #900202 • Preparar Saída/i)).toBeVisible({
      timeout: 10000,
    });

    // Marcar checklist (2x Mesa de Jantar 6 Cadeiras) e iniciar rota OFFLINE
    await page.getByText('Carregado: 2x Mesa de Jantar 6 Cadeiras', { exact: true }).click();
    await slideActionButton(page, 'Deslize para INICIAR ROTA', 'left');

    // Deve avançar para Etapa 2 (Em Rota) OFFLINE, enquanto o servidor ainda tem delivery_status = null
    await expect(page.getByText(/Pedido #900202 • Em Rota/i)).toBeVisible({ timeout: 10000 });
    expect(serverOrderState.delivery_status).toBeNull();

    // Avançar para Etapa 3 (Chegada no Local) OFFLINE
    await slideActionButton(page, 'Deslize para CHEGUEI NO DESTINO', 'left');
    await expect(page.getByText(/Pedido #900202 • Chegada no Local/i)).toBeVisible({
      timeout: 10000,
    });

    // Fechar o modal ainda OFFLINE ("Voltar") e conferir se a lista reflete "NO LOCAL" e reabre na Etapa 3
    await page.getByRole('button', { name: 'Voltar' }).first().click();
    await expect(page.getByText('NO LOCAL').first()).toBeVisible({ timeout: 10000 });

    await page.getByText('FLUXO OPERACIONAL').first().click();
    await expect(page.getByText(/Pedido #900202 • Chegada no Local/i)).toBeVisible({
      timeout: 10000,
    });

    // Registrar "Não foi possível entregar" OFFLINE na Etapa 3
    await page.getByText('Não foi possível entregar').click();
    await expect(
      page.getByText('Não foi possível realizar a entrega')
    ).toBeVisible({ timeout: 5000 });

    await page.getByText('Ninguém Atendeu no Local').click();

    // REGRESSÃO: tocar dentro do card (título, rótulos, campo de texto) NÃO pode fechar o modal.
    const modalTitle = page.getByText('Não foi possível realizar a entrega');
    await modalTitle.click();
    await expect(modalTitle).toBeVisible();
    await page.getByText('Detalhes / Observações:').click();
    await expect(modalTitle).toBeVisible();

    // Clique real + digitação pelo teclado (e não apenas fill(), que não dispara o clique).
    const notesInput = page.getByPlaceholder('Explique o que aconteceu no local...');
    await notesInput.click();
    await expect(modalTitle).toBeVisible();
    await page.keyboard.type('Tocamos o interfone 3 vezes sem retorno.', { delay: 5 });
    await expect(notesInput).toHaveValue('Tocamos o interfone 3 vezes sem retorno.');
    await expect(modalTitle).toBeVisible();

    // Clicar novamente no campo já preenchido e editar também mantém o modal aberto.
    await notesInput.click();
    await page.keyboard.press('End');
    await expect(modalTitle).toBeVisible();
    await expect(notesInput).toHaveValue('Tocamos o interfone 3 vezes sem retorno.');

    // Anexar foto de comprovação enquanto OFFLINE (valida fallback de URI local/data sem travar por falta de rede)
    const fileChooserPromise = page.waitForEvent('filechooser');
    await page.getByText('Adicionar imagem (0/5)').click();
    const fileChooser = await fileChooserPromise;
    await fileChooser.setFiles('assets/favicon.png');
    await expect(page.getByText('Adicionar imagem (1/5)')).toBeVisible({ timeout: 5000 });

    await page.getByText('CONFIRMAR NÃO FOI POSSÍVEL ENTREGAR').click();

    // Modal deve fechar após o registro offline; o servidor remoto ainda não recebeu porque está offline
    await expect(page.getByText('CLIENTE E2E MODO OFFLINE').first()).toBeVisible({
      timeout: 10000,
    });
    expect(serverOrderState.delivery_status).toBeNull();

    // Restaurar conexão de rede e disparar evento 'online' no navegador para acionar a fila de sincronização
    isNetworkOffline = false;
    await page.evaluate(() => {
      window.dispatchEvent(new Event('online'));
    });

    // O offlineSyncManager deve sincronizar toda a fila pendente até o estado final 'unattended'
    await expect
      .poll(() => serverOrderState.order_data?.deliveryStatus, { timeout: 15000 })
      .toBe('unattended');
    expect(serverOrderState.order_data?.unattendedReason).toBe('Ninguém Atendeu no Local');
    expect(serverOrderState.order_data?.unattendedNotes).toBe(
      'Tocamos o interfone 3 vezes sem retorno.'
    );
    expect(proofCredentialRequests).toBe(1);
    expect(proofFileUploads).toBe(1);
    expect(serverOrderState.order_data?.unattendedProofUrls).toEqual([
      'https://storage.test/delivery-proof.png',
    ]);
    expect(serverOrderState.order_data?.unattendedProofMetadata).toBeUndefined();
  });
}
