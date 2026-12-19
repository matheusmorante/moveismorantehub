import { expect, test } from '@playwright/test';
import type { Client } from 'pg';
import { assertOrderRowsNormalized } from '../assertOrderRowsNormalized';

export function registerOrderUiFlowCases(ctx: {
    getPgClient: () => Client;
    testRunId: string;
    createdOrderIds: string[];
    authQuery: string;
}): void {
    // ── CENÁRIO 1: Criação de Pedido Real pela Interface (Browser) e Gravação Normalizada ──
    test('Cenário 1: Fluxo Real no Navegador - Criação de Pedido via UI e Gravação Atômica nas Tabelas Normalizadas', async ({ page }) => {
        test.setTimeout(90000);
        console.log('\n[E2E UI - Cenário 1] Abrindo formulário de criação de pedido no navegador...');

        // 1. Navegar até a tela de novo pedido com bypass de autenticação
        await page.goto(`/sales-order/new?${ctx.authQuery}`, { waitUntil: 'domcontentloaded' });
        await expect(page.locator('text=Novo Pedido').first()).toBeVisible({ timeout: 15000 });

        // 2. Montar o payload do pedido para preenchimento via injeção de JSON (Smart AI / Manual JSON da UI)
        const orderIndexNum = Math.floor(900000 + Math.random() * 90000);
        const orderNumberStr = String(orderIndexNum);
        const customerName = `Cliente E2E Playwright ${ctx.testRunId}`;
        const sellerName = 'Carlos Vendedor E2E';

        const uiPayload = {
            orderNumber: orderNumberStr,
            orderIndex: orderIndexNum,
            status: 'scheduled',
            orderType: 'sale',
            seller: sellerName,
            customerData: {
                fullName: customerName,
                phone: '45999887766',
                fullAddress: {
                    cep: '85800000',
                    street: 'Avenida Brasil',
                    number: '1500',
                    neighborhood: 'Centro',
                    city: 'Cascavel'
                }
            },
            shipping: {
                deliveryMethod: 'delivery',
                value: 150.00,
                scheduling: {
                    dateType: 'fixed',
                    date: '2026-09-30',
                    type: 'fixed',
                    startTime: '14:00',
                    endTime: '18:00'
                }
            },
            items: [
                {
                    code: 'MES-01',
                    description: 'Mesa de Jantar 6 Lugares Madeira Nobre',
                    quantity: 1,
                    unitPrice: 2500.00,
                    unitDiscount: 200.00,
                    discountType: 'fixed',
                    costPrice: 1200.00,
                    condition: 'novo',
                    handlingType: 'montagem_inclusa',
                    observation: 'Embalagem reforçada teste E2E',
                    itemSnapshot: { sku: 'MES-NOB-6L', color: 'Marrom Tabaco' }
                },
                {
                    code: 'CAD-01',
                    description: 'Cadeira Estofada Bege Linho',
                    quantity: 6,
                    unitPrice: 350.00,
                    unitDiscount: 0.00,
                    discountType: 'fixed',
                    costPrice: 150.00,
                    condition: 'novo',
                    handlingType: 'montagem_inclusa',
                    observation: 'Tecido impermeabilizado teste E2E',
                    itemSnapshot: { sku: 'CAD-BEG-LIN', color: 'Bege Linho' }
                }
            ],
            payments: [
                {
                    method: 'Pix',
                    amount: 1550.00,
                    fee: 0,
                    feeType: 'fixed',
                    status: 'PAGO',
                    installments: 1
                },
                {
                    method: 'Cartão de Crédito 3x',
                    amount: 3000.00,
                    fee: 90.00,
                    feeType: 'percentage',
                    status: 'PAGO',
                    installments: 3
                }
            ]
        };

        // 3. Pressionar botão Preenchimento Inteligente IA no FormHeader
        const aiModalButton = page.getByRole('button', { name: /Preenchimento Inteligente IA/i });
        await expect(aiModalButton).toBeVisible();
        await aiModalButton.click();

        // 4. Na modal, mudar para a aba JSON
        const jsonTabButton = page.getByRole('button', { name: /JSON/i });
        await expect(jsonTabButton).toBeVisible();
        await jsonTabButton.click();

        // 5. Preencher o textarea e clicar em "Processar e Preencher"
        const textarea = page.locator('textarea[placeholder*="Cole aqui o JSON estruturado"]');
        await expect(textarea).toBeVisible();
        await textarea.fill(JSON.stringify(uiPayload));

        const processButton = page.getByRole('button', { name: /Processar e Preencher/i });
        await processButton.click();

        // 6. Validar que os dados foram carregados nos passos do formulário na UI
        await expect(page.locator('input[placeholder*="buscar vendedor"]')).toHaveValue(sellerName);

        // Avançar para o Step 5 (Pagamentos / Conclusão) pelo stepper ou botão Próxima
        const step5Button = page.getByTitle(/Passo 5: Pagamento/i);
        if (await step5Button.isVisible()) {
            await step5Button.click();
        }

        // 7. Clicar em "Concluir Pedido" / "Salvar" no FormFooter
        console.log('[E2E UI] Clicando no botão Concluir Pedido no FormFooter...');
        const saveButton = page.locator('button:has-text("Concluir Pedido"), button:has-text("Finalizar Cadastro"), button:has-text("Salvar")').last();
        await expect(saveButton).toBeVisible();
        await saveButton.click();

        // 8. Esperar o feedback da UI (toast de sucesso ou transição de tela)
        await page.waitForTimeout(3000);

        // 9. Localizar no PostgreSQL o pedido recém-criado pela UI
        const orderQuery = await ctx.getPgClient().query(`
            SELECT * FROM public.orders 
            WHERE customer_name = $1 
            ORDER BY created_at DESC 
            LIMIT 1;
        `, [customerName]);

        expect(orderQuery.rows.length).toBe(1);
        const orderRow = orderQuery.rows[0];
        const createdId = orderRow.id;
        ctx.createdOrderIds.push(createdId);
        console.log(`[E2E UI] Pedido gravado no PostgreSQL com ID: ${createdId}`);

        // Asserções no Banco - Cabeçalho
        expect(orderRow.customer_name).toBe(customerName);
        expect(orderRow.seller_name).toBe(sellerName);
        expect(Number(orderRow.total_amount)).toBe(4550.00);
        expect(orderRow.status).toBe('scheduled');
        expect(orderRow.scheduled_date ? orderRow.scheduled_date.toISOString().slice(0, 10) : '').toBe('2026-09-30');

        await assertOrderRowsNormalized(ctx.getPgClient(), createdId, orderRow.total_amount, 150.00);
        console.log('✅ [E2E UI - Cenário 1] PASS - Criação via UI persistiu tabelas normalizadas com fidelidade total.');
    });

    // ── CENÁRIO 2: Edição do Pedido pela Interface (Browser) e Sincronização Relacional ──
    test('Cenário 2: Fluxo Real no Navegador - Edição do Pedido via UI sem Orfandade nem Duplicações', async ({ page }) => {
        test.setTimeout(90000);
        const orderId = `test_order_edit_ui_${ctx.testRunId}`;
        ctx.createdOrderIds.push(orderId);

        // Pré-requisito: Cria o pedido inicial no banco via RPC
        const initialPayload = {
            id: orderId,
            order_data: { id: orderId, orderNumber: '880002', status: 'draft', seller: 'Vendedor Original' },
            items: [
                { code: 'IT-1', description: 'Item 1 Original', quantity: 1, unitPrice: 100.00 },
                { code: 'IT-2', description: 'Item 2 Original', quantity: 2, unitPrice: 50.00 }
            ],
            order_number: '880002',
            seller_name: 'Vendedor Original',
            status: 'draft',
            total_amount: 200.00,
            deleted: false
        };
        await ctx.getPgClient().query(`
            SELECT public.save_order_transaction(
                $1,
                $2::jsonb,
                $3::jsonb,
                $4::jsonb,
                false
            );
        `, [
            orderId,
            JSON.stringify(initialPayload),
            JSON.stringify(initialPayload.items),
            JSON.stringify([{ method: 'Dinheiro', amount: 200.00 }])
        ]);

        console.log(`\n[E2E UI - Cenário 2] Abrindo edição do pedido ${orderId} no navegador...`);
        await page.goto(`/sales-order/edit/${orderId}?${ctx.authQuery}`, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(2000);

        // Atualizar vendedor via input na UI
        const sellerInput = page.locator('input[placeholder*="buscar vendedor"]');
        if (await sellerInput.isVisible()) {
            await sellerInput.fill('Vendedora Beatriz Atualizada UI');
        }

        // Utilizar atalho de injeção ou aplicar payload de edição via UI
        const aiModalButton = page.getByRole('button', { name: /Preenchimento Inteligente IA/i });
        if (await aiModalButton.isVisible()) {
            await aiModalButton.click();
            await page.getByRole('button', { name: /JSON/i }).click();

            const editPayload = {
                seller: 'Vendedora Beatriz Atualizada UI',
                items: [
                    { code: 'IT-1', description: 'Item 1 Atualizado', quantity: 3, unitPrice: 100.00 },
                    { code: 'IT-3', description: 'Item 3 Adicionado', quantity: 1, unitPrice: 150.00 }
                ],
                payments: [
                    { method: 'Pix', amount: 450.00, status: 'PAGO' }
                ]
            };

            await page.locator('textarea[placeholder*="Cole aqui o JSON estruturado"]').fill(JSON.stringify(editPayload));
            await page.getByRole('button', { name: /Processar e Preencher/i }).click();
        }

        // Salvar as alterações pela UI
        const saveButton = page.locator('button:has-text("Salvar Edição"), button:has-text("Finalizar Cadastro"), button:has-text("Salvar"), button:has-text("Concluir Pedido")').last();
        await expect(saveButton).toBeVisible();
        await saveButton.click();
        await page.waitForTimeout(3000);

        // Checagens no PostgreSQL após a edição pela UI
        const updatedItems = (await ctx.getPgClient().query('SELECT * FROM public.order_items WHERE order_id = $1 ORDER BY item_index ASC', [orderId])).rows;
        expect(updatedItems).toHaveLength(2);
        expect(updatedItems[0].description).toBe('Item 1 Atualizado');
        expect(Number(updatedItems[0].quantity)).toBe(3);
        expect(updatedItems[1].description).toBe('Item 3 Adicionado');

        const updatedPayments = (await ctx.getPgClient().query('SELECT * FROM public.order_payments WHERE order_id = $1 ORDER BY payment_index ASC', [orderId])).rows;
        expect(updatedPayments).toHaveLength(1);
        expect(updatedPayments[0].payment_method).toBe('Pix');
        expect(Number(updatedPayments[0].amount)).toBe(450.00);

        console.log('✅ [E2E UI - Cenário 2] PASS - Edição via UI refletiu nas tabelas normalizadas sem duplicidade nem orfandade.');
    });

    // ── CENÁRIO 3: Exibição na Agenda / Operação Real no Navegador ──
    test('Cenário 3: Fluxo Real no Navegador - Pedido Agendado é Renderizado na Tela da Agenda (/schedule)', async ({ page }) => {
        test.setTimeout(90000);
        const orderId = `test_order_agenda_ui_${ctx.testRunId}`;
        ctx.createdOrderIds.push(orderId);
        const customerName = `Cliente Agenda UI ${ctx.testRunId}`;
        const todayStr = new Date().toISOString().split('T')[0];

        // Cria o pedido agendado para a data de hoje para aparecer na visualização padrão da agenda
        const agendaPayload = {
            id: orderId,
            order_data: {
                id: orderId,
                orderNumber: '880003',
                status: 'scheduled',
                customerData: { fullName: customerName },
                shipping: {
                    deliveryMethod: 'delivery',
                    scheduling: { date: todayStr, startTime: '10:00', endTime: '12:00', type: 'range' }
                }
            },
            items: [{ code: 'SOF-01', description: 'Sofá Retrátil 3 Lugares Confort', quantity: 1, unitPrice: 2000.00 }],
            order_number: '880003',
            customer_name: customerName,
            status: 'scheduled',
            order_type: 'sale',
            scheduled_date: todayStr,
            scheduled_start_time: '10:00',
            scheduled_end_time: '12:00',
            delivery_method: 'delivery',
            total_amount: 2000.00,
            deleted: false
        };

        await ctx.getPgClient().query(`
            SELECT public.save_order_transaction(
                $1,
                $2::jsonb,
                $3::jsonb,
                $4::jsonb,
                false
            );
        `, [
            orderId,
            JSON.stringify(agendaPayload),
            JSON.stringify(agendaPayload.items),
            JSON.stringify([{ method: 'Pix', amount: 2000.00 }])
        ]);

        console.log('\n[E2E UI - Cenário 3] Acessando Agenda de Entregas no navegador...');
        await page.goto(`/schedule?${ctx.authQuery}`, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(3000);

        // Validar que o pedido com o nome do cliente está visível no DOM renderizado
        const customerLocator = page.locator(`text=${customerName}`).first();
        await expect(customerLocator).toBeVisible({ timeout: 25000 });
        console.log('✅ [E2E UI - Cenário 3] PASS - Pedido agendado renderizado com sucesso na Agenda via navegador.');
    });
}
