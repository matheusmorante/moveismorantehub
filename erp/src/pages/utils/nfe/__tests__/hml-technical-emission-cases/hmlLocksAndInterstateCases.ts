import { expect, it, vi } from 'vitest';
import {
  consultAuthorizedHmlTechnical,
  emitHmlTechnical,
  recoverHmlTechnical,
  retryHmlTechnical,
} from '../../../../../../../api/nfe/emitHmlTechnical';
import {
  HML_CSOSN_SETTINGS_ID,
  initialHmlCsosnConfiguration,
} from '../../../../../../../api/nfe/csosnPolicy';
import { embeddedNfeXml } from '../../../../../../../api/nfe/xmlEnvelope';
import { candidate, command, database, decision, hash, requestId, runId } from './hmlEmissionFixtures';

type HmlCaseContext = {
  mocks: Record<string, any>;
};

export function registerHmlLocksAndInterstateCases({ mocks }: HmlCaseContext) {
  it('devolve a autorização persistida mesmo após mudança no pedido e retirada do certificado', async () => {
    const state = database();
    mocks.sendSoapToSefaz.mockImplementation(
      async () =>
        `<retEnviNFe><cStat>104</cStat><protNFe><infProt><chNFe>${state.document?.chave_acesso}</chNFe><cStat>100</cStat><nProt>141260000000004</nProt></infProt></protNFe></retEnviNFe>`
    );
    await emitHmlTechnical(state.db, command, candidate, {});
    vi.stubEnv('NFE_CERTIFICATE_BASE64', '');
    const recovered = await emitHmlTechnical(
      state.db,
      command,
      { ...candidate, order: { ...candidate.order, data: {} } },
      {}
    );
    expect(recovered.body).toMatchObject({ success: true, protocolNumber: '141260000000004' });
    expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(1);
    expect(state.calls.filter((call) => call.name === 'prepare_nfe_fiscal_snapshot')).toHaveLength(
      1
    );
  });

  it('não aceita protocolo de outra chave mesmo se a chave correta estiver fora do protocolo', async () => {
    const state = database();
    mocks.sendSoapToSefaz.mockImplementation(
      async () =>
        `<retEnviNFe><cStat>104</cStat><chNFe>${state.document?.chave_acesso}</chNFe><protNFe><infProt><chNFe>${'9'.repeat(44)}</chNFe><cStat>100</cStat><nProt>141260000000005</nProt></infProt></protNFe></retEnviNFe>`
    );
    const result = await emitHmlTechnical(state.db, command, candidate, {});
    expect(result.body).toMatchObject({ success: false, pending: true });
    expect(state.document?.status).toBe('pendente');
    expect(
      state.calls.find((call) => call.name === 'persist_hml_nfe_result')?.args.p_items
    ).toEqual([]);
  });

  it('falha sem reservar ou transmitir se não puder ler a tentativa anterior', async () => {
    const state = database();
    state.from.mockImplementationOnce(() => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: null, error: new Error('falha de leitura') }),
        }),
      }),
    }));
    const result = await emitHmlTechnical(state.db, command, candidate, {});
    expect(result.body.code).toBe('HML_ATTEMPT_READ_FAILED');
    expect(state.calls).toHaveLength(0);
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
  });

  it('preserva a tentativa pendente quando o XSD rejeita o XML de retry', async () => {
    const state = database();
    mocks.sendSoapToSefaz.mockRejectedValueOnce(new Error('timeout'));
    await emitHmlTechnical(state.db, command, candidate, {});
    mocks.sendSoapToSefaz.mockResolvedValueOnce(
      '<retConsSitNFe><cStat>217</cStat></retConsSitNFe>'
    );
    mocks.validateNfeAgainstOfficialSchema.mockRejectedValueOnce(new Error('XML inválido'));
    const result = await retryHmlTechnical(state.db, 'doc-hml');
    expect(result.body.code).toBe('HML_RETRY_XML_INVALID');
    expect(state.calls.some((call) => call.name === 'reactivate_hml_nfe_retry')).toBe(false);
    expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(2);
    expect(state.document?.attemptToken).toBeNull();
  });

  it('mantém a trava até terminar a retransmissão e bloqueia outro retry', async () => {
    const state = database();
    let finishRetry!: (xml: string) => void;
    mocks.sendSoapToSefaz.mockRejectedValueOnce(new Error('timeout'));
    await emitHmlTechnical(state.db, command, candidate, {});
    mocks.sendSoapToSefaz
      .mockResolvedValueOnce('<retConsSitNFe><cStat>217</cStat></retConsSitNFe>')
      .mockReturnValueOnce(
        new Promise<string>((resolve) => {
          finishRetry = resolve;
        })
      );
    const retry = retryHmlTechnical(state.db, 'doc-hml');
    await vi.waitFor(() => expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(3));
    const duplicate = await retryHmlTechnical(state.db, 'doc-hml');
    expect(duplicate.body.code).toBe('HML_ATTEMPT_IN_PROGRESS');
    expect(state.document?.attemptToken).toBeTruthy();
    finishRetry('<retEnviNFe><cStat>105</cStat></retEnviNFe>');
    await retry;
    expect(state.document?.attemptToken).toBeNull();
    expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(3);
  });

  it('não envia se a reserva do XML assinado falhar', async () => {
    const state = database();
    const rpc = state.rpc.getMockImplementation()!;
    state.rpc.mockImplementation(async (name, args) =>
      name === 'reserve_hml_nfe_outbound_with_replacement'
        ? { data: null, error: new Error('falha sintética') }
        : rpc(name, args)
    );
    const result = await emitHmlTechnical(state.db, command, candidate, {});
    expect(result.body.code).toBe('HML_ACTIVE_ATTEMPT_OR_PERSISTENCE_FAILED');
    expect(state.document).toBeNull();
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
  });

  it('mantém reconciliação pendente se a chamada perder a trava antes de persistir', async () => {
    const state = database();
    mocks.sendSoapToSefaz.mockImplementation(async () => {
      state.document!.attemptToken = 'outra-chamada';
      return `<retEnviNFe><cStat>104</cStat><protNFe><infProt><chNFe>${state.document?.chave_acesso}</chNFe><cStat>100</cStat><nProt>141260000000006</nProt></infProt></protNFe></retEnviNFe>`;
    });
    const result = await emitHmlTechnical(state.db, command, candidate, {});
    expect(result.body).toMatchObject({ code: 'HML_RESULT_PERSIST_FAILED', pending: true });
    expect(state.document?.status).toBe('processando');
    expect(state.document?.attemptToken).toBe('outra-chamada');
  });

  it('persiste escolha manual e a utiliza no XML sem aceitar alteração da tentativa existente', async () => {
    const state = database();
    const selected = { ...command, itemCsosnOverrides: { '1': '102' } };
    const facts = {
      ...candidate,
      emissionRequest: {
        ...candidate.emissionRequest,
        itemCsosnOverrides: selected.itemCsosnOverrides,
      },
    };
    mocks.sendSoapToSefaz.mockResolvedValue('<retEnviNFe><cStat>105</cStat></retEnviNFe>');
    await emitHmlTechnical(state.db, selected, facts, {});
    expect(
      state.calls.find((call) => call.name === 'prepare_nfe_fiscal_snapshot')?.args
    ).toMatchObject({ p_item_csosn_overrides: { '1': '102' } });
    expect(state.document?.xml_nfe).toContain('<CSOSN>102</CSOSN>');
    const changed = await emitHmlTechnical(
      state.db,
      { ...command, itemCsosnOverrides: { '1': '103' } },
      candidate,
      {}
    );
    expect(changed.body.code).toBe('HML_IDEMPOTENCY_MISMATCH');
    expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(1);
  });

  it('retorna 409 apontando o NCM divergente e libera abandono somente sem resposta SEFAZ', async () => {
    const state = database();
    const snapshotSelections = {
      '1': { ncm: '94036000', cfop: '5102', origem: '0', cest: '', csosn: '103' },
    };
    const currentSelections = {
      '1': { ncm: '94035000', cfop: '5102', origem: '0', cest: '', csosn: '103' },
    };
    state.seedSnapshotSelections(snapshotSelections);
    state.seedDocument({
      id: 'doc-hml',
      order_id: runId,
      emission_request_id: requestId,
      ambiente: 2,
      modelo: '65',
      status: 'pendente',
      document_type: 'outbound',
      fiscal_ruleset_version: 'HML_NORMAL_SALE_V2',
      fiscal_snapshot_id: 'snapshot-hml',
      hml_attempt_token: null,
      hml_attempt_expires_at: null,
      numero_protocolo: null,
      xml_protocolo: null,
      hml_response_history: [
        {
          reason: `Resposta da transmissão HML desconhecida: ${JSON.stringify({
            emissionRequestId: requestId,
            code: 'SELF_SIGNED_CERT_IN_CHAIN',
            category: 'TLS_FAILURE',
            phase: 'tls',
            environment: 2,
            model: '65',
            hostname: 'homologacao.nfce.sefa.pr.gov.br',
            endpoint: 'https://homologacao.nfce.sefa.pr.gov.br/nfce/NFeAutorizacao4',
          })}`,
          responseXml: '',
          protocol: null,
        },
      ],
      supersedes_document_id: null,
    });

    const result = await recoverHmlTechnical(state.db, {
      ...command,
      itemFiscalSelections: currentSelections as any,
    });

    expect(result?.status).toBe(409);
    expect(result?.body).toMatchObject({
      code: 'HML_IDEMPOTENCY_MISMATCH',
      error: expect.stringContaining('dados fiscais foram alterados'),
      documentId: 'doc-hml',
      hmlCanAbandonTlsFailure: true,
      fiscalMismatchFields: [
        { field: 'Item 1 · NCM', snapshotValue: '94036000', currentValue: '94035000' },
      ],
    });
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
  });

  it('impede que o emissionRequestId formalmente abandonado reenvie o XML antigo', async () => {
    const state = database();
    state.seedDocument({
      id: 'doc-hml',
      order_id: runId,
      emission_request_id: requestId,
      ambiente: 2,
      modelo: '65',
      status: 'abandoned',
      document_type: 'outbound',
      fiscal_ruleset_version: 'HML_NORMAL_SALE_V2',
      fiscal_snapshot_id: 'snapshot-hml',
      hml_attempt_token: null,
      hml_attempt_expires_at: null,
      numero_protocolo: null,
      xml_protocolo: null,
      hml_response_history: [
        {
          abandonmentCode: 'FISCAL_SNAPSHOT_CHANGED_AFTER_PRE_TRANSMISSION_FAILURE',
          abandonedRequestId: requestId,
        },
      ],
      supersedes_document_id: null,
    });

    const result = await recoverHmlTechnical(state.db, command);

    expect(result?.status).toBe(409);
    expect(result?.body.code).toBe('HML_ATTEMPT_FORMALLY_ABANDONED');
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
  });

  it('bloqueia escolha que exige tributação específica antes da reserva e transmissão', async () => {
    const state = database();
    const selected = { ...command, itemCsosnOverrides: { '1': '500' } };
    const result = await emitHmlTechnical(
      state.db,
      selected,
      {
        ...candidate,
        emissionRequest: {
          ...candidate.emissionRequest,
          itemCsosnOverrides: selected.itemCsosnOverrides,
        },
      },
      {}
    );
    expect(result.body.code).toBe('HML_FISCAL_DOCUMENT_INCOMPLETE');
    expect(state.calls).toHaveLength(0);
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
  });

  it.each(['SC', 'SP', 'RS'])('bloqueia venda PR→%s sem regra APPROVED antes da RPC de snapshot numerado', async (destinationUf) => {
    const interstateOrderId = 'f119b598-fcaa-4212-a48f-76149b2a3c82';
    const interstateRequestId = '5a88242a-a67f-4e6b-9fc9-dd60d13e9c10';
    const selected = {
      '1': { ncm: '94035000', cfop: '6102', origem: '0', cest: '', csosn: '102' },
    };
    const interstateCandidate: FiscalSnapshotCandidate = {
      ...candidate,
      order: {
        ...candidate.order,
        id: interstateOrderId,
        type: 'sale',
        status: 'fulfilled',
        deleted: false,
        data: {
          fiscalContext: {
            acquisitionPurpose: 'use_consumption',
            finalConsumer: true,
            purpose: '1',
          },
          shipping: {
            deliveryMethod: 'delivery',
            useCustomerAddress: true,
            deliveryAddress: { city: 'Município teste', state: destinationUf, zipCode: '89201000' },
            value: 0,
          },
          customerData: { id: 'customer-sc-1' },
          items: [
            {
              description: 'Mesa teste',
              productId: null,
              quantity: 1,
              unitPrice: 1200,
              unitDiscount: 0,
              discountType: 'fixed',
              itemType: 'product',
              fiscal: { ncm: '94035000', cfop: '5102', hasSt: true },
            },
          ],
          payments: [{ method: 'pix', amount: 1200 }],
        },
      },
      emissionRequest: {
        id: interstateRequestId,
        environment: 2,
        finalConsumer: true,
        recipientTaxId: '12345678000195',
        itemFiscalSelections: selected,
      },
    };
    const decisionData = {
      scope: { model: '55', operation: 'normal_sale', issuerCrt: '1' },
      pis: { cst: '99', base: 0, rate: 0, value: 0 },
      cofins: { cst: '99', base: 0, rate: 0, value: 0 },
      confirmedAt: '2026-09-01T00:00:00Z',
      confirmedBy: 'TEST_AUT_MATRIX',
      productionApproved: false,
    };
    const from = vi.fn((table: string) => {
      const filters: Record<string, unknown> = {};
      const query: any = {
        select: () => query,
        eq: (field: string, value: unknown) => {
          filters[field] = value;
          return query;
        },
        maybeSingle: async () => {
          if (table === 'nfe_documents') return { data: null, error: null };
          if (table === 'people')
            return {
              data: {
                id: 'customer-sc-1',
                full_name: 'Cliente teste SC',
                cpf_cnpj: '12345678000195',
                address: { city: 'Município teste', state: destinationUf, zipCode: '89201000' },
                rg_ie: '251040852',
                person_type_pf_pj: 'PJ',
                deleted: false,
              },
              error: null,
            };
          if (table === 'settings')
            return {
              data: {
                data:
                  filters.id === HML_CSOSN_SETTINGS_ID
                    ? initialHmlCsosnConfiguration()
                    : decisionData,
              },
              error: null,
            };
          return { data: null, error: null };
        },
        in: () =>
          table === 'ncms'
            ? Promise.resolve({
                data: [{ code: '94035000', active: true, is_active: true, start_date: null, end_date: null }],
                error: null,
              })
            : query,
        order: () => query,
        limit: () => query,
      };
      return query;
    });
    const rpc = vi.fn(async () => ({ data: null, error: new Error('RPC não esperada') }));

    const result = await emitHmlTechnical(
      { from, rpc } as any,
      {
        orderId: interstateOrderId,
        environment: 2,
        emissionRequestId: interstateRequestId,
        itemFiscalSelections: selected,
      } as any,
      interstateCandidate,
      {}
    );

    expect(result.status).toBe(422);
    expect(result.body).toMatchObject({
      code: 'HML_INTERSTATE_MATRIX_NOT_APPROVED',
      numberReserved: false,
      sefazContacted: false,
    });
    expect(rpc).not.toHaveBeenCalled();
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
  });
}
