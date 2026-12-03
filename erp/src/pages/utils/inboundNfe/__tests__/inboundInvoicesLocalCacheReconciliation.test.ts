import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { InboundInvoice } from '../types/inboundNfeTypes';

const mocks = vi.hoisted(() => ({ from: vi.fn(), select: vi.fn(), or: vi.fn(), abortSignal: vi.fn() }));
vi.mock('../../supabaseConfig', () => ({ supabase: { from: mocks.from } }));

import { findLocalOnlyInboundInvoices } from '../services/inboundInvoicesLocalCacheReconciliation';

const key = '41261012ABC34501DE35550010000001061705367136';
const invoice = (id: string, nfeKey = '') => ({ id, nfeKey }) as InboundInvoice;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.from.mockReturnValue({ select: mocks.select });
  mocks.select.mockReturnValue({ or: mocks.or });
  mocks.or.mockReturnValue({ abortSignal: mocks.abortSignal });
  mocks.abortSignal.mockResolvedValue({ data: [], error: null });
});

describe('reconciliação do cache de NFs de entrada', () => {
  it('descarta cópias já existentes em outra página e preserva notas apenas locais', async () => {
    const current = invoice('10000000-0000-4000-8000-000000000001');
    const savedElsewhere = invoice('10000000-0000-4000-8000-000000000002');
    const oldKeyCopy = invoice('legacy', key.toLowerCase().replace(/(.{4})/g, '$1 '));
    const localOnly = invoice('10000000-0000-4000-8000-000000000003');
    mocks.abortSignal.mockResolvedValue({
      data: [
        { id: savedElsewhere.id, chave_acesso: null },
        { id: '10000000-0000-4000-8000-000000000004', chave_acesso: key },
      ],
      error: null,
    });

    const result = await findLocalOnlyInboundInvoices(
      [current, savedElsewhere, oldKeyCopy, localOnly, localOnly],
      [current],
    );

    expect(result).toEqual([localOnly]);
    expect(mocks.select).toHaveBeenCalledWith('id,chave_acesso');
    expect(mocks.or).toHaveBeenCalledOnce();
    expect(mocks.or.mock.calls[0][0]).toContain(key);
    expect(mocks.or.mock.calls[0][0]).not.toContain(current.id);
  });

  it('não consulta o servidor quando as cópias já estão na página atual', async () => {
    const current = invoice('10000000-0000-4000-8000-000000000001', key);
    expect(await findLocalOnlyInboundInvoices([current], [current])).toEqual([]);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it('não considera notas locais confirmadas quando a consulta falha', async () => {
    mocks.abortSignal.mockResolvedValue({ data: null, error: new Error('consulta indisponível') });
    await expect(findLocalOnlyInboundInvoices(
      [invoice('10000000-0000-4000-8000-000000000002')], [],
    )).rejects.toThrow('consulta indisponível');
  });

  it('rejeita uma resposta sem lista de identificadores', async () => {
    mocks.abortSignal.mockResolvedValue({ data: null, error: null });
    await expect(findLocalOnlyInboundInvoices(
      [invoice('10000000-0000-4000-8000-000000000002')], [],
    )).rejects.toThrow('não foi confirmada');
  });

  it('divide a conferência de muitas cópias em lotes', async () => {
    const local = Array.from({ length: 41 }, (_, index) =>
      invoice(`10000000-0000-4000-8000-${String(index).padStart(12, '0')}`)
    );
    expect(await findLocalOnlyInboundInvoices(local, [])).toHaveLength(41);
    expect(mocks.or).toHaveBeenCalledTimes(2);
  });
});
