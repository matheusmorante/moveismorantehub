import { vi } from 'vitest';
import { generateNfeAccessKey } from '../../nfeAccessKey';
import { buildReturnProductXml } from '../../fiscalOperationReview';

const sourceKey = generateNfeAccessKey({
  ufCode: '41',
  yearMonth: '2609',
  cnpj: '44512248000107',
  model: '55',
  series: '1',
  number: 699,
  emissionType: '1',
  randomCode: '87654321',
}).accessKey;
const reviewedProduct =
  '<prod><cProd>SKU-1</cProd><xProd>Cadeira</xProd><NCM>94017900</NCM><CFOP>1202</CFOP><qCom>1.0000</qCom><qTrib>1.0000</qTrib><vUnCom>100.0000</vUnCom><vProd>100.00</vProd></prod>';
const reviewedTaxes =
  '<imposto><ICMS><ICMSSN102><orig>0</orig><CSOSN>102</CSOSN></ICMSSN102></ICMS></imposto>';
const sourceDestination =
  '<dest><CPF>12345678901</CPF><xNome>Cliente Teste</xNome><enderDest><UF>PR</UF></enderDest><indIEDest>9</indIEDest></dest>';
const originalProduct =
  '<prod><cProd>SKU-1</cProd><xProd>Cadeira</xProd><NCM>94017900</NCM><CFOP>5102</CFOP><qCom>2.0000</qCom><qTrib>2.0000</qTrib><vUnCom>100.0000</vUnCom><vProd>200.00</vProd></prod>';
const authReply =
  '<retEnviNFe><cStat>104</cStat><xMotivo>Lote processado</xMotivo><protNFe><infProt><cStat>100</cStat><xMotivo>Autorizado o uso da NF-e</xMotivo><nProt>141260000123456</nProt><dhRecbto>2026-09-26T12:00:00-03:00</dhRecbto></infProt></protNFe></retEnviNFe>';
function authorizationReplyFromRequest({ xmlPayload }: { xmlPayload: string }) {
  const key = xmlPayload.match(/Id="NFe([A-Z0-9]{44})"/)?.[1];
  const environment = xmlPayload.match(/<tpAmb>([12])<\/tpAmb>/)?.[1];
  if (!key || !environment) throw new Error('Transmissão de teste sem identidade');
  return authReply
    .replace('<retEnviNFe>', `<retEnviNFe xmlns="http://www.portalfiscal.inf.br/nfe"><tpAmb>${environment}</tpAmb>`)
    .replace('<infProt>', `<infProt><tpAmb>${environment}</tpAmb><chNFe>${key}</chNFe>`);
}
const identifiedNotFoundReply = (key: string, environment = 1) =>
  `<retConsSitNFe xmlns="http://www.portalfiscal.inf.br/nfe"><tpAmb>${environment}</tpAmb><chNFe>${key}</chNFe><cStat>217</cStat><xMotivo>NF-e não consta na base</xMotivo></retConsSitNFe>`;
const uncertainReply =
  '<retConsSitNFe><cStat>105</cStat><xMotivo>Lote em processamento</xMotivo></retConsSitNFe>';

