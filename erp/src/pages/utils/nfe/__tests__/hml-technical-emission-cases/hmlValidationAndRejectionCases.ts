import { expect, it, vi } from 'vitest';
import {
  consultAuthorizedHmlTechnical,
  emitHmlTechnical,
  recoverHmlTechnical,
  retryHmlTechnical,
} from '../../../../../../../api/nfe/emitHmlTechnical';
import { embeddedNfeXml } from '../../../../../../../api/nfe/xmlEnvelope';
import { candidate, command, database, decision, hash, requestId, runId } from './hmlEmissionFixtures';

type HmlCaseContext = {
  mocks: Record<string, any>;
};

export function registerHmlValidationAndRejectionCases({ mocks }: HmlCaseContext) {
  it('registra a causa classificada da falha de reserva sem incluir dados do destinatário', async () => {
    const state = database();
    const rpc = state.rpc.getMockImplementation()!;
    state.rpc.mockImplementation(async (name, args) =>
      name === 'prepare_nfe_fiscal_snapshot'
        ? {
            data: null,
            error: { code: '42883', message: 'function missing for CPF 123.456.789-09' } as any,
          }
        : rpc(name, args)
    );
    const diagnosticLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const result = await emitHmlTechnical(state.db, command, candidate, {});

    expect(result.status).toBe(503);
    expect(result.body).toMatchObject({
      code: 'HML_SNAPSHOT_RESERVATION_FAILED',
      diagnosticStage: 'snapshot-reservation',
      databaseCode: '42883',
      diagnosticCategory: 'SQL_FUNCTION_NOT_FOUND',
      numberReserved: false,
      sefazContacted: false,
    });
    expect(result.body.diagnosticId).toEqual(expect.any(String));
    expect(diagnosticLog).toHaveBeenCalledWith(
      '[NF-e HML] Falha na reserva atômica do snapshot',
      expect.objectContaining({ diagnosticId: result.body.diagnosticId, databaseCode: '42883' })
    );
    expect(JSON.stringify(diagnosticLog.mock.calls)).not.toContain('123.456.789-09');
  });

  it('bloqueia IE com DV inválido antes de reservar número ou contatar a SEFAZ', async () => {
    const state = database();
    const invalid = {
      ...candidate,
      issuerProfile: { ...candidate.issuerProfile, companyIE: '9091234567' },
    };
    const result = await emitHmlTechnical(state.db, command, invalid, {});
    expect(result.body).toMatchObject({
      code: 'HML_ISSUER_IE_INVALID',
      numberReserved: false,
      sefazContacted: false,
    });
    expect(state.calls).toHaveLength(0);
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
  });
  it('preserva rejeição 209 em chamadas repetidas sem consulta nem retransmissão', async () => {
    const state = database();
    mocks.sendSoapToSefaz.mockResolvedValue('<retEnviNFe><cStat>209</cStat></retEnviNFe>');
    await emitHmlTechnical(state.db, command, candidate, {});
    Object.assign(state.document!, {
      status: 'erro',
      xml_protocolo: '<retEnviNFe><cStat>209</cStat><xMotivo>IE inválida</xMotivo></retEnviNFe>',
    });
    const original = structuredClone(state.document);
    mocks.sendSoapToSefaz.mockClear();
    state.calls.length = 0;
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await retryHmlTechnical(state.db, 'doc-hml');
      expect(result.body).toMatchObject({
        code: 'HML_ISSUER_IE_CORRECTION_REQUIRED',
        cStat: '209',
        pending: false,
        sefazContacted: false,
      });
    }
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
    expect(state.calls).toHaveLength(0);
    expect(state.document).toEqual(original);
  });
  it('bloqueia série avulsa 900 antes de reservar snapshot, número ou enviar SOAP', async () => {
    const state = database();
    const result = await emitHmlTechnical(state.db, command, candidate, {
      nfeHomologationSerie: '900',
    });
    expect(result.body).toMatchObject({
      code: 'HML_SEQUENCE_INVALID',
      numberReserved: false,
      sefazContacted: false,
    });
    expect(state.calls).toHaveLength(0);
    expect(state.document).toBeNull();
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
  });
  it('preserva rejeição 244 e orienta correção sem consultar ou retransmitir o XML rejeitado', async () => {
    const state = database();
    mocks.sendSoapToSefaz.mockResolvedValue('<retEnviNFe><cStat>244</cStat></retEnviNFe>');
    await emitHmlTechnical(state.db, command, candidate, {});
    Object.assign(state.document!, {
      status: 'erro',
      serie: '900',
      xml_protocolo:
        '<retEnviNFe><cStat>244</cStat><xMotivo>Série incompatível</xMotivo></retEnviNFe>',
    });
    mocks.sendSoapToSefaz.mockClear();
    state.calls.length = 0;
    const result = await retryHmlTechnical(state.db, 'doc-hml');
    expect(result.body).toMatchObject({
      code: 'HML_SERIES_CORRECTION_REQUIRED',
      cStat: '244',
      pending: false,
    });
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
    expect(state.calls).toHaveLength(0);
    expect(state.document?.serie).toBe('900');
  });
  const displayed = { ncm: '94036000', cfop: '5102', origem: '0', cest: '', csosn: '103' };
  it.each([
    ['NCM', { ncm: '94034000' }],
    ['CFOP', { cfop: '5101' }],
    ['origem', { origem: '2' }],
    ['CEST', { cest: '2804400' }],
    ['CSOSN', { csosn: '102' }],
    ['todos', { ncm: '94034000', cfop: '5101', origem: '2', cest: '2804400', csosn: '102' }],
  ])('preserva %s do comando até o XML na chamada SOAP controlada', async (_field, changes) => {
    const state = database();
    const selected = { ...displayed, ...changes };
    const itemFiscalSelections = { '1': selected };
    const itemCsosnOverrides = { '1': selected.csosn };
    mocks.sendSoapToSefaz.mockResolvedValue(
      '<retEnviNFe><cStat>999</cStat><xMotivo>TEST_AUT_CONTROLLED</xMotivo></retEnviNFe>'
    );
    await emitHmlTechnical(
      state.db,
      { ...command, itemFiscalSelections, itemCsosnOverrides },
      {
        ...candidate,
        emissionRequest: { ...candidate.emissionRequest, itemFiscalSelections, itemCsosnOverrides },
      },
      {}
    );
    expect(state.calls[0].args.p_item_fiscal_selections).toEqual(itemFiscalSelections);
    const { XmlDocument } = await import('libxml2-wasm');
    const xml = XmlDocument.fromString(mocks.sendSoapToSefaz.mock.calls[0][0].xmlPayload);
    try {
      const ns = { n: 'http://www.portalfiscal.inf.br/nfe' };
      for (const [field, tag] of [
        ['ncm', 'NCM'],
        ['cfop', 'CFOP'],
        ['origem', 'orig'],
        ['cest', 'CEST'],
        ['csosn', 'CSOSN'],
      ] as const) {
        const nodes = xml.find(`//n:det[@nItem='1']//n:${tag}`, ns);
        expect(nodes.map((node) => node.content)).toEqual(selected[field] ? [selected[field]] : []);
      }
      expect(mocks.sendSoapToSefaz.mock.calls[0][0].xmlPayload).not.toContain('<?xml');
      expect(state.document?.xml_nfe).toContain('<?xml');
    } finally {
      xml.dispose();
    }
  });

  it('bloqueia alteração de classificação introduzida pela assinatura antes do SOAP', async () => {
    const state = database();
    const itemFiscalSelections = { '1': displayed };
    mocks.signNfeXml.mockImplementation((xml: string) =>
      xml.replace('<NCM>94036000</NCM>', '<NCM>94034000</NCM>')
    );
    const result = await emitHmlTechnical(
      state.db,
      { ...command, itemFiscalSelections },
      { ...candidate, emissionRequest: { ...candidate.emissionRequest, itemFiscalSelections } },
      {}
    );
    expect(result.body).toMatchObject({ code: 'HML_XML_INVALID', sefazContacted: false });
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
    expect(
      state.calls.some((call) => call.name === 'reserve_hml_nfe_outbound_with_replacement')
    ).toBe(false);
  });
  it('blocks invalid CSRT configuration before numbering and returns only field names', async () => {
    vi.stubEnv('NFE_CSRT_ID', 'INVALID_TEST_AUT');
    const { db, rpc } = database();
    const result = await emitHmlTechnical(db, command, candidate, {});
    expect(result.body).toMatchObject({
      code: 'HML_CERTIFICATE_OR_CSRT_UNAVAILABLE',
      numberReserved: false,
      sefazContacted: false,
      configurationIssues: ['responsibleTechnician.csrtId'],
    });
    expect(JSON.stringify(result.body)).not.toContain('INVALID_TEST_AUT');
    expect(rpc).not.toHaveBeenCalled();
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
  });
}
