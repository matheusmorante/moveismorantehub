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

export function registerDraftConcurrencyAndReconciliationCases({ mocks, getHandler }: DraftCaseContext) {
  it('duas requisições do mesmo rascunho só transmitem a preparação vencedora', async () => {
    const { db, state } = createDatabase();
    const rpc = db.rpc;
    let arrivals = 0;
    let release!: () => void;
    const bothPrepared = new Promise<void>(resolve => { release = resolve; });
    db.rpc = async (name, args) => {
      if (name === 'peek_nfe_outbound_number') {
        if (++arrivals === 2) release();
        await bothPrepared;
      }
      return rpc(name, args);
    };
    mocks.createClient.mockReturnValue(db);
    mocks.sendSoapToSefaz.mockImplementation(authorizationReplyFromRequest);
    const handler = await getHandler();
    const results = [createResponse(), createResponse()];
    await Promise.all(results.map(res => handler({ method: 'POST',
      headers: { authorization: 'Bearer user-token' },
      body: { draftId: state.draft.id, productionConfirmed: true } } as any, res.response)));

    expect(results.map(res => res.statusCode).sort()).toEqual([200, 409]);
    expect(results.find(res => res.statusCode === 409)?.body.pending).toBe(true);
    expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(1);
    expect(state.rpcCalls.filter(call => call.name === 'prepare_nfe_operation_attempt')).toHaveLength(2);
    expect(state.rpcCalls.filter(call => call.name === 'persist_authorized_nfe_operation_draft')).toHaveLength(1);
    expect(state.rpcCalls.some(call => call.name === 'reserve_next_nfe_number')).toBe(false);
  });

  it('reprepara o XML após conflito de sequência antes de qualquer transmissão', async () => {
    const { db, state } = createDatabase();
    const rpc = db.rpc;
    let preparationCount = 0;
    db.rpc = async (name, args) => {
      if (name === 'peek_nfe_outbound_number' && preparationCount) return { data: 702, error: null };
      if (name === 'prepare_nfe_operation_attempt' && ++preparationCount === 1)
        return { data: null, error: { message: 'FISCAL_SEQUENCE_CHANGED' } };
      return rpc(name, args);
    };
    mocks.createClient.mockReturnValue(db);
    mocks.sendSoapToSefaz.mockImplementation(authorizationReplyFromRequest);
    const handler = await getHandler();
    const res = createResponse();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-token' },
      body: { draftId: state.draft.id, productionConfirmed: true } } as any, res.response);

    expect(res.statusCode).toBe(200);
    expect(state.draft.access_key?.slice(25, 34)).toBe('000000702');
    expect(mocks.signNfeXml).toHaveBeenCalledTimes(2);
    expect(mocks.validateNfeAgainstOfficialSchema).toHaveBeenCalledTimes(2);
    expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(1);
  });

  it.each(['lost-response', 'changed-review', 'missing-migration'])(
    'falha de preparação %s mantém a transmissão bloqueada', async failure => {
      const { db, state } = createDatabase();
      const rpc = db.rpc;
      db.rpc = async (name, args) => {
        if (name !== 'prepare_nfe_operation_attempt') return rpc(name, args);
        if (failure === 'lost-response') {
          await rpc(name, args);
          throw new Error('Resposta da gravação perdida');
        }
        return { data: null, error: { message: failure === 'changed-review'
          ? 'FISCAL_DRAFT_CHANGED' : 'Could not find the function public.prepare_nfe_operation_attempt' } };
      };
      mocks.createClient.mockReturnValue(db);
      const handler = await getHandler();
      const res = createResponse();
      await handler({ method: 'POST', headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: true } } as any, res.response);

      expect(res.body).toMatchObject({ success: false, pending: true });
      expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
      expect(state.draft.status).toBe(failure === 'lost-response' ? 'transmitting' : 'ready');
      if (failure === 'lost-response') expect(state.draft.access_key).toMatch(/^\d{44}$/);
    }
  );

  it('timeout nunca retransmite automaticamente; libera somente após consulta cStat 217', async () => {
    const { db, state } = createDatabase();
    mocks.createClient.mockReturnValue(db);
    mocks.sendSoapToSefaz.mockImplementation(({ xmlPayload }: { xmlPayload: string }) =>
      xmlPayload.includes('<xServ>CONSULTAR</xServ>')
        ? Promise.resolve(identifiedNotFoundReply(state.draft.access_key!))
        : Promise.reject(new Error('timeout'))
    );
    const handler = await getHandler();
    const first = createResponse();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: true },
      } as any,
      first.response
    );
    expect(first.statusCode).toBe(202);
    expect(first.body.pending).toBe(true);
    expect(state.draft.status).toBe('unknown');
    const attemptedAccessKey = state.draft.access_key;
    const attemptedSignedXml = state.draft.signed_xml;
    expect(attemptedAccessKey).toMatch(/^\d{44}$/);
    expect(
      state.rpcCalls.some((call) => call.name === 'persist_authorized_nfe_operation_draft')
    ).toBe(false);

    state.draft.transmitted_at = new Date(Date.now() - 31_000).toISOString();
    const second = createResponse();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: false },
      } as any,
      second.response
    );
    expect(second.statusCode).toBe(409);
    expect(second.body.retryAllowed).toBe(true);
    expect(state.draft.status).toBe('ready');
    expect(state.draft.access_key).toBe(attemptedAccessKey);
    expect(state.draft.signed_xml).toBe(attemptedSignedXml);
    expect(
      mocks.sendSoapToSefaz.mock.calls.filter(
        ([input]) => !input.xmlPayload.includes('<xServ>CONSULTAR</xServ>')
      )
    ).toHaveLength(1);

    const unconfirmedRetry = createResponse();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-token' },
      body: { draftId: state.draft.id, productionConfirmed: false } } as any, unconfirmedRetry.response);
    expect(unconfirmedRetry.statusCode).toBe(400);
    expect(unconfirmedRetry.body.error).toContain('Produção');
    expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(3);

    mocks.sendSoapToSefaz.mockImplementation(authorizationReplyFromRequest);
    const previousTransmissionTime = state.draft.transmitted_at;
    const confirmedRetry = createResponse();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-token' },
      body: { draftId: state.draft.id, productionConfirmed: true } } as any, confirmedRetry.response);
    expect(confirmedRetry.statusCode).toBe(200);
    expect(confirmedRetry.body.status).toBe('authorized');
    expect(state.draft.access_key).toBe(attemptedAccessKey);
    expect(state.draft.signed_xml).toBe(attemptedSignedXml);
    expect(state.draft.transmitted_at).not.toBe(previousTransmissionTime);
    expect(state.rpcCalls.filter((call) => call.name === 'prepare_nfe_operation_attempt')).toHaveLength(1);
    expect(state.rpcCalls.some((call) => call.name === 'reserve_next_nfe_number')).toBe(false);
    expect(mocks.sendSoapToSefaz.mock.calls.filter(([input]) => !input.xmlPayload.includes('<xServ>CONSULTAR</xServ>'))).toHaveLength(2);
  });

  it('timeout com situação ainda incerta continua pendente e não libera retry', async () => {
    const { db, state } = createDatabase();
    mocks.createClient.mockReturnValue(db);
    mocks.sendSoapToSefaz.mockImplementation(({ xmlPayload }: { xmlPayload: string }) =>
      xmlPayload.includes('<xServ>CONSULTAR</xServ>')
        ? Promise.resolve(uncertainReply)
        : Promise.reject(new Error('timeout'))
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

    expect(res.statusCode).toBe(202);
    expect(res.body.retryAllowed).toBeUndefined();
    expect(state.draft.status).toBe('unknown');
    expect(
      state.rpcCalls.some((call) => call.name === 'persist_authorized_nfe_operation_draft')
    ).toBe(false);
  });

  it.each(['transmitting', 'unknown'].flatMap(status => [0, 29_999, 30_000, 31_000].map(age => ({ status, age }))))(
    'consulta217 respeita a idade da tentativa $status/$age ms', async ({ status, age }) => {
      const { db, state } = createDatabase();
      const now = Date.parse('2026-10-18T12:00:00Z');
      state.draft.status = status;
      state.draft.access_key = '4'.repeat(44);
      state.draft.signed_xml = '<NFe><Signature/></NFe>';
      state.draft.transmitted_at = new Date(now - age).toISOString();
      mocks.createClient.mockReturnValue(db);
      mocks.sendSoapToSefaz.mockResolvedValue(identifiedNotFoundReply(state.draft.access_key));
      const handler = await getHandler();
      const res = createResponse();
      const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
      try {
        await handler({ method: 'POST', headers: { authorization: 'Bearer user-token' },
          body: { draftId: state.draft.id, productionConfirmed: false } } as any, res.response);
      } finally { clock.mockRestore(); }
      expect(res.statusCode).toBe(age < 30_000 ? 202 : 409);
      expect(res.body.retryAllowed).toBe(age < 30_000 ? undefined : true);
      expect(state.draft.status).toBe(age < 30_000 ? status : 'ready');
      expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(1);
      expect(state.rpcCalls).toEqual([]);
    }
  );

  it.each([null, 'invalid-date', '2026-10-18T12:01:00Z'])(
    'consulta217 não libera tentativa com instante ausente/inválido/futuro (%s)', async transmittedAt => {
      const { db, state } = createDatabase();
      state.draft.status = 'unknown';
      state.draft.access_key = '4'.repeat(44);
      state.draft.signed_xml = '<NFe><Signature/></NFe>';
      state.draft.transmitted_at = transmittedAt;
      mocks.createClient.mockReturnValue(db);
      mocks.sendSoapToSefaz.mockResolvedValue(identifiedNotFoundReply(state.draft.access_key));
      const handler = await getHandler();
      const res = createResponse();
      const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-10-18T12:00:00Z'));
      try {
        await handler({ method: 'POST', headers: { authorization: 'Bearer user-token' },
          body: { draftId: state.draft.id, productionConfirmed: false } } as any, res.response);
      } finally { clock.mockRestore(); }
      expect(res.body).toMatchObject({ success: false, pending: true });
      expect(res.body.retryAllowed).toBeUndefined();
      expect(state.draft.status).toBe('unknown');
    }
  );

  it('consulta iniciada antes da janela não libera217 mesmo quando termina depois dela', async () => {
    const { db, state } = createDatabase();
    const now = Date.parse('2026-10-18T12:00:00Z');
    state.draft.status = 'transmitting';
    state.draft.access_key = '4'.repeat(44);
    state.draft.signed_xml = '<NFe><Signature/></NFe>';
    state.draft.transmitted_at = new Date(now).toISOString();
    mocks.createClient.mockReturnValue(db);
    const handler = await getHandler();
    const res = createResponse();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    mocks.sendSoapToSefaz.mockImplementation(async () => {
      clock.mockReturnValue(now + 31_000);
      return identifiedNotFoundReply(state.draft.access_key!);
    });
    try {
      await handler({ method: 'POST', headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: false } } as any, res.response);
    } finally { clock.mockRestore(); }
    expect(res.statusCode).toBe(202);
    expect(state.draft.status).toBe('transmitting');
  });

  it('consulta217 obsoleta não sobrescreve uma transmissão concorrente mais recente', async () => {
    const { db, state } = createDatabase();
    state.draft.status = 'unknown';
    state.draft.access_key = '4'.repeat(44);
    state.draft.signed_xml = '<NFe><Signature/></NFe>';
    state.draft.transmitted_at = new Date(Date.now() - 60_000).toISOString();
    mocks.createClient.mockReturnValue(db);
    mocks.sendSoapToSefaz.mockImplementation(async () => {
      Object.assign(state.draft, { status: 'transmitting', updated_at: new Date().toISOString() });
      return identifiedNotFoundReply(state.draft.access_key!);
    });
    const handler = await getHandler();
    const res = createResponse();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-token' },
      body: { draftId: state.draft.id, productionConfirmed: false } } as any, res.response);
    expect(res.body).toMatchObject({ success: false, pending: true });
    expect(res.body.retryAllowed).toBeUndefined();
    expect(state.draft.status).toBe('transmitting');
  });

  it.each(['key', 'environment', 'missing-environment', 'duplicate', 'malformed'])(
    'consulta217 com identidade %s não libera outra tentativa', async mismatch => {
      const { db, state } = createDatabase();
      state.draft.status = 'unknown';
      state.draft.access_key = '4'.repeat(44);
      state.draft.signed_xml = '<NFe><Signature/></NFe>';
      state.draft.transmitted_at = new Date(Date.now() - 60_000).toISOString();
      const valid = identifiedNotFoundReply(state.draft.access_key);
      const invalid = mismatch === 'key' ? valid.replace(state.draft.access_key, '5'.repeat(44))
        : mismatch === 'environment' ? valid.replace('<tpAmb>1', '<tpAmb>2')
        : mismatch === 'missing-environment' ? valid.replace('<tpAmb>1</tpAmb>', '')
        : mismatch === 'duplicate' ? '<root>' + valid + valid + '</root>'
        : valid.replace('</retConsSitNFe>', '');
      mocks.createClient.mockReturnValue(db);
      mocks.sendSoapToSefaz.mockResolvedValue(invalid);
      const handler = await getHandler();
      const res = createResponse();
      await handler({ method: 'POST', headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: false } } as any, res.response);
      expect(res.body).toMatchObject({ success: false, pending: true });
      expect(res.body.retryAllowed).toBeUndefined();
      expect(state.draft.status).toBe('unknown');
    }
  );

  it.each(['matching', 'root-key', 'protocol-key', 'environment', 'duplicate-protocol'])(
    'consulta100 confirma a identidade antes de persistir (%s)', async scenario => {
      const { db, state } = createDatabase();
      mocks.createClient.mockReturnValue(db);
      mocks.sendSoapToSefaz.mockImplementation(({ xmlPayload }: { xmlPayload: string }) =>
        xmlPayload.includes('<xServ>CONSULTAR</xServ>') ? Promise.resolve(uncertainReply) : Promise.reject(new Error('timeout')));
      const handler = await getHandler();
      const first = createResponse();
      await handler({ method: 'POST', headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: true } } as any, first.response);
      expect(first.body.pending).toBe(true);
      const key = state.draft.access_key!;
      const signed = state.draft.signed_xml;
      const protocol = `<protNFe><infProt><tpAmb>1</tpAmb><chNFe>${scenario === 'protocol-key' ? '5'.repeat(44) : key}</chNFe><cStat>100</cStat><nProt>141260000123456</nProt><dhRecbto>2026-09-26T12:00:00-03:00</dhRecbto></infProt></protNFe>`;
      const query = `<retConsSitNFe xmlns="http://www.portalfiscal.inf.br/nfe"><tpAmb>${scenario === 'environment' ? 2 : 1}</tpAmb><chNFe>${scenario === 'root-key' ? '5'.repeat(44) : key}</chNFe><cStat>100</cStat>${protocol}${scenario === 'duplicate-protocol' ? protocol : ''}</retConsSitNFe>`;
      mocks.sendSoapToSefaz.mockResolvedValue(query);
      const result = createResponse();
      await handler({ method: 'POST', headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: false } } as any, result.response);
      expect(result.statusCode).toBe(scenario === 'matching' ? 200 : 202);
      expect(state.draft.status).toBe(scenario === 'matching' ? 'authorized' : 'unknown');
      expect(state.draft.access_key).toBe(key);
      expect(state.draft.signed_xml).toBe(signed);
      expect(state.rpcCalls.filter(call => call.name === 'persist_authorized_nfe_operation_draft')).toHaveLength(scenario === 'matching' ? 1 : 0);
      expect(mocks.sendSoapToSefaz.mock.calls.filter(([input]) => !input.xmlPayload.includes('<xServ>CONSULTAR</xServ>'))).toHaveLength(1);
    }
  );

  it('resposta atrasada da preparação não transmite uma versão superada da tentativa', async () => {
    const { db, state } = createDatabase();
    const rpc = db.rpc;
    db.rpc = async (name, args) => {
      const response = await rpc(name, args);
      if (name === 'prepare_nfe_operation_attempt') {
        state.draft.updated_at = new Date(Date.parse(state.draft.updated_at) + 1000).toISOString();
      }
      return response;
    };
    mocks.createClient.mockReturnValue(db);
    const handler = await getHandler();
    const res = createResponse();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-token' },
      body: { draftId: state.draft.id, productionConfirmed: true } } as any, res.response);
    expect(res.statusCode).toBe(503);
    expect(res.body).toMatchObject({ success: false, pending: true });
    expect(state.draft.status).toBe('transmitting');
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
  });

  it.each(['failStart', 'loseStartResponse'] as const)('início de transmissão não confirmado (%s) não envia SOAP', async failure => {
    const { db, state } = createDatabase();
    state[failure] = true;
    mocks.createClient.mockReturnValue(db);
    const handler = await getHandler();
    const res = createResponse();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-token' },
      body: { draftId: state.draft.id, productionConfirmed: true } } as any, res.response);
    expect(res.statusCode).toBe(503);
    expect(res.body).toMatchObject({ success: false, pending: true });
    expect(state.draft.status).toBe('transmitting');
    expect(state.draft.access_key).toMatch(/^\d{44}$/);
    expect(state.draft.signed_xml).toBeTruthy();
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
    expect(state.rpcCalls.some(call => call.name === 'persist_authorized_nfe_operation_draft')).toBe(false);
  });
}
