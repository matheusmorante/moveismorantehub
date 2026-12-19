import { chromium, expect, test } from '@playwright/test';
import { readSupportReadonlyOptions } from './supportReadonlyOptions';
import { SUPPORT_READONLY_RPC_ALLOWLIST } from './supportReadonlyRpcAllowlist';
import { createWaveformWav } from './supportReadonlyWaveformAudio';
import { verifySupportInboxResponsiveLayout } from './supportReadonlyResponsiveLayout';
import { ensureOperatorSessionReadonly } from './supportReadonlyLogin';
import { verifySupportMetaIntegrationsReadonly } from './supportReadonlyMetaChecks';
import { verifySupportConversationChecksReadonly } from './supportReadonlyConversationChecks';
import { verifySupportMultiChatAndAudioReadonly } from './supportReadonlyAudioAndLayoutChecks';

test('login autônomo e consulta da Inbox sem gravações de negócio', async () => {
  if (process.env.MORANTE_ENV_SOURCE !== 'vercel-development' || process.env.VERCEL_ENV !== 'development') {
    throw new Error('Execute pela raiz: npm run test:support:readonly, com ambiente Vercel Development.');
  }
  const email = process.env.NFE_HML_TEST_OPERATOR_EMAIL?.trim();
  const password = process.env.NFE_HML_TEST_OPERATOR_PASSWORD;
  if (!email || !password) throw new Error('Credenciais do operador ausentes no ambiente Vercel Development.');
  const development = await fetch('http://localhost:5173', { signal: AbortSignal.timeout(10_000) });
  if (!development.ok || !(await development.text()).includes('/@vite/client')) {
    throw new Error('Inicie o ERP Vite na porta 5173 com strictPort antes do navegador de teste.');
  }

  if (process.env.SUPPORT_READONLY_SECURE_API_IMPORT === '1') {
    const response = await fetch('http://localhost:3000/api/meta-graph', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(10_000),
    });
    expect([401, 503], 'A rota ESM deve carregar e rejeitar a chamada sem sessão ou token de integração.').toContain(response.status);
  }

  const {
    verifySlowRefresh,
    verifyReadReceipt,
    verifyPhoneCopy,
    verifyOrdersPanel,
    verifySnippets,
    verifyHistoryPanels,
    verifyMessageSearch,
    verifyMessagePaging,
    verifyMobileLayout,
    verifyMultiChatLayout,
    verifyAudioPlayer,
    verifyRealAudioMedia,
    realAudioConversationId,
    realAudioMediaId,
    verifyMissedReadRecovery,
    verifyProductionMetaConnection,
    verifyProductionMetaCredentialsOnly,
    verifyDevelopmentMetaCredentials,
    verifyProductionSignedWebhook,
    verifyProductionWabaSubscription,
    retainedManifest,
  } = readSupportReadonlyOptions(process.env, (timeout) => test.setTimeout(timeout));
  const slowSearch = '__central_readonly_sem_resultado_20261021__';
  let exerciseSlowList = false;
  let delayedListRequests = 0;
  let slowListCompleted = false;
  let rejectedReadWrites = 0;
  let customerOrderRequests = 0;
  let clipboardGranted = false;
  let failFolderReads = false;
  let rejectedFolderReads = 0;
  let failAgentReads = false;
  let rejectedAgentReads = 0;
  let agentDirectoryReads = 0;
  let ownedReadConversationId: string | null = null;
  let simulateMessagePaging = false;
  let syntheticOlderMessageRequests = 0;
  let simulateReadAcknowledgement = false;
  let simulatedReadAcknowledgements = 0;
  let simulateAudioMessage = false;
  let audioMediaResponsePending = false;
  let simulateAudioMediaFailure = false;
  let simulatedAudioMediaRequests = 0;
  let blockedRealAudioReadReceipts = 0;
  const audioMediaId = 'support-readonly-audio-player';
  const launchBrowser = process.env.SUPPORT_READONLY_LAUNCH_BROWSER === '1';
  const browser = launchBrowser
    ? await chromium.launch({ channel: 'chrome', headless: false })
    : await chromium.connectOverCDP('http://127.0.0.1:9225');
  const context = launchBrowser ? await browser.newContext() : browser.contexts()[0];
  if (!context) throw new Error('Navegador visível de desenvolvimento não encontrado.');
  const page = context.pages()[0] || await context.newPage();
  page.setDefaultTimeout(10_000);
  page.setDefaultNavigationTimeout(30_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  const readOnlyRPCs = new Set(SUPPORT_READONLY_RPC_ALLOWLIST);
  const guard = async (route: import('@playwright/test').Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    if (simulateAudioMessage && method === 'GET' && url.pathname === '/rest/v1/whatsapp_messages'
      && url.searchParams.get('limit') === '80') {
      const conversationId = url.searchParams.get('conversation_id')?.replace(/^eq\./, '') || '';
      simulateAudioMessage = false;
      audioMediaResponsePending = true;
      const messages = Array.from({ length: 80 }, (_, index) => {
        const sequence = 80 - index;
        const isAudio = sequence === 80;
        const isUnsupported = sequence === 79;
        const timestamp = new Date(Date.UTC(2026, 9, 24, 12, sequence, 0)).toISOString();
        return {
          id: isAudio ? 'support-readonly-audio-message' : `support-readonly-history-${sequence.toString().padStart(3, '0')}`,
          conversation_id: conversationId, api_message_id: null, direction: 'inbound',
          message_type: isAudio ? 'audio' : isUnsupported ? 'unsupported' : 'text',
          text_content: isAudio ? null : isUnsupported
            ? 'Formato de mensagem não suportado diretamente pela central.'
            : `Mensagem sintética ${sequence}`,
          media_id: isAudio ? audioMediaId : null, media_mime_type: isAudio ? 'audio/wav' : null,
          media_filename: isAudio ? 'audio-sintetico.wav' : null, media_caption: null,
          reply_to_message_id: null, reply_to_wamid: null, status: 'received', error_code: null,
          failure_reason: null, raw_payload: {}, timestamp, created_at: timestamp,
        };
      });
      await route.fulfill({ status: 200, contentType: 'application/json',
        headers: { 'content-range': '0-79/81' }, body: JSON.stringify(messages) });
      return;
    }
    if (audioMediaResponsePending && method === 'GET' && url.pathname === '/api/whatsapp-media'
      && url.searchParams.get('id') === audioMediaId) {
      audioMediaResponsePending = false;
      simulatedAudioMediaRequests++;
      if (simulateAudioMediaFailure) {
        simulateAudioMediaFailure = false;
        await route.abort('failed');
        return;
      }
      await route.fulfill({ status: 200, contentType: 'audio/wav',
        headers: { 'Cache-Control': 'no-store' }, body: createWaveformWav() });
      return;
    }
    // shortcut: intercept pages instead of inserting rows; use a separately approved fixture for database paging.
    if (verifyMessagePaging && simulateMessagePaging && ownedReadConversationId
      && method === 'GET' && url.pathname === '/rest/v1/whatsapp_messages'
      && url.searchParams.get('conversation_id') === `eq.${ownedReadConversationId}`) {
      const message = (sequence: number) => {
        const timestamp = new Date(Date.UTC(2026, 9, 23, 12, sequence, 0)).toISOString();
        return { id: `support-readonly-paging-${sequence.toString().padStart(3, '0')}`,
          conversation_id: ownedReadConversationId, api_message_id: null, direction: 'inbound', message_type: 'text',
          text_content: `Mensagem sintética ${sequence}`, media_id: null, media_mime_type: null, media_url: null,
          media_filename: null, media_caption: null, reply_to_message_id: null, reply_to_wamid: null, status: 'received',
          error_code: null, failure_reason: null, raw_payload: {}, timestamp, created_at: timestamp };
      };
      if (url.searchParams.get('limit') === '80' && !url.searchParams.has('or')) {
        const latest = Array.from({ length: 80 }, (_, index) => message(80 - index));
        await route.fulfill({ status: 200, contentType: 'application/json',
          headers: { 'content-range': '0-79/81' }, body: JSON.stringify(latest) });
        return;
      }
      if (url.searchParams.get('limit') === '50' && url.searchParams.has('or')) {
        syntheticOlderMessageRequests++;
        await route.fulfill({ status: 200, contentType: 'application/json',
          headers: { 'content-range': '0-0/81' }, body: JSON.stringify([message(0)]) });
        return;
      }
    }
    if (method === 'POST' && url.pathname === '/rest/v1/rpc/customer_support_list_agents') {
      agentDirectoryReads++;
      if (failAgentReads) {
        rejectedAgentReads++;
        await route.fulfill({ status: 403, contentType: 'application/json',
          body: JSON.stringify({ code: '42501', message: 'SUPPORT_TEST_AGENT_READ_DENIED' }) });
        return;
      }
    }
    if (verifyMissedReadRecovery && simulateReadAcknowledgement && ownedReadConversationId
      && method === 'PATCH' && url.pathname === '/rest/v1/whatsapp_conversations'
      && url.searchParams.get('id') === `eq.${ownedReadConversationId}`
      && url.searchParams.get('unread_count') === 'gt.0'
      && JSON.stringify(request.postDataJSON()) === JSON.stringify({ unread_count: 0 })) {
      simulateReadAcknowledgement = false;
      simulatedReadAcknowledgements++;
      await route.fulfill({ status: 204 });
      return;
    }
    if (failFolderReads && method === 'GET' && url.pathname === '/rest/v1/customer_support_inboxes') {
      rejectedFolderReads++;
      await route.fulfill({ status: 403, contentType: 'application/json',
        body: JSON.stringify({ code: '42501', message: 'SUPPORT_TEST_FOLDER_READ_DENIED' }) });
      return;
    }
    if (url.pathname === '/rest/v1/rpc/customer_support_list_customer_orders') customerOrderRequests++;
    if (verifyRealAudioMedia && method === 'PATCH' && url.pathname === '/rest/v1/whatsapp_conversations'
      && url.searchParams.get('id') === `eq.${realAudioConversationId}`
      && request.postDataJSON()?.unread_count === 0) blockedRealAudioReadReceipts++;
    const read = ['GET', 'HEAD', 'OPTIONS'].includes(method);
    const auth = method === 'POST' && (url.pathname === '/auth/v1/token'
      || (url.pathname === '/auth/v1/logout' && url.searchParams.get('scope') === 'local'));
    const operator = method === 'POST' && url.origin === 'http://localhost:5173'
      && url.pathname === '/api/testing/test-artifact-operator';
    const developmentMetaCredentialProbe = verifyDevelopmentMetaCredentials && method === 'POST'
      && url.pathname === '/api/meta-graph' && request.postDataJSON()?.operation === 'verify_app_credentials';
    const rpc = method === 'POST' && url.pathname.startsWith('/rest/v1/rpc/')
      && readOnlyRPCs.has(url.pathname.split('/').pop() || '');
    if (exerciseSlowList && rpc && url.pathname.endsWith('/customer_support_list_conversations')
      && request.postDataJSON()?.p_search === slowSearch) {
      delayedListRequests++;
      if (delayedListRequests === 1) {
        const response = await route.fetch({ timeout: 15_000 });
        await new Promise(resolve => setTimeout(resolve, 8_500));
        exerciseSlowList = false;
        await route.fulfill({ response });
        slowListCompleted = true;
        return;
      }
    }
    if (read || auth || operator || rpc || developmentMetaCredentialProbe) await route.continue();
    else {
      if (verifyReadReceipt && method === 'PATCH' && url.pathname === '/rest/v1/whatsapp_conversations') rejectedReadWrites++;
      await route.abort('blockedbyclient');
    }
  };
  await context.route('**/*', guard);
  try {
    if (verifyOrdersPanel) await page.setViewportSize({ width: 1024, height: 768 });
    await ensureOperatorSessionReadonly(page, email, password);

    await verifySupportMetaIntegrationsReadonly(page, {
      verifyDevelopmentMetaCredentials,
      verifyProductionMetaConnection,
      verifyProductionMetaCredentialsOnly,
      verifyProductionSignedWebhook,
      verifyProductionWabaSubscription,
    });

    failFolderReads = true;
    failAgentReads = true;
    await page.goto('http://localhost:5173/atendimento');
    const resetLayoutButton = page.getByRole('button', { name: 'Restaurar layout padrão', exact: true });
    await expect(page.getByTestId('customer-support-layout')).toBeVisible({ timeout: 20_000 });
    const layoutEntryState = await page.evaluate(() => ({
      path: window.location.pathname,
      width: window.innerWidth,
      hasLayout: Boolean(document.querySelector('[data-testid="customer-support-layout"]')),
      hasInboxPanel: Boolean(document.querySelector('[data-testid="customer-support-inbox-panel"]')),
      hasLogin: Boolean(document.querySelector('input[type="password"]')),
    }));
    console.info(`[support-readonly] Estado de entrada da Inbox: ${JSON.stringify(layoutEntryState)}.`);
    await expect(resetLayoutButton).toBeVisible({ timeout: 10_000 });
    await resetLayoutButton.click();
    await expect(page.getByText('Pastas compartilhadas', { exact: true })).toBeVisible();
    await expect(page.getByText('Não foi possível carregar as pastas. Tente atualizar.', { exact: true })).toBeVisible();
    await expect(page.getByText('Nenhuma pasta nesta aba.', { exact: true })).toHaveCount(0);
    expect(rejectedFolderReads).toBeGreaterThan(0);
    failFolderReads = false;
    const [folderRetry] = await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === '/rest/v1/customer_support_inboxes'
        && response.request().method() === 'GET'),
      page.getByRole('button', { name: 'Tentar carregar pastas novamente', exact: true }).click(),
    ]);
    expect(folderRetry.status()).toBe(200);
    await expect(page.getByText('Não foi possível carregar as pastas. Tente atualizar.', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Carregando pastas...', { exact: true })).toHaveCount(0);
    console.info('[support-readonly] Falha de pastas simulada e recuperação por consulta remota confirmadas.');
    await expect(page.getByText('Não foi possível carregar os atendentes. Tente novamente.', { exact: true })).toBeVisible();
    await expect(page.getByText('Nenhum atendente autorizado encontrado.', { exact: true })).toHaveCount(0);
    expect(rejectedAgentReads).toBeGreaterThan(0);
    failAgentReads = false;
    const [directoryRetry] = await Promise.all([
      page.waitForResponse(response => new URL(response.url()).pathname === '/rest/v1/rpc/customer_support_list_agents'
        && response.request().method() === 'POST'),
      page.getByRole('button', { name: 'Tentar carregar atendentes novamente', exact: true }).click(),
    ]);
    expect(directoryRetry.status()).toBe(200);
    await expect(page.getByText('Não foi possível carregar os atendentes. Tente novamente.', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Carregando atendentes...', { exact: true })).toHaveCount(0);
    console.info('[support-readonly] Falha do diretório simulada e recuperação remota dos atendentes confirmadas.');
    await expect(page.getByText('Conversas', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('textbox', { name: '••••••••' })).toHaveCount(0);
    console.info('[support-readonly] Inbox carregada sem formulário de credenciais.');

    if (verifySlowRefresh) {
      const list = page.getByRole('region', { name: 'Lista de conversas', exact: true });
      await expect(list.getByText(/^\d+ de \d+ conversas$/)).toBeVisible();
      await page.getByTitle('Alternar campo de busca', { exact: true }).click();
      exerciseSlowList = true;
      await page.getByPlaceholder('Pesquisar por cliente, telefone ou pedido...').fill(slowSearch);
      await expect.poll(() => slowListCompleted, { timeout: 20_000 }).toBe(true);
      expect(delayedListRequests, 'A consulta lenta não pode ser substituída pelos polls de 6s.').toBe(1);
      await expect(list.getByRole('heading', { name: 'Nenhuma conversa encontrada', exact: true })).toBeVisible();
      await page.getByPlaceholder('Pesquisar por cliente, telefone ou pedido...').fill('');
      await expect(list.getByText(/^\d+ de \d+ conversas$/)).toBeVisible();
      test.info().annotations.push({ type: 'slow-refresh', description: 'Resposta remota de leitura retida por 8,5s; um pedido da busca e loading encerrado, sem escritas.' });
    }

    await page.getByRole('button', { name: 'Criar pasta compartilhada', exact: true }).click();
    const folderDialog = page.getByRole('dialog', { name: 'Nova pasta compartilhada' });
    await folderDialog.getByRole('button', { name: 'Criar pasta', exact: true }).click();
    await expect(folderDialog.getByText('O nome deve ter pelo menos 2 caracteres.')).toBeVisible();
    await folderDialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await expect(folderDialog).toHaveCount(0);
    console.info('[support-readonly] Validação de pasta sem gravação concluída.');

    const agentSection = page.getByRole('button', { name: 'Atendentes', exact: true }).locator('..');
    const agentButton = agentSection.locator('button[aria-pressed]').first();
    await expect(agentButton).toBeVisible();
    const [agentResponse] = await Promise.all([page.waitForResponse((response) => {
      return response.url().endsWith('/rest/v1/rpc/customer_support_list_conversations')
        && Boolean(response.request().postDataJSON()?.p_agent_id);
    }, { timeout: 15_000 }), agentButton.click()]);
    await expect(agentButton).toHaveAttribute('aria-pressed', 'true');
    expect(agentResponse.status()).toBe(200);
    const selectedAgentId = agentResponse.request().postDataJSON().p_agent_id;
    const agentRows = await agentResponse.json();
    expect(Array.isArray(agentRows) && agentRows.every((row: { assigned_to: string }) => row.assigned_to === selectedAgentId)).toBe(true);
    console.info('[support-readonly] Consulta restrita por atendente confirmada.');

    const [resetResponse] = await Promise.all([page.waitForResponse((response) => {
      return response.url().endsWith('/rest/v1/rpc/customer_support_list_conversations')
        && response.request().postDataJSON()?.p_agent_id === null;
    }, { timeout: 15_000 }), agentSection.getByRole('button', { pressed: true }).click()]);
    expect(resetResponse.status()).toBe(200);
    const conversationList = page.getByRole('region', { name: 'Lista de conversas', exact: true });
    const count = conversationList.getByText(/^\d+ de \d+ conversas$/);
    await expect(count).toBeVisible();
    const initialCount = (await count.innerText()).match(/^(\d+) de (\d+)/);
    if (initialCount && Number(initialCount[2]) > 50) {
      expect(Number(initialCount[1])).toBe(50);
      const geometry = await conversationList.evaluate((element) => ({
        height: element.clientHeight, content: element.scrollHeight, viewport: window.innerHeight,
      }));
      expect(geometry.height > 0 && geometry.height < geometry.viewport && geometry.content > geometry.height).toBe(true);
      const [secondPage] = await Promise.all([page.waitForResponse((response) => {
        return response.url().endsWith('/rest/v1/rpc/customer_support_list_conversations')
          && response.request().postDataJSON()?.p_page === 2;
      }, { timeout: 15_000 }), conversationList.evaluate((element) => { element.scrollTop = element.scrollHeight; })]);
      expect(secondPage.status()).toBe(200);
      await expect(count).toHaveText(`${Math.min(100, Number(initialCount[2]))} de ${initialCount[2]} conversas`);
      console.info(`[support-readonly] Paginação real: ${initialCount[1]} iniciais → ${Math.min(100, Number(initialCount[2]))} de ${initialCount[2]}, segunda página HTTP ${secondPage.status()}.`);
      test.info().annotations.push({ type: 'pagination', description: 'Segunda página consultada pela rolagem real, sem selecionar conversa.' });
    } else {
      console.info(`[support-readonly] Paginação não exercitada nesta conta: total de ${initialCount?.[2] ?? 'indisponível'} conversas (limite da página: 50).`);
      test.info().annotations.push({ type: 'limitation', description: 'Lista real com até 50 conversas; paginação exige fixture controlada.' });
    }

    await test.step('Redimensionar os painéis, recolher e manter a seleção em desktop e mobile', async () => {
      await verifySupportInboxResponsiveLayout(page, conversationList, resetLayoutButton, test.info());
    });

    if (verifyReadReceipt) {
      console.info('[support-readonly] Conferindo ownership do histórico próprio retido.');
      const ownFixture = await page.evaluate(async manifest => {
        const path = '/src/pages/utils/supabaseConfig.ts'; const { supabase } = await import(path);
        const user = await supabase.auth.getUser();
        if (user.data.user?.id !== manifest.ownerId) return null;
        const remote = await supabase.rpc('customer_support_test_fixture_manifest', { p_run_id: manifest.runId });
        if (remote.error || remote.data.ownerId !== manifest.ownerId
          || JSON.stringify([...remote.data.conversationIds].sort()) !== JSON.stringify([...manifest.conversationIds].sort())) return null;
        const rows = await supabase.from('whatsapp_conversations').select('id, contact_name, contact_phone, unread_count, customer_id, business_phone_number_id, is_archived').in('id', manifest.conversationIds);
        if (rows.error || !rows.data.every((row: { customer_id: string | null; business_phone_number_id: string; is_archived: boolean }) =>
          row.customer_id === null && row.business_phone_number_id === `test-artifact:${manifest.runId}` && row.is_archived)) return null;
        return rows.data.find((row: { unread_count: number }) => row.unread_count > 0) || null;
      }, retainedManifest);
      expect(ownFixture, 'A prova usa somente conversa própria arquivada e com não lidas; não cria massa.').toBeTruthy();
      ownedReadConversationId = ownFixture!.id;
      simulateMessagePaging = verifyMessagePaging;
      const searchToggle = page.getByTitle('Alternar campo de busca', { exact: true });
      if (!await page.getByPlaceholder('Pesquisar por cliente, telefone ou pedido...').isVisible()) await searchToggle.click();
      await page.getByPlaceholder('Pesquisar por cliente, telefone ou pedido...').fill(ownFixture!.contact_name);
      await page.getByRole('button', { name: /^[^A-Za-z]*All[^A-Za-z]*$/ }).click();
      await page.getByRole('button', { name: /Closed \(Fechadas\)/ }).click();
      const agentDirectoryReadsBeforeChat = agentDirectoryReads;
      await page.getByRole('region', { name: 'Lista de conversas', exact: true }).getByText(ownFixture!.contact_name, { exact: true }).click();
      await expect(page.getByText('Não foi possível confirmar a leitura. Atualize a conversa para tentar novamente.', { exact: true })).toBeVisible();
      const history = page.getByRole('region', { name: 'Histórico da conversa', exact: true });
      await expect(history.locator('[data-message-id]').first()).toBeVisible();
      await verifySupportConversationChecksReadonly({
        page,
        context,
        history,
        ownedReadConversationId,
        agentDirectoryReadsBeforeChat,
        verifyMessagePaging,
        verifyMessageSearch,
        verifyHistoryPanels,
        verifyMissedReadRecovery,
        verifyOrdersPanel,
        verifySnippets,
        verifyPhoneCopy,
        state: {
          getAgentDirectoryReads: () => agentDirectoryReads,
          getRejectedReadWrites: () => rejectedReadWrites,
          getSyntheticOlderMessageRequests: () => syntheticOlderMessageRequests,
          getSimulatedReadAcknowledgements: () => simulatedReadAcknowledgements,
          getCustomerOrderRequests: () => customerOrderRequests,
          setSimulateReadAcknowledgement: (value) => { simulateReadAcknowledgement = value; },
          setClipboardGranted: (value) => { clipboardGranted = value; },
        },
      });
    }

    if (verifyMobileLayout) {
      const previousViewport = page.viewportSize();
      try {
        await page.setViewportSize({ width: 390, height: 844 });
        const history = page.getByRole('region', { name: 'Histórico da conversa', exact: true });
        const list = page.getByRole('region', { name: 'Lista de conversas', exact: true });
        await expect(history).toBeVisible();
        await expect(list).toBeHidden();
        const bounds = await history.boundingBox();
        expect(bounds).toBeTruthy();
        expect(bounds!.x).toBeGreaterThanOrEqual(-1);
        expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(391);
        await expect(page.getByPlaceholder('O envio para o cliente está desativado pela política da empresa.', { exact: true })).toBeDisabled();
        if (verifyOrdersPanel) {
          await page.getByRole('button', { name: 'Painel de informações do cliente', exact: true }).click();
          const panel = page.locator('aside').filter({ has: page.getByRole('heading', { name: /Informações Comerciais/ }) });
          await expect(panel).toBeVisible();
          const panelBounds = await panel.boundingBox();
          expect(panelBounds).toBeTruthy();
          expect(panelBounds!.x).toBeGreaterThanOrEqual(-1);
          expect(panelBounds!.x + panelBounds!.width).toBeLessThanOrEqual(391);
          await panel.getByRole('button', { name: 'Fechar painel', exact: true }).click();
          await expect(panel).toHaveCount(0);
        }
        await page.getByRole('button', { name: 'Voltar para a lista', exact: true }).click();
        await expect(list).toBeVisible();
        await expect(history).toHaveCount(0);
        test.info().annotations.push({ type: 'small-screen-readonly', description: 'Viewport Chromium 390x844: histórico próprio cabe na largura, lista oculta com chat aberto, voltar reexibe lista e envio permanece bloqueado. Não é dispositivo nativo nem prova offline.' });
        console.info('[support-readonly] Navegação lista/chat em 390x844 confirmada sem escritas.');
      } finally {
        if (previousViewport) await page.setViewportSize(previousViewport);
      }
    }

    await verifySupportMultiChatAndAudioReadonly({
      page,
      verifyMultiChatLayout,
      verifyAudioPlayer,
      verifyRealAudioMedia,
      realAudioConversationId,
      realAudioMediaId,
      audioState: {
        setSimulateAudioMessage: (value) => { simulateAudioMessage = value; },
        setSimulateAudioMediaFailure: (value) => { simulateAudioMediaFailure = value; },
        setAudioMediaResponsePending: (value) => { audioMediaResponsePending = value; },
        getSimulatedAudioMediaRequests: () => simulatedAudioMediaRequests,
        getBlockedRealAudioReadReceipts: () => blockedRealAudioReadReceipts,
      },
    });

    const anonymousMediaStatus = await page.evaluate(async () => {
      return (await fetch('/api/whatsapp-media?id=12345', { cache: 'no-store' })).status;
    });
    expect(anonymousMediaStatus).toBe(401);
  } finally {
    if (clipboardGranted) {
      await test.step('Limpar a área de transferência da prova própria', () =>
        page.evaluate(() => navigator.clipboard.writeText('')), { timeout: 3_000 }).catch(() => undefined);
      await context.clearPermissions();
    }
    // Stop the app before releasing the write guard; the visible browser stays open.
    await page.goto('about:blank').catch(() => undefined);
    await context.unroute('**/*', guard);
    // Disconnect this runner; the CLI retains its visible browser and session.
    await browser.close();
  }
});
