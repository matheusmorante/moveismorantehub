import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import type { FiscalDatabase } from '../../../../../../api/nfe/fiscalDatabaseTypes';
import type { FiscalSnapshotCandidate } from '../../../../../../api/nfe/fiscalSnapshot';
import { loadNormalSaleInputs } from '../../../../../../api/nfe/normal-sale/inputLoader';
import { resolveLegacyItemFiscal } from '../../../../../../api/nfe/normal-sale/legacyItemFiscalSource';
import {
  normalSaleContributionSettingsId,
  resolveNormalSaleContribution,
} from '../../../../../../api/nfe/simplesNormalSaleContribution';

const paymentFeeVoutroSettingsId = 'fiscal_decision_payment_fee_voutro_v1';

const contribution = () => ({
  scope: { models: ['55', '65'], operation: 'normal_sale', issuerCrt: '1' },
  pis: { cst: '99', base: 0, rate: 0, value: 0 },
  cofins: { cst: '99', base: 0, rate: 0, value: 0 },
  confirmedAt: '2026-09-01T00:00:00Z',
  confirmedBy: 'TEST_UNIT_SHARED_DECISION',
});

const facts = (): FiscalSnapshotCandidate => ({
  schemaVersion: 1,
  capturedAt: '2026-09-30T13:00:00Z',
  order: {
    id: 'TEST_UNIT_INPUTS',
    type: 'sale',
    status: 'fulfilled',
    version: 1,
    updatedAt: '2026-09-30T12:00:00Z',
    data: {
      items: [{ quantity: 1, description: 'TEST_UNIT', unitPrice: 1 }],
      customerData: { id: 'TEST_UNIT_CUSTOMER' },
    },
  },
  issuerProfile: { companyCRT: '1', companyUF: 'PR' },
  emissionRequest: {
    id: 'e1eefc8b-37fe-444c-bb2d-8b77dc0a84d1',
    environment: 2,
    itemFiscalSelections: {
      '1': { ncm: '94036000', cfop: '5102', origem: '0', cest: '', csosn: '102' },
    },
  },
});

function database(includeDecision: boolean, paymentFeeDecision: Record<string, string> | null = null) {
  const requestedSettings = vi.fn();
  const from = vi.fn((table: string) => ({
    select: vi.fn(() => ({
      eq: vi.fn(() => ({
        maybeSingle: vi.fn(async () => ({
          error: null,
          data: {
            id: 'TEST_UNIT_CUSTOMER',
            full_name: 'TEST_UNIT',
            cpf_cnpj: null,
            address: null,
            rg_ie: null,
            person_type_pf_pj: 'PF',
            deleted: false,
          },
        })),
      })),
      in: vi.fn(async (_field: string, ids: string[]) => {
        if (table === 'settings') {
          requestedSettings(ids);
          return {
            error: null,
            data: [
              ...(includeDecision ? [{ id: normalSaleContributionSettingsId(), data: contribution() }] : []),
              ...(paymentFeeDecision ? [{ id: paymentFeeVoutroSettingsId, data: paymentFeeDecision }] : []),
            ],
          };
        }
        return {
          error: null,
          data:
            table === 'ncms'
              ? [
                  {
                    code: '94036000',
                    active: true,
                    is_active: true,
                    start_date: null,
                    end_date: null,
                  },
                ]
              : [],
        };
      }),
    })),
  }));
  const rpc = vi.fn();
  return { db: { from, rpc } as unknown as SupabaseClient<FiscalDatabase>, requestedSettings, from, rpc };
}

describe('carregamento da decisão de venda normal', () => {
  it('busca uma decisão compartilhada e valida separadamente os dois modelos', async () => {
    const { db, requestedSettings, from } = database(true);
    const candidate = facts();
    await loadNormalSaleInputs(db, candidate, { fiscalDefaults: { pisCst: '99' } });
    expect(requestedSettings).toHaveBeenCalledWith([
      normalSaleContributionSettingsId(),
    ]);
    expect(resolveNormalSaleContribution(candidate.fiscalInputs!, '55').confirmedBy).toBe(
      'TEST_UNIT_SHARED_DECISION'
    );
    expect(resolveNormalSaleContribution(candidate.fiscalInputs!, '65').confirmedBy).toBe(
      'TEST_UNIT_SHARED_DECISION'
    );
    expect(from).not.toHaveBeenCalledWith('services');
    expect(candidate.fiscalInputs).not.toHaveProperty('services');
    expect(candidate.fiscalInputs).not.toHaveProperty('paymentFeeDecision');
  });
  it('não injeta configuração auxiliar de taxa no snapshot fiscal', async () => {
    const feeDecision = { decisionId: paymentFeeVoutroSettingsId, confirmedBy: 'TEST_UNIT_APPROVAL' };
    const { db } = database(true, feeDecision);
    const candidate = facts();
    await loadNormalSaleInputs(db, candidate, {});
    expect(candidate.fiscalInputs).not.toHaveProperty('paymentFeeDecision');
  });
  it('bloqueia ambos os modelos quando falta a decisão compartilhada', async () => {
    const { db } = database(false);
    const candidate = facts();
    await loadNormalSaleInputs(db, candidate, {});
    for (const model of ['55', '65'] as const) {
      expect(() => resolveNormalSaleContribution(candidate.fiscalInputs!, model)).toThrow(
        'CONTRIBUTION_MODEL_SCOPE_REQUIRED'
      );
    }
  });

  it('não consulta cadastro de cliente quando o pedido não tem cliente vinculado', async () => {
    const { db, from } = database(true);
    const candidate = facts();
    candidate.order.data.customerData = {};

    await loadNormalSaleInputs(db, candidate, {});

    expect(from).not.toHaveBeenCalledWith('people');
    expect(candidate.fiscalInputs?.customer).toEqual({});
  });

  it('captura unidade e variação de item legado somente no snapshot da nota', async () => {
    const { db, rpc } = database(true);
    const candidate = facts();
    const productId = '39f432e7-13ec-4a0f-8f62-5f16a95b6d59';
    const line = {
      productId, variationId: 'variation-1', quantity: 2, unitPrice: 350,
      fiscal: { ncm: '94036000' },
    };
    candidate.order.data.items = [line];
    const original = structuredClone(candidate.order.data);
    const legacyItemCatalog = {
      [`${productId}:variation-1`]: {
        unit: 'CX',
        fiscal: { origem: '0' },
        variationFiscal: { origem: '2' },
      },
    };
    rpc.mockResolvedValue({ data: legacyItemCatalog, error: null });

    await loadNormalSaleInputs(db, candidate, {});

    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('capture_nfe_sale_legacy_catalog', { p_order_id: candidate.order.id });
    expect(candidate.order.data).toEqual(original);
    expect(candidate.fiscalInputs?.legacyItemCatalog).toEqual(legacyItemCatalog);
    expect(resolveLegacyItemFiscal(line, candidate.fiscalInputs)).toMatchObject({
      commercialUnit: 'CX', taxableUnit: 'CX', origem: '2', ncm: '94036000',
    });
    expect(resolveLegacyItemFiscal(line, {})).toBeUndefined();
    expect(resolveLegacyItemFiscal(line, { legacyItemCatalog: {} })).toBeUndefined();
  });
});
