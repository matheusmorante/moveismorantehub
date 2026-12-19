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

export function registerDraftIdentityAndPreviewCases({ mocks, getHandler }: DraftCaseContext) {
  it.each(['key', 'root-environment', 'protocol-environment', 'missing-key', 'duplicate-protocol',
    'duplicate-result', 'namespace', 'malformed', 'doctype', 'root-status', 'invalid-date', 'missing-date'])(
    'autorização direta divergente mantém pendência sem persistir (%s)', async scenario => {
      const { db, state } = createDatabase();
      mocks.createClient.mockReturnValue(db);
      mocks.sendSoapToSefaz.mockImplementation(input => {
        const reply = authorizationReplyFromRequest(input);
        const protocol = reply.match(/<protNFe>[\s\S]*?<\/protNFe>/)![0];
        switch (scenario) {
          case 'key': return reply.replace(state.draft.access_key!, sourceKey);
          case 'root-environment': return reply.replace('<tpAmb>1', '<tpAmb>2');
          case 'protocol-environment': return reply.replace('<infProt><tpAmb>1', '<infProt><tpAmb>2');
          case 'missing-key': return reply.replace(/<chNFe>[\s\S]*?<\/chNFe>/, '');
          case 'duplicate-protocol': return reply.replace(protocol, protocol + protocol);
          case 'duplicate-result': return `<responses>${reply}${reply}</responses>`;
          case 'namespace': return reply.replace('http://www.portalfiscal.inf.br/nfe', 'urn:untrusted');
          case 'malformed': return reply.replace('</retEnviNFe>', '');
          case 'doctype': return '<!DOCTYPE retEnviNFe [<!ENTITY nfh "unused">]>' + reply;
          case 'root-status': return reply.replace('<cStat>104', '<cStat>105');
          case 'invalid-date': return reply.replace('2026-09-26T12:00:00-03:00', 'invalid-date');
          case 'missing-date': return reply.replace(/<dhRecbto>.*?<\/dhRecbto>/, '');
          default: throw new Error('Cenário não configurado');
        }
      });
      const handler = await getHandler();
      const res = createResponse();
      await handler({ method: 'POST', headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: true } } as any, res.response);
      expect(res.statusCode).toBe(202);
      expect(res.body).toMatchObject({ success: false, pending: true, reconciliationRequired: true,
        accessKey: state.draft.access_key });
      expect(state.draft.status).toBe('transmitting');
      expect(state.draft.signed_xml).toBeTruthy();
      expect(state.rpcCalls.some(call => call.name === 'persist_authorized_nfe_operation_draft')).toBe(false);
      expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(1);
    }
  );

  it.each(['', '<html>Bad Gateway</html>', '<soap:Fault>Unavailable</soap:Fault>',
    '<retEnviNFe><cStat>104</cStat><protNFe><infProt><cStat>100</cStat></infProt></protNFe></retEnviNFe>',
    '<retEnviNFe><cStat>104</cStat><protNFe><infProt><cStat>539</cStat>',
    '<retConsSitNFe><cStat>217</cStat></retConsSitNFe>'])(
    'resposta de transmissão inconclusiva não vira rejeição definitiva (%s)', async reply => {
      const { db, state } = createDatabase();
      mocks.createClient.mockReturnValue(db);
      mocks.sendSoapToSefaz.mockResolvedValueOnce(reply).mockResolvedValue(uncertainReply);
      const handler = await getHandler();
      const res = createResponse();
      await handler({ method: 'POST', headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: true } } as any, res.response);
      expect(res.statusCode).toBe(202);
      expect(res.body).toMatchObject({ success: false, pending: true });
      expect(state.draft.status).toBe('unknown');
      expect(state.draft.access_key).toBeTruthy();
      expect(state.draft.signed_xml).toBeTruthy();
      expect(state.rpcCalls.some(call => call.name === 'persist_authorized_nfe_operation_draft')).toBe(false);
      expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(2);
      expect(mocks.sendSoapToSefaz.mock.calls[1][0].xmlPayload).toContain('<xServ>CONSULTAR</xServ>');
    }
  );

  it.each(['539', '108', '109', '999', 'rejection-key', 'rejection-environment', 'rejection-duplicate'])(
    'retorno %s exige consulta em vez de declarar rejeição definitiva', async scenario => {
      const { db, state } = createDatabase();
      mocks.createClient.mockReturnValue(db);
      mocks.sendSoapToSefaz.mockImplementationOnce(input => {
        const reply = authorizationReplyFromRequest(input).replace('<cStat>100', `<cStat>${scenario.startsWith('rejection-') ? '434' : scenario}`);
        if (scenario === 'rejection-key') return reply.replace(state.draft.access_key!, sourceKey);
        if (scenario === 'rejection-environment') return reply.replace('<tpAmb>1', '<tpAmb>2');
        if (scenario === 'rejection-duplicate') return `<responses>${reply}${reply}</responses>`;
        return reply;
      }).mockResolvedValue(uncertainReply);
      const handler = await getHandler();
      const res = createResponse();
      await handler({ method: 'POST', headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: true } } as any, res.response);
      expect(res.statusCode).toBe(202);
      expect(res.body).toMatchObject({ success: false, pending: true });
      expect(state.draft.status).toBe('unknown');
      expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(2);
      expect(mocks.sendSoapToSefaz.mock.calls[1][0].xmlPayload).toContain('<xServ>CONSULTAR</xServ>');
    }
  );

  it('registra rejeição de lote identificada sem protocolo por item', async () => {
    const { db, state } = createDatabase();
    mocks.createClient.mockReturnValue(db);
    mocks.sendSoapToSefaz.mockResolvedValue('<retEnviNFe xmlns="http://www.portalfiscal.inf.br/nfe"><tpAmb>1</tpAmb><cStat>215</cStat><xMotivo>Falha no schema XML</xMotivo></retEnviNFe>');
    const handler = await getHandler();
    const res = createResponse();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-token' },
      body: { draftId: state.draft.id, productionConfirmed: true } } as any, res.response);
    expect(res.statusCode).toBe(422);
    expect(res.body).toMatchObject({ pending: false, status: 'rejected', cStat: '215' });
    expect(state.draft.status).toBe('rejected');
    expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(1);
  });

  it('rejeição tardia não declara rejeitada uma tentativa com versão mais recente', async () => {
    const { db, state } = createDatabase();
    mocks.createClient.mockReturnValue(db);
    mocks.sendSoapToSefaz.mockImplementation(input => {
      state.draft.updated_at = new Date(Date.parse(state.draft.updated_at) + 1000).toISOString();
      state.draft.status = 'unknown';
      return authorizationReplyFromRequest(input).replace('<cStat>100', '<cStat>434');
    });
    const handler = await getHandler();
    const res = createResponse();
    await handler({ method: 'POST', headers: { authorization: 'Bearer user-token' },
      body: { draftId: state.draft.id, productionConfirmed: true } } as any, res.response);
    expect(res.statusCode).toBe(503);
    expect(res.body).toMatchObject({ success: false, pending: true, reconciliationRequired: true });
    expect(res.body.status).not.toBe('rejected');
    expect(state.draft.status).toBe('unknown');
    expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(1);
  });

  it.each(['empty', 'unrelated-id', 'object', 'error', 'throw', 'lost-commit-response'])(
    'confirmação de gravação %s mantém pendência em vez de declarar conclusão', async scenario => {
      const { db, state } = createDatabase();
      const rpc = db.rpc;
      db.rpc = async (name, args) => {
        if (name !== 'persist_authorized_nfe_operation_draft') return rpc(name, args);
        if (scenario === 'lost-commit-response') await rpc(name, args);
        else state.rpcCalls.push({ name, args });
        if (scenario === 'throw' || scenario === 'lost-commit-response') throw new Error('Resposta RPC perdida');
        if (scenario === 'error') return { data: null, error: { message: 'Gravação não confirmada' } };
        return { data: scenario === 'empty' ? null : scenario === 'object' ? { id: state.draft.id } : sourceKey,
          error: null };
      };
      mocks.createClient.mockReturnValue(db);
      mocks.sendSoapToSefaz.mockImplementation(authorizationReplyFromRequest);
      const handler = await getHandler();
      const res = createResponse();
      await handler({ method: 'POST', headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, productionConfirmed: true } } as any, res.response);
      expect(res.statusCode).toBe(503);
      expect(res.body).toMatchObject({ pending: true, reconciliationRequired: true, accessKey: state.draft.access_key });
      expect(res.body.status).not.toBe('authorized');
      expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(1);
      if (scenario === 'lost-commit-response') {
        const recovered = createResponse();
        await handler({ method: 'POST', headers: { authorization: 'Bearer user-token' },
          body: { draftId: state.draft.id, productionConfirmed: false } } as any, recovered.response);
        expect(recovered.statusCode).toBe(200);
        expect(recovered.body.documentId).toBe(state.draft.id);
        expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(1);
      }
    }
  );

  it('permite prévia do XML do estorno a administradores sem reservar número nem transmitir à SEFAZ', async () => {
    const { db, state } = createDatabase('estorno');
    mocks.createClient.mockReturnValue(db);
    mocks.authorizeFiscalOperator.mockResolvedValue({ ok: true, userId: 'admin-1', isAdministrator: true });
    const handler = await getHandler();
    const res = createResponse();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer admin-token' },
        body: { draftId: state.draft.id, previewOnly: true },
      } as any,
      res.response
    );
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      preview: true,
    });
    expect(typeof res.body.xml).toBe('string');
    expect(res.body.xml).toContain('<NFe');
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
    expect(state.rpcCalls.some(call => call.name === 'prepare_nfe_operation_attempt')).toBe(false);
  });

  it('bloqueia prévia do XML para operadores sem privilégio de administrador', async () => {
    const { db, state } = createDatabase('estorno');
    mocks.createClient.mockReturnValue(db);
    mocks.authorizeFiscalOperator.mockResolvedValue({ ok: true, userId: 'user-1', isAdministrator: false });
    const handler = await getHandler();
    const res = createResponse();
    await handler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer user-token' },
        body: { draftId: state.draft.id, previewOnly: true },
      } as any,
      res.response
    );
    expect(res.statusCode).toBe(403);
    expect(res.body).toMatchObject({
      success: false,
      code: 'FISCAL_XML_PREVIEW_ADMIN_REQUIRED',
    });
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
  });
}
