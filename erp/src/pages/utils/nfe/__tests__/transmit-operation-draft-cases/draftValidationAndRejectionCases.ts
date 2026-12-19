import { expect, it, vi } from 'vitest';
import {
  authReply,
  authorizationReplyFromRequest,
  createDatabase,
  createNfceEstornoDatabase,
  createResponse,
  identifiedNotFoundReply,
  originalProduct,
  reviewedProduct,
  reviewedTaxes,
  sourceDestination,
  sourceKey,
  uncertainReply,
} from './draftTestFixtures';

type DraftCaseContext = {
  mocks: Record<string, any>;
  getHandler: () => Promise<(req: any, res: any) => Promise<any>>;
};

export function registerDraftValidationAndRejectionCases({ mocks, getHandler }: DraftCaseContext) {
  it('só persiste no RPC transacional após autorização com chave/protocolo SEFAZ', async () => {
    const { db, state } = createDatabase();
    const reviewedVersion = state.draft.updated_at;
    mocks.validateNfeAgainstOfficialSchema.mockImplementation(async (xml: string) => {
      if (!xml.includes('<Signature')) throw new Error('O XSD oficial exige assinatura digital.');
    });
    mocks.createClient.mockReturnValue(db);
    mocks.sendSoapToSefaz.mockImplementation(authorizationReplyFromRequest);
    const handler = await getHandler();
    const res = createResponse();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: true },
      } as any,
      res.response
    );

    expect(mocks.createClient).toHaveBeenCalled();
    expect(mocks.extractCertificateAndKey).toHaveBeenCalledWith('server-pfx', 'server-password');
    expect([res.statusCode, res.body]).toEqual([
      200,
      expect.objectContaining({ status: 'authorized' }),
    ]);
    expect(res.body.status).toBe('authorized');
    expect(mocks.validateUnsignedNfeStructure).toHaveBeenCalledTimes(1);
    expect(mocks.validateNfeAgainstOfficialSchema).toHaveBeenCalledTimes(1);
    expect(mocks.validateNfeAgainstOfficialSchema).toHaveBeenCalledWith(state.draft.signed_xml);
    expect(mocks.assertNfeSignature).toHaveBeenCalledWith(state.draft.signed_xml, 'mock-cert');
    expect(mocks.validateUnsignedNfeStructure.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.signNfeXml.mock.invocationCallOrder[0]
    );
    expect(mocks.signNfeXml.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.validateNfeAgainstOfficialSchema.mock.invocationCallOrder[0]
    );
    expect(state.draft.signed_xml).toContain('<?xml');
    const transmittedXml = mocks.sendSoapToSefaz.mock.calls[0][0].xmlPayload as string;
    expect(transmittedXml).not.toContain('<?xml');
    expect(transmittedXml).not.toMatch(/>\s+</);
    expect(transmittedXml).toContain('<xProd>Cadeira</xProd>');
    expect(transmittedXml).toContain(state.draft.signed_xml!.replace(/^<\?xml[^?]*\?>/, ''));
    expect(state.draft.access_key).toMatch(/^\d{44}$/);
    expect(state.rpcCalls.map((call) => call.name)).toEqual([
      'peek_nfe_outbound_number',
      'prepare_nfe_operation_attempt',
      'persist_authorized_nfe_operation_draft',
    ]);
    const prepared = state.rpcCalls[1].args;
    expect(prepared.p_expected_updated_at).toBe(reviewedVersion);
    expect(prepared.p_expected_review_data).toEqual(state.draft.review_data);
    expect(prepared.p_expected_lines).toEqual(state.lines);
    expect(prepared.p_signed_xml).toBe(state.draft.signed_xml);
    const persist = state.rpcCalls[2].args;
    expect(persist.p_access_key).toBe(state.draft.access_key);
    expect(persist.p_signed_xml).toBe(state.draft.signed_xml);
    expect((persist.p_items as Array<Record<string, unknown>>)[0].item_number).toBe(1);
    expect(mocks.buildReviewedFiscalOperationXml.mock.calls[0][0].lines[0].originalItemNumber).toBe(
      2
    );
  });

  it('revalida o pedido cancelado e prepara uma NF-e de estorno modelo 55 após o prazo', async () => {
    const { db, state } = createDatabase('estorno');
    mocks.createClient.mockReturnValue(db);
    mocks.sendSoapToSefaz.mockImplementation(authorizationReplyFromRequest);
    const handler = await getHandler();
    const res = createResponse();

    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: true },
      } as any,
      res.response
    );

    expect(res.statusCode).toBe(200);
    expect(mocks.buildReviewedFiscalOperationXml).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'estorno',
        natureOfOperation: 'Nota Fiscal de Estorno',
        originalOperationType: 1,
        destinationIndicator: 1,
        periodAdjustmentText: 'Diferenças e acréscimos fiscais revisados pelo responsável.',
        originalAccessKey: sourceKey,
      })
    );
    expect(state.draft.access_key).not.toBe(sourceKey);
    expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(1);
  });

  it('aceita NFC-e do Paraná como origem do estorno e transmite somente a NFE modelo 55 revisada', async () => {
    const { db, state } = createNfceEstornoDatabase();
    mocks.createClient.mockReturnValue(db);
    mocks.sendSoapToSefaz.mockImplementation(authorizationReplyFromRequest);
    const handler = await getHandler();
    const res = createResponse();

    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: true },
      } as any,
      res.response
    );

    expect(res.statusCode).toBe(200);
    expect(mocks.buildReviewedFiscalOperationXml).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'estorno',
        originalAccessKey: state.source.chave_acesso,
      })
    );
    expect(state.draft.access_key).not.toBe(state.source.chave_acesso);
    expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(1);
  });

  it('bloqueia o estorno em período posterior sem texto de diferenças/acréscimos revisado', async () => {
    const { db, state } = createDatabase('estorno');
    state.draft.review_data.period_adjustment_text = '';
    mocks.createClient.mockReturnValue(db);
    const handler = await getHandler();
    const res = createResponse();

    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: true },
      } as any,
      res.response
    );

    expect(res.statusCode).toBe(409);
    expect(res.body.error).toContain('diferenças/acréscimos do art. 298, §2º');
    expect(mocks.buildReviewedFiscalOperationXml).not.toHaveBeenCalled();
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
  });

  it('bloqueia transmissão do estorno se houver evidência de circulação', async () => {
    const { db, state } = createDatabase('estorno');
    state.saleOrder.delivery_status = 'delivered';
    mocks.createClient.mockReturnValue(db);
    const handler = await getHandler();
    const res = createResponse();

    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: true },
      } as any,
      res.response
    );

    expect(res.statusCode).toBe(409);
    expect(res.body.error).toMatch(/entrega\/retirada está confirmada/i);
    expect(state.rpcCalls).toEqual([]);
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
  });

  it('bloqueia transmissão do estorno se o prazo de cancelamento ainda estiver aberto', async () => {
    const { db, state } = createDatabase('estorno');
    state.source.xml_protocolo = `<protNFe><infProt><dhRecbto>${new Date().toISOString()}</dhRecbto></infProt></protNFe>`;
    mocks.createClient.mockReturnValue(db);
    const handler = await getHandler();
    const res = createResponse();

    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: true },
      } as any,
      res.response
    );

    expect(res.statusCode).toBe(409);
    expect(res.body.error).toMatch(/cancelamento|prazo/i);
    expect(state.rpcCalls).toEqual([]);
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
  });

  it('nega transmissão a usuário autenticado fora dos papéis fiscais permitidos', async () => {
    const { db, state } = createDatabase();
    mocks.authorizeFiscalOperator.mockResolvedValueOnce({
      ok: false,
      status: 403,
      message: 'Usuário sem permissão fiscal.',
    });
    mocks.createClient.mockReturnValue(db);
    const handler = await getHandler();
    const res = createResponse();

    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: true },
      } as any,
      res.response
    );

    expect(res.statusCode).toBe(403);
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
    expect(state.rpcCalls).toEqual([]);
  });

  it('bloqueia a emissão deste fluxo para documento NFC-e modelo 65', async () => {
    const { db, state } = createDatabase();
    state.source.modelo = '65';
    mocks.createClient.mockReturnValue(db);
    const handler = await getHandler();
    const res = createResponse();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: true },
      } as any,
      res.response
    );

    expect(res.statusCode).toBe(409);
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
  });

  it('rejeita pagamento da venda em devolução antes de reservar número ou transmitir', async () => {
    const { db, state } = createDatabase();
    state.draft.review_data.payment_xml =
      '<pag><detPag><tPag>01</tPag><vPag>100.00</vPag></detPag></pag>';
    mocks.createClient.mockReturnValue(db);
    const handler = await getHandler();
    const res = createResponse();

    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: true },
      } as any,
      res.response
    );

    expect(res.statusCode).toBe(409);
    expect(res.body.error).toMatch(/campos estruturais/i);
    expect(state.rpcCalls).toEqual([]);
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
  });

  it('rejeita transporte divergente do método persistido antes de reservar número', async () => {
    const { db, state } = createDatabase();
    state.returnOrder.order_data = { returnMethod: 'store_collection' };
    state.draft.review_data.transport_xml = '<transp><modFrete>9</modFrete></transp>';
    mocks.createClient.mockReturnValue(db);
    const handler = await getHandler();
    const res = createResponse();

    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: true },
      } as any,
      res.response
    );

    expect(res.statusCode).toBe(409);
    expect(res.body.error).toMatch(/divergem do cenário fiscal/);
    expect(state.rpcCalls).toEqual([]);
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
  });

  it('bloqueia pedido sem método de retorno persistido antes de reservar número', async () => {
    const { db, state } = createDatabase();
    state.returnOrder.order_data = {};
    mocks.createClient.mockReturnValue(db);
    const handler = await getHandler();
    const res = createResponse();

    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: true },
      } as any,
      res.response
    );

    expect(res.statusCode).toBe(409);
    expect(res.body.error).toMatch(/método de retorno não está persistido/);
    expect(state.rpcCalls).toEqual([]);
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
  });

  it('rejeita CFOP incompatível com o item original antes da transmissão', async () => {
    const { db, state } = createDatabase();
    state.lines[0].reviewed_cfop = '6102';
    mocks.createClient.mockReturnValue(db);
    const handler = await getHandler();
    const res = createResponse();

    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: true },
      } as any,
      res.response
    );

    expect(res.statusCode).toBe(409);
    expect(res.body.error).toMatch(/CFOP .* não é permitido/i);
    expect(state.rpcCalls).toEqual([]);
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
  });

  it('registra rejeição sem chamar a RPC de autorização', async () => {
    const { db, state } = createDatabase();
    mocks.createClient.mockReturnValue(db);
    let identifiedRejection = '';
    mocks.sendSoapToSefaz.mockImplementation(input => {
      identifiedRejection = authorizationReplyFromRequest(input)
        .replace('<cStat>100', '<cStat>434')
        .replace('<xMotivo>Autorizado o uso da NF-e', '<xMotivo>Rejeição de validação fiscal')
        .replace(/<nProt>.*?<\/nProt>|<dhRecbto>.*?<\/dhRecbto>/g, '');
      return identifiedRejection;
    });
    const handler = await getHandler();
    const res = createResponse();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: true },
      } as any,
      res.response
    );

    expect(res.statusCode).toBe(422);
    expect(res.body.status).toBe('rejected');
    expect(state.draft.status).toBe('rejected');
    expect(
      state.rpcCalls.some((call) => call.name === 'persist_authorized_nfe_operation_draft')
    ).toBe(false);
    expect(state.draft.sefaz_response_xml).toBe(identifiedRejection);
    expect(res.body.cStat).toBe('434');
  });

  it('bloqueia retransmissão após 217 quando o XML armazenado não passa no XSD', async () => {
    const { db, state } = createDatabase();
    state.draft.access_key = '4'.repeat(44);
    state.draft.signed_xml =
      '<NFe><infNFe><infRespTec><idCSRT>01</idCSRT><hashCSRT>AAAAAAAAAAAAAAAAAAAAAAAAAAA=</hashCSRT></infRespTec></infNFe></NFe><Signature/>';
    mocks.createClient.mockReturnValue(db);
    mocks.validateNfeAgainstOfficialSchema.mockRejectedValue(
      new Error('XML da NF-e não passou pelo schema oficial PL_010f_v1.04: inválido')
    );
    const handler = await getHandler();
    const res = createResponse();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: true },
      } as any,
      res.response
    );

    expect(res.statusCode).toBe(422);
    expect(mocks.validateNfeAgainstOfficialSchema).toHaveBeenCalledWith(state.draft.signed_xml);
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
    expect(state.draft.status).toBe('ready');
  });

  it('bloqueia XML inválido antes de reservar número ou gravar a tentativa', async () => {
    const { db, state } = createDatabase();
    mocks.createClient.mockReturnValue(db);
    mocks.validateNfeAgainstOfficialSchema.mockRejectedValue(
      new Error('XML da NF-e não passou pelo schema oficial PL_010f_v1.04: inválido')
    );
    const handler = await getHandler();
    const res = createResponse();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: true },
      } as any,
      res.response
    );

    expect(res.statusCode).toBe(422);
    expect(res.body).toMatchObject({ numberReserved: false });
    expect(state.rpcCalls.filter(call => call.name !== 'peek_nfe_outbound_number')).toEqual([]);
    expect(state.draft.status).toBe('ready');
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
  });

}
