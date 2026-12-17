import { describe, expect, it } from 'vitest';
import {
  getNextInboundXmlConsultRetryAt,
  INBOUND_XML_CONSULT_RETRY_INTERVAL_MS,
  SEFAZ_DFE_AVAILABILITY_WINDOW_MS,
  selectPendingInboundXmlConsults,
} from '../../../../../../api/nfe/inboundXmlConsultQueue';

describe('selectPendingInboundXmlConsults', () => {
  it('selects only summaries with a registered Science and no recent key consultation', () => {
    const now = Date.parse('2026-12-17T18:00:00.000Z');
    const summaries = [
      { chave_acesso: '1'.repeat(44), ambiente: 1, data_emissao: '2026-12-16T10:00:00.000Z' },
      { chave_acesso: '2'.repeat(44), ambiente: 1, data_emissao: '2026-12-16T10:00:00.000Z' },
      { chave_acesso: '3'.repeat(44), ambiente: 2, data_emissao: '2026-12-16T10:00:00.000Z' },
    ];
    const manifestationEvents = [
      { access_key: '1'.repeat(44), environment: 1, status: 'registered' },
      { access_key: '2'.repeat(44), environment: 1, status: 'rejected' },
      { access_key: '3'.repeat(44), environment: 2, status: 'registered' },
    ];
    const consultedKeys = [
      { access_key: '3'.repeat(44), environment: 2, consulted_at: '2026-12-17T17:55:00.000Z', result: 'summary' },
    ];

    expect(selectPendingInboundXmlConsults(summaries, manifestationEvents, consultedKeys, now))
      .toEqual([summaries[0]]);
  });

  it('retries summary consultations after 15 minutes and skips invoices older than 90 days or without commercial data', () => {
    const now = Date.parse('2026-12-17T18:00:00.000Z');
    const recentDue = {
      chave_acesso: '1'.repeat(44),
      ambiente: 1,
      data_emissao: '2026-12-10T10:00:00.000Z',
    };
    const expiredInvoice = {
      chave_acesso: '2'.repeat(44),
      ambiente: 1,
      data_emissao: new Date(now - SEFAZ_DFE_AVAILABILITY_WINDOW_MS - 60_000).toISOString(),
    };
    const zeroedInvoice = {
      chave_acesso: '3'.repeat(44),
      ambiente: 1,
      data_emissao: '2026-12-15T10:00:00.000Z',
    };
    const manifestationEvents = [
      { access_key: recentDue.chave_acesso, environment: 1, status: 'registered' },
      { access_key: expiredInvoice.chave_acesso, environment: 1, status: 'registered' },
      { access_key: zeroedInvoice.chave_acesso, environment: 1, status: 'registered' },
    ];
    const consultedKeys = [
      {
        access_key: recentDue.chave_acesso,
        environment: 1,
        consulted_at: new Date(now - INBOUND_XML_CONSULT_RETRY_INTERVAL_MS - 1_000).toISOString(),
        result: 'summary',
      },
      {
        access_key: zeroedInvoice.chave_acesso,
        environment: 1,
        consulted_at: new Date(now - INBOUND_XML_CONSULT_RETRY_INTERVAL_MS - 1_000).toISOString(),
        result: 'full_without_commercial_data',
      },
    ];

    expect(
      selectPendingInboundXmlConsults([recentDue, expiredInvoice, zeroedInvoice], manifestationEvents, consultedKeys, now)
    ).toEqual([recentDue]);

    expect(
      getNextInboundXmlConsultRetryAt([expiredInvoice, zeroedInvoice], manifestationEvents, consultedKeys, now)
    ).toBeNull();
  });
});
