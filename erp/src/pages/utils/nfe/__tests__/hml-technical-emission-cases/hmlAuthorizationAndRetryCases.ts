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

export function registerHmlAuthorizationAndRetryCases({ mocks }: HmlCaseContext) {
  it('reserva XML assinado antes do SOAP e grava autorização e item pela RPC', async () => {
    const state = database();
    mocks.sendSoapToSefaz.mockImplementation(async ({ xmlPayload }: { xmlPayload: string }) => {
      const key = xmlPayload.match(/Id="NFe(\d{44})"/)?.[1];
      return `<retEnviNFe><cStat>104</cStat><protNFe><infProt><chNFe>${key}</chNFe><cStat>100</cStat><xMotivo>Autorizado</xMotivo><nProt>141260000000001</nProt></infProt></protNFe></retEnviNFe>`;
    });
    const result = await emitHmlTechnical(state.db, command, candidate, {});
    expect(result.body).toMatchObject({
      success: true,
      documentId: 'doc-hml',
      environment: 2,
      protocolNumber: '141260000000001',
    });
    expect(state.calls.map((call) => call.name)).toEqual([
      'prepare_nfe_fiscal_snapshot',
      'reserve_hml_nfe_outbound_with_replacement',
      'persist_hml_nfe_result',
      'release_hml_nfe_attempt',
    ]);
    expect(state.calls[0].args).toMatchObject({
      p_modelo: '55',
      p_serie: '1',
      p_ambiente: 2,
    });
    expect(state.calls[0].args).not.toHaveProperty('p_requested_number');
    expect(state.calls[1].args.p_signed_xml).toContain(
      '<ICMSSN102><orig>0</orig><CSOSN>103</CSOSN>'
    );
    expect(state.calls[2].args).toMatchObject({
      p_status: 'homologada',
      p_protocol: '141260000000001',
    });
    expect((state.calls[2].args.p_items as unknown[]).length).toBe(1);
    expect(mocks.sendSoapToSefaz).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'https://homologacao.nfe.sefa.pr.gov.br/nfe/NFeAutorizacao4',
      })
    );
  });

  it('faz consulta SOAP real somente leitura e confere a chave/protocolo autorizados persistidos', async () => {
    const accessKey = '4'.repeat(44);
    const document = {
      id: 'doc-hml',
      order_id: runId,
      numero_nfe: 701,
      serie: '1',
      chave_acesso: accessKey,
      modelo: '55',
      ambiente: 2,
      status: 'homologada',
      numero_protocolo: '141260000000099',
      fiscal_ruleset_version: 'HML_NORMAL_SALE_V1',
    };
    mocks.sendSoapToSefaz.mockResolvedValue(
      `<retConsSitNFe><cStat>100</cStat><xMotivo>Autorizado o uso da NF-e</xMotivo><protNFe><infProt><chNFe>${accessKey}</chNFe><cStat>100</cStat><xMotivo>Autorizado o uso da NF-e</xMotivo><nProt>141260000000099</nProt><dhRecbto>2026-09-30T15:00:00-03:00</dhRecbto></infProt></protNFe></retConsSitNFe>`
    );
    const result = await consultAuthorizedHmlTechnical(document);
    expect(result.body).toMatchObject({
      success: true,
      state: 'authorized',
      sefazConsulted: true,
      documentId: 'doc-hml',
      nfeNumber: 701,
      series: '1',
      cStat: '100',
      protocolNumber: document.numero_protocolo,
      responseHash: expect.stringMatching(/^[a-f0-9]{64}$/),
    });
    expect(mocks.sendSoapToSefaz).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'https://homologacao.nfe.sefa.pr.gov.br/nfe/NFeConsultaProtocolo4',
        xmlPayload: expect.stringContaining(`<chNFe>${accessKey}</chNFe>`),
      })
    );
  });

  it('preserva a autorização original e exige reconciliação se a consulta não confirmar o protocolo', async () => {
    const accessKey = '4'.repeat(44);
    const document = {
      id: 'doc-hml',
      order_id: runId,
      numero_nfe: 701,
      serie: '1',
      chave_acesso: accessKey,
      modelo: '55',
      ambiente: 2,
      status: 'homologada',
      numero_protocolo: '141260000000099',
      fiscal_ruleset_version: 'HML_NORMAL_SALE_V1',
    };
    mocks.sendSoapToSefaz.mockResolvedValue(
      '<retConsSitNFe><cStat>217</cStat><xMotivo>Não consta</xMotivo></retConsSitNFe>'
    );
    const result = await consultAuthorizedHmlTechnical(document);
    expect(result).toMatchObject({
      status: 409,
      body: {
        success: false,
        pending: true,
        code: 'HML_AUTHORIZED_CONSULT_RECONCILIATION_REQUIRED',
        sefazConsulted: true,
      },
    });
    expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(1);
  });

  it('mantém a mesma tentativa pendente após timeout e não envia de novo', async () => {
    const state = database();
    mocks.sendSoapToSefaz.mockRejectedValue(new Error('timeout sintético'));
    const first = await emitHmlTechnical(state.db, command, candidate, {});
    expect(first.body).toMatchObject({
      code: 'HML_TRANSMISSION_UNCERTAIN',
      pending: true,
      documentId: 'doc-hml',
      diagnosticStage: 'sefaz-transmission',
      transportDiagnosticPersisted: true,
    });
    expect(state.document).toMatchObject({ status: 'pendente' });
    expect(state.document?.motivo_status).toContain('UNKNOWN_TRANSPORT_ERROR');
    expect(state.document?.motivo_status).toContain(String(first.body.diagnosticId));
    const second = await emitHmlTechnical(state.db, command, candidate, {});
    expect(second.body).toMatchObject({
      code: 'HML_RECONCILIATION_REQUIRED',
      pending: true,
      documentId: 'doc-hml',
      diagnosticStage: 'sefaz-consultation',
      transportDiagnosticPersisted: true,
    });
    expect(state.document?.motivo_status).toContain('Consulta HML inconclusiva por transporte');
    expect(state.document?.motivo_status).toContain(String(second.body.diagnosticId));
    expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(2); // autorização + consulta, sem retransmissão
    expect(mocks.sendSoapToSefaz.mock.calls[1][0].url).toContain('NFeConsultaProtocolo4');
  });

  it('não reserva nem transmite em produção', async () => {
    const state = database();
    const result = await emitHmlTechnical(
      state.db,
      { ...command, environment: 1 },
      { ...candidate, emissionRequest: { ...candidate.emissionRequest, environment: 1 } },
      {}
    );
    expect(result.body.code).toBe('PRODUCTION_FISCAL_RULESET_REQUIRED');
    expect(state.calls).toHaveLength(0);
    expect(mocks.sendSoapToSefaz).not.toHaveBeenCalled();
  });

  it('só retransmite a chave e XML originais depois de consulta 217', async () => {
    const state = database();
    mocks.sendSoapToSefaz
      .mockRejectedValueOnce(new Error('timeout sintético'))
      .mockResolvedValueOnce(
        '<retConsSitNFe><cStat>217</cStat><xMotivo>Não consta</xMotivo></retConsSitNFe>'
      )
      .mockImplementationOnce(async ({ xmlPayload }: { xmlPayload: string }) => {
        const key = xmlPayload.match(/Id="NFe(\d{44})"/)?.[1];
        return `<retEnviNFe><cStat>104</cStat><protNFe><infProt><chNFe>${key}</chNFe><cStat>100</cStat><xMotivo>Autorizado</xMotivo><nProt>141260000000002</nProt></infProt></protNFe></retEnviNFe>`;
      });
    await emitHmlTechnical(state.db, command, candidate, {});
    const original = String(state.document?.xml_nfe || '');
    const recovered = await retryHmlTechnical(state.db, 'doc-hml');
    expect(recovered.body).toMatchObject({
      success: true,
      protocolNumber: '141260000000002',
      accessKey: state.document?.chave_acesso,
    });
    expect(mocks.sendSoapToSefaz.mock.calls[1][0].url).toContain('NFeConsultaProtocolo4');
    expect(mocks.sendSoapToSefaz.mock.calls[2][0].xmlPayload).toContain(embeddedNfeXml(original));
    expect(state.calls.map((call) => call.name)).toContain('reactivate_hml_nfe_retry');
    expect(state.calls.filter((call) => call.name === 'prepare_nfe_fiscal_snapshot')).toHaveLength(
      1
    );
  });

  it('permite retransmitir o mesmo XML após uma consulta 217 já persistida', async () => {
    const state = database();
    mocks.sendSoapToSefaz.mockRejectedValueOnce(new Error('timeout sintético'));
    await emitHmlTechnical(state.db, command, candidate, {});
    const originalXml = String(state.document?.xml_nfe || '');
    const originalKey = String(state.document?.chave_acesso || '');

    mocks.sendSoapToSefaz.mockResolvedValueOnce(
      '<retConsSitNFe><cStat>217</cStat><xMotivo>Não consta</xMotivo></retConsSitNFe>'
    );
    const reconciled = await retryHmlTechnical(state.db, 'doc-hml', false);
    expect(reconciled.body).toMatchObject({
      code: 'HML_CONFIRMED_NOT_FOUND',
      pending: false,
      state: 'not_found',
      cStat: '217',
      xMotivo: 'Não consta',
      orderId: runId,
      model: '55',
      environment: 2,
      nfeNumber: state.document?.numero_nfe,
      series: state.document?.serie,
      accessKey: originalKey,
    });
    expect(state.document?.status).toBe('erro');
    expect(state.document?.xml_protocolo).toContain('<cStat>217</cStat>');

    mocks.sendSoapToSefaz
      .mockResolvedValueOnce(
        '<retConsSitNFe><cStat>217</cStat><xMotivo>Não consta</xMotivo></retConsSitNFe>'
      )
      .mockResolvedValueOnce(
        '<retEnviNFe><cStat>105</cStat><xMotivo>Em processamento</xMotivo></retEnviNFe>'
      );
    const retried = await retryHmlTechnical(state.db, 'doc-hml');

    expect(retried.body).toMatchObject({
      success: false,
      pending: true,
      cStat: '105',
      accessKey: originalKey,
    });
    expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(4);
    expect(mocks.sendSoapToSefaz.mock.calls[2][0].url).toContain('NFeConsultaProtocolo4');
    expect(mocks.sendSoapToSefaz.mock.calls[3][0].xmlPayload).toContain(
      embeddedNfeXml(originalXml)
    );
    expect(state.document?.chave_acesso).toBe(originalKey);
    expect(state.document?.xml_nfe).toBe(originalXml);
  });

  it.each([true, false])(
    'exige nova emissão para NFC-e vencida após 217 (retransmissão=%s)',
    async (allowRetransmission) => {
      const state = database();
      mocks.sendSoapToSefaz
        .mockRejectedValueOnce(Object.assign(new Error('timeout sintético'), { code: 'ETIMEDOUT' }))
        .mockResolvedValueOnce(
          '<retConsSitNFe><cStat>217</cStat><xMotivo>Não consta</xMotivo></retConsSitNFe>'
        );
      await emitHmlTechnical(state.db, command, candidate, {});
      expect(state.document).not.toBeNull();
      state.document!.modelo = '65';
      const originalXml = state.document!.xml_nfe;

      const result = await retryHmlTechnical(state.db, 'doc-hml', allowRetransmission);

      expect(result.body).toMatchObject({
        code: 'HML_NEW_EMISSION_REQUIRED',
        pending: false,
        safeNewEmission: true,
        cStat: '217',
        model: '65',
      });
      expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(2);
      expect(state.document?.xml_nfe).toBe(originalXml);
      expect(state.document?.numero_nfe).toBe(700);
    }
  );

  it('impede consulta e retry paralelos enquanto o envio original está em andamento', async () => {
    const state = database();
    let resolveResponse!: (xml: string) => void;
    const response = new Promise<string>((resolve) => {
      resolveResponse = resolve;
    });
    mocks.sendSoapToSefaz.mockReturnValueOnce(response);
    const first = emitHmlTechnical(state.db, command, candidate, {});
    await vi.waitFor(() => expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(1));
    const repeated = await emitHmlTechnical(state.db, command, candidate, {});
    const retry = await retryHmlTechnical(state.db, 'doc-hml');
    expect(repeated.body.code).toBe('HML_ATTEMPT_IN_PROGRESS');
    expect(retry.body.code).toBe('HML_ATTEMPT_IN_PROGRESS');
    expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(1);
    expect(state.document?.attemptToken).toBeTruthy();
    resolveResponse('<retEnviNFe><cStat>105</cStat></retEnviNFe>');
    await first;
    expect(state.document?.attemptToken).toBeNull();
    expect(state.calls.filter((call) => call.name === 'prepare_nfe_fiscal_snapshot')).toHaveLength(
      1
    );
  });

  it('reconcilia autorização após falha na persistência sem retransmitir nem reservar número', async () => {
    const state = database();
    const rpc = state.rpc.getMockImplementation()!;
    let failPersistence = true;
    state.rpc.mockImplementation(async (name, args) => {
      if (name === 'persist_hml_nfe_result' && failPersistence) {
        failPersistence = false;
        return { data: null, error: new Error('falha sintética') };
      }
      return rpc(name, args);
    });
    mocks.sendSoapToSefaz.mockImplementation(
      async () =>
        `<retConsSitNFe><cStat>100</cStat><protNFe><infProt><chNFe>${state.document?.chave_acesso}</chNFe><cStat>100</cStat><nProt>141260000000003</nProt></infProt></protNFe></retConsSitNFe>`
    );
    const first = await emitHmlTechnical(state.db, command, candidate, {});
    expect(first.body).toMatchObject({ code: 'HML_RESULT_PERSIST_FAILED', pending: true });
    expect(state.document?.status).toBe('processando');
    const recovered = await retryHmlTechnical(state.db, 'doc-hml');
    expect(recovered.body).toMatchObject({ success: true, protocolNumber: '141260000000003' });
    expect(state.document?.status).toBe('homologada');
    expect(mocks.sendSoapToSefaz).toHaveBeenCalledTimes(2);
    expect(mocks.sendSoapToSefaz.mock.calls[1][0].url).toContain('NFeConsultaProtocolo4');
    expect(state.calls.filter((call) => call.name === 'prepare_nfe_fiscal_snapshot')).toHaveLength(
      1
    );
  });

}
