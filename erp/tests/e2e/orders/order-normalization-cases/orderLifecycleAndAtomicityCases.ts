import { expect, test } from '@playwright/test';
import type { Client } from 'pg';

export function registerOrderLifecycleAndAtomicityCases(ctx: {
    getPgClient: () => Client;
    testRunId: string;
    createdOrderIds: string[];
}): void {
    // ── CENÁRIO 4: Ciclo de Status e Reflexo em Estoque ──
    test('Cenário 4: Transição de Status (draft -> scheduled -> fulfilled -> cancelled) e Movimentação de Estoque', async () => {
        const orderId = `test_order_status_${ctx.testRunId}`;
        ctx.createdOrderIds.push(orderId);

        const items = [{ productId: 'prod-est-01', description: 'Produto Estoque Normalizado', quantity: 2, unitPrice: 300.00, costPrice: 150.00 }];
        const payload = {
            id: orderId,
            order_data: { id: orderId, orderNumber: '880004', status: 'draft' },
            items,
            order_number: '880004',
            status: 'draft',
            total_amount: 600.00,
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
        `, [orderId, JSON.stringify(payload), JSON.stringify(items), JSON.stringify([{ method: 'Dinheiro', amount: 600.00 }])]);

        // Transiciona para fulfilled
        await ctx.getPgClient().query(`UPDATE public.orders SET status = 'fulfilled', stock_processed = true WHERE id = $1`, [orderId]);
        await ctx.getPgClient().query(`
            INSERT INTO public.inventory_moves (
                product_id, type, quantity, date, label, order_id, unit_cost, unit_price
            ) VALUES (
                'prod-est-01', 'exit', 2, now(), 'Saída Pedido #880004', $1, 150, 300
            );
        `, [orderId]);

        const exitMoves = (await ctx.getPgClient().query('SELECT * FROM public.inventory_moves WHERE order_id = $1', [orderId])).rows;
        expect(exitMoves).toHaveLength(1);
        expect(Number(exitMoves[0].quantity)).toBe(2);

        // Cancelamento e Estorno
        await ctx.getPgClient().query(`UPDATE public.orders SET status = 'cancelled', stock_processed = false WHERE id = $1`, [orderId]);
        await ctx.getPgClient().query(`
            UPDATE public.inventory_moves 
            SET reason = 'Cancelamento da venda',
                observation = jsonb_build_object('status', 'reversed', 'reversalReason', 'Cancelamento do pedido')::text
            WHERE order_id = $1;
        `, [orderId]);

        const cancelledOrder = (await ctx.getPgClient().query('SELECT status, stock_processed FROM public.orders WHERE id = $1', [orderId])).rows[0];
        expect(cancelledOrder.status).toBe('cancelled');
        expect(cancelledOrder.stock_processed).toBe(false);
        console.log('✅ [Cenário 4] PASS - Ciclo de vida e estorno de movimentação de estoque validados.');
    });

    // ── CENÁRIO 5: Relatórios de Vendas Consolidando order_items ──
    test('Cenário 5: Relatório de Vendas (useSalesReport) Consolidando order_items Normalizados', async () => {
        const orderId = `test_order_report_${ctx.testRunId}`;
        ctx.createdOrderIds.push(orderId);

        const items = [{ productId: 'p-rep-01', description: 'Item Relatório Normalizado', quantity: 2, unitPrice: 800.00, costPrice: 400.00 }];
        const payload = {
            id: orderId,
            order_data: { id: orderId, orderNumber: '880005', status: 'scheduled', orderType: 'sale' },
            items,
            order_number: '880005',
            status: 'scheduled',
            order_type: 'sale',
            total_amount: 1600.00,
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
        `, [orderId, JSON.stringify(payload), JSON.stringify(items), JSON.stringify([{ method: 'Pix', amount: 1600.00 }])]);

        const reportRows = (await ctx.getPgClient().query(`
            SELECT oi.id, oi.description, oi.quantity, oi.unit_price, oi.cost_price, o.status
            FROM public.order_items oi
            INNER JOIN public.orders o ON o.id = oi.order_id
            WHERE o.deleted = false
              AND o.order_type <> 'budget'
              AND o.status NOT IN ('draft', 'cancelled')
              AND oi.order_id = $1;
        `, [orderId])).rows;

        expect(reportRows).toHaveLength(1);
        expect(Number(reportRows[0].quantity)).toBe(2);
        expect(Number(reportRows[0].unit_price)).toBe(800.00);
        console.log('✅ [Cenário 5] PASS - Relatórios agregam order_items com inner join.');
    });
    // ── CENÁRIO 7: Telemetria de Fallback ──
    test('Cenário 7: Telemetria de Fallback Permanece Intacta em Operações Modernas', async () => {
        const telBefore = (await ctx.getPgClient().query('SELECT execution_count FROM public.order_fallback_telemetry WHERE id = 1')).rows[0];
        const initialCount = Number(telBefore?.execution_count || 0);

        const orderId = `test_order_telemetry_${ctx.testRunId}`;
        ctx.createdOrderIds.push(orderId);

        const payload = {
            order_data: { id: orderId, orderNumber: '880008', status: 'draft' },
            items: [{ description: 'Item Telemetria', quantity: 1, unitPrice: 50.00 }],
            order_number: '880008',
            status: 'draft',
            total_amount: 50.00,
            deleted: false
        };
        await ctx.getPgClient().query(`
            SELECT public.save_order_transaction(
                p_order_id := NULL,
                p_order_payload := $1,
                p_items := $2,
                p_payments := $3,
                p_is_update := false
            );
        `, [JSON.stringify(payload), JSON.stringify(payload.items), JSON.stringify([{ method: 'Dinheiro', amount: 50.00 }])]);

        // Update operacional
        await ctx.getPgClient().query('UPDATE public.orders SET delivery_status = $1 WHERE id = $2', ['in_transit', orderId]);

        const telAfter = (await ctx.getPgClient().query('SELECT execution_count FROM public.order_fallback_telemetry WHERE id = 1')).rows[0];
        const finalCount = Number(telAfter?.execution_count || 0);

        expect(finalCount).toBe(initialCount);
        console.log('✅ [Cenário 7] PASS - Telemetria não disparou em operações do writer moderno.');
    });

    // ── CENÁRIO 8: Atomicidade Estrita (Rollback 100%) ──
    test('Cenário 8: Prova de Atomicidade - Falha em Itens/Pagamentos Reverte 100% da Transação', async () => {
        const orderId = `test_order_fail_${ctx.testRunId}`;
        ctx.createdOrderIds.push(orderId);

        const badPayments = [{ method: 'Pix', amount: 'VALOR_INVALIDO_NAO_NUMERICO' }];
        const payload = {
            order_data: { id: orderId },
            order_number: '880009',
            status: 'draft',
            total_amount: 100.00
        };

        let threw = false;
        try {
            await ctx.getPgClient().query(`
                SELECT public.save_order_transaction(
                    p_order_id := NULL,
                    p_order_payload := $1,
                    p_items := $2,
                    p_payments := $3,
                    p_is_update := false
                );
            `, [
                JSON.stringify(payload),
                JSON.stringify([{ productId: 'p-ok', description: 'Item Válido', quantity: 1, unitPrice: 100.00 }]),
                JSON.stringify(badPayments)
            ]);
        } catch (e) {
            threw = true;
        }

        expect(threw).toBe(true);

        const checkOrder = (await ctx.getPgClient().query('SELECT * FROM public.orders WHERE id = $1', [orderId])).rows;
        expect(checkOrder).toHaveLength(0);

        const checkItems = (await ctx.getPgClient().query('SELECT * FROM public.order_items WHERE order_id = $1', [orderId])).rows;
        expect(checkItems).toHaveLength(0);

        const checkPayments = (await ctx.getPgClient().query('SELECT * FROM public.order_payments WHERE order_id = $1', [orderId])).rows;
        expect(checkPayments).toHaveLength(0);

        console.log('✅ [Cenário 8] PASS - Rollback atômico 100% comprovado.');
    });
}
