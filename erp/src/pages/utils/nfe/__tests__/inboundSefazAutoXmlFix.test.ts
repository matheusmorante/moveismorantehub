import { describe, expect, it, vi } from 'vitest';
import crypto from 'node:crypto';
import tls from 'node:tls';
import { icpBrasilRoots } from '../../../../../../api/nfe/icpBrasilRoots';
import { isPreTransmissionSefazTransportFailure } from '../../../../../../api/nfe/sefazTransportDiagnostic';
import { consultNextRegisteredSummary } from '../../../../../../api/nfe/inbound-manifestation/consultNextRegisteredSummary';
import { parseNfeXml } from '../../../../../../supabase/functions/sefaz-inbound-sync/utils/xmlParser';
import { persistParsedInvoice } from '../../../../../../supabase/functions/sefaz-inbound-sync/utils/nsuRecovery';

const SAMPLE_KEY = '41261211494800000100550010000292641000358608';

const FULL_NFE_XML = `<?xml version="1.0" encoding="utf-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">
  <NFe>
    <infNFe Id="NFe${SAMPLE_KEY}" versao="4.00">
      <ide>
        <natOp>VENDA DE PRODUCAO</natOp>
        <mod>55</mod>
        <serie>1</serie>
        <nNF>29264</nNF>
        <dhEmi>2026-12-17T12:07:53-03:00</dhEmi>
        <dhSaiEnt>2026-12-17T12:30:00-03:00</dhSaiEnt>
        <tpAmb>1</tpAmb>
      </ide>
      <emit>
        <CNPJ>11494800000100</CNPJ>
        <xNome>MOPAR INDUSTRIA LTDA</xNome>
        <xFant>MOPAR</xFant>
        <IE>9012345678</IE>
        <enderEmit>
          <xLgr>RUA TESTE</xLgr>
          <nro>100</nro>
          <xBairro>CENTRO</xBairro>
          <xMun>ARAPONGAS</xMun>
          <UF>PR</UF>
          <CEP>86700000</CEP>
        </enderEmit>
      </emit>
      <dest>
        <CNPJ>44512248000107</CNPJ>
        <xNome>MOVEIS MORANTE LTDA</xNome>
      </dest>
      <det nItem="1">
        <prod>
          <cProd>COD-001</cProd>
          <cEAN>7891234567890</cEAN>
          <xProd>ROUPEIRO AURORA 6P</xProd>
          <NCM>94035000</NCM>
          <CEST>2800100</CEST>
          <CFOP>5101</CFOP>
          <uCom>UN</uCom>
          <qCom>2.0000</qCom>
          <vUnCom>450.00</vUnCom>
          <vProd>900.00</vProd>
          <vFrete>30.00</vFrete>
          <vDesc>10.00</vDesc>
        </prod>
        <imposto>
          <ICMS><ICMS00><orig>0</orig><CST>00</CST><vBC>900.00</vBC><pICMS>12.00</pICMS><vICMS>108.00</vICMS></ICMS00></ICMS>
          <IPI><IPITrib><CST>50</CST><pIPI>3.25</pIPI><vIPI>29.25</vIPI></IPITrib></IPI>
        </imposto>
        <infAdProd>COR CINAMOMO/OFF WHITE</infAdProd>
      </det>
      <total>
        <ICMSTot>
          <vProd>900.00</vProd>
          <vFrete>30.00</vFrete>
          <vSeg>5.00</vSeg>
          <vDesc>10.00</vDesc>
          <vIPI>29.25</vIPI>
          <vOutro>2.00</vOutro>
          <vICMS>108.00</vICMS>
          <vST>0.00</vST>
          <vNF>956.25</vNF>
        </ICMSTot>
      </total>
      <infAdic><infCpl>ENTREGA PROGRAMADA</infCpl></infAdic>
    </infNFe>
  </NFe>
  <protNFe versao="4.00">
    <infProt><nProt>141260000123456</nProt></infProt>
  </protNFe>
</nfeProc>`;

