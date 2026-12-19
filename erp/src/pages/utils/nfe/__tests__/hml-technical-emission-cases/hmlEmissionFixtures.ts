import { vi } from 'vitest';
import type { FiscalSnapshotCandidate } from '../../../../../../../api/nfe/fiscalSnapshot';
import {
  HML_CSOSN_SETTINGS_ID,
  initialHmlCsosnConfiguration,
} from '../../../../../../../api/nfe/csosnPolicy';

const runId = 'TEST_AUT_f19b3e63-6f84-45ea-8c5f-39476d709a3d';
const requestId = 'f19b3e63-6f84-45ea-8c5f-39476d709a3d';
const hash = 'a'.repeat(64);
const candidate: FiscalSnapshotCandidate = {
  schemaVersion: 1,
  capturedAt: '2026-09-30T13:00:00.000Z',
  order: {
    id: runId,
    type: 'sale',
    status: 'draft',
    deleted: true,
    version: 1,
    updatedAt: '2026-09-30T12:00:00.000Z',
    data: {
      deleted: true,
      testRunId: runId,
      fiscalScenario: 'HML_TECHNICAL_V1',
      items: [
        {
          description: `PRODUTO ${runId}`,
          quantity: 1,
          unitPrice: 100,
          unitDiscount: 0,
          isTemporaryProduct: true,
        },
      ],
      payments: [],
      fiscalTestPayments: [{ method: 'pix', amount: 100 }],
      customerData: {
        fullName: `CLIENTE ${runId}`,
        cpfCnpj: '12345678909',
        fiscalAddress: {
          Logradouro: 'RUA TESTE',
          Numero: '10',
          Bairro: 'CENTRO',
          CMun: '4105805',
          XMun: 'COLOMBO',
          UF: 'PR',
          CEP: '83410270',
        },
      },
    },
  },
  issuerProfile: {
    companyCnpj: '12345678000195',
    companyName: 'EMPRESA HML',
    companyIE: '1234567850',
    companyCRT: '1',
    companyLogradouro: 'RUA TESTE',
    companyNumero: '10',
    companyBairro: 'CENTRO',
    companyCMun: '4105805',
    companyXMun: 'COLOMBO',
    companyUF: 'PR',
    companyCEP: '83410270',
  },
  emissionRequest: { id: requestId, environment: 2 },
};
const decision = {
  scope: { model: '55', operation: 'normal_sale', issuerCrt: '1' },
  pis: { cst: '99', base: 0, rate: 0, value: 0 },
  cofins: { cst: '99', base: 0, rate: 0, value: 0 },
  confirmedAt: '2026-09-01T00:00:00Z',
  confirmedBy: 'operator_instruction',
  productionApproved: false,
};
const command = { orderId: runId, environment: 2 as const, emissionRequestId: requestId };

function database() {
  const calls: Array<{ name: string; args: Record<string, unknown> }> = [];
  let document: Record<string, any> | null = null;
  let capturedOverrides: Record<string, string> = {};
  let capturedSelections = {};
  const from = vi.fn<(table: string) => any>((table: string) => ({
    select: () => ({
      eq: (_field: string, _value: unknown) => ({
        maybeSingle: async () => ({
          data:
            table === 'settings'
              ? {
                  data:
                    _value === HML_CSOSN_SETTINGS_ID ? initialHmlCsosnConfiguration() : decision,
                }
              : table === 'nfe_fiscal_snapshots'
                ? {
                    snapshot_data: {
                      ...candidate,
                      fiscalConfiguration: initialHmlCsosnConfiguration(),
                      emissionRequest: {
                        id: requestId,
                        itemCsosnOverrides: capturedOverrides,
                        itemFiscalSelections: capturedSelections,
                        requestedModel: '55',
                        environment: 2,
                        series: '1',
                        number: 700,
                      },
                    },
                    snapshot_sha256: hash,
                    order_id: runId,
                    environment: 2,
                    requested_model: '55',
                    reserved_number: 700,
                    series: '1',
                  }
                : document,
          error: null,
        }),
        eq: function () {
          return this;
        },
        in: function () {
          return this;
        },
        order: function () {
          return this;
        },
        limit: function () {
          return this;
        },
      }),
    }),
  }));
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>) => {
    calls.push({ name, args });
    if (name === 'prepare_nfe_fiscal_snapshot') {
      capturedOverrides = args.p_item_csosn_overrides as Record<string, string>;
      capturedSelections = args.p_item_fiscal_selections || {};
      return {
        data: {
          snapshotId: '9a794b1a-3ff0-4e44-874e-4c75a8d3449e',
          snapshotHash: hash,
          number: 700,
          issuedAt: '2026-09-30T13:00:00Z',
          orderVersion: 1,
        },
        error: null,
      };
    }
    if (name === 'reserve_hml_nfe_outbound_with_replacement') {
      document = {
        id: 'doc-hml',
        order_id: runId,
        numero_nfe: 700,
        serie: '1',
        chave_acesso: args.p_access_key,
        modelo: '55',
        ambiente: 2,
        status: 'processando',
        xml_nfe: args.p_signed_xml,
        fiscal_ruleset_version: 'HML_TECHNICAL_V1',
        fiscal_snapshot_id: 'snapshot-hml',
        attemptToken: args.p_attempt_token,
        leaseExpiresAt: Date.now() + 120000,
      };
      return { data: 'doc-hml', error: null };
    }
    if (name === 'persist_hml_nfe_result') {
      if (
        !document ||
        document.attemptToken !== args.p_attempt_token ||
        document.leaseExpiresAt <= Date.now()
      )
        return { data: null, error: new Error('HML_ATTEMPT_LEASE_LOST') };
      if (document)
        Object.assign(document, {
          status: args.p_status,
          numero_protocolo: args.p_protocol,
          motivo_status: args.p_reason,
          xml_protocolo: args.p_response_xml,
        });
      return { data: null, error: null };
    }
    if (name === 'claim_hml_nfe_attempt') {
      if (!document || (document.attemptToken && document.leaseExpiresAt > Date.now()))
        return { data: false, error: null };
      Object.assign(document, {
        attemptToken: args.p_attempt_token,
        leaseExpiresAt: Date.now() + 120000,
      });
      return { data: true, error: null };
    }
    if (name === 'release_hml_nfe_attempt') {
      if (document && document.attemptToken === args.p_attempt_token) document.attemptToken = null;
      return { data: null, error: null };
    }
    if (name === 'reactivate_hml_nfe_retry') {
      if (document) document.status = 'processando';
      return { data: null, error: null };
    }
    return { data: null, error: new Error(`RPC inesperada: ${name}`) };
  });
  return {
    db: { from, rpc } as any,
    calls,
    rpc,
    from,
    seedDocument(value: Record<string, unknown>) {
      document = value;
    },
    seedSnapshotSelections(value: Record<string, unknown>) {
      capturedSelections = value;
    },
    get document() {
      return document;
    },
  };
}

export { runId, requestId, hash, candidate, decision, command, database };
