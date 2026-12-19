import { expect, test } from '@playwright/test';
import type { createCategoryEnvironmentRouteMocks } from '../categoryEnvironmentRouteMocks';

export function registerCategoryAttributesAndHealthCases(ctx: {
  getCategoryEnvironmentMocks: () => ReturnType<typeof createCategoryEnvironmentRouteMocks>;
  getConsoleErrors: () => string[];
  getRestRequestCount: () => number;
}): void {
    // ==========================================
    // CENÁRIO 18 — Console e erros de rede
    // ==========================================
    test('Cenário 18 — Fluxo completo sem erros críticos no console ou loops de requisição', async ({ page }) => {
        // Navega entre as duas visões
        await page.getByTestId('tab-view-categoria').click();
        const requestsAfterInitialLoad = ctx.getRestRequestCount();
        await page.getByTestId('tab-view-ambiente').click();

        // Verificação final garantida pelo afterEach
        expect(ctx.getRestRequestCount(), 'Alternar abas não deve disparar novas consultas REST').toBe(requestsAfterInitialLoad);
        expect(ctx.getConsoleErrors().filter(e => !e.includes('favicon')), 'Console sem erros').toEqual([]);
    });

    // ==========================================
    // CENÁRIO 19 — Modal de Ambiente NÃO exibe Atributos Obrigatórios
    // ==========================================
    test('Cenário 19 — Modal de Ambiente não exibe seção de Atributos Obrigatórios', async ({ page }) => {
        await page.getByTestId('btn-new-environment').click();

        const nameInput = page.getByPlaceholder(/ex: cozinha/i);
        await expect(nameInput).toBeVisible();

        // A seção de atributos NUNCA deve aparecer em modais de Ambiente
        const attrSection = page.locator('label:has-text("Atributos Obrigatórios")');
        await expect(attrSection).not.toBeVisible();
    });

    // ==========================================
    // CENÁRIO 20 — Modal de Categoria exibe Atributos Obrigatórios
    // ==========================================
    test('Cenário 20 — Modal de Categoria exibe seção de Atributos Obrigatórios com autocomplete', async ({ page }) => {
        await page.getByTestId('btn-new-category').click();

        const nameInput = page.getByPlaceholder(/ex: sofá/i);
        await expect(nameInput).toBeVisible();

        // A seção de atributos DEVE aparecer em modais de Categoria
        const attrSection = page.locator('label:has-text("Atributos Obrigatórios")');
        await expect(attrSection).toBeVisible();

        // O input de busca de atributos deve estar presente
        const attrInput = page.getByPlaceholder(/Digite para buscar atributos/i);
        await expect(attrInput).toBeVisible();
        await expect(page.getByText('Produtos desta categoria deverão preencher estes atributos.')).toBeVisible();

        await page.setViewportSize({ width: 375, height: 667 });
        await expect(page.getByRole('button', { name: /salvar/i })).toBeVisible();
        const hasHorizontalOverflow = await page.evaluate(() =>
            document.documentElement.scrollWidth > document.documentElement.clientWidth
        );
        expect(hasHorizontalOverflow, 'O modal não deve provocar scroll horizontal no mobile').toBe(false);
    });

    // ==========================================
    // CENÁRIO 21 — Criar Categoria com Atributo Obrigatório e verificar persistência
    // ==========================================
    test('Cenário 21 — Criar Categoria com múltiplos Atributos Obrigatórios: sem duplicar por Ambiente e com persistência', async ({ page }) => {
        await page.getByTestId('btn-new-category').click();

        const nameInput = page.getByPlaceholder(/ex: sofá/i);
        await nameInput.fill('ESTANTE COM COR');

        await page.locator('label').filter({ hasText: 'SALA DE ESTAR' }).locator('input').check();
        await page.locator('label').filter({ hasText: 'QUARTO CASAL' }).locator('input').check();

        // Buscar e selecionar o atributo "Cor"
        const attrInput = page.getByPlaceholder(/Digite para buscar atributos/i);
        await attrInput.click();
        await attrInput.fill('Cor');

        // Aguardar a sugestão aparecer e clicar
        const corOption = page.getByRole('button', { name: 'Cor' }).first();
        await expect(corOption).toBeVisible({ timeout: 5000 });
        await corOption.click();

        // O atributo selecionado deixa de ser oferecido, impedindo duplicidade.
        await attrInput.fill('Cor');
        await expect(page.getByRole('button', { name: 'Cor', exact: true })).not.toBeVisible();

        await attrInput.fill('Material');
        await page.getByRole('button', { name: /Material/i }).click();

        // O chip "Cor" deve aparecer abaixo do autocomplete
        const chip = page.locator('div').filter({ hasText: /^Cor$/ }).first();
        await expect(chip).toBeVisible({ timeout: 3000 });
        await expect(page.locator('div').filter({ hasText: /^Material$/ }).first()).toBeVisible();

        // Salvar
        await page.getByRole('button', { name: /salvar/i }).click();

        // Confirmar que a categoria foi criada (modal fechou)
        await expect(page.getByPlaceholder(/ex: sofá/i)).not.toBeVisible({ timeout: 5000 });

        // Verificar que o category_attribute foi persistido no mock
        const createdCategory = ctx.getCategoryEnvironmentMocks().currentCategories.find(category => category.name.toUpperCase() === 'ESTANTE COM COR');
        expect(createdCategory).toBeDefined();
        expect(ctx.getCategoryEnvironmentMocks().currentCategoryAttributes.filter(ca => ca.category_id === createdCategory?.id)).toHaveLength(2);
        expect(ctx.getCategoryEnvironmentMocks().currentRelationships.filter(rel => rel.child_id === createdCategory?.id)).toHaveLength(2);

        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.getByTestId('tab-view-categoria').click();
        const createdRow = page.locator('tr').filter({ hasText: /ESTANTE COM COR/i });
        await createdRow.locator('button[aria-label^="Editar categoria"]').click();
        await expect(page.locator('div').filter({ hasText: /^Cor$/ }).first()).toBeVisible();
        await expect(page.locator('div').filter({ hasText: /^Material$/ }).first()).toBeVisible();
    });

    // ==========================================
    // CENÁRIO 22 — Editar Categoria e remover Atributo Obrigatório
    // ==========================================
    test('Cenário 22 — Editar Categoria: remove e adiciona obrigatoriedade sem alterar valores dos Produtos', async ({ page }) => {
        // Pre-populate: SOFÁ já tem "Cor" vinculado
        const sofaId = ctx.getCategoryEnvironmentMocks().currentCategories.find((c: any) => c.name.includes('SOFÁ'))?.id;
        if (sofaId) {
            ctx.getCategoryEnvironmentMocks().currentCategoryAttributes.push({ category_id: sofaId, attribute_id: 'attr-cor', is_required: true });
        }

        // Ir para aba categorias e editar o SOFÁ
        await page.getByTestId('tab-view-categoria').click();
        const sofaRow = page.locator('tr[data-testid^="category-row-cat-sofa"]');
        const editBtn = sofaRow.locator('button[aria-label^="Editar categoria"]');
        await editBtn.click();

        // Modal abre: o atributo "Cor" deve aparecer como chip pré-carregado
        const chip = page.locator('div').filter({ hasText: /^Cor$/ }).first();
        await expect(chip).toBeVisible({ timeout: 5000 });

        // Remover o atributo via botão [x]
        const removeBtn = page.locator(`button[aria-label="Remover atributo Cor"]`);
        await expect(removeBtn).toBeVisible();
        await removeBtn.click();

        // Chip some
        await expect(chip).not.toBeVisible({ timeout: 3000 });

        const attrInput = page.getByPlaceholder(/Digite para buscar atributos/i);
        await attrInput.fill('Material');
        await page.getByRole('button', { name: /Material/i }).click();

        // Salvar
        await page.getByRole('button', { name: /salvar/i }).click();

        // Aguardar a persistência terminar e o modal fechar antes de inspecionar o estado do mock.
        await expect(page.getByPlaceholder(/ex: sofá/i)).not.toBeVisible({ timeout: 5000 });

        // Confirmar que o vínculo foi removido no mock
        if (sofaId) {
            expect(ctx.getCategoryEnvironmentMocks().currentCategoryAttributes.filter(ca => ca.category_id === sofaId && ca.attribute_id === 'attr-cor')).toHaveLength(0);
            expect(ctx.getCategoryEnvironmentMocks().currentCategoryAttributes.filter(ca => ca.category_id === sofaId && ca.attribute_id === 'attr-material')).toHaveLength(1);
        }
        expect(ctx.getCategoryEnvironmentMocks().productVariationMutationCount, 'Alterar obrigatoriedade não pode editar valores das variações').toBe(0);
    });
}