function createDatabase(kind: 'return' | 'estorno' = 'return') {
  const estornoProduct = buildReturnProductXml({
    originalProductXml: originalProduct,
    quantity: 2,
    originalQuantity: 2,
    grossValue: 200,
    discountValue: 0,
    cfop: '1949',
  });
  const state = {
    draft: {
      id: '11111111-1111-4111-8111-111111111111',
      operation_kind: kind,
      finalidade: kind === 'estorno' ? 3 : 4,
      original_document_id: '22222222-2222-4222-8222-222222222222',
      original_access_key: sourceKey,
      return_order_id: kind === 'estorno' ? null : '33333333-3333-4333-8333-333333333333',
      environment: 1,
      status: 'ready',
      reason: kind === 'estorno' ? 'Operação não realizada e prazo legal expirado.' : null,
      nature_of_operation: kind === 'estorno' ? 'Nota Fiscal de Estorno' : 'Devolução de mercadoria',
      review_data: {
        nature_of_operation: kind === 'estorno' ? 'Nota Fiscal de Estorno' : 'Devolução de mercadoria',
        recipient_xml: sourceDestination,
        totals_xml: `<total><ICMSTot><vProd>${kind === 'estorno' ? '200.00' : '100.00'}</vProd><vDesc>0.00</vDesc><vNF>${kind === 'estorno' ? '200.00' : '100.00'}</vNF></ICMSTot></total>`,
        transport_xml: '<transp><modFrete>4</modFrete></transp>',
        payment_xml: '<pag><detPag><tPag>90</tPag><vPag>0.00</vPag></detPag></pag>',
        reason: kind === 'estorno' ? 'Operação não realizada e prazo legal expirado.' : '',
        item_taxes_confirmed: true,
        totals_confirmed: true,
        apportionment_review_confirmed: kind === 'estorno',
        period_adjustment_text:
          kind === 'estorno'
            ? 'Diferenças e acréscimos fiscais revisados pelo responsável.'
            : '',
      },
      reviewed_at: '2026-09-26T12:00:00.000Z',
      updated_at: '2026-09-26T12:00:00.000Z',
      transmitted_at: null as string | null,
      access_key: null as string | null,
      signed_xml: null as string | null,
      document_id: null as string | null,
      sefaz_response_xml: null as string | null,
    },
    source: {
      id: '22222222-2222-4222-8222-222222222222',
      order_id: '44444444-4444-4444-8444-444444444444',
      document_type: 'outbound',
      status: 'autorizada',
      ambiente: 1,
      modelo: '55',
      chave_acesso: sourceKey,
      numero_nfe: 699,
      serie: '1',
      numero_protocolo: '141260000654321',
      xml_protocolo: `<protNFe><infProt><tpAmb>1</tpAmb><cStat>100</cStat><chNFe>${sourceKey}</chNFe><nProt>141260000654321</nProt><dhRecbto>2026-09-26T12:00:00-03:00</dhRecbto></infProt></protNFe>`,
      xml_nfe: `<NFe><infNFe Id="NFe${sourceKey}"><ide><tpAmb>1</tpAmb><mod>55</mod><serie>1</serie><nNF>699</nNF><tpNF>1</tpNF><idDest>1</idDest><indFinal>1</indFinal></ide><emit><CNPJ>44512248000107</CNPJ><CRT>1</CRT></emit>${sourceDestination}</infNFe></NFe>`,
    },
    lines: [
      {
        id: '55555555-5555-4555-8555-555555555555',
        original_document_item_id: '66666666-6666-4666-8666-666666666666',
        fiscal_item_number: 1,
        quantity: kind === 'estorno' ? 2 : 1,
        gross_value: kind === 'estorno' ? 200 : 100,
        discount_value: 0,
        reviewed_cfop: kind === 'estorno' ? '1949' : '1202',
        reviewed_product_xml: kind === 'estorno' ? estornoProduct : reviewedProduct,
        reviewed_taxes_xml: reviewedTaxes,
      },
    ],
    originalLines: [
      {
        id: '66666666-6666-4666-8666-666666666666',
        document_id: '22222222-2222-4222-8222-222222222222',
        item_number: 2,
        billed_quantity: 2,
        gross_value: 200,
        discount_value: 0,
        product_code: 'SKU-1',
        description: 'Cadeira',
        unit_value: 100,
        product_xml: originalProduct,
        taxes_xml: reviewedTaxes,
      },
    ],
    settings: {
      data: {
        companyCnpj: '44512248000107',
        companyUF: 'PR',
        companyCRT: '1',
        companyName: 'EMPRESA TESTE UNITÁRIO',
        companyIE: '1234567850',
        companyLogradouro: 'RUA TESTE',
        companyNumero: '10',
        companyBairro: 'CENTRO',
        companyCMun: '4105805',
        companyXMun: 'COLOMBO',
        companyCEP: '83410270',
        nfeSerie: '1',
        nfeNextNumber: 700,
        certificateBase64: 'mock-pfx',
        certificatePassword: 'mock-password',
      },
    },
    profile: { role: 'seller', roles: ['seller'] },
    returnOrder: {
      id: '33333333-3333-4333-8333-333333333333',
      order_index: 123,
      order_type: 'return',
      status: 'fulfilled',
      deleted: false,
      linked_order_id: '44444444-4444-4444-8444-444444444444',
      order_data: { returnMethod: 'store_delivery' } as { returnMethod?: string },
    },
    saleOrder: {
      id: '44444444-4444-4444-8444-444444444444',
      status: 'cancelled',
      delivery_status: '',
      delivery_method: 'delivery',
      order_data: {},
    },
    returnAllocations: [
      {
        id: '88888888-8888-4888-8888-888888888888',
        return_order_id: '33333333-3333-4333-8333-333333333333',
        return_item_index: 0,
        original_document_id: '22222222-2222-4222-8222-222222222222',
        original_item_number: 2,
        quantity: 1,
        fiscal_return_document_id: null,
      },
    ],
    draftAllocationLinks: [
      {
        draft_line_id: '55555555-5555-4555-8555-555555555555',
        allocation_id: '88888888-8888-4888-8888-888888888888',
      },
    ],
    rpcCalls: [] as Array<{ name: string; args: Record<string, unknown> }>,
    failStart: false,
    loseStartResponse: false,
  };

  const from = (table: string) => {
    let patch: Record<string, unknown> | null = null;
    let idFilter: string | null = null;
    let statusFilter: string | null = null;
    let statusIn: string[] | null = null;
    let versionFilter: string | null = null;
    const resultForTable = () =>
      table === 'nfe_operation_drafts'
        ? state.draft
        : table === 'nfe_documents'
          ? state.source
          : table === 'nfe_operation_draft_lines'
            ? state.lines
            : table === 'nfe_document_items'
              ? state.originalLines
              : table === 'settings'
                ? state.settings
        : table === 'profiles'
                  ? state.profile
                  : table === 'orders'
                    ? kind === 'estorno'
                      ? state.saleOrder
                      : state.returnOrder
                    : table === 'nfe_return_item_allocations'
                      ? state.returnAllocations
                      : table === 'nfe_operation_draft_allocations'
                        ? state.draftAllocationLinks
                        : null;
    const queryResult = () => {
      if (!patch) return { data: structuredClone(resultForTable()), error: null };
      if (
        table !== 'nfe_operation_drafts' ||
        idFilter !== state.draft.id ||
        (statusFilter && state.draft.status !== statusFilter) ||
        (versionFilter && state.draft.updated_at !== versionFilter) ||
        (statusIn && !statusIn.includes(state.draft.status))
      )
        return { data: null, error: null };
      if (patch.transmitted_at && !patch.status && state.failStart)
        return { data: null, error: { message: 'Início não confirmado' } };
      Object.assign(state.draft, patch);
      if (patch.transmitted_at && !patch.status && state.loseStartResponse) throw new Error('Resposta do início perdida');
      return { data: { id: state.draft.id, updated_at: state.draft.updated_at }, error: null };
    };
    const builder: any = {
      select: () => builder,
      update: (value: Record<string, unknown>) => {
        patch = value;
        return builder;
      },
      eq: (column: string, value: string) => {
        if (column === 'id') idFilter = value;
        if (column === 'status') statusFilter = value;
        if (column === 'updated_at') versionFilter = value;
        return builder;
      },
      in: (column: string, values: string[]) => {
        if (column === 'status') statusIn = values;
        return builder;
      },
      is: () => builder,
      order: () => builder,
      maybeSingle: async () => queryResult(),
      then: (resolve: (value: unknown) => void, reject: (error: unknown) => void) => {
        return Promise.resolve(queryResult()).then(resolve, reject);
      },
    };
    return builder;
  };

  const db = {
    auth: {
      getUser: async () => ({
        data: { user: { id: '77777777-7777-4777-8777-777777777777' } },
        error: null,
      }),
    },
    from,
    rpc: async (name: string, args: Record<string, unknown>) => {
      state.rpcCalls.push({ name, args });
      if (name === 'peek_nfe_outbound_number') return { data: 701, error: null };
      if (name === 'prepare_nfe_operation_attempt') {
        if (state.draft.status !== 'ready') return {
          data: { created: false, draftId: state.draft.id, status: state.draft.status, accessKey: state.draft.access_key }, error: null,
        };
        Object.assign(state.draft, { status: 'transmitting', access_key: args.p_access_key,
          signed_xml: args.p_signed_xml, transmitted_at: new Date().toISOString(), updated_at: new Date().toISOString() });
        return { data: { created: true, draftId: state.draft.id, status: 'transmitting',
          accessKey: args.p_access_key, number: Number(String(args.p_access_key).slice(25, 34)), updatedAt: state.draft.updated_at }, error: null };
      }
      if (name === 'persist_authorized_nfe_operation_draft') {
        state.draft.status = 'authorized';
        state.draft.document_id = String(args.p_document_id);
        return { data: args.p_document_id, error: null };
      }
      return { data: null, error: { message: 'RPC inesperada' } };
    },
  };
  return { db, state };
}

