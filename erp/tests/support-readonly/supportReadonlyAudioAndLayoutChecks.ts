import { expect, test, type Page } from '@playwright/test';

export type SupportReadonlyAudioAndLayoutParams = {
  page: Page;
  verifyMultiChatLayout: boolean;
  verifyAudioPlayer: boolean;
  verifyRealAudioMedia: boolean;
  realAudioConversationId: string;
  realAudioMediaId: string;
  audioState: {
    setSimulateAudioMessage: (value: boolean) => void;
    setSimulateAudioMediaFailure: (value: boolean) => void;
    setAudioMediaResponsePending: (value: boolean) => void;
    getSimulatedAudioMediaRequests: () => number;
    getBlockedRealAudioReadReceipts: () => number;
  };
};

export async function verifySupportMultiChatAndAudioReadonly(
  params: SupportReadonlyAudioAndLayoutParams
): Promise<void> {
  const {
    page,
    verifyMultiChatLayout,
    verifyAudioPlayer,
    verifyRealAudioMedia,
    realAudioConversationId,
    realAudioMediaId,
    audioState,
  } = params;

    if (verifyMultiChatLayout) {
      await page.setViewportSize({ width: 1280, height: 900 });
      const history = page.getByRole('region', { name: 'Histórico da conversa', exact: true });
      if (await history.isVisible().catch(() => false)) {
        await page.getByRole('button', { name: 'Voltar para a lista', exact: true }).click();
      }
      const list = page.getByRole('region', { name: 'Lista de conversas', exact: true });
      if (!(await list.isVisible().catch(() => false))) {
        await page.getByRole('button', { name: 'Mostrar ou recolher lista de conversas', exact: true }).click();
      }
      await expect(list).toBeVisible();
      const cards = list.locator('[role="button"]');
      expect(await cards.count(), 'São necessárias quatro conversas já existentes para validar o teto de abertura.').toBeGreaterThanOrEqual(4);

      await cards.nth(0).click();
      await page.getByRole('button', { name: 'Abrir chats lado a lado', exact: true }).click();
      const panes = page.getByTestId('customer-support-chat-pane');
      await expect(panes).toHaveCount(1);
      await cards.nth(1).click();
      await expect(panes).toHaveCount(2);
      await expect(page.getByRole('tablist', { name: 'Chats abertos', exact: true })).toHaveCount(0);
      await page.setViewportSize({ width: 1120, height: 900 });
      await expect(panes).toHaveCount(2);
      await expect(page.getByRole('tablist', { name: 'Chats abertos', exact: true })).toHaveCount(0);
      const twoPaneBounds = await panes.evaluateAll(elements => elements.map((element) => {
        const bounds = element.getBoundingClientRect();
        return { left: bounds.left, right: bounds.right, width: bounds.width };
      }));
      const twoPaneLayoutBounds = await page.getByTestId('customer-support-layout').boundingBox();
      expect(twoPaneLayoutBounds).toBeTruthy();
      expect(twoPaneBounds).toHaveLength(2);
      for (const bounds of twoPaneBounds) {
        expect(bounds.width).toBeGreaterThan(0);
        expect(bounds.left).toBeGreaterThanOrEqual(twoPaneLayoutBounds!.x - 1);
        expect(bounds.right).toBeLessThanOrEqual(twoPaneLayoutBounds!.x + twoPaneLayoutBounds!.width + 1);
      }
      expect(twoPaneBounds[1].left).toBeGreaterThan(twoPaneBounds[0].left);
      await page.setViewportSize({ width: 1280, height: 900 });
      await cards.nth(2).click();
      await expect(panes).toHaveCount(3);
      await expect(page.getByRole('tablist', { name: 'Chats abertos', exact: true })).toHaveCount(0);

      const threePaneBounds = await panes.evaluateAll(elements => elements.map((element) => {
        const bounds = element.getBoundingClientRect();
        return { left: bounds.left, right: bounds.right, width: bounds.width };
      }));
      const layoutBounds = await page.getByTestId('customer-support-layout').boundingBox();
      expect(layoutBounds).toBeTruthy();
      expect(threePaneBounds).toHaveLength(3);
      for (const bounds of threePaneBounds) {
        expect(bounds.width).toBeGreaterThan(0);
        expect(bounds.left).toBeGreaterThanOrEqual(layoutBounds!.x - 1);
        expect(bounds.right).toBeLessThanOrEqual(layoutBounds!.x + layoutBounds!.width + 1);
      }

      await cards.nth(3).click();
      await expect(panes).toHaveCount(3);
      await expect(page.getByText('Você pode manter até 3 chats abertos ao mesmo tempo.', { exact: true })).toBeVisible();

      await page.setViewportSize({ width: 1120, height: 900 });
      const tabs = page.getByRole('tablist', { name: 'Chats abertos', exact: true });
      await expect(tabs).toBeVisible();
      await expect(tabs.getByRole('tab')).toHaveCount(3);
      await expect(panes).toHaveCount(1);

      await page.setViewportSize({ width: 390, height: 844 });
      await expect(tabs).toBeVisible();
      await expect(panes).toHaveCount(1);
      await tabs.getByRole('tab').nth(1).click();
      await expect(tabs.getByRole('tab').nth(1)).toHaveAttribute('aria-selected', 'true');
      const layoutOverflow = await page.getByTestId('customer-support-layout').evaluate((element) =>
        element.scrollWidth > element.clientWidth
      );
      expect(layoutOverflow, 'A Central não deve criar rolagem horizontal em tela pequena.').toBe(false);

      await page.getByRole('button', { name: 'Mostrar ou recolher lista de conversas', exact: true }).click();
      await expect(list).toBeVisible();
      await cards.nth(3).click();
      await expect(panes).toHaveCount(1);
      await expect(tabs.getByRole('tab')).toHaveCount(3);
      await expect(page.getByText('Você pode manter até 3 chats abertos ao mesmo tempo.', { exact: true })).toBeVisible();
      test.info().annotations.push({ type: 'multi-chat-responsive-layout', description: 'Três chats próprios já existentes foram abertos pela UI, teto de 3 verificado e colunas conferidas no viewport desktop; em tablet/celular os três alternam por abas, sem overflow horizontal. Guard bloqueou escritas de negócio.' });
      console.info('[support-readonly] Layout de até três chats, abas responsivas e teto de abertura confirmados sem gravações.');
    }

    if (verifyAudioPlayer) {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto('http://localhost:5173/atendimento');
      const list = page.getByRole('region', { name: 'Lista de conversas', exact: true });
      await expect(page.getByTestId('customer-support-layout')).toBeVisible();
      await expect(list).toBeVisible();
      const cards = list.locator('[role="button"]');
      await expect(cards.first(), 'Aguardar uma conversa existente antes de abrir o player.').toBeVisible({ timeout: 15_000 });
      audioState.setSimulateAudioMessage(true);
      audioState.setSimulateAudioMediaFailure(true);
      await cards.first().click();

      const history = page.getByRole('region', { name: 'Histórico da conversa', exact: true });
      const composer = page.getByRole('textbox', { name: 'Mensagem', exact: true });
      const attachmentsButton = page.getByRole('button', { name: 'Abrir menu de anexos', exact: true });
      await expect(history.locator('[data-message-id]')).toHaveCount(80);
      await expect(history.getByText('Mensagem sem prévia: a integração não salvou o tipo nem o conteúdo original. Peça ao cliente para reenviar como texto, imagem, áudio ou documento.', { exact: true })).toBeVisible();
      await expect(composer).toBeVisible();
      await expect(attachmentsButton).toBeVisible();
      expect(await history.evaluate(element => element.scrollHeight > element.clientHeight),
        'O histórico longo deve rolar dentro do painel do chat.').toBe(true);
      const composerBox = await composer.boundingBox();
      expect(composerBox).not.toBeNull();
      expect(composerBox!.y + composerBox!.height).toBeLessThanOrEqual(800);

      await expect(page.getByText('Não foi possível conectar ao serviço de mídia. Verifique sua conexão e tente novamente.', { exact: true })).toBeVisible();
      await expect(composer, 'Falha ao buscar mídia individual não deve ocultar o compositor.').toBeVisible();
      audioState.setAudioMediaResponsePending(true);
      await page.getByRole('button', { name: 'Tentar novamente', exact: true }).click();
      const playButton = page.getByRole('button', { name: 'Reproduzir áudio', exact: true });
      await expect(playButton).toBeVisible();
      await expect(page.getByText('0:00 / 0:10', { exact: true })).toBeVisible();
      const waveform = page.getByTestId('audio-waveform').locator('span');
      await expect.poll(() => waveform.evaluateAll(elements => elements.map(element => Number.parseInt((element as HTMLElement).style.height, 10)))).toContain(26);
      const waveformHeights = await waveform.evaluateAll(elements => elements.map(element => Number.parseInt((element as HTMLElement).style.height, 10)));
      expect(waveformHeights).toContain(4);
      expect(new Set(waveformHeights).size).toBeGreaterThan(1);
      expect(audioState.getSimulatedAudioMediaRequests()).toBe(2);
      const audioSource = await page.locator('audio').evaluate(element => (element as HTMLAudioElement).currentSrc);
      expect(audioSource).toMatch(/^blob:/);
      await expect(page.locator('audio[controls]')).toHaveCount(0);

      await playButton.click();
      const pauseButton = page.getByRole('button', { name: 'Pausar áudio', exact: true });
      await expect(pauseButton).toBeVisible();
      await pauseButton.click();
      await expect(page.getByRole('button', { name: 'Reproduzir áudio', exact: true })).toBeVisible();

      await page.getByRole('button', { name: 'Velocidade 1x', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Velocidade 1.5x', exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Velocidade 1.5x', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Velocidade 2x', exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Velocidade 2x', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Velocidade 1x', exact: true })).toBeVisible();

      await attachmentsButton.click();
      const attachmentMenu = page.getByRole('menu', { name: 'Anexos e catálogo', exact: true });
      await expect(attachmentMenu.getByRole('menuitem', { name: /Catálogo de produtos/ })).toBeVisible();
      await expect(attachmentMenu.getByRole('menuitem', { name: /Fotos e vídeos/ })).toBeVisible();
      await expect(attachmentMenu.getByRole('menuitem', { name: /Documentos e áudio/ })).toBeVisible();
      await attachmentsButton.click();

      const chatPanel = history.locator('..');
      await chatPanel.locator('h3').first().evaluate(element => { element.textContent = 'Cliente de teste'; });
      await chatPanel.screenshot({ path: test.info().outputPath('central-compositor-corrigido.png') });

      const timelineScroll = await history.evaluate(element => {
        const maxScroll = element.scrollHeight - element.clientHeight;
        element.scrollTop = Math.max(25, Math.floor(maxScroll / 2));
        return { scrollTop: element.scrollTop, maxScroll };
      });
      expect(timelineScroll.maxScroll).toBeGreaterThan(0);
      expect(timelineScroll.scrollTop).toBeGreaterThan(24);
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(page.getByRole('button', { name: 'Voltar para a lista', exact: true })).toBeVisible();
      await expect(composer).toBeVisible();
      await expect(attachmentsButton).toBeVisible();
      const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(mobileOverflow, 'A Central não deve criar rolagem horizontal no celular.').toBe(false);
      const mobileComposerBox = await composer.boundingBox();
      expect(mobileComposerBox).not.toBeNull();
      expect(mobileComposerBox!.y + mobileComposerBox!.height).toBeLessThanOrEqual(844);
      test.info().annotations.push({ type: 'audio-player-browser-synthetic', description: 'Chromium exibiu 80 mensagens sintéticas no histórico; falha de transporte da mídia foi simulada, o texto de erro localizado e a repetição bem-sucedida foram conferidos. Compositor, rolagem interna, catálogo/anexos e viewport desktop/celular foram verificados. Nenhuma mensagem foi enviada, nenhum dado de negócio foi gravado e nenhuma chamada real à Meta foi feita.' });
      console.info('[support-readonly] Histórico longo, falha/repetição de mídia, compositor e anexos conferidos em desktop e celular, sem escritas de negócio.');
    }

    if (verifyRealAudioMedia) {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto('http://localhost:5173/atendimento');
      const list = page.getByRole('region', { name: 'Lista de conversas', exact: true });
      await expect(page.getByTestId('customer-support-layout')).toBeVisible();
      await expect(list).toBeVisible();
      const conversation = page.locator(`[data-conversation-id="${realAudioConversationId}"]`);
      await expect(conversation, 'A conversa de áudio autorizada deve estar na página atual da Inbox.').toBeVisible({ timeout: 15_000 });
      const mediaResponsePromise = page.waitForResponse((response) => {
        const url = new URL(response.url());
        return response.request().method() === 'GET' && url.pathname === '/api/whatsapp-media'
          && url.searchParams.get('id') === realAudioMediaId;
      }, { timeout: 30_000 });
      await conversation.click();
      const mediaResponse = await mediaResponsePromise;
      expect(mediaResponse.status(), 'A API protegida deve carregar a mídia real da Meta.').toBe(200);
      await expect(page.getByRole('button', { name: 'Reproduzir áudio', exact: true })).toBeVisible({ timeout: 15_000 });
      const audio = page.locator('audio');
      await expect.poll(() => audio.evaluate((element) => (element as HTMLAudioElement).duration), { timeout: 15_000 })
        .toBeGreaterThan(0);
      const audioState = await audio.evaluate((element) => {
        const player = element as HTMLAudioElement;
        return { source: player.currentSrc, paused: player.paused, currentTime: player.currentTime, duration: player.duration };
      });
      expect(audioState.source).toMatch(/^blob:/);
      expect(audioState.paused).toBe(true);
      expect(audioState.currentTime).toBe(0);
      await expect(page.locator('audio[controls]')).toHaveCount(0);
      await expect.poll(() => audioState.getBlockedRealAudioReadReceipts(), { timeout: 5_000 }).toBeGreaterThan(0);
      console.info(`[support-readonly] Mídia real carregada pela UI: HTTP ${mediaResponse.status()}, duração ${Math.round(audioState.duration)}s; reprodução não iniciada e confirmação de leitura bloqueada.`);
      test.info().annotations.push({ type: 'audio-real-read-only', description: 'Conversa existente selecionada pela UI; mídia Meta retornou HTTP 200, player recebeu blob e metadados sem iniciar reprodução. PATCH de confirmação de leitura foi bloqueado pelo guard de rede.' });
    }
}
