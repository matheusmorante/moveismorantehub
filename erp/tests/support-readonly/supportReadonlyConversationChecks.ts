import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';

export type SupportReadonlyConversationCheckParams = {
  page: Page;
  context: BrowserContext;
  history: Locator;
  ownedReadConversationId: string | null;
  agentDirectoryReadsBeforeChat: number;
  verifyMessagePaging: boolean;
  verifyMessageSearch: boolean;
  verifyHistoryPanels: boolean;
  verifyMissedReadRecovery: boolean;
  verifyOrdersPanel: boolean;
  verifySnippets: boolean;
  verifyPhoneCopy: boolean;
  state: {
    getAgentDirectoryReads: () => number;
    getRejectedReadWrites: () => number;
    getSyntheticOlderMessageRequests: () => number;
    getSimulatedReadAcknowledgements: () => number;
    getCustomerOrderRequests: () => number;
    setSimulateReadAcknowledgement: (value: boolean) => void;
    setClipboardGranted: (value: boolean) => void;
  };
};

export async function verifySupportConversationChecksReadonly(
  params: SupportReadonlyConversationCheckParams
): Promise<void> {
  const {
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
    state,
  } = params;

      if (verifyMessagePaging) {
        await expect(history.getByText('Mensagem sintética 80', { exact: true })).toBeVisible();
        await expect(history.getByText('Carregando mensagens anteriores…', { exact: true })).toHaveCount(0);
        await expect(history.locator('[data-message-id]')).toHaveCount(80);
        expect(state.getSyntheticOlderMessageRequests(), 'Abrir o chat não deve carregar uma página antiga antes do scroll.').toBe(0);
        const [olderPage] = await Promise.all([
          page.waitForResponse(response => {
            const url = new URL(response.url());
            return url.pathname === '/rest/v1/whatsapp_messages' && response.request().method() === 'GET'
              && url.searchParams.get('conversation_id') === `eq.${ownedReadConversationId}`
              && url.searchParams.get('limit') === '50' && url.searchParams.has('or');
          }),
          history.evaluate(element => { element.scrollTop = 0; element.dispatchEvent(new Event('scroll')); }),
        ]);
        expect(olderPage.status()).toBe(200);
        expect(state.getSyntheticOlderMessageRequests()).toBe(1);
        await expect(history.getByText('Mensagem sintética 0', { exact: true })).toBeVisible();
        await expect(history.locator('[data-message-id]')).toHaveCount(81);
        simulateMessagePaging = false;
        test.info().annotations.push({ type: 'message-history-pagination-ui',
          description: 'A conversa iniciou com 80 mensagens; scroll manual até o topo carregou uma mensagem anterior pela UI. Apenas respostas sintéticas foram interceptadas no cliente, sem escrita no banco.' });
        console.info('[support-readonly] Scroll manual no topo carregou uma mensagem anterior; 80 → 81 itens, sem gravações.');
      }
      expect(state.getAgentDirectoryReads(), 'Abrir o chat deve reutilizar o diretório já carregado pela Inbox.').toBe(agentDirectoryReadsBeforeChat);
      for (const title of [
        'Emojis',
        'Gravar áudio',
        'Anexar arquivo',
        'Inserir Variável / Tag',
        'Canal WhatsApp',
        'Assistente de IA / Respostas Inteligentes',
        'Expandir editor',
      ]) {
        await expect(page.getByRole('button').and(page.getByTitle(title, { exact: true }))).toHaveCount(0);
      }
      await expect(page.getByText('Whatsapp', { exact: true })).toBeVisible();
      await expect(page.getByTitle('Modelos Rápidos / Snippets', { exact: true })).toBeVisible();
      await expect(page.getByTitle('O envio de mensagens para o cliente está bloqueado pela política da empresa', { exact: true })).toBeDisabled();
      await expect(page.getByText('Envio bloqueado pela política da empresa', { exact: true })).toBeVisible();
      expect(state.getRejectedReadWrites()).toBeGreaterThan(0);
      if (verifyMessageSearch) {
        const searchProof = await page.evaluate(async (conversationId) => {
          const modulePath = '/src/pages/utils/supabaseConfig.ts';
          const { supabase } = await import(modulePath);
          const result = await supabase.from('whatsapp_messages')
            .select('id,text_content,media_filename,media_caption').eq('conversation_id', conversationId).limit(69);
          if (result.error || !result.data || result.data.length > 68) throw new Error('Histórico próprio não confirmado para a busca.');
          const term = result.data.map(row => row.text_content?.match(/[A-Za-z]{4,24}/)?.[0]).find(Boolean);
          if (!term) throw new Error('Fixture própria sem texto pesquisável.');
          const expectedIds = result.data.filter(row => [row.text_content, row.media_filename, row.media_caption]
            .some(value => value?.toLowerCase().includes(term.toLowerCase()))).map(row => row.id).sort();
          return { term, expectedIds };
        }, ownedReadConversationId!);
        await page.getByRole('button', { name: 'Pesquisar na conversa', exact: true }).click();
        const searchInput = page.getByRole('searchbox', { name: 'Pesquisar nesta conversa', exact: true });
        const searchForm = searchInput.locator('..');
        await searchInput.fill('x'.repeat(101));
        await searchForm.getByRole('button', { name: 'Buscar', exact: true }).click();
        await expect(searchForm.locator('..').getByRole('alert')).toHaveText('A busca deve ter no máximo 100 caracteres.');
        await searchInput.fill(searchProof.term);
        const [searchResponse] = await Promise.all([
          page.waitForResponse(response => {
            const url = new URL(response.url());
            return url.pathname === '/rest/v1/whatsapp_messages' && url.searchParams.has('text_content');
          }),
          searchForm.getByRole('button', { name: 'Buscar', exact: true }).click(),
        ]);
        expect(searchResponse.status()).toBe(200);
        await expect(history.getByRole('status')).toHaveCount(0);
        const moreResults = history.getByRole('button', { name: 'Carregar mais resultados', exact: true });
        for (let pageIndex = 0; pageIndex < 3 && await moreResults.isVisible(); pageIndex++) {
          await moreResults.click();
          await expect(history.getByRole('button', { name: 'Pesquisando mensagens…', exact: true })).toHaveCount(0);
        }
        await expect.poll(async () => (await history.locator('[data-message-id]').evaluateAll(elements =>
          elements.map(element => (element as HTMLElement).dataset.messageId).sort()))).toEqual(searchProof.expectedIds);
        const [repeatedSearch] = await Promise.all([
          page.waitForResponse(response => {
            const url = new URL(response.url());
            return url.pathname === '/rest/v1/whatsapp_messages' && url.searchParams.has('text_content');
          }),
          searchForm.getByRole('button', { name: 'Buscar', exact: true }).click(),
        ]);
        expect(repeatedSearch.status()).toBe(200);
        await expect.poll(async () => (await history.locator('[data-message-id]').evaluateAll(elements =>
          elements.map(element => (element as HTMLElement).dataset.messageId).sort()))).toEqual(searchProof.expectedIds);
        await searchForm.getByRole('button', { name: 'Fechar', exact: true }).click();
        await expect(searchInput).toHaveCount(0);
        test.info().annotations.push({ type: 'message-search-readonly', description: 'Resolver e busca paginada pela UI comparados aos IDs de mensagens da fixture própria sob RLS, com todas as escritas bloqueadas. Não prova uma correspondência além de 80 mensagens.' });
        console.info('[support-readonly] Busca da conversa própria e validação do formulário confirmadas sem escritas.');
      }
      if (verifyHistoryPanels) {
        const persistedCounts = await page.evaluate(async (conversationId) => {
          const modulePath = '/src/pages/utils/supabaseConfig.ts';
          const { supabase } = await import(modulePath);
          const activities = await supabase.from('whatsapp_messages').select('id', { count: 'exact', head: true })
            .eq('conversation_id', conversationId).in('message_type', ['internal_note', 'system_event']);
          const attachments = await supabase.from('whatsapp_messages').select('id', { count: 'exact', head: true })
            .eq('conversation_id', conversationId).not('media_id', 'is', null);
          if (activities.error || attachments.error) throw new Error('RLS recusou a leitura da timeline ou galeria própria.');
          return { activities: activities.count || 0, attachments: attachments.count || 0 };
        }, ownedReadConversationId!);
        await page.getByRole('button', { name: 'Linha do tempo de atividades', exact: true }).click();
        const timeline = page.getByRole('complementary', { name: 'Linha do tempo de atividades', exact: true });
        await expect(timeline).toBeVisible();
        await expect(timeline.getByText('Atividades persistidas da conversa', { exact: true })).toBeVisible();
        await expect(timeline.locator('h4')).toHaveCount(persistedCounts.activities);
        if (persistedCounts.activities > 0) {
          await expect(timeline.getByText('Comentário interno', { exact: true })).toBeVisible();
          await expect(timeline.getByText('Evento do atendimento', { exact: true }).first()).toBeVisible();
        }
        await page.getByRole('button', { name: 'Fechar linha do tempo', exact: true }).click();
        await page.getByRole('button', { name: 'Painel de informações do cliente', exact: true }).click();
        const panel = page.locator('aside').filter({ has: page.getByRole('heading', { name: /Informações Comerciais/ }) });
        await expect(panel).toBeVisible();
        await panel.getByRole('button', { name: 'Mídias', exact: true }).click();
        await expect(panel.getByText(`Anexos carregados: ${persistedCounts.attachments}`, { exact: true })).toBeVisible();
        if (persistedCounts.attachments === 0) {
          await expect(panel.getByText('Nenhum anexo compartilhado.', { exact: true })).toBeVisible();
        }
        await panel.getByRole('button', { name: 'Fechar painel', exact: true }).click();
        test.info().annotations.push({ type: 'persisted-activity-and-attachments',
          description: `Timeline e galeria abertas pela UI sob RLS; ${persistedCounts.activities} atividades e ${persistedCounts.attachments} anexos persistidos comparados, sem escritas.` });
        console.info('[support-readonly] Timeline e galeria conferidas com a conversa própria.');
      }
      await page.getByRole('button', { name: 'Recarregar mensagens', exact: true }).click();
      await expect.poll(() => state.getRejectedReadWrites()).toBeGreaterThan(1);
      await expect(page.getByText('Não foi possível confirmar a leitura. Atualize a conversa para tentar novamente.', { exact: true })).toBeVisible();
      test.info().annotations.push({ type: 'read-receipt-refused', description: 'Histórico próprio retido renderizado; PATCH bloqueado antes do banco, erro de leitura visível e nova tentativa também bloqueada.' });
      console.info('[support-readonly] Histórico próprio e recusa de gravação confirmados.');
      if (verifyMissedReadRecovery) {
        const refusedBeforeRecovery = state.getRejectedReadWrites();
        state.setSimulateReadAcknowledgement(true);
        await page.getByRole('button', { name: 'Recarregar mensagens', exact: true }).click();
        await expect.poll(() => state.getSimulatedReadAcknowledgements()).toBe(1);
        const readError = page.getByText('Não foi possível confirmar a leitura. Atualize a conversa para tentar novamente.', { exact: true });
        await expect(readError).toHaveCount(0);
        // The database was not written: its next normal list poll still reports unread messages.
        await expect.poll(() => state.getRejectedReadWrites(), { timeout: 15_000 }).toBeGreaterThan(refusedBeforeRecovery);
        await expect(readError).toBeVisible();
        test.info().annotations.push({ type: 'missed-realtime-read', description: 'Um ACK de leitura foi simulado somente no navegador da fixture com ownership comprovado; nenhum PATCH foi enviado ao banco. A lista remota real voltou a informar não lidas, sem novo INSERT, e a UI tentou confirmar leitura novamente (tentativa bloqueada).' });
        console.info('[support-readonly] Recuperação de leitura por atualização da lista confirmada, sem escritas.');
      }
      if (verifyOrdersPanel) {
        await page.getByRole('button', { name: 'Painel de informações do cliente', exact: true }).click();
        const panel = page.locator('aside').filter({ has: page.getByRole('heading', { name: /Informações Comerciais/ }) });
        await expect(panel).toBeVisible();
        await panel.getByRole('button', { name: /^Pedidos/ }).click();
        await expect(panel.getByText('Vincule um cliente à conversa para visualizar seus pedidos de venda.', { exact: true })).toBeVisible();
        await expect(panel.getByRole('button', { name: 'Tentar carregar pedidos novamente', exact: true })).toHaveCount(0);
        expect(state.getCustomerOrderRequests(), 'Conversa própria sem cliente não pode consultar pedidos comerciais.').toBe(0);
        await panel.getByRole('button', { name: 'Fechar painel', exact: true }).click();
        await expect(panel).toHaveCount(0);
        test.info().annotations.push({ type: 'orders-panel-unlinked', description: 'Painel e aba Pedidos abertos pela UI na conversa própria sem cliente; zero consultas comerciais e zero escritas. Erro/retry comercial coberto somente em RTL.' });
      }
      if (verifySnippets) {
        const pixText = 'Olá! Para orientar seu pagamento via PIX, vou conferir as instruções oficiais vinculadas ao seu pedido. Aguarde a confirmação dos dados antes de realizar a transferência.';
        const noteCountBefore = await page.evaluate(async (conversationId) => {
          const modulePath = '/src/pages/utils/supabaseConfig.ts';
          const { supabase } = await import(modulePath);
          const result = await supabase.from('whatsapp_messages').select('id', { count: 'exact', head: true })
            .eq('conversation_id', conversationId).eq('message_type', 'internal_note');
          if (result.error) throw new Error('RLS recusou a contagem de comentários da conversa própria.');
          return result.count || 0;
        }, ownedReadConversationId!);
        await page.bringToFront();
        await context.grantPermissions(['clipboard-write'], { origin: 'http://localhost:5173' });
        state.setClipboardGranted(true);
        await page.getByTitle('Modelos Rápidos / Snippets', { exact: true }).click();
        const dialog = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Orientação de Pagamento via PIX', exact: true }) });
        await expect(dialog.getByText(pixText, { exact: true })).toBeVisible();
        await dialog.getByRole('button', { name: /Copiar/ }).first().click();
        await expect(page.getByText('Modelo "Orientação de Pagamento via PIX" copiado para a área de transferência.', { exact: true })).toBeVisible();
        const noteCountAfter = await page.evaluate(async (conversationId) => {
          const modulePath = '/src/pages/utils/supabaseConfig.ts';
          const { supabase } = await import(modulePath);
          const result = await supabase.from('whatsapp_messages').select('id', { count: 'exact', head: true })
            .eq('conversation_id', conversationId).eq('message_type', 'internal_note');
          if (result.error) throw new Error('RLS recusou a conferência dos comentários da conversa própria.');
          return result.count || 0;
        }, ownedReadConversationId!);
        expect(noteCountAfter, 'Copiar um snippet não deve criar comentário interno.').toBe(noteCountBefore);
        console.info('[support-readonly] Cópia nativa do modelo público confirmada pela UI.');
        await dialog.getByRole('button', { name: 'Fechar', exact: true }).click();
        await expect(dialog).toHaveCount(0);
        test.info().annotations.push({ type: 'neutral-snippet-copy', description: 'Modelo público neutro aberto e writeText nativo confirmado pela UI; contagem de comentários ficou igual antes/depois. Conteúdo do clipboard do sistema não relido. Todas as escritas de negócio bloqueadas.' });
      }
      if (verifyPhoneCopy) {
        await page.bringToFront();
        await context.grantPermissions(['clipboard-write'], { origin: 'http://localhost:5173' });
        state.setClipboardGranted(true);
        await page.getByTitle('Mais opções da conversa', { exact: true }).click();
        await page.getByRole('button', { name: /Copiar telefone/ }).click();
        await expect(page.getByText('Telefone copiado para a área de transferência.', { exact: true })).toBeVisible();
        test.info().annotations.push({ type: 'copy-own-phone', description: 'writeText nativo confirmado pela UI usando somente telefone sintético próprio; argumento coberto em RTL, conteúdo do sistema não relido. Sem mensagens ou notas.' });
      }
}
