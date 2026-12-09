import { describe, expect, it, vi } from 'vitest';
import { dispatchWhatsAppGraphMessage } from './whatsappSupportMetaTransport';

describe('whatsappSupportMetaTransport', () => {
  it('classifica falha de transporte como uncertain com log estruturado', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchMeta = vi.fn().mockRejectedValue(new Error('network down')) as unknown as typeof fetch;

    const result = await dispatchWhatsAppGraphMessage({
      fetchMeta,
      graphVersion: 'v26.0',
      phoneNumberId: '12345',
      accessToken: 'token',
      graphPayload: { to: '5541999999999' },
      hasNativeProducts: false,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.quotaStatus).toBe('uncertain');
      expect(result.outcomeUncertain).toBe(true);
      expect(result.revertSuggestion).toBe(false);
    }
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it('retorna erro específico da Meta 131047 e marca sugestão para reversão', async () => {
    const fetchMeta = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 131047 } }), { status: 400 }),
    ) as unknown as typeof fetch;

    const result = await dispatchWhatsAppGraphMessage({
      fetchMeta,
      graphVersion: 'v26.0',
      phoneNumberId: '12345',
      accessToken: 'token',
      graphPayload: { to: '5541999999999' },
      hasNativeProducts: false,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.httpStatus).toBe(422);
      expect(result.quotaStatus).toBe('failed');
      expect(result.revertSuggestion).toBe(true);
    }
  });
});
