/**
 * Suíte de Auditoria E2E Operacional Real no Navegador (Playwright)
 * Fluxo Completo: Browser (UI) -> Service -> RPC PostgreSQL -> Orders / Order Items / Order Payments
 * 
 * Valida:
 * 1. Criação de Novo Pedido pela UI do ERP (/sales-order/new)
 * 2. Conferência Imediata no PostgreSQL (orders, order_items, order_payments)
 * 3. Edição do Pedido pela UI (/sales-order/edit/:id) e Checagem no Banco
 * 4. Verificação de Exibição na Agenda / Operação (/schedule)
 * 5. Ciclo de Vida, Telemetria e Atomicidade no Banco
 * 6. Teardown Seguro e Limpeza de Dados de Teste
 */

import { test, expect } from '@playwright/test';
import { Client } from 'pg';
import { registerOrderReturnRelationshipCase } from './orderReturnRelationshipCase';
import { registerOrderUiFlowCases } from './order-normalization-cases/orderUiFlowCases';
import { registerOrderLifecycleAndAtomicityCases } from './order-normalization-cases/orderLifecycleAndAtomicityCases';

const PG_CONNECTION = 'postgresql://postgres:Morantenho%4012345@db.hkoxhourxwlddgsfdgws.supabase.co:5432/postgres';
const AUTH_QUERY = 'auth_email=matheusmorante002@gmail.com&user_id=mock-e2e-master&auth_role=administrator';

test.describe('Auditoria E2E via Browser - Normalização de Pedidos Morante Hub', () => {
    let pgClient: Client;
    const testRunId = `E2E-NORM-${Date.now()}`;
    const createdOrderIds: string[] = [];

    test.beforeAll(async () => {
        pgClient = new Client({ connectionString: PG_CONNECTION });
        await pgClient.connect();
    });

    test.afterAll(async () => {
        if (createdOrderIds.length > 0) {
            console.log(`[Teardown] Limpando ${createdOrderIds.length} pedidos de teste criados...`);
            for (const id of createdOrderIds) {
                await pgClient.query('DELETE FROM public.order_items WHERE order_id = $1', [id]);
                await pgClient.query('DELETE FROM public.order_payments WHERE order_id = $1', [id]);
                await pgClient.query('DELETE FROM public.order_status_history WHERE order_id = $1', [id]);
                await pgClient.query('DELETE FROM public.inventory_moves WHERE order_id = $1', [id]);
                await pgClient.query('DELETE FROM public.orders WHERE id = $1', [id]);
            }
        }
        await pgClient.end();
    });

    const ctx = {
        getPgClient: () => pgClient,
        testRunId,
        createdOrderIds,
    };
    registerOrderUiFlowCases({ ...ctx, authQuery: AUTH_QUERY });
    registerOrderLifecycleAndAtomicityCases(ctx);
    registerOrderReturnRelationshipCase(ctx);
});
