import { expect, test } from '@playwright/test';

export function registerCategoryDeletionAndFilterCases(): void {
    // ==========================================
    // CENÁRIO 6 — Exclusão de Ambiente bloqueada
    // ==========================================
    test('Cenário 6 — Exclusão de Ambiente bloqueada quando possui categorias vinculadas', async ({ page }) => {
        const salaRow = page.locator('div[data-testid^="environment-row-env-sala"]');
        await expect(salaRow).toBeVisible();

        const deleteRegion = salaRow.locator('div[role="region"][aria-disabled="true"]');
        await expect(deleteRegion).toBeVisible();

        const deleteBtn = deleteRegion.locator('button');
        await expect(deleteBtn).toBeDisabled();

        await deleteRegion.hover();
        const tooltip = deleteRegion.locator('div[role="tooltip"]');
        await expect(tooltip).toBeVisible();
        await expect(tooltip).toContainText('Não é possível excluir este ambiente porque ele possui 3 categorias vinculadas');
    });

    // ==========================================
    // CENÁRIO 7 — Exclusão de Ambiente permitida
    // ==========================================
    test('Cenário 7 — Exclusão de Ambiente permitida quando vazio (0 categorias)', async ({ page }) => {
        const varandaRow = page.locator('div[data-testid^="environment-row-env-varanda"]');
        await expect(varandaRow).toBeVisible();

        page.on('dialog', async dialog => {
            expect(dialog.message()).toContain('EXCLUIR');
            await dialog.accept();
        });

        const deleteBtn = varandaRow.locator('button[aria-label*="Excluir ambiente"]');
        await expect(deleteBtn).toBeEnabled();
        await deleteBtn.click();

        await expect(varandaRow).not.toBeVisible();

        // Recarrega e confirma persistência da exclusão
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(page.locator('text=VARANDA VAZIA')).not.toBeVisible();
    });

    // ==========================================
    // CENÁRIO 8 — Exclusão de Categoria bloqueada
    // ==========================================
    test('Cenário 8 — Exclusão de Categoria bloqueada quando possui produtos vinculados', async ({ page }) => {
        await page.getByTestId('tab-view-categoria').click();

        const sofaRow = page.locator('tr[data-testid^="category-row-cat-sofa"]');
        await expect(sofaRow).toBeVisible();

        const deleteRegion = sofaRow.locator('div[role="region"][aria-disabled="true"]');
        await expect(deleteRegion).toBeVisible();

        const deleteBtn = deleteRegion.locator('button');
        await expect(deleteBtn).toBeDisabled();

        await deleteRegion.hover();
        const tooltip = deleteRegion.locator('div[role="tooltip"]');
        await expect(tooltip).toBeVisible();
        await expect(tooltip).toContainText('Não é possível excluir esta categoria porque ela está sendo utilizada por 2 produtos');
    });

    // ==========================================
    // CENÁRIO 9 — Categoria com 0 Produtos e Ambientes vinculados
    // ==========================================
    test('Cenário 9 — Categoria com 0 Produtos e Ambientes vinculados PODE ser excluída sem afetar Ambientes', async ({ page }) => {
        await page.getByTestId('tab-view-categoria').click();

        const pufeRow = page.locator('tr[data-testid^="category-row-cat-pufe"]');
        await expect(pufeRow).toBeVisible();

        page.on('dialog', async dialog => {
            expect(dialog.message()).toContain('EXCLUIR');
            await dialog.accept();
        });

        const deleteBtn = pufeRow.locator('button[aria-label*="Excluir categoria"]');
        await expect(deleteBtn).toBeEnabled();
        await deleteBtn.click();

        // Pufe foi removido
        await expect(pufeRow).not.toBeVisible();

        // Ambientes (Sala e Quarto) continuam existindo normalmente
        await page.getByTestId('tab-view-ambiente').click();
        await expect(page.locator('text=SALA DE ESTAR')).toBeVisible();
        await expect(page.locator('text=QUARTO CASAL')).toBeVisible();
    });

    // ==========================================
    // CENÁRIO 10 — Categoria completamente sem uso
    // ==========================================
    test('Cenário 10 — Categoria completamente sem uso (0 produtos, 0 ambientes) excluída normalmente', async ({ page }) => {
        await page.getByTestId('tab-view-categoria').click();

        const isoladaRow = page.locator('tr[data-testid^="category-row-cat-isolada"]');
        await expect(isoladaRow).toBeVisible();

        page.on('dialog', async dialog => {
            expect(dialog.message()).toContain('EXCLUIR');
            await dialog.accept();
        });

        const deleteBtn = isoladaRow.locator('button[aria-label*="Excluir categoria"]');
        await expect(deleteBtn).toBeEnabled();
        await deleteBtn.click();

        await expect(isoladaRow).not.toBeVisible();
    });

    // ==========================================
    // CENÁRIO 11 — Busca contextual
    // ==========================================
    test('Cenário 11 — Busca contextual independente por aba', async ({ page }) => {
        const searchInput = page.getByPlaceholder(/buscar ambiente\.\.\./i);
        await searchInput.fill('QUARTO');

        await expect(page.locator('text=QUARTO CASAL')).toBeVisible();
        await expect(page.locator('text=SALA DE ESTAR')).not.toBeVisible();

        await searchInput.fill('');
        await expect(page.locator('text=SALA DE ESTAR')).toBeVisible();

        // Muda para Categorias
        await page.getByTestId('tab-view-categoria').click();
        const catSearchInput = page.getByPlaceholder(/buscar categoria\.\.\./i);
        await catSearchInput.fill('PUFE');

        await expect(page.locator('table').getByText('PUFE COM AMBIENTES SEM PRODUTOS')).toBeVisible();
        await expect(page.locator('table').getByText('SOFÁ COM PRODUTOS')).not.toBeVisible();
    });

    // ==========================================
    // CENÁRIO 12 — Filtros de Categoria
    // ==========================================
    test('Cenário 12 — Filtros de Categoria (Todas, Com ambiente, Sem ambiente)', async ({ page }) => {
        await page.getByTestId('tab-view-categoria').click();

        // Filtro: Sem ambiente (apenas CATEGORIA TOTALMENTE LIVRE)
        await page.getByRole('button', { name: /sem ambiente/i }).click();
        await expect(page.locator('table').getByText('CATEGORIA TOTALMENTE LIVRE')).toBeVisible();
        await expect(page.locator('table').getByText('SOFÁ COM PRODUTOS')).not.toBeVisible();

        // Filtro: Com ambiente
        await page.getByRole('button', { name: /com ambiente/i }).click();
        await expect(page.locator('table').getByText('SOFÁ COM PRODUTOS')).toBeVisible();
        await expect(page.locator('table').getByText('CATEGORIA TOTALMENTE LIVRE')).not.toBeVisible();

        // Filtro: Todas
        await page.getByRole('button', { name: /todas \(/i }).click();
        await expect(page.locator('table').getByText('SOFÁ COM PRODUTOS')).toBeVisible();
        await expect(page.locator('table').getByText('CATEGORIA TOTALMENTE LIVRE')).toBeVisible();
    });
}
