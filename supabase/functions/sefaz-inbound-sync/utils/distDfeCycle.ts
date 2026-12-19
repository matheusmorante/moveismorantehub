import { decompressGzipBase64 } from "./compression.ts";
import { buildSoapEnvelope } from "./soap.ts";
import {
  extractAllXmlTags,
  extractDocZipEntries,
  extractXmlTag,
  hasCommercialItemData,
  parseNfeXml,
} from "./xmlParser.ts";
import { findMissingNsuRanges } from "./nsuRecoveryRanges.ts";
import { persistParsedInvoice } from "./nsuRecovery.ts";

export type ConfirmedStatusSnapshot = {
  statusUpdatedAt: string;
  nextAllowedSyncAt: string;
  statusDocsCount: number;
};

export type ConsultedDocumentSummary = {
  kind: "full" | "summary";
  hasCommercialData: boolean;
  itemsCount: number;
  persisted: boolean;
  xml: string;
};

const MAX_ITERATIONS = 20; // limite de segurança por rodada

export async function runDistDfeSyncCycle(params: {
  supabaseClient: any;
  cleanCnpj: string;
  environment: string;
  tpAmb: string;
  accessKey: string;
  isAccessKeyQuery: boolean;
  isRecoveryQuery: boolean;
  initialUltNsu: string;
  initialMaxNsu: string;
  distNsuNextAllowedSyncAt: string | null;
  distNsuIntervalMs: number;
  nodeBridgeUrl: string;
  bridgeToken: string;
}) {
  const {
    supabaseClient,
    cleanCnpj,
    environment,
    tpAmb,
    accessKey,
    isAccessKeyQuery,
    isRecoveryQuery,
    distNsuNextAllowedSyncAt,
    distNsuIntervalMs,
    nodeBridgeUrl,
    bridgeToken,
  } = params;

  let currentUltNsu = params.initialUltNsu;
  let currentMaxNsu = params.initialMaxNsu;
  let confirmedStatusSnapshot: ConfirmedStatusSnapshot | null = null;
  let totalPersisted = 0;
  let totalPersistenceErrors = 0;
  let totalDocumentProcessingErrors = 0;
  let firstPersistenceError: string | null = null;
  let firstDocumentProcessingError: string | null = null;
  let keepConsuming = true;
  let iteration = 0;

  let finalCStat = "";
  let finalXMotivo = "";
  let consultedDocument: ConsultedDocumentSummary | null = null;
  let rateLimitUntil: string | null = null;

  console.log(`[sefaz-inbound-sync] Iniciando consulta DF-e via ponte Node.js (${nodeBridgeUrl}). NSU inicial: ${currentUltNsu}`);

  while (keepConsuming && iteration < (isAccessKeyQuery ? 1 : MAX_ITERATIONS)) {
    iteration++;
    const soapEnvelope = buildSoapEnvelope(cleanCnpj, currentUltNsu, tpAmb, accessKey || undefined);

    const bridgeResponse = await fetch(nodeBridgeUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${bridgeToken}`,
      },
      body: JSON.stringify({
        cleanCnpj,
        ultNsu: currentUltNsu,
        tpAmb,
        soapEnvelope,
        environment,
      }),
    });

    if (!bridgeResponse.ok) {
      const errJson = await bridgeResponse.json().catch(() => ({}));
      throw new Error(`Ponte Node.js retornou HTTP ${bridgeResponse.status}: ${errJson.message || errJson.error || "Erro de comunicação"}`);
    }

    const bridgeData = await bridgeResponse.json();
    if (!bridgeData.success || !bridgeData.responseXml) {
      throw new Error(`Serviço Node.js mTLS reportou erro: ${bridgeData.message || bridgeData.error || "Resposta XML vazia"}`);
    }

    const responseXml = bridgeData.responseXml;

    // Extrair retorno
    const cStat = extractXmlTag(responseXml, "cStat");
    const xMotivo = extractXmlTag(responseXml, "xMotivo");
    const ultNsuRetornado = extractXmlTag(responseXml, "ultNSU");
    const maxNsuRetornado = extractXmlTag(responseXml, "maxNSU");

    finalCStat = cStat;
    finalXMotivo = xMotivo;

    // cStat 138: Documento localizado para o NSU
    // cStat 137: Nenhum documento localizado para o NSU solicitado
    // cStat 656: Consumo indevido (deve aguardar 1 hora)
    if (cStat === "656") {
      rateLimitUntil = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      console.warn(`[sefaz-inbound-sync] Consumo indevido detectado pela SEFAZ (cStat 656). Nova tentativa após ${rateLimitUntil}.`);
      keepConsuming = false;
      break;
    }

    if (cStat !== "138" && cStat !== "137") {
      console.warn(`[sefaz-inbound-sync] SEFAZ retornou cStat não usual: ${cStat} - ${xMotivo}`);
      keepConsuming = false;
      break;
    }

    // O NSU de cada pacote está no atributo NSU do docZip. O ultNSU da resposta
    // é o cursor da distribuição e não deve ser atribuído a todos os documentos.
    const rawDocZipBlocks = extractAllXmlTags(responseXml, "docZip");
    const docZipEntries = extractDocZipEntries(responseXml);
    if (rawDocZipBlocks.length !== docZipEntries.length) {
      throw new Error("A SEFAZ retornou docZip sem atributo NSU válido; o cursor não será avançado.");
    }
    if (cStat === "138" && docZipEntries.length === 0) {
      throw new Error("A SEFAZ informou cStat 138 sem retornar nenhum docZip; o cursor não será avançado.");
    }
    const processingErrorsBeforeResponse = totalDocumentProcessingErrors + totalPersistenceErrors;

    if (!isAccessKeyQuery && cStat === "138") {
      const missingRanges = findMissingNsuRanges(currentUltNsu, docZipEntries, ultNsuRetornado);
      if (missingRanges.length) {
        const { error: enqueueError } = await supabaseClient
          .from("sefaz_nsu_recovery_queue")
          .upsert(
            missingRanges.map((range) => ({
              cnpj: cleanCnpj,
              range_start_nsu: range.startNsu,
              range_end_nsu: range.endNsu,
              next_nsu: range.startNsu,
              environment,
              status: "pending",
              next_attempt_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            })),
            { onConflict: "cnpj,range_start_nsu", ignoreDuplicates: true },
          );
        if (enqueueError) {
          throw new Error(`Falha ao guardar NSUs faltantes antes de avançar o cursor: ${enqueueError.message}`);
        }
        console.log(`[sefaz-inbound-sync] ${missingRanges.length} intervalo(s) de NSU faltante(s) colocado(s) na fila consNSU.`);
      }
    }

    // Processar os pacotes docZip, conservando o NSU original de cada bloco.
    for (const docEntry of docZipEntries) {
      try {
        const unzippedXml = await decompressGzipBase64(docEntry.compressedBase64);
        const parsed = parseNfeXml(
          unzippedXml,
          docEntry.nsu,
          environment === "production" ? 1 : 2,
          cleanCnpj,
        );

        if (!parsed && /<(?:[a-zA-Z0-9_]+:)?(?:infNFe|resNFe)\b/i.test(unzippedXml)) {
          throw new Error("XML de NF-e recebido da SEFAZ não pôde ser interpretado.");
        }

        if (parsed && parsed.chave_acesso) {
          const persisted = await persistParsedInvoice(supabaseClient, parsed);
          if (persisted) totalPersisted++;
          if (isAccessKeyQuery && parsed.chave_acesso === accessKey) {
            const isFullXml = /<(?:[a-zA-Z0-9_.-]+:)?(?:infNFe|nfeProc)\b/i.test(unzippedXml);
            const itemsCount = Array.isArray(parsed.itens) ? parsed.itens.length : 0;
            consultedDocument = {
              kind: isFullXml ? "full" : "summary",
              hasCommercialData: isFullXml && hasCommercialItemData(parsed.itens),
              itemsCount,
              persisted,
              xml: unzippedXml,
            };
          }
        }
      } catch (docErr: unknown) {
        const message = (docErr instanceof Error ? docErr.message : String(docErr)).slice(0, 200);
        if (message.startsWith("Falha ao salvar NF-e recebida")) {
          totalPersistenceErrors++;
          firstPersistenceError ??= message;
        } else {
          totalDocumentProcessingErrors++;
          firstDocumentProcessingError ??= message;
        }
      }
    }

    // Não avance o cursor se algum pacote não foi persistido/descompactado; a
    // próxima execução repetirá o lote e a fila é idempotente por início do intervalo.
    const responseHadProcessingErrors =
      totalDocumentProcessingErrors + totalPersistenceErrors > processingErrorsBeforeResponse;
    if (ultNsuRetornado && !responseHadProcessingErrors) {
      currentUltNsu = ultNsuRetornado;
    }
    if (maxNsuRetornado) {
      currentMaxNsu = maxNsuRetornado;
    }

    // Se cStat for 137 (nenhum documento novo), o Ambiente Nacional exige cooldown de 1 hora
    const cooldownUntil = !isAccessKeyQuery && !isRecoveryQuery
      ? new Date(Math.max(
        Date.now() + (cStat === "137" ? distNsuIntervalMs : 0),
        distNsuNextAllowedSyncAt ? new Date(distNsuNextAllowedSyncAt).getTime() : 0,
      )).toISOString()
      : null;

    if (!isAccessKeyQuery && !isRecoveryQuery) {
      const statusUpdatedAt = new Date().toISOString();
      const { error: statusWriteError } = await supabaseClient
        .from("sefaz_nsu_control")
        .upsert({
          id: "default",
          cnpj: cleanCnpj,
          last_nsu: currentUltNsu,
          max_nsu: currentMaxNsu,
          status: "idle",
          last_sync_at: statusUpdatedAt,
          next_allowed_sync_at: cooldownUntil,
          last_cstat: cStat,
          last_xmotivo: xMotivo,
          last_docs_count: totalPersisted,
          environment,
          last_error: null,
        });
      if (statusWriteError) {
        confirmedStatusSnapshot = null;
      } else {
        const effectiveNextAllowed = Math.max(
          cooldownUntil ? new Date(cooldownUntil).getTime() : 0,
          new Date(statusUpdatedAt).getTime() + distNsuIntervalMs,
        );
        confirmedStatusSnapshot = {
          statusUpdatedAt,
          nextAllowedSyncAt: new Date(effectiveNextAllowed).toISOString(),
          statusDocsCount: totalPersisted,
        };
      }
    }

    // Se ultNSU chegou no maxNSU ou cStat 137, não há mais lotes imediatos
    const numUlt = BigInt(currentUltNsu || "0");
    const numMax = BigInt(currentMaxNsu || "0");
    if (responseHadProcessingErrors || cStat === "137" || numUlt >= numMax || docZipEntries.length === 0) {
      keepConsuming = false;
    }
  }

  return {
    currentUltNsu,
    currentMaxNsu,
    confirmedStatusSnapshot,
    totalPersisted,
    totalPersistenceErrors,
    totalDocumentProcessingErrors,
    firstPersistenceError,
    firstDocumentProcessingError,
    iteration,
    finalCStat,
    finalXMotivo,
    consultedDocument,
    rateLimitUntil,
  };
}
