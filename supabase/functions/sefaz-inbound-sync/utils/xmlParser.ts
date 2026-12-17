export function extractXmlTag(xml: string, tag: string): string {
  const regex = new RegExp(`<(?:[a-zA-Z0-9_]+:)?${tag}[^>]*>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_]+:)?${tag}>`, "i");
  const match = xml.match(regex);
  return match ? match[1].trim() : "";
}

export function extractAllXmlTags(xml: string, tag: string): string[] {
  const regex = new RegExp(`<(?:[a-zA-Z0-9_]+:)?${tag}[^>]*>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_]+:)?${tag}>`, "gi");
  const blocks: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(xml)) !== null) {
    blocks.push(match[1].trim());
  }
  return blocks;
}

export interface DocZipEntry {
  nsu: string;
  compressedBase64: string;
}

/** Retorna o NSU informado no próprio docZip para não atribuir ultNSU a todos os documentos. */
export function extractDocZipEntries(xml: string): DocZipEntry[] {
  const regex = /<(?:[a-zA-Z0-9_]+:)?docZip\b([^>]*)>([\s\S]*?)<\/(?:[a-zA-Z0-9_]+:)?docZip\s*>/gi;
  const entries: DocZipEntry[] = [];
  let match: RegExpExecArray | null;

  while ((match = regex.exec(xml)) !== null) {
    const nsuMatch = match[1].match(/\bNSU\s*=\s*(["'])(\d{1,15})\1/i);
    const compressedBase64 = match[2].trim();
    if (!nsuMatch || !compressedBase64) continue;
    entries.push({ nsu: nsuMatch[2].replace(/^0+(?=\d)/, ""), compressedBase64 });
  }

  return entries;
}

export function hasCommercialItemData(items: unknown): boolean {
  if (!Array.isArray(items) || items.length === 0) return false;
  return items.some((item) => {
    if (!item || typeof item !== "object") return false;
    const record = item as Record<string, unknown>;
    return ["quantity", "unitCost", "totalCost"].some((key) => {
      const value = Number(record[key] ?? 0);
      return Number.isFinite(value) && value !== 0;
    });
  });
}

function parseNumber(value: string, fallback = 0): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseSafeIsoDate(value: string, fallback: string | null): string | null {
  if (!value) return fallback;
  const parsedMs = Date.parse(value);
  return Number.isFinite(parsedMs) ? new Date(parsedMs).toISOString() : fallback;
}

function extractDetBlocks(xml: string): Array<{ itemNumber: number | null; content: string }> {
  const regex = /<(?:[a-zA-Z0-9_]+:)?det\b([^>]*)>([\s\S]*?)<\/(?:[a-zA-Z0-9_]+:)?det\s*>/gi;
  const blocks: Array<{ itemNumber: number | null; content: string }> = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(xml)) !== null) {
    const attrMatch = match[1].match(/\bnItem\s*=\s*(["'])(\d{1,8})\1/i);
    const parsedItemNumber = attrMatch ? parseInt(attrMatch[2], 10) : NaN;
    blocks.push({
      itemNumber: Number.isFinite(parsedItemNumber) && parsedItemNumber > 0 ? parsedItemNumber : null,
      content: match[2].trim(),
    });
  }
  return blocks;
}

export function parseNfeXml(xmlString: string, nsu: string, environment: number, recipientCnpj: string) {
  // Caso seja XML completo de NF-e (procNFe / nfeProc / infNFe)
  if (/<(?:[a-zA-Z0-9_.-]+:)?(?:infNFe|nfeProc)\b/i.test(xmlString)) {
    const infNfeIdMatch = xmlString.match(/<(?:[a-zA-Z0-9_.-]+:)?infNFe[^>]*Id=["']([^"']+)["']/i);
    let chaveAcesso = "";
    if (infNfeIdMatch && infNfeIdMatch[1]) {
      chaveAcesso = infNfeIdMatch[1].replace(/^NFe/i, "").trim();
    } else {
      chaveAcesso = extractXmlTag(xmlString, "chNFe");
    }

    if (!chaveAcesso || chaveAcesso.length !== 44) return null;

    const ideBlock = extractXmlTag(xmlString, "ide");
    const modelo = extractXmlTag(ideBlock, "mod") || chaveAcesso.substring(20, 22);
    if (modelo === "65") return null;
    const nNF = parseInt(extractXmlTag(ideBlock, "nNF"), 10) || 0;
    const serie = extractXmlTag(ideBlock, "serie") || "1";
    const rawData = extractXmlTag(ideBlock, "dhEmi") || extractXmlTag(ideBlock, "dEmi");
    const dataEmissao = parseSafeIsoDate(rawData, new Date().toISOString()) || new Date().toISOString();
    const rawEntryExit = extractXmlTag(ideBlock, "dhSaiEnt") || extractXmlTag(ideBlock, "dSaiEnt");
    const dataSaidaEntrada = parseSafeIsoDate(rawEntryExit, null);
    const naturezaOperacao = extractXmlTag(ideBlock, "natOp") || null;
    const xmlTpAmb = Number(extractXmlTag(ideBlock, "tpAmb") || extractXmlTag(xmlString, "tpAmb"));
    const resolvedEnvironment = xmlTpAmb === 1 || xmlTpAmb === 2 ? xmlTpAmb : environment;

    const emitBlock = extractXmlTag(xmlString, "emit");
    const emitCnpj = extractXmlTag(emitBlock, "CNPJ") || extractXmlTag(emitBlock, "CPF");
    const emitNome = extractXmlTag(emitBlock, "xNome") || "Fornecedor";
    const emitFantasia = extractXmlTag(emitBlock, "xFant") || null;
    const emitIe = extractXmlTag(emitBlock, "IE") || null;
    const emitUf = extractXmlTag(emitBlock, "UF") || "PR";
    const enderEmitBlock = extractXmlTag(emitBlock, "enderEmit");
    const emitEndereco = enderEmitBlock
      ? {
          street: extractXmlTag(enderEmitBlock, "xLgr"),
          number: extractXmlTag(enderEmitBlock, "nro"),
          complement: extractXmlTag(enderEmitBlock, "xCpl"),
          neighborhood: extractXmlTag(enderEmitBlock, "xBairro"),
          city: extractXmlTag(enderEmitBlock, "xMun"),
          state: extractXmlTag(enderEmitBlock, "UF"),
          zipCode: extractXmlTag(enderEmitBlock, "CEP"),
          country: extractXmlTag(enderEmitBlock, "xPais"),
        }
      : {};

    const destBlock = extractXmlTag(xmlString, "dest");
    const destCnpj = extractXmlTag(destBlock, "CNPJ") || extractXmlTag(destBlock, "CPF") || recipientCnpj;
    const destNome = extractXmlTag(destBlock, "xNome");

    const totalBlock = extractXmlTag(xmlString, "total");
    const icmsTot = extractXmlTag(totalBlock, "ICMSTot") || totalBlock;
    const valorProdutos = parseNumber(extractXmlTag(icmsTot, "vProd"));
    const valorFrete = parseNumber(extractXmlTag(icmsTot, "vFrete"));
    const valorIpi = parseNumber(extractXmlTag(icmsTot, "vIPI"));
    const valorDesconto = parseNumber(extractXmlTag(icmsTot, "vDesc"));
    const valorSeguro = parseNumber(extractXmlTag(icmsTot, "vSeg"));
    const outrasDespesas = parseNumber(extractXmlTag(icmsTot, "vOutro"));
    const valorTotal = parseNumber(extractXmlTag(icmsTot, "vNF"));
    const valorIcms = parseNumber(extractXmlTag(icmsTot, "vICMS"));
    const valorIcmsSt = parseNumber(extractXmlTag(icmsTot, "vST") || extractXmlTag(icmsTot, "vICMSST"));
    const protocolo = extractXmlTag(xmlString, "nProt") || null;
    const informacoesAdicionais = extractXmlTag(extractXmlTag(xmlString, "infAdic"), "infCpl") || null;

    // Itens (mesma estrutura usada pelos importadores do ERP e do App)
    const detBlocks = extractDetBlocks(xmlString);
    const itens = detBlocks
      .map(({ itemNumber, content: det }, idx) => {
        const prod = extractXmlTag(det, "prod");
        if (!prod) return null;
        const imposto = extractXmlTag(det, "imposto");
        const ipi = extractXmlTag(imposto, "IPI") || extractXmlTag(det, "IPI");
        const icmsBlock = extractXmlTag(imposto, "ICMS") || extractXmlTag(det, "ICMS");
        const icmsInner =
          extractXmlTag(icmsBlock, "ICMS00") ||
          extractXmlTag(icmsBlock, "ICMS10") ||
          extractXmlTag(icmsBlock, "ICMS20") ||
          extractXmlTag(icmsBlock, "ICMS30") ||
          extractXmlTag(icmsBlock, "ICMS40") ||
          extractXmlTag(icmsBlock, "ICMS51") ||
          extractXmlTag(icmsBlock, "ICMS60") ||
          extractXmlTag(icmsBlock, "ICMS70") ||
          extractXmlTag(icmsBlock, "ICMS90") ||
          extractXmlTag(icmsBlock, "ICMSSN101") ||
          extractXmlTag(icmsBlock, "ICMSSN102") ||
          extractXmlTag(icmsBlock, "ICMSSN201") ||
          extractXmlTag(icmsBlock, "ICMSSN202") ||
          extractXmlTag(icmsBlock, "ICMSSN500") ||
          extractXmlTag(icmsBlock, "ICMSSN900") ||
          icmsBlock;
        const pis = extractXmlTag(imposto, "PIS");
        const cofins = extractXmlTag(imposto, "COFINS");
        const ibsCbs = extractXmlTag(imposto, "IBSCBS");

        const qCom = parseNumber(extractXmlTag(prod, "qCom"), 0);
        const vUnCom = parseNumber(extractXmlTag(prod, "vUnCom"), 0);
        const vProd = parseNumber(extractXmlTag(prod, "vProd"), qCom * vUnCom);
        const additionalDescription = extractXmlTag(det, "infAdProd") || extractXmlTag(prod, "infAdProd") || undefined;
        const ibsCst = extractXmlTag(ibsCbs, "CST") || undefined;

        return {
          itemNumber: itemNumber ?? idx + 1,
          productCode: extractXmlTag(prod, "cProd"),
          productDescription: extractXmlTag(prod, "xProd"),
          additionalDescription,
          ean: extractXmlTag(prod, "cEAN"),
          eanTrib: extractXmlTag(prod, "cEANTrib") || undefined,
          ncm: extractXmlTag(prod, "NCM"),
          cest: extractXmlTag(prod, "CEST"),
          exTipi: extractXmlTag(prod, "EXTIPI"),
          cfop: extractXmlTag(prod, "CFOP"),
          unit: extractXmlTag(prod, "uCom") || "UN",
          quantity: qCom,
          unitCost: vUnCom,
          totalCost: vProd,
          tributaryUnit: extractXmlTag(prod, "uTrib") || undefined,
          tributaryQuantity: parseNumber(extractXmlTag(prod, "qTrib")) || undefined,
          tributaryUnitCost: parseNumber(extractXmlTag(prod, "vUnTrib")) || undefined,
          purchaseOrder: extractXmlTag(prod, "xPed") || undefined,
          purchaseOrderItem: extractXmlTag(prod, "nItemPed") || undefined,
          freightValue: parseNumber(extractXmlTag(prod, "vFrete")),
          insuranceValue: parseNumber(extractXmlTag(prod, "vSeg")),
          otherExpensesValue: parseNumber(extractXmlTag(prod, "vOutro")),
          discountValue: parseNumber(extractXmlTag(prod, "vDesc")),
          ipiValue: parseNumber(extractXmlTag(ipi, "vIPI")),
          ipiPercent: parseNumber(extractXmlTag(ipi, "pIPI")),
          ipiCst: extractXmlTag(ipi, "CST") || extractXmlTag(ipi, "cEnq"),
          icmsValue: parseNumber(extractXmlTag(icmsInner, "vICMS")),
          icmsBaseValue: parseNumber(extractXmlTag(icmsInner, "vBC")),
          icmsPercent: parseNumber(extractXmlTag(icmsInner, "pICMS")),
          icmsCst: extractXmlTag(icmsInner, "CST") || extractXmlTag(icmsInner, "CSOSN") || undefined,
          icmsOrigem: extractXmlTag(icmsInner, "orig") || undefined,
          icmsStValue: parseNumber(extractXmlTag(icmsInner, "vICMSST") || extractXmlTag(icmsInner, "vST")),
          icmsStBaseValue: parseNumber(extractXmlTag(icmsInner, "vBCST")),
          icmsStPercent: parseNumber(extractXmlTag(icmsInner, "pICMSST")),
          fcpValue: parseNumber(extractXmlTag(icmsInner, "vFCP")),
          fcpStValue: parseNumber(extractXmlTag(icmsInner, "vFCPST")),
          pisValue: parseNumber(extractXmlTag(pis, "vPIS")),
          pisPercent: parseNumber(extractXmlTag(pis, "pPIS")),
          pisCst: extractXmlTag(pis, "CST") || undefined,
          cofinsValue: parseNumber(extractXmlTag(cofins, "vCOFINS")),
          cofinsPercent: parseNumber(extractXmlTag(cofins, "pCOFINS")),
          cofinsCst: extractXmlTag(cofins, "CST") || undefined,
          ibsValue: parseNumber(extractXmlTag(ibsCbs, "vIBS")),
          cbsValue: parseNumber(extractXmlTag(ibsCbs, "vCBS")),
          ibsCst,
          cbsCst: ibsCst,
          totalTaxes: parseNumber(extractXmlTag(imposto, "vTotTrib")),
          vItem: parseNumber(extractXmlTag(det, "vItem"), vProd),
        };
      })
      .filter(Boolean);

    return {
      chave_acesso: chaveAcesso,
      modelo,
      ambiente: resolvedEnvironment,
      numero_nfe: nNF,
      serie,
      data_emissao: dataEmissao,
      data_saida_entrada: dataSaidaEntrada,
      natureza_operacao: naturezaOperacao,
      protocolo,
      informacoes_adicionais: informacoesAdicionais,
      emitente_cnpj: emitCnpj,
      emitente_ie: emitIe,
      emitente_endereco: emitEndereco,
      emitente_nome: emitNome,
      emitente_fantasia: emitFantasia,
      emitente_uf: emitUf,
      destinatario_cnpj: destCnpj,
      destinatario_nome: destNome,
      valor_produtos: valorProdutos,
      valor_total: valorTotal,
      valor_frete: valorFrete,
      valor_ipi: valorIpi,
      valor_desconto: valorDesconto,
      valor_seguro: valorSeguro,
      outras_despesas: outrasDespesas,
      valor_icms: valorIcms,
      valor_icms_st: valorIcmsSt,
      status_sefaz: "autorizada",
      status_recebimento: "pendente",
      xml_conteudo: xmlString,
      itens,
      nsu,
    };
  }

  // Caso seja Resumo da NF-e (resNFe)
  if (/<(?:[a-zA-Z0-9_.-]+:)?resNFe\b/i.test(xmlString)) {
    const chaveAcesso = extractXmlTag(xmlString, "chNFe");
    if (!chaveAcesso || chaveAcesso.length !== 44) return null;

    const emitCnpj = extractXmlTag(xmlString, "CNPJ") || extractXmlTag(xmlString, "CPF");
    const emitNome = extractXmlTag(xmlString, "xNome") || "Fornecedor (Resumo DF-e)";
    const rawData = extractXmlTag(xmlString, "dhEmi");
    const valorTotal = parseNumber(extractXmlTag(xmlString, "vNF"));

    // Extrai número da NF-e a partir da chave de acesso (posições 25 a 34 da chave de 44 dígitos)
    const nNF = parseInt(chaveAcesso.substring(25, 34), 10) || 0;
    const serie = chaveAcesso.substring(22, 25).replace(/^0+/, "") || "1";

    return {
      chave_acesso: chaveAcesso,
      modelo: chaveAcesso.substring(20, 22),
      ambiente: environment,
      numero_nfe: nNF,
      serie,
      data_emissao: parseSafeIsoDate(rawData, new Date().toISOString()) || new Date().toISOString(),
      emitente_cnpj: emitCnpj,
      emitente_nome: emitNome,
      emitente_fantasia: null,
      emitente_uf: "PR",
      destinatario_cnpj: recipientCnpj,
      destinatario_nome: "",
      valor_produtos: valorTotal,
      valor_total: valorTotal,
      valor_frete: 0,
      valor_ipi: 0,
      valor_icms: 0,
      valor_icms_st: 0,
      status_sefaz: "autorizada",
      status_recebimento: "pendente",
      xml_conteudo: xmlString,
      itens: [],
      nsu,
    };
  }

  return null;
}
