import { expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { resolve } from 'node:path';

export type SupportReadonlyMetaCheckOptions = {
  verifyDevelopmentMetaCredentials: boolean;
  verifyProductionMetaConnection: boolean;
  verifyProductionMetaCredentialsOnly: boolean;
  verifyProductionSignedWebhook: boolean;
  verifyProductionWabaSubscription: boolean;
};

export async function verifySupportMetaIntegrationsReadonly(
  page: Page,
  options: SupportReadonlyMetaCheckOptions
): Promise<void> {
  const {
    verifyDevelopmentMetaCredentials,
    verifyProductionMetaConnection,
    verifyProductionMetaCredentialsOnly,
    verifyProductionSignedWebhook,
    verifyProductionWabaSubscription,
  } = options;

    if (verifyDevelopmentMetaCredentials) {
      const verification = await page.evaluate(async () => {
        const modulePath = '/src/pages/utils/supabaseConfig.ts';
        const { supabase } = await import(modulePath);
        const session = await supabase.auth.getSession();
        if (!session.data.session) return { status: 0, valid: false };

        const response = await fetch('/api/meta-graph', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${session.data.session.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ operation: 'verify_app_credentials' }),
        });
        const body = await response.json().catch(() => ({}));
        return { status: response.status, valid: body.valid === true };
      });
      expect(verification.status, 'A rota local deve verificar as credenciais Meta pelo servidor Development.').toBe(200);
      expect(verification.valid, 'Development deve usar credenciais aceitas pela Graph API.').toBe(true);
      console.info('[support-readonly] Credenciais Meta de Development confirmadas pela rota protegida; nenhum segredo exposto.');
    }

    if (verifyProductionMetaConnection || verifyProductionMetaCredentialsOnly || verifyProductionSignedWebhook
      || verifyProductionWabaSubscription) {
      const deploymentId = process.env.SUPPORT_READONLY_META_PRODUCTION_DEPLOYMENT?.trim() || '';
      if (!/^dpl_[A-Za-z0-9]+$/.test(deploymentId)) {
        throw new Error('Informe um ID de deployment de produção válido para a consulta Meta somente leitura.');
      }
      const accessToken = await page.evaluate(async () => {
        const modulePath = '/src/pages/utils/supabaseConfig.ts';
        const { supabase } = await import(modulePath);
        const session = await supabase.auth.getSession();
        return session.data.session?.access_token || null;
      });
      if (!accessToken) throw new Error('A sessão autenticada não está disponível para a consulta Meta.');

      const projectRoot = resolve(process.cwd(), '..');
      const requestProductionMetaOperation = (
        operation: 'verify_app_credentials' | 'connection_test' | 'verify_waba_subscription'
      ) => {
        const curlConfig = [
          'request = "POST"',
          `header = "Authorization: Bearer ${accessToken}"`,
          'header = "Content-Type: application/json"',
          `data = "{\\"operation\\":\\"${operation}\\"}"`,
          'write-out = "\\n__HTTP_STATUS__:%{http_code}"',
        ].join('\n');
        let output = '';
        try {
          output = execFileSync('cmd.exe', [
            '/d', '/s', '/c',
            `vercel.cmd curl /api/meta-graph --deployment ${deploymentId} -- --config -`,
          ], {
            cwd: projectRoot,
            input: curlConfig,
            encoding: 'utf8',
            timeout: 45_000,
            windowsHide: true,
            maxBuffer: 256 * 1024,
          });
        } catch {
          throw new Error('A consulta somente leitura à rota Meta de produção falhou no Vercel CLI.');
        }

        const statusMatch = output.match(/__HTTP_STATUS__:(\d{3})\s*$/);
        if (!statusMatch) throw new Error('A resposta da consulta Meta não incluiu o status HTTP.');
        const status = Number(statusMatch[1]);
        const responseText = output.slice(0, statusMatch.index).split(/\r?\n/).filter(line => line.trim()).at(-1) || '{}';
        try {
          return { status, body: JSON.parse(responseText) as Record<string, unknown> };
        } catch {
          throw new Error(`A consulta Meta respondeu HTTP ${status} com formato inesperado.`);
        }
      };

      const appCredentials = requestProductionMetaOperation('verify_app_credentials');
      if (appCredentials.status !== 200 || appCredentials.body.valid !== true) {
        const reason = typeof appCredentials.body.reason === 'string' ? appCredentials.body.reason : 'unknown';
        const graphStatus = typeof appCredentials.body.graphStatus === 'number'
          ? appCredentials.body.graphStatus : 'n/a';
        const graphCode = typeof appCredentials.body.graphCode === 'string'
          || typeof appCredentials.body.graphCode === 'number' ? appCredentials.body.graphCode : 'n/a';
        const graphSubcode = typeof appCredentials.body.graphSubcode === 'number'
          ? appCredentials.body.graphSubcode : 'n/a';
        const graphErrorKind = typeof appCredentials.body.graphErrorKind === 'string'
          ? appCredentials.body.graphErrorKind : 'unknown';
        throw new Error(`Verificação Meta falhou: HTTP ${appCredentials.status}, motivo=${reason}, Graph HTTP=${graphStatus}, código=${graphCode}, subcódigo=${graphSubcode}, classe=${graphErrorKind}.`);
      }
      console.info('[support-readonly] App ID, App Secret e token Meta de produção confirmados sem expor credenciais.');

      if (verifyProductionWabaSubscription) {
        const subscription = requestProductionMetaOperation('verify_waba_subscription');
        expect(subscription.status, 'Production deve concluir a consulta Graph da inscrição do WABA.').toBe(200);
        expect(subscription.body.valid, 'A resposta da consulta Graph deve ser válida.').toBe(true);
        expect(subscription.body.subscribed, 'O app configurado precisa estar inscrito no WABA.').toBe(true);
        console.info('[support-readonly] App ID atual confirmado como inscrito no WABA configurado; nenhum identificador ou payload de outros apps foi registrado.');
      }

      if (verifyProductionMetaConnection) {
        const connection = requestProductionMetaOperation('connection_test');
        const { status, body: responseBody } = connection;
        if (status !== 200 || responseBody.error || typeof responseBody.id !== 'string') {
          const error = responseBody.error && typeof responseBody.error === 'object'
            ? responseBody.error as Record<string, unknown> : {};
          const code = typeof error.code === 'number' || typeof error.code === 'string' ? error.code : 'n/a';
          const type = typeof error.type === 'string' ? error.type : 'n/a';
          throw new Error(`Meta connection_test falhou: HTTP ${status}, code=${code}, type=${type}.`);
        }
        console.info('[support-readonly] Conexão Graph de produção confirmada; metadados da linha telefônica omitidos.');
      }

      if (verifyProductionSignedWebhook) {
        const appSecret = process.env.WHATSAPP_APP_SECRET?.trim();
        if (!appSecret) throw new Error('App Secret de Vercel Development ausente para a prova HMAC.');
        const rawBody = JSON.stringify({ object: 'whatsapp_business_account', entry: [] });
        const requestProductionWebhook = (signature?: string) => {
          const curlConfig = [
            'request = "POST"',
            'header = "Content-Type: application/json"',
            ...(signature ? [`header = "X-Hub-Signature-256: ${signature}"`] : []),
            `data = ${JSON.stringify(rawBody)}`,
            'write-out = "\\n__HTTP_STATUS__:%{http_code}"',
          ].join('\n');
          let output = '';
          try {
            output = execFileSync('cmd.exe', [
              '/d', '/s', '/c',
              `vercel.cmd curl /api/whatsapp-webhook --deployment ${deploymentId} -- --config -`,
            ], {
              cwd: projectRoot,
              input: curlConfig,
              encoding: 'utf8',
              timeout: 45_000,
              windowsHide: true,
              maxBuffer: 256 * 1024,
            });
          } catch {
            throw new Error('A prova de assinatura do webhook em Production falhou no Vercel CLI.');
          }
          const statusMatch = output.match(/__HTTP_STATUS__:(\d{3})\s*$/);
          if (!statusMatch) throw new Error('A prova do webhook não incluiu o status HTTP.');
          const status = Number(statusMatch[1]);
          const responseText = output.slice(0, statusMatch.index).split(/\r?\n/).filter(line => line.trim()).at(-1) || '{}';
          try {
            return { status, body: JSON.parse(responseText) as Record<string, unknown> };
          } catch {
            throw new Error(`A prova do webhook respondeu HTTP ${status} com formato inesperado.`);
          }
        };

        expect(requestProductionWebhook().status, 'Production deve recusar a ausência da assinatura.').toBe(401);
        expect(requestProductionWebhook(`sha256=${'0'.repeat(64)}`).status,
          'Production deve recusar uma assinatura HMAC inválida.').toBe(401);
        const signature = `sha256=${createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
        const accepted = requestProductionWebhook(signature);
        expect(accepted.status, 'O webhook de Production deve aceitar HMAC válida no payload sem eventos.').toBe(200);
        expect(accepted.body.status).toBe('EVENT_RECEIVED');
        console.info('[support-readonly] Webhook Production recusou assinatura ausente/inválida e aceitou HMAC válida no payload vazio; nenhum evento ou dado comercial foi processado.');
      }
    }
}
