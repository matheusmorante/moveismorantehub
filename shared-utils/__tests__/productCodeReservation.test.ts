import { afterEach, describe, expect, it, vi } from 'vitest';
import { readReservedProductCode } from '../products/core/productCodeReservation';

describe('confirmação da reserva de código', () => {
  afterEach(() => vi.useRealTimers());

  it('aceita códigos sequenciais com seis ou mais dígitos', async () => {
    await expect(readReservedProductCode(Promise.resolve({ data: '1000000', error: null }), 'test'))
      .resolves.toBe('1000000');
  });

  it.each([null, '', '123', '000123-X', 123])('recusa resposta inválida: %s', async (data) => {
    await expect(readReservedProductCode(Promise.resolve({ data, error: null }), 'test'))
      .rejects.toThrow('Não foi possível reservar');
  });

  it('libera o fluxo com erro seguro quando a reserva não responde', async () => {
    vi.useFakeTimers();
    const pending = readReservedProductCode(new Promise(() => {}), 'test');
    const assertion = expect(pending).rejects.toThrow('Não foi possível reservar');
    await vi.advanceTimersByTimeAsync(10_000);
    await assertion;
  });
});
