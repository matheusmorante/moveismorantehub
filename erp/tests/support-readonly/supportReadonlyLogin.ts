import { expect, type Page } from '@playwright/test';

export async function ensureOperatorSessionReadonly(
  page: Page,
  email: string,
  password: string
): Promise<void> {
    await page.goto('http://localhost:5173/login', { waitUntil: 'domcontentloaded' });
    try {
      const sameOperator = await page.evaluate(async (expected) => {
        const modulePath = '/src/pages/utils/supabaseConfig.ts';
        const { supabase } = await import(modulePath);
        const auth = await supabase.auth.getUser();
        const same = !auth.error && auth.data.user?.email?.trim().toLowerCase() === expected.toLowerCase();
        if (!same) await supabase.auth.signOut({ scope: 'local' });
        return same;
      }, email);
      if (!sameOperator) {
        await page.goto('http://localhost:5173/login', { waitUntil: 'domcontentloaded' });
        await page.getByRole('textbox', { name: 'exemplo@email.com' }).fill(email);
        await page.getByRole('textbox', { name: '••••••••' }).fill(password);
        await page.getByRole('button', { name: /Entrar no Sistema/ }).click();
        await page.waitForURL((url) => url.pathname !== '/login', { timeout: 30_000 });
      }
    } catch (error) {
      const feedback = await page.locator('[role="alert"], [data-sonner-toast], .Toastify__toast-body')
        .allTextContents().catch(() => []);
      const safeFeedback = feedback.map((message) => message.replace(email, '[operador]').trim().slice(0, 140));
      console.info('[support-readonly] Login diagnostic:', JSON.stringify({
        errorType: error instanceof Error ? error.name : 'unknown',
        path: new URL(page.url()).pathname,
        feedback: safeFeedback,
      }));
      await page.locator('input[type="email"], input[type="password"]').evaluateAll((inputs) => {
        for (const input of inputs) if (input instanceof HTMLInputElement) input.value = '';
      }).catch(() => undefined);
      throw new Error('O fluxo de login não concluiu. Investigar a sessão sem expor credenciais.');
    }

    const operatorGateStatus = await page.evaluate(async () => {
      const modulePath = '/src/pages/utils/supabaseConfig.ts';
      const { supabase } = await import(modulePath);
      const session = await supabase.auth.getSession();
      if (!session.data.session) return 0;
      return (await fetch('/api/testing/test-artifact-operator', {
        method: 'POST', headers: { Authorization: 'Bearer ' + session.data.session.access_token },
      })).status;
    });
    expect(operatorGateStatus, 'A identidade deve passar pelo gate real do operador.').toBe(204);
    console.info('[support-readonly] Identidade e gate do operador confirmados.');
}