function createNfceEstornoDatabase() {
  const result = createDatabase('estorno');
  const nfceKey = generateNfeAccessKey({
    ufCode: '41',
    yearMonth: '2609',
    cnpj: '44512248000107',
    model: '65',
    series: '1',
    number: 699,
    emissionType: '1',
    randomCode: '87654321',
  }).accessKey;
  result.state.draft.original_access_key = nfceKey;
  result.state.source.modelo = '65';
  result.state.source.chave_acesso = nfceKey;
  result.state.source.xml_protocolo = result.state.source.xml_protocolo.replace(sourceKey, nfceKey);
  result.state.source.xml_nfe = result.state.source.xml_nfe
    .replace('NFe' + sourceKey, 'NFe' + nfceKey)
    .replace(sourceKey, nfceKey)
    .replace('<mod>55</mod>', '<mod>65</mod>');
  return result;
}

function parseSyntheticOperationLines(xml: string) {
  return [...xml.matchAll(/<det\s+nItem="(\d+)">([\s\S]*?)<\/det>/g)].map(
    ([, itemNumber, detail]) => {
      const productXml = detail.match(/<prod\b[\s\S]*?<\/prod>/)?.[0] || '';
      const taxesXml = detail.match(/<imposto\b[\s\S]*?<\/imposto>/)?.[0] || '';
      const value = (tag: string) =>
        productXml.match(new RegExp(`<${tag}>([^<]*)</${tag}>`))?.[1] || '';
      return {
        invoiceItemNumber: Number(itemNumber),
        productCode: value('cProd'),
        description: value('xProd'),
        billedQuantity: Number(value('qCom')),
        unitValue: Number(value('vUnCom')),
        grossValue: Number(value('vProd')),
        discountValue: Number(value('vDesc') || 0),
        productXml,
        taxesXml,
      };
    }
  );
}

function createResponse() {
  let statusCode = 200;
  let body: any;
  const response: any = {
    setHeader: vi.fn(),
    status(code: number) {
      statusCode = code;
      return response;
    },
    json(value: unknown) {
      body = value;
      return response;
    },
    end() {
      return response;
    },
  };
  return {
    response,
    get statusCode() {
      return statusCode;
    },
    get body() {
      return body;
    },
  };
}

export {
  sourceKey,
  reviewedProduct,
  reviewedTaxes,
  sourceDestination,
  originalProduct,
  authReply,
  authorizationReplyFromRequest,
  identifiedNotFoundReply,
  uncertainReply,
  createDatabase,
  createNfceEstornoDatabase,
  parseSyntheticOperationLines,
  createResponse,
};