describe('SEFAZ inbound full XML and TLS trust fixes', () => {
  it('bundles official ISRG Root YR (signed by ISRG Root X1) and Root YE (signed by ISRG Root X2)', () => {
    const x1Pem = tls.rootCertificates.find((pem) =>
      new crypto.X509Certificate(pem).subject.includes('CN=ISRG Root X1')
    );
    const x2Pem = tls.rootCertificates.find((pem) =>
      new crypto.X509Certificate(pem).subject.includes('CN=ISRG Root X2')
    );
    expect(x1Pem).toBeTruthy();
    expect(x2Pem).toBeTruthy();

    const certs = icpBrasilRoots.map((pem) => new crypto.X509Certificate(pem));
    const rootYr = certs.find((cert) => cert.subject.includes('CN=Root YR'));
    const rootYe = certs.find((cert) => cert.subject.includes('CN=Root YE'));

    expect(rootYr).toBeTruthy();
    expect(rootYe).toBeTruthy();
    expect(rootYr!.verify(new crypto.X509Certificate(x1Pem!).publicKey)).toBe(true);
    expect(rootYe!.verify(new crypto.X509Certificate(x2Pem!).publicKey)).toBe(true);
  });

  it('distinguishes pre-transmission TLS/DNS errors from uncertain post-transmission failures', () => {
    expect(isPreTransmissionSefazTransportFailure({ code: 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY' })).toBe(true);
    expect(isPreTransmissionSefazTransportFailure({ code: 'ENOTFOUND' })).toBe(true);
    expect(isPreTransmissionSefazTransportFailure({ code: 'ECONNREFUSED' })).toBe(true);
    expect(isPreTransmissionSefazTransportFailure({ code: 'ETIMEDOUT' })).toBe(false);
    expect(isPreTransmissionSefazTransportFailure({ code: 'ECONNRESET' })).toBe(false);
  });

  it('parses and persists complete procNFe with full items and fiscal fields', async () => {
    const parsed = parseNfeXml(FULL_NFE_XML, '395', 1, '44512248000107');
    expect(parsed).toBeTruthy();
    expect(parsed!.itens).toHaveLength(1);
    expect(parsed!.itens[0]).toMatchObject({
      productCode: 'COD-001',
      productDescription: 'ROUPEIRO AURORA 6P',
      additionalDescription: 'COR CINAMOMO/OFF WHITE',
      ean: '7891234567890',
      ncm: '94035000',
      cest: '2800100',
      quantity: 2,
      unitCost: 450,
      totalCost: 900,
      ipiPercent: 3.25,
      ipiValue: 29.25,
      discountValue: 10,
    });
    expect(parsed).toMatchObject({
      natureza_operacao: 'VENDA DE PRODUCAO',
      protocolo: '141260000123456',
      emitente_ie: '9012345678',
      valor_desconto: 10,
      valor_seguro: 5,
      outras_despesas: 2,
      informacoes_adicionais: 'ENTREGA PROGRAMADA',
    });

    const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
    const persisted = await persistParsedInvoice({ rpc }, parsed);
    expect(persisted).toBe(true);
    expect(rpc).toHaveBeenCalledWith('persist_sefaz_inbound_invoice', {
      p_invoice: expect.objectContaining({
        chave_acesso: SAMPLE_KEY,
        xml_conteudo: FULL_NFE_XML,
        itens: expect.arrayContaining([expect.objectContaining({ productCode: 'COD-001', quantity: 2 })]),
      }),
      p_received_full_xml: true,
    });
  });

  it('strips items and full XML when procNFe arrives with all zeroed commercial quantities/values', async () => {
    const zeroedXml = FULL_NFE_XML
      .replace('<qCom>2.0000</qCom>', '<qCom>0.0000</qCom>')
      .replace('<vUnCom>450.00</vUnCom>', '<vUnCom>0.00</vUnCom>')
      .replace('<vProd>900.00</vProd>', '<vProd>0.00</vProd>');
    const parsed = parseNfeXml(zeroedXml, '396', 1, '44512248000107');
    const rpc = vi.fn().mockResolvedValue({ data: true, error: null });

    await persistParsedInvoice({ rpc }, parsed);
    expect(rpc).toHaveBeenCalledWith('persist_sefaz_inbound_invoice', {
      p_invoice: expect.objectContaining({
        chave_acesso: SAMPLE_KEY,
        xml_conteudo: null,
        itens: [],
      }),
      p_received_full_xml: true,
    });
  });

  it('marks xmlCompleted when consultNextRegisteredSummary persists full XML with commercial items', async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null });
    const db = {
      functions: {
        invoke: vi.fn().mockResolvedValue({
          data: {
            success: true,
            cStat: '138',
            xMotivo: 'Documento localizado',
            document: { kind: 'full', hasCommercialData: true, itemsCount: 1, persisted: true },
          },
          error: null,
        }),
      },
      from: vi.fn((table: string) => {
        if (table === 'inbound_invoices') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { xml_conteudo: FULL_NFE_XML, itens: [{ quantity: 2, unitCost: 450, totalCost: 900 }] },
                  error: null,
                }),
              }),
            }),
          };
        }
        return { upsert };
      }),
    } as any;

    const result = await consultNextRegisteredSummary(
      db,
      '44512248000107',
      { id: 'inv-1', chave_acesso: SAMPLE_KEY, ambiente: 1 },
      0,
      'Bearer user-jwt-token'
    );

    expect(db.functions.invoke).toHaveBeenCalledWith('sefaz-inbound-sync', {
      body: { accessKey: SAMPLE_KEY, environment: 'production' },
      headers: { Authorization: 'Bearer user-jwt-token' },
    });
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({
      success: true,
      processed: true,
      xmlCompleted: true,
      xmlItemsCount: 1,
      hasMore: false,
    });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        access_key: SAMPLE_KEY,
        environment: 1,
        result: 'full_received',
      }),
      { onConflict: 'access_key,environment' }
    );
  });

  it('keeps missing qCom at 0, preserves det nItem attribute, and handles invalid dhSaiEnt safely', () => {
    const xmlWithMissingQtyAndBadExitDate = FULL_NFE_XML
      .replace('<dhSaiEnt>2026-12-17T12:30:00-03:00</dhSaiEnt>', '<dhSaiEnt>data-invalida</dhSaiEnt>')
      .replace('<det nItem="1">', '<det nItem="7">')
      .replace('<qCom>2.0000</qCom>', '<qCom></qCom>')
      .replace('<vUnCom>450.00</vUnCom>', '<vUnCom></vUnCom>')
      .replace('<vProd>900.00</vProd>', '<vProd></vProd>');

    const parsed = parseNfeXml(xmlWithMissingQtyAndBadExitDate, '397', 1, '44512248000107');
    expect(parsed).toBeTruthy();
    expect(parsed!.data_saida_entrada).toBeNull();
    expect(parsed!.itens).toHaveLength(1);
    expect(parsed!.itens[0]).toMatchObject({
      itemNumber: 7,
      quantity: 0,
      unitCost: 0,
      totalCost: 0,
    });
  });

  it('persists full_without_commercial_data without retrying indefinitely when XML has zeroed items', async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null });
    const db = {
      functions: {
        invoke: vi.fn().mockResolvedValue({
          data: {
            success: true,
            cStat: '138',
            xMotivo: 'Documento localizado',
            document: { kind: 'full', hasCommercialData: false, itemsCount: 1, persisted: false },
          },
          error: null,
        }),
      },
      from: vi.fn((table: string) => {
        if (table === 'inbound_invoices') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { xml_conteudo: '<resNFe></resNFe>', itens: [] },
                  error: null,
                }),
              }),
            }),
          };
        }
        return { upsert };
      }),
    } as any;

    const result = await consultNextRegisteredSummary(
      db,
      '44512248000107',
      { id: 'inv-2', chave_acesso: SAMPLE_KEY, ambiente: 1 },
      0,
      'Bearer user-jwt-token'
    );

    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({
      success: true,
      xmlCompleted: false,
      xmlLookupPending: false,
      hasMore: false,
    });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        access_key: SAMPLE_KEY,
        environment: 1,
        result: 'full_without_commercial_data',
      }),
      { onConflict: 'access_key,environment' }
    );
  });
});
