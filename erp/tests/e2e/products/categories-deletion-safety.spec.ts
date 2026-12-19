import { test, expect } from '@playwright/test';
import { createCategoryEnvironmentRouteMocks } from './categoryEnvironmentRouteMocks';
import { registerCategoryLayoutCases } from './categoryLayoutCases';
import { registerCategoryCrudAndLinksCases } from './category-deletion-safety-cases/categoryCrudAndLinksCases';
import { registerCategoryDeletionAndFilterCases } from './category-deletion-safety-cases/categoryDeletionAndFilterCases';
import { registerCategoryAttributesAndHealthCases } from './category-deletion-safety-cases/categoryAttributesAndHealthCases';

/**
 * Suíte E2E Playwright Permanente — Módulo Ambientes e Categorias
 *
 * Cobertura completa e determinística dos 18 cenários padronizados:
 * 1. Criar Ambiente (modal, salvar, listar e persistir após reload)
 * 2. Criar Categoria (modal, salvar, listar em Categorias e persistir após reload)
 * 3. Categoria em múltiplos Ambientes (relação N:N visualizada em ambas as abas)
 * 4. Ambiente com múltiplas Categorias (contagem e listagem completa)
 * 5. Desvincular Categoria de Ambiente sem excluir (N:N isolado)
 * 6. Exclusão de Ambiente bloqueada quando possui categorias vinculadas
 * 7. Exclusão de Ambiente permitida quando vazio (0 categorias)
 * 8. Exclusão de Categoria bloqueada quando possui produtos vinculados
 * 9. Categoria com 0 produtos e múltiplos ambientes vinculados PODE ser excluída
 * 10. Categoria completamente sem uso (0 produtos, 0 ambientes) excluída normalmente
 * 11. Busca contextual independente por aba (Ambientes vs Categorias)
 * 12. Filtros de Categoria (Todas, Com ambiente, Sem ambiente)
 * 13. Editar Ambiente (nome, categorias vinculadas e persistência)
 * 14. Editar Categoria (nome, ambientes vinculados e persistência)
 * 15. Accordion dos Ambientes (recolher/expandir sem quebrar vínculos)
 * 16. Indicador "+N" de Ambientes resumidos com tooltip
 * 17. Responsividade em Desktop, Tablet e Mobile (cards sem scroll horizontal)
 * 18. Ausência de novos erros críticos no console e sem loops de requisição
 */

const AUTH_QUERY = 'auth_email=matheusmorante002@gmail.com&user_id=mock-e2e-master&auth_role=administrator';

test.describe('Suíte Permanente E2E: Ambientes e Categorias', () => {
    let consoleErrors: string[] = [];
    let pageErrors: string[] = [];

    let categoryEnvironmentMocks: ReturnType<typeof createCategoryEnvironmentRouteMocks>;
    let restRequestCount = 0;

    test.beforeEach(async ({ page }) => {
        consoleErrors = [];
        pageErrors = [];
        const testRunId = `TEST_AUT_${Date.now()}_${Math.floor(Math.random() * 10000)}`;

        restRequestCount = 0;
        categoryEnvironmentMocks = createCategoryEnvironmentRouteMocks(testRunId);
        page.on('console', msg => {
            if (msg.type() === 'error') {
                consoleErrors.push(msg.text());
            }
        });

        page.on('pageerror', err => {
            pageErrors.push(err.message);
        });

        page.on('request', request => {
            if (request.url().includes('/rest/v1/')) restRequestCount++;
        });

        // Mock State Store do Supabase
        await categoryEnvironmentMocks.install(page);

        await page.goto(`/registrations/product-categories?${AUTH_QUERY}`, { waitUntil: 'domcontentloaded' });
    });

    test.afterEach(async () => {
        const criticalErrors = consoleErrors.filter(
            msg =>
                !msg.includes('favicon') &&
                !msg.includes('React DevTools') &&
                !msg.includes('net::ERR_FAILED') &&
                !msg.includes('Failed to load resource')
        );
        expect(criticalErrors, 'Erros críticos de console detectados').toEqual([]);
        expect(pageErrors, 'Exceções de tela branca detectadas').toEqual([]);
    });

    registerCategoryCrudAndLinksCases();
    registerCategoryDeletionAndFilterCases();
    registerCategoryLayoutCases();
    registerCategoryAttributesAndHealthCases({
        getCategoryEnvironmentMocks: () => categoryEnvironmentMocks,
        getConsoleErrors: () => consoleErrors,
        getRestRequestCount: () => restRequestCount,
    });
});
