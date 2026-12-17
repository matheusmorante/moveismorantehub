// @vitest-environment happy-dom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCustomerSupportConversations } from '../hooks/useCustomerSupportConversations';
import { useCustomerSupportMessages } from '../hooks/useCustomerSupportMessages';
import { useCustomerSupportPageController } from '../hooks/useCustomerSupportPageController';
import type { WhatsAppConversation, WhatsAppMessage } from '../types';

const mocks = vi.hoisted(() => ({ fetchConversations: vi.fn(), fetchConversationCounts: vi.fn(),
  fetchChanges: vi.fn(), fetchContext: vi.fn(),
  fetchConversationMessages: vi.fn(), fetchPreviousConversationMessages: vi.fn(), fetchConversationReplyTarget: vi.fn(), markConversationAsRead: vi.fn(),
  messageListener: undefined as undefined | ((payload: any) => unknown) }));
vi.mock('@/pages/utils/customerSupport/query/customerSupportService', () => ({ fetchConversations: mocks.fetchConversations,
  fetchInitialConversationMessagePage: async (...args: any[]) => ({ messages: await mocks.fetchConversationMessages(...args), watermark: '2026-11-04T12:00:00Z' }),
  fetchConversationMessageChanges: mocks.fetchChanges,
  fetchConversationMessageContext: mocks.fetchContext,
  fetchConversationCounts: mocks.fetchConversationCounts, fetchConversationMessages: mocks.fetchConversationMessages,
  fetchPreviousConversationMessages: mocks.fetchPreviousConversationMessages, markConversationAsRead: mocks.markConversationAsRead,
  fetchConversationReplyTarget: mocks.fetchConversationReplyTarget,
  mapRowToMessage: (row: unknown) => row }));
