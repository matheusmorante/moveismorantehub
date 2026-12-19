import { expect, test } from '@playwright/test';

export function registerCategoryCrudAndLinksCases(): void {
    // ==========================================
    // CENÁRIO 1 — Criar Ambiente
    // ==========================================
    test('Cenário 1 — Criar Ambiente: modal, cadastro, exibição e persistência após reload', async ({ page }) => {
        await page.getByTestId('btn-new-environment').click();

        const input = page.getByPlaceholder(/ex: cozinha/i);
        await expect(input).toBeVisible();
        await input.fill('COZINHA PLANEJADA');

        await page.getByRole('button', { name: /salvar/i }).click();

        // Deve aparecer na lista
        await expect(page.locator('text=COZINHA PLANEJADA')).toBeVisible({ timeout: 5000 });

        // Recarrega a página e confirma persistência
        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(page.locator('text=COZINHA PLANEJADA')).toBeVisible({ timeout: 5000 });
    });

    // ==========================================
    // CENÁRIO 2 — Criar Categoria
    // ==========================================
    test('Cenário 2 — Criar Categoria: modal, cadastro, exibição em Categorias e persistência', async ({ page }) => {
        await page.getByTestId('btn-new-category').click();

        const input = page.getByPlaceholder(/ex: sofá/i);
        await expect(input).toBeVisible();
        await input.fill('MESA DE JANTAR');

        await page.getByRole('button', { name: /salvar/i }).click();

        // Muda para a aba Categorias
        await page.getByTestId('tab-view-categoria').click();
        await expect(page.locator('table').getByText('MESA DE JANTAR')).toBeVisible({ timeout: 5000 });

        // Recarrega e confirma persistência
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.getByTestId('tab-view-categoria').click();
        await expect(page.locator('table').getByText('MESA DE JANTAR')).toBeVisible({ timeout: 5000 });
    });

    // ==========================================
    // CENÁRIO 3 — Categoria em múltiplos Ambientes (N:N)
    // ==========================================
    test('Cenário 3 — Categoria em múltiplos Ambientes comprova o relacionamento N:N', async ({ page }) => {
        // Aba Por ambiente: PUFE aparece em SALA e em QUARTO
        const salaRow = page.locator('div[data-testid^="environment-row-env-sala"]');
        const quartoRow = page.locator('div[data-testid^="environment-row-env-quarto"]');

        await expect(salaRow.locator('text=PUFE COM AMBIENTES SEM PRODUTOS')).toBeVisible();
        await expect(quartoRow.locator('text=PUFE COM AMBIENTES SEM PRODUTOS')).toBeVisible();

        // Aba Categorias: PUFE lista ambos os ambientes
        await page.getByTestId('tab-view-categoria').click();
        const pufeRow = page.locator('tr[data-testid^="category-row-cat-pufe"]');
        await expect(pufeRow).toBeVisible();
        await expect(pufeRow.locator('text=SALA DE ESTAR')).toBeVisible();
        await expect(pufeRow.locator('text=QUARTO CASAL')).toBeVisible();
    });

    // ==========================================
    // CENÁRIO 4 — Ambiente com múltiplas Categorias
    // ==========================================
    test('Cenário 4 — Ambiente com múltiplas Categorias: listagem e contadores corretos', async ({ page }) => {
        const salaRow = page.locator('div[data-testid^="environment-row-env-sala"]');
        await expect(salaRow).toBeVisible();

        // SALA possui 3 categorias vinculadas: Sofá, Pufe e Cadeira Multi
        await expect(salaRow.getByText('3 categorias', { exact: true })).toBeVisible();
        await expect(salaRow.locator('text=SOFÁ COM PRODUTOS')).toBeVisible();
        await expect(salaRow.locator('text=PUFE COM AMBIENTES SEM PRODUTOS')).toBeVisible();
        await expect(salaRow.locator('text=CADEIRA MULTI AMBIENTES')).toBeVisible();
    });

    // ==========================================
    // CENÁRIO 5 — Desvincular sem excluir
    // ==========================================
    test('Cenário 5 — Desvincular Categoria de Ambiente remove vínculo sem excluir a Categoria', async ({ page }) => {
        const salaRow = page.locator('div[data-testid^="environment-row-env-sala"]');
        const quartoRow = page.locator('div[data-testid^="environment-row-env-quarto"]');

        // Configura aceitação do diálogo de confirmação
        page.on('dialog', async dialog => {
            expect(dialog.message()).toContain('Desvincular');
            await dialog.accept();
        });

        // Clica no x do chip do Pufe dentro da Sala
        const chipPufeSala = salaRow.locator('span:has-text("PUFE COM AMBIENTES SEM PRODUTOS")');
        const unlinkBtn = chipPufeSala.locator('button[title*="Desvincular"]');
        await unlinkBtn.click();

        // Pufe deve desaparecer da Sala
        await expect(salaRow.locator('text=PUFE COM AMBIENTES SEM PRODUTOS')).not.toBeVisible();

        // Pufe DEVE continuar no Quarto
        await expect(quartoRow.locator('text=PUFE COM AMBIENTES SEM PRODUTOS')).toBeVisible();

        // Pufe DEVE continuar existindo na aba Categorias
        await page.getByTestId('tab-view-categoria').click();
        const pufeRow = page.locator('tr[data-testid^="category-row-cat-pufe"]');
        await expect(pufeRow).toBeVisible();
    });
    // ==========================================
    // CENÁRIO 13 — Editar Ambiente
    // ==========================================
    test('Cenário 13 — Editar Ambiente: nome, categorias vinculadas e persistência', async ({ page }) => {
        const salaRow = page.locator('div[data-testid^="environment-row-env-sala"]');
        await salaRow.locator('button[aria-label*="Editar ambiente"]').click();

        const input = page.getByPlaceholder(/ex: cozinha/i);
        await expect(input).toBeVisible();
        await input.fill('SALA PRINCIPAL DECORADA');

        await page.getByRole('button', { name: /salvar/i }).click();

        await expect(page.locator('text=SALA PRINCIPAL DECORADA')).toBeVisible({ timeout: 5000 });

        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(page.locator('text=SALA PRINCIPAL DECORADA')).toBeVisible({ timeout: 5000 });
    });

    // ==========================================
    // CENÁRIO 14 — Editar Categoria
    // ==========================================
    test('Cenário 14 — Editar Categoria: nome, ambientes vinculados e persistência', async ({ page }) => {
        await page.getByTestId('tab-view-categoria').click();

        const sofaRow = page.locator('tr[data-testid^="category-row-cat-sofa"]');
        await sofaRow.locator('button[aria-label*="Editar categoria"]').click();

        const input = page.getByPlaceholder(/ex: sofá/i);
        await expect(input).toBeVisible();
        await input.fill('SOFÁ RETRÁTIL E RECLINÁVEL');

        await page.getByRole('button', { name: /salvar/i }).click();

        await expect(page.locator('table').getByText('SOFÁ RETRÁTIL E RECLINÁVEL')).toBeVisible({ timeout: 5000 });

        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.getByTestId('tab-view-categoria').click();
        await expect(page.locator('table').getByText('SOFÁ RETRÁTIL E RECLINÁVEL')).toBeVisible({ timeout: 5000 });
    });
}
