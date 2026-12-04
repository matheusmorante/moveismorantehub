import { expect, test } from '@playwright/test';

test('abre os modelos do carrossel sem gravar dados', async ({ page, context }) => {
  const email = process.env.NFE_HML_TEST_OPERATOR_EMAIL?.trim();
  const password = process.env.NFE_HML_TEST_OPERATOR_PASSWORD;
  if (email?.toLowerCase() !== 'matheusmorante002@gmail.com' || !password) {
    throw new Error('Credenciais do operador esperado não disponíveis no ambiente Vercel.');
  }

  const guardWrites = async (route: import('@playwright/test').Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const readOnly = ['GET', 'HEAD', 'OPTIONS'].includes(request.method());
    const passwordCheck = request.method() === 'POST' && url.pathname === '/rest/v1/rpc/current_user_has_password';
    if (readOnly || passwordCheck) return route.continue();
    return route.abort('blockedbyclient');
  };
  for (const pattern of ['**/rest/v1/**', '**/functions/v1/**', '**/storage/v1/**', '**/api/**']) {
    await context.route(pattern, guardWrites);
  }

  page.setDefaultTimeout(20_000);
  let loginStep = 'abertura da página';
  try {
    await page.goto('/login', { waitUntil: 'commit' });
    loginStep = 'campo de e-mail';
    await page.getByPlaceholder('exemplo@email.com').fill(email, { timeout: 75_000 });
    loginStep = 'campo de senha';
    await page.locator('input[type="password"]').fill(password);
    loginStep = 'envio do formulário';
    await page.getByRole('button', { name: 'Entrar no Sistema' }).click();
    loginStep = 'retorno da autenticação';
    await page.waitForURL((url) => url.pathname !== '/login', { timeout: 45_000 });
  } catch (error) {
    if (loginStep === 'abertura da página' && error instanceof Error) {
      console.error(`Abertura da página: ${error.name}: ${error.message.split('\n')[0]}`);
    }
    throw new Error(`O login do operador não foi concluído na etapa: ${loginStep}.`);
  }

  await expect(page.locator('nav, header').first()).toBeVisible({ timeout: 60_000 });
  await page.goto('/marketing/site-elements', { waitUntil: 'commit' });
  try {
    await expect(page.getByRole('heading', { name: 'Elementos do site' })).toBeVisible({ timeout: 60_000 });
  } catch {
    const currentPath = new URL(page.url()).pathname;
    const loginVisible = await page.getByPlaceholder('exemplo@email.com').count();
    const errorBoundaryVisible = await page.getByText('Ops! Algo deu errado').count();
    throw new Error(`Tela indisponível. Rota: ${currentPath}; login: ${loginVisible}; erro de interface: ${errorBoundaryVisible}.`);
  }
  const listResponse = page.waitForResponse((response) =>
    new URL(response.url()).pathname === '/rest/v1/site_element_models' &&
    response.request().method() === 'GET'
  );
  await page.getByRole('button', { name: 'Carrossel de imagens' }).click();
  const response = await listResponse;
  expect(response.ok(), 'A consulta dos modelos deve ser aceita pelo banco.').toBe(true);
  await expect(page.getByRole('heading', { name: 'Carrossel de imagens' })).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: 'Recarregue a página para tentar novamente' })).toHaveCount(0);
  await expect(page.locator('section[aria-labelledby="site-section-carousel"] article').first()).toBeVisible();
});