vi.mock('@/pages/utils/supabaseConfig', () => ({ supabase: {
  channel: () => ({ on(_event: string, filter: { table?: string; event?: string }, callback: (payload: any) => unknown) {
    if (filter.table === 'whatsapp_messages' || filter.event === 'whatsapp_message') {
      mocks.messageListener = callback;
    }
    return this;
  }, subscribe() { return this; } }), removeChannel: vi.fn(),
} }));
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'operator' }, profile: { role: 'administrator' }, isAdministrator: true }),
}));
vi.mock('@/pages/utils/auth/permissionService', () => ({ canPerform: () => true }));
vi.mock('@/pages/utils/auth/accessRoles', () => ({ getProfileRoles: () => ['administrator'] }));
vi.mock('../hooks/useWhatsAppAiAgentSwitch', () => ({
  useWhatsAppAiAgentSwitch: () => ({ isAiAgentEnabled: false, isAgentStatusKnown: true, isTogglingAiAgent: false, handleToggleAiAgent: vi.fn() }),
}));
vi.mock('../hooks/useCustomerSupportPanelLayout', () => ({
  useCustomerSupportPanelLayout: () => ({ isMobileViewport: false, setIsMobileInboxOpen: vi.fn(), setIsConversationSidebarOpen: vi.fn() }),
}));
vi.mock('../hooks/useCustomerSupportAgents', () => ({
  useCustomerSupportAgents: () => ({ activeAgentId: null, setActiveAgentId: vi.fn(), agents: [], reloadAgents: vi.fn() }),
}));
vi.mock('../hooks/pageController/useCustomerSupportFolderManagement', () => ({
  useCustomerSupportFolderManagement: () => ({ folders: [], selectedFolder: null, handleDeleteFolder: vi.fn() }),
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((callback) => { resolve = callback; });
  return { promise, resolve };
}
const conversation = (id = 'a') => ({ id, unreadCount: 0 } as WhatsAppConversation);
const messages = (count: number, prefix = 'message') => Array.from({ length: count }, (_, index) => ({
  id: `${prefix}-${index}`, conversationId: 'a', timestamp: `2026-10-21T12:${String(index).padStart(2, '0')}:00Z`,
} as WhatsAppMessage));
beforeEach(() => {
  mocks.fetchChanges.mockResolvedValue({ messages: [], watermark: '2026-11-04T12:00:30Z' });
  mocks.fetchConversations.mockResolvedValue({ conversations: Array.from({ length: 50 }, (_, index) => conversation(`a-${index}`)), totalCount: 51 });
  mocks.fetchConversationCounts.mockResolvedValue({ all: 51, mine: 0, unassigned: 0, unread: 0 });
  mocks.fetchConversationMessages.mockResolvedValue(messages(80));
  mocks.fetchPreviousConversationMessages.mockResolvedValue([]);
  mocks.markConversationAsRead.mockResolvedValue(true);
  mocks.messageListener = undefined;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.resetAllMocks(); });

describe('Paginação da Inbox', () => {
  it('carrega as mensagens da conversa selecionada e limpa o histórico ao voltar ao teste de IA', async () => {
    mocks.fetchConversationMessages.mockResolvedValueOnce(
      messages(2, 'cliente').map((message) => ({ ...message, conversationId: 'cliente-a' }))
    );
    const { result } = renderHook(() => useCustomerSupportPageController());
    await waitFor(() => expect(result.current.isLoadingConversations).toBe(false));
    const selected = conversation('cliente-a');
    act(() => result.current.handleSelectConversation(selected));
    await waitFor(() => expect(mocks.fetchConversationMessages).toHaveBeenCalledWith(expect.anything(), 'cliente-a', 80));
    await waitFor(() => expect(result.current.messages.map((message) => message.id)).toEqual(['cliente-0', 'cliente-1']));
    act(() => result.current.setSelectedConversation(null));
    await waitFor(() => expect(result.current.messages).toHaveLength(0));
  });

  it('resolve citações só na conversa ativa e injeta a origem na timeline ao saltar', async () => {
    const source = { id: 'source', conversationId: 'a', timestamp: '2026-10-21T11:00:00Z' } as WhatsAppMessage;
    mocks.fetchConversationReplyTarget.mockResolvedValue(source);
    mocks.fetchContext.mockResolvedValueOnce({ messages: [source], hasOlderMessages: true });
    mocks.fetchConversationMessages.mockResolvedValueOnce(messages(5));
    const { result } = renderHook(() => useCustomerSupportMessages({
      selectedConversation: conversation('a'), 
    }));
    await waitFor(() => expect(result.current.messages).toHaveLength(5));

    let resolved!: WhatsAppMessage | null;
    await act(async () => {
      resolved = await result.current.resolveReplyTarget({ conversationId: 'a', messageId: null, apiMessageId: 'wamid.source' });
    });
    expect(resolved).toBe(source);
    await act(async () => { await result.current.resolveReplyTarget({ conversationId: 'other', messageId: null, apiMessageId: 'wamid.source' }); });
    expect(mocks.fetchConversationReplyTarget).toHaveBeenCalledTimes(1);
    act(() => result.current.jumpToMessage(source, { reuseResolvedTarget: true }));
    await waitFor(() => expect(result.current.messages.some((message) => message.id === 'source')).toBe(true));
    expect(mocks.fetchContext).toHaveBeenCalledWith(expect.anything(), 'a', 'source', 10, source);
    expect(result.current.jumpToMessageId).toBe('source');
    expect(result.current.hasOlderMessages).toBe(true);
  });

  it('preserva dados comerciais carregados após falha de refresh e recupera ao repetir', async () => {
    const confirmed = { ...conversation('commercial'), customer: { id: 'customer-unit', fullName: 'Cliente unitário' }, orders: [{}, {}] } as WhatsAppConversation;
    mocks.fetchConversations.mockResolvedValueOnce({ conversations: [confirmed], totalCount: 1 });
    const { result } = renderHook(() => useCustomerSupportConversations({ canViewCommercialInfo: true }));
    await waitFor(() => expect(result.current.isLoadingConversations).toBe(false));
    act(() => result.current.setSelectedConversation(result.current.conversations[0]));
    const error = 'Não foi possível carregar os dados comerciais das conversas. Tente atualizar a lista.';
    mocks.fetchConversations.mockRejectedValueOnce(new Error(error));
    await act(() => result.current.loadConversations(true));
    expect(result.current.conversationsError).toBe(error);
    expect(result.current.conversations[0].orders).toHaveLength(2);
    expect(result.current.selectedConversation?.customer?.fullName).toBe('Cliente unitário');
    expect(result.current.isRefreshingConversations).toBe(false);
    mocks.fetchConversations.mockResolvedValueOnce({ conversations: [{ ...confirmed, orders: [{}, {}, {}] }], totalCount: 1 });
    await act(() => result.current.loadConversations(true));
    expect(result.current.conversationsError).toBe('');
    expect(result.current.selectedConversation?.orders).toHaveLength(3);
  });

  it('uma atualização automática durante a abertura não invalida a consulta que libera o loading', async () => {
    const initial = deferred<{ conversations: WhatsAppConversation[]; totalCount: number }>();
    mocks.fetchConversations.mockReturnValueOnce(initial.promise);
    const { result } = renderHook(() => useCustomerSupportConversations({}));
    expect(result.current.isLoadingConversations).toBe(true);
    await act(() => result.current.loadConversations(true));
    await act(async () => { initial.resolve({ conversations: [conversation('initial')], totalCount: 1 }); });
    expect(result.current.isLoadingConversations).toBe(false);
    expect(result.current.conversations.map(row => row.id)).toEqual(['initial']);
    expect(mocks.fetchConversations).toHaveBeenCalledTimes(1);
  });

  it('não sobrepõe consultas automáticas enquanto as contagens ainda estão pendentes', async () => {
    const counts = deferred<{ all: number; mine: number; unassigned: number; unread: number }>();
    mocks.fetchConversationCounts.mockReturnValueOnce(counts.promise);
    const { result } = renderHook(() => useCustomerSupportConversations({}));
    await waitFor(() => expect(result.current.conversations).toHaveLength(50));
    await act(() => result.current.loadConversations(true));
    await act(async () => { counts.resolve({ all: 51, mine: 0, unassigned: 0, unread: 0 }); });
    expect(mocks.fetchConversations).toHaveBeenCalledTimes(1);
    expect(result.current.isLoadingConversations).toBe(false);
    expect(result.current.isRefreshingConversations).toBe(false);
  });

  it('uma resposta de atualização anterior não descarta a próxima página carregada pelo usuário', async () => {
    const refresh = deferred<{ conversations: WhatsAppConversation[]; totalCount: number }>();
    const { result } = renderHook(() => useCustomerSupportConversations({}));
    await waitFor(() => expect(result.current.isLoadingConversations).toBe(false));
    mocks.fetchConversations.mockReturnValueOnce(refresh.promise);
    let refreshing!: Promise<void>;
    act(() => { refreshing = result.current.loadConversations(true); });
    mocks.fetchConversations.mockResolvedValueOnce({ conversations: [conversation('page-two')], totalCount: 51 });
    await act(() => result.current.loadMoreConversations());
    expect(result.current.conversations).toHaveLength(51);
    await act(async () => { refresh.resolve({ conversations: [conversation('stale-refresh')], totalCount: 51 }); await refreshing; });
    expect(result.current.conversations).toHaveLength(51);
    expect(result.current.conversations.at(-1)?.id).toBe('page-two');
    expect(result.current.hasMoreConversations).toBe(false);
    expect(result.current.isRefreshingConversations).toBe(false);
  });

  it('uma resposta do filtro antigo não libera nova consulta sobre o filtro atual ainda pendente', async () => {
    const old = deferred<{ conversations: WhatsAppConversation[]; totalCount: number }>();
    const next = deferred<{ conversations: WhatsAppConversation[]; totalCount: number }>();
    mocks.fetchConversations.mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
    const { result, rerender } = renderHook(({ agentId }) => useCustomerSupportConversations({ agentId }), { initialProps: { agentId: 'old' } });
    rerender({ agentId: 'next' });
    await act(async () => { old.resolve({ conversations: [conversation('old')], totalCount: 1 }); });
    await act(() => result.current.loadConversations(true));
    await act(async () => { next.resolve({ conversations: [conversation('next')], totalCount: 1 }); });
    expect(mocks.fetchConversations).toHaveBeenCalledTimes(2);
    expect(result.current.conversations.map(row => row.id)).toEqual(['next']);
    expect(result.current.isLoadingConversations).toBe(false);
  });

  it('descarta a segunda página do filtro antigo ao trocar atendente', async () => {
    const stale = deferred<{ conversations: WhatsAppConversation[]; totalCount: number }>();
    const { result, rerender } = renderHook(({ agentId }) => useCustomerSupportConversations({ agentId }), { initialProps: { agentId: 'agent-a' } });
    await waitFor(() => expect(result.current.conversations).toHaveLength(50));
    mocks.fetchConversations.mockReturnValueOnce(stale.promise);
    let loading!: Promise<void>;
    act(() => { loading = result.current.loadMoreConversations(); });
    mocks.fetchConversations.mockResolvedValue({ conversations: [conversation('agent-b-result')], totalCount: 1 });
    rerender({ agentId: 'agent-b' });
    await waitFor(() => expect(result.current.conversations[0]?.id).toBe('agent-b-result'));
    await act(async () => { stale.resolve({ conversations: [conversation('old-page')], totalCount: 51 }); await loading; });
    expect(result.current.conversations.map((row) => row.id)).toEqual(['agent-b-result']);
    expect(result.current.totalCount).toBe(1);
    expect(result.current.isLoadingMore).toBe(false);
  });

  it('impede duas cargas simultâneas da mesma página e atualiza o total para zero', async () => {
    const pending = deferred<{ conversations: WhatsAppConversation[]; totalCount: number }>();
    const { result } = renderHook(() => useCustomerSupportConversations({}));
    await waitFor(() => expect(result.current.conversations).toHaveLength(50));
    mocks.fetchConversations.mockReturnValueOnce(pending.promise);
    let first!: Promise<void>;
    act(() => { first = result.current.loadMoreConversations(); void result.current.loadMoreConversations(); });
    expect(mocks.fetchConversations).toHaveBeenCalledTimes(2);
    mocks.fetchConversations.mockResolvedValueOnce({ conversations: [], totalCount: 0 });
    await act(async () => { pending.resolve({ conversations: [], totalCount: 0 }); await first; });
    expect(result.current.totalCount).toBe(0);
    expect(result.current.conversations).toHaveLength(0);
    expect(result.current.hasMoreConversations).toBe(false);
  });

  it('preserva a lista e informa falha ao carregar a próxima página', async () => {
    const { result } = renderHook(() => useCustomerSupportConversations({}));
    await waitFor(() => expect(result.current.conversations).toHaveLength(50));
    mocks.fetchConversations.mockRejectedValueOnce(new Error('Falha na consulta.'));
    await act(() => result.current.loadMoreConversations());
    expect(result.current.conversations).toHaveLength(50);
    expect(result.current.conversationsError).toBe('Falha na consulta.');
    expect(result.current.hasMoreConversations).toBe(true);
    expect(result.current.isLoadingMore).toBe(false);
  });
});

describe('Paginação do histórico', () => {
  it('preserva a continuidade do histórico ao saltar das últimas m121–m200 para a citação m20', async () => {
    const history = Array.from({ length: 200 }, (_, index) => ({
      id: `m${String(index + 1).padStart(3, '0')}`,
      conversationId: 'a',
      timestamp: new Date(Date.UTC(2026, 9, 21, 0, index)).toISOString(),
    } as WhatsAppMessage));
    mocks.fetchConversationMessages.mockResolvedValue(history.slice(120));
    mocks.fetchPreviousConversationMessages.mockImplementation(async (_client, _conversationId, before, limit) =>
      history.filter((message) => message.timestamp < before.timestamp
        || (message.timestamp === before.timestamp && message.id < before.id)).slice(-limit)
    );
    const { result } = renderHook(() => useCustomerSupportMessages({
      selectedConversation: conversation(), 
    }));
    await waitFor(() => expect(result.current.messages).toHaveLength(80));

    mocks.fetchContext.mockResolvedValueOnce({ messages: [history[19]], hasOlderMessages: true });
    await act(async () => { result.current.jumpToMessage(history[19]); });
    expect(result.current.jumpToMessageId).toBe('m020');
    expect(result.current.messages[0].id).toBe('m020');
    await act(() => result.current.refreshMessages());
    await act(() => result.current.loadOlderMessages());
    expect(mocks.fetchPreviousConversationMessages).toHaveBeenLastCalledWith(expect.anything(), 'a', {
      timestamp: history[120].timestamp, id: 'm121',
    }, 50);
    expect(result.current.messages.map((message) => message.id))
      .toEqual([history[19], ...history.slice(70)].map((message) => message.id));
    expect(result.current.hasOlderMessages).toBe(true);

    await act(() => result.current.loadOlderMessages());
    expect(mocks.fetchPreviousConversationMessages).toHaveBeenLastCalledWith(expect.anything(), 'a', {
      timestamp: history[70].timestamp, id: 'm071',
    }, 50);
    await act(() => result.current.loadOlderMessages());
    expect(mocks.fetchPreviousConversationMessages).toHaveBeenLastCalledWith(expect.anything(), 'a', {
      timestamp: history[20].timestamp, id: 'm021',
    }, 50);
    expect(result.current.messages.map((message) => message.id)).toEqual(history.map((message) => message.id));
    expect(result.current.hasOlderMessages).toBe(false);
  });

  it('não usa o cursor anterior enquanto a nova conversa ainda carrega o histórico inicial', async () => {
    const nextHistory = deferred<WhatsAppMessage[]>();
    const { result, rerender } = renderHook(({ id }) => useCustomerSupportMessages({
      selectedConversation: conversation(id), 
    }), { initialProps: { id: 'a' } });
    await waitFor(() => expect(result.current.messages).toHaveLength(80));
    expect(result.current.hasOlderMessages).toBe(true);

    mocks.fetchConversationMessages.mockReturnValueOnce(nextHistory.promise);
    rerender({ id: 'b' });
    expect(result.current.hasOlderMessages).toBe(false);
    await act(async () => { expect(await result.current.loadOlderMessages()).toBe(0); });
    expect(mocks.fetchPreviousConversationMessages).not.toHaveBeenCalled();

    await act(async () => {
      nextHistory.resolve(messages(80).map((message) => ({ ...message, conversationId: 'b' })));
    });
    await waitFor(() => expect(result.current.messages).toHaveLength(80));
    expect(result.current.hasOlderMessages).toBe(true);
  });

  it('atualiza mensagens não lidas sem marcar a conversa como lida automaticamente', async () => {
    const { result, rerender } = renderHook(({ unreadCount }) => useCustomerSupportMessages({
      selectedConversation: { ...conversation(), unreadCount },
    }), { initialProps: { unreadCount: 0 } });
    await waitFor(() => expect(result.current.messages).toHaveLength(80));
    rerender({ unreadCount: 2 });
    await act(() => result.current.refreshMessages());
    expect(mocks.fetchChanges).toHaveBeenCalledOnce();
    expect(mocks.markConversationAsRead).not.toHaveBeenCalled();
  });

  it('a sincronização usa o watermark confirmado e mantém o histórico após erro', async () => {
    const { result } = renderHook(() => useCustomerSupportMessages({ selectedConversation: conversation() }));
    await waitFor(() => expect(result.current.messages).toHaveLength(80));
    mocks.fetchChanges.mockRejectedValueOnce(new Error('Falha de rede.'));
    await act(() => result.current.refreshMessages());
    expect(result.current.messagesError).toBe('Falha de rede.');
    expect(result.current.messages).toHaveLength(80);
    await act(() => result.current.refreshMessages());
    expect(mocks.fetchChanges.mock.calls[1][2]).toBe('2026-11-04T12:00:00Z');
    expect(result.current.messagesError).toBe('');
  });

  it('recebe inclusões em tempo real sem efetuar escrita de leitura', async () => {
    const { result } = renderHook(() => useCustomerSupportMessages({ selectedConversation: conversation() }));
    await waitFor(() => expect(result.current.messages).toHaveLength(80));
    act(() => { void mocks.messageListener!({ eventType: 'INSERT', new: { ...messages(1, 'inbound')[0], direction: 'inbound' } }); });
    expect(result.current.messages.some(row => row.id === 'inbound-0')).toBe(true);
    expect(mocks.markConversationAsRead).not.toHaveBeenCalled();
  });

  it('ignora uma sincronização concluída após trocar a conversa', async () => {
    const pending = deferred<{ messages: WhatsAppMessage[]; watermark: string }>();
    const { result, rerender } = renderHook(({ id }) => useCustomerSupportMessages({
      selectedConversation: conversation(id),
    }), { initialProps: { id: 'a' } });
    await waitFor(() => expect(result.current.messages).toHaveLength(80));
    mocks.fetchChanges.mockReturnValueOnce(pending.promise);
    let syncing!: Promise<void>;
    act(() => { syncing = result.current.refreshMessages(); });
    rerender({ id: 'b' });
    await act(async () => { pending.resolve({ messages: messages(1, 'obsolete'), watermark: '2026-11-04T12:01:00Z' }); await syncing; });
    expect(result.current.messages.some(row => row.id === 'obsolete-0')).toBe(false);
  });

  it('não reabre o fim do histórico nem descarta mensagens antigas na atualização', async () => {
    const { result } = renderHook(() => useCustomerSupportMessages({ selectedConversation: conversation() }));
    await waitFor(() => expect(result.current.messages).toHaveLength(80));
    const older = [{ ...messages(1, 'older')[0], timestamp: '2026-10-20T10:00:00Z' }];
    mocks.fetchPreviousConversationMessages.mockResolvedValueOnce(older);
    await act(() => result.current.loadOlderMessages());
    expect(result.current.hasOlderMessages).toBe(false);
    expect(result.current.messages).toHaveLength(81);
    await act(() => result.current.refreshMessages());
    expect(result.current.hasOlderMessages).toBe(false);
    expect(result.current.messages.some((row) => row.id === 'older-0')).toBe(true);
    expect(result.current.messages).toHaveLength(81);
  });

  it('mantém o cursor e o histórico após erro, permitindo repetir a página', async () => {
    const { result } = renderHook(() => useCustomerSupportMessages({ selectedConversation: conversation() }));
    await waitFor(() => expect(result.current.messages).toHaveLength(80));
    mocks.fetchPreviousConversationMessages.mockRejectedValueOnce(new Error('Falha nas anteriores.'));
    await act(() => result.current.loadOlderMessages());
    expect(result.current.hasOlderMessages).toBe(true);
    expect(result.current.messages).toHaveLength(80);
    expect(result.current.messagesError).toBe('Falha nas anteriores.');
    await act(() => result.current.loadOlderMessages());
    expect(mocks.fetchPreviousConversationMessages).toHaveBeenCalledTimes(2);
    expect(result.current.hasOlderMessages).toBe(false);
  });

  it('descarta a resposta de uma abertura anterior da mesma conversa', async () => {
    const stale = deferred<WhatsAppMessage[]>();
    mocks.fetchConversationMessages.mockReturnValueOnce(stale.promise);
    const { result, rerender } = renderHook(({ id }) => useCustomerSupportMessages({ selectedConversation: conversation(id) }), { initialProps: { id: 'a' } });
    rerender({ id: 'b' });
    await waitFor(() => expect(result.current.messages).toHaveLength(80));
    rerender({ id: 'a' });
    await waitFor(() => expect(mocks.fetchConversationMessages).toHaveBeenCalledTimes(3));
    await act(async () => stale.resolve(messages(1, 'stale')));
    expect(result.current.messages).toHaveLength(80);
    expect(result.current.messages.some((row) => row.id === 'stale-0')).toBe(false);
    expect(result.current.isLoadingMessages).toBe(false);
  });

  it('recupera o estado de paginação quando a primeira consulta falha', async () => {
    mocks.fetchConversationMessages.mockRejectedValueOnce(new Error('Falha inicial.'));
    const { result } = renderHook(() => useCustomerSupportMessages({ selectedConversation: conversation() }));
    await waitFor(() => expect(result.current.messagesError).toBe('Falha inicial.'));
    expect(result.current.isLoadingMessages).toBe(false);
    await act(() => result.current.refreshMessages());
    expect(result.current.messages).toHaveLength(80);
    expect(result.current.hasOlderMessages).toBe(true);
    expect(result.current.messagesError).toBe('');
  });
});
