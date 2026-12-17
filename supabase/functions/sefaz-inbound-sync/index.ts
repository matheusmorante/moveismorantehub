import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4";
import { decompressGzipBase64 } from "./utils/compression.ts";
import { buildSoapEnvelope } from "./utils/soap.ts";
import { extractXmlTag, extractAllXmlTags, extractDocZipEntries, hasCommercialItemData, parseNfeXml } from "./utils/xmlParser.ts";
import { findMissingNsuRanges } from "./utils/nsuRecoveryRanges.ts";
import { persistParsedInvoice, processNextNsuRecovery } from "./utils/nsuRecovery.ts";
import { buildSyncStatusData } from "./utils/syncStatusPayload.ts";
import { resolveCompanyCnpj } from "./utils/resolveCompanyCnpj.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const DIST_NSU_INTERVAL_MS = 60 * 60 * 1000;

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const startTime = Date.now();
  console.log(`[sefaz-inbound-sync] Iniciando ciclo de sincronização DF-e...`);
  let isAccessKeyQuery = false;
  let isRecoveryQuery = false;
  let distNsuNextAllowedSyncAt: string | null = null;
  let confirmedStatusSnapshot: { statusUpdatedAt: string; nextAllowedSyncAt: string; statusDocsCount: number } | null = null;

  try {
    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    const body = await req.json().catch(() => ({}));

    // Suporte a verificação de status sem chamar o Web Service da SEFAZ (R$ 0,00 e sem risco de 656)
    if (body.action === "status") {
      const { data: nsuRecord } = await supabaseClient
        .from("sefaz_nsu_control")
        .select("status, last_sync_at, next_allowed_sync_at, last_nsu, max_nsu, last_cstat, last_xmotivo, last_docs_count, environment")
        .eq("id", "default")
        .maybeSingle();

      const statusData = buildSyncStatusData(nsuRecord, Date.now(), DIST_NSU_INTERVAL_MS);

      return new Response(
        JSON.stringify({
          success: true,
          data: statusData,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
      );
    }

    const { cnpj: requestedCnpj } = body;
    const environment = body.environment === "homologation" ? "homologation" : "production";
    const accessKey = String(body.accessKey || "").replace(/\D/g, "");
    isAccessKeyQuery = Boolean(accessKey);
    isRecoveryQuery = body.action === "recover-missing-nsu";
    if (isAccessKeyQuery && accessKey.length !== 44) {
      return new Response(JSON.stringify({ success: false, code: "ACCESS_KEY_INVALID", message: "A chave de acesso deve conter exatamente 44 dígitos." }), { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 });
    }

    // A ponte Node.js faz mTLS com o A1 guardado no próprio servidor.
    const cleanCnpj = await resolveCompanyCnpj(
      supabaseClient,
      requestedCnpj,
      Deno.env.get("SEFAZ_CNPJ"),
    );

    // A recuperação pontual mantém a leitura própria. Só o fluxo normal troca
    // a leitura do cursor e a reserva condicional por uma chamada curta e atômica.
    let currentUltNsu = "0";
    let currentMaxNsu = "0";
    if (isAccessKeyQuery || isRecoveryQuery) {
      const { data: nsuRecord, error: nsuError } = await supabaseClient
        .from("sefaz_nsu_control")
        .select("*")
        .eq("id", "default")
        .single();

      if (nsuError && nsuError.code !== "PGRST116") {
        throw new Error("Falha ao ler controle de NSU: " + nsuError.message);
      }

      if (nsuRecord?.status === "syncing") {
        const lastSync = nsuRecord.last_sync_at ? new Date(nsuRecord.last_sync_at).getTime() : 0;
        // Se estiver sincronizando há menos de 3 minutos, evita corrida
        if (Date.now() - lastSync < 180000) {
          return new Response(
            JSON.stringify({
              success: false,
              message: "Uma sincronização já está em andamento para este CNPJ.",
            }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
          );
        }
      }

      if (nsuRecord?.status === "rate_limited") {
        const retryAt = new Date(new Date(nsuRecord.last_sync_at || Date.now()).getTime() + DIST_NSU_INTERVAL_MS);
        if (retryAt.getTime() > Date.now()) {
          return new Response(JSON.stringify({
            success: false, code: "SEFAZ_RATE_LIMIT", retryAfter: retryAt.toISOString(),
            message: "A SEFAZ exige aguardar uma hora antes de uma nova consulta.",
          }), { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 });
        }
      }

      currentUltNsu = nsuRecord?.last_nsu || "0";
      currentMaxNsu = nsuRecord?.max_nsu || "0";
    } else {
      const { data: reservationRows, error: reservationError } = await supabaseClient.rpc(
        "reserve_sefaz_nsu_sync_interval",
        { p_cnpj: cleanCnpj, p_environment: environment },
      );
      if (reservationError) {
        throw new Error(`Falha ao reservar o intervalo distNSU: ${reservationError.message}`);
      }

      const reservation = Array.isArray(reservationRows) ? reservationRows[0] : reservationRows;
      if (!reservation?.allowed) {
        const nextAllowed = typeof reservation?.next_allowed_sync_at === "string"
          ? reservation.next_allowed_sync_at
          : new Date(Date.now() + DIST_NSU_INTERVAL_MS).toISOString();

        if (reservation?.reason === "syncing") {
          return new Response(
            JSON.stringify({
              success: false,
              message: "Uma sincronização já está em andamento para este CNPJ.",
            }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
          );
        }

        if (reservation?.reason === "cooldown") {
          const diffMinutes = Math.max(1, Math.ceil((new Date(nextAllowed).getTime() - Date.now()) / 60000));
          return new Response(JSON.stringify({
            success: false,
            code: "SEFAZ_COOLDOWN",
            nextAllowedSyncAt: nextAllowed,
            message: `SEFAZ consultada recentemente. Nova consulta automática permitida em aproximadamente ${diffMinutes} min.`,
          }), { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 });
        }

        if (reservation?.reason === "rate_limited") {
          return new Response(JSON.stringify({
            success: false, code: "SEFAZ_RATE_LIMIT", retryAfter: nextAllowed,
            message: "A SEFAZ exige aguardar uma hora antes de uma nova consulta.",
          }), { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 });
        }

        if (reservation?.reason === "reservation_conflict" || reservation?.reason === "not_found") {
          return new Response(JSON.stringify({
            success: false,
            code: "SEFAZ_COOLDOWN",
            nextAllowedSyncAt: nextAllowed,
            message: "Outra sincronização reservou o intervalo da SEFAZ; nenhuma nova consulta foi enviada.",
          }), { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 });
        }

        throw new Error("A reserva do intervalo distNSU retornou um estado inesperado.");
      }

      currentUltNsu = reservation.last_nsu || "0";
      currentMaxNsu = reservation.max_nsu || "0";
      distNsuNextAllowedSyncAt = reservation.next_allowed_sync_at || null;
    }

    // 3. Parâmetros da consulta e URL da ponte Node.js mTLS
    const tpAmb = environment === "production" ? "1" : "2";
    const nodeBridgeUrl = Deno.env.get("SEFAZ_NODE_BRIDGE_URL") || "https://morantehub.vercel.app/api/dist-dfe";
    const bridgeToken = Deno.env.get("SEFAZ_BRIDGE_TOKEN") || Deno.env.get("MORANTEHUB_MCP_ACCESS_TOKEN");
    if (!bridgeToken) {
      throw new Error("Ponte fiscal não configurada no servidor.");
    }

    if (isRecoveryQuery) {
      const recovery = await processNextNsuRecovery(
        supabaseClient,
        cleanCnpj,
        nodeBridgeUrl,
        bridgeToken,
      );
      return new Response(JSON.stringify({
        success: recovery.success,
        queryType: "consNSU",
        environment,
        recoveryAttempted: recovery.attempted,
        newDocsCount: recovery.newDocsCount,
        message: recovery.message || (recovery.attempted
          ? "Recuperação pontual de NSU concluída."
          : "Nenhum NSU pendente para recuperação."),
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 });
    }

    if (isAccessKeyQuery) {
      const { data: reservationRows, error: reservationError } = await supabaseClient.rpc(
        "reserve_sefaz_direct_consult",
        { p_cnpj: cleanCnpj },
      );
      if (reservationError) {
        throw new Error("Não foi possível validar o intervalo mínimo da consulta direta à SEFAZ.");
      }
      const reservation = Array.isArray(reservationRows) ? reservationRows[0] : reservationRows;
      if (!reservation?.allowed) {
        const nextAllowed = typeof reservation?.next_allowed_at === "string"
          ? reservation.next_allowed_at
          : null;
        const remainingMs = nextAllowed ? new Date(nextAllowed).getTime() - Date.now() : 5 * 60 * 1000;
        const remainingMinutes = Math.max(1, Math.ceil(remainingMs / 60000));
        return new Response(JSON.stringify({
          success: false,
          code: "SEFAZ_DIRECT_COOLDOWN",
          retryAfter: nextAllowed,
          nextAllowedSyncAt: nextAllowed,
          message: `O MoranteHub permite uma consulta direta por CNPJ a cada 5 minutos. Tente novamente em aproximadamente ${remainingMinutes} min.`,
        }), { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 });
      }
    }

    let totalPersisted = 0;
    let totalPersistenceErrors = 0;
    let totalDocumentProcessingErrors = 0;
    let firstPersistenceError: string | null = null;
    let firstDocumentProcessingError: string | null = null;
    let keepConsuming = true;
    let iteration = 0;
    const MAX_ITERATIONS = 20; // limite de segurança por rodada

    let finalCStat = "";
    let finalXMotivo = "";
    let consultedDocument: { kind: "full" | "summary"; hasCommercialData: boolean; itemsCount: number; persisted: boolean; xml: string } | null = null;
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
          Date.now() + (cStat === "137" ? DIST_NSU_INTERVAL_MS : 0),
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
            new Date(statusUpdatedAt).getTime() + DIST_NSU_INTERVAL_MS,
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

    let automaticRecovery: { attempted: boolean; success: boolean; newDocsCount: number; message?: string } | null = null;
    if (!isAccessKeyQuery && !rateLimitUntil && (finalCStat === "138" || finalCStat === "137")) {
      try {
        automaticRecovery = await processNextNsuRecovery(
          supabaseClient,
          cleanCnpj,
          nodeBridgeUrl,
          bridgeToken,
        );
        totalPersisted += automaticRecovery.newDocsCount;
      } catch (recoveryError) {
        const message = recoveryError instanceof Error ? recoveryError.message : String(recoveryError);
        console.error(`[sefaz-inbound-sync] Não foi possível iniciar recuperação consNSU: ${message}`);
      }
    }

    const durationMs = Date.now() - startTime;
    if (rateLimitUntil) {
      await supabaseClient.from("sefaz_nsu_control").upsert({
        id: "default",
        cnpj: cleanCnpj,
        status: "rate_limited",
        last_error: finalXMotivo,
        next_allowed_sync_at: rateLimitUntil,
        last_cstat: finalCStat || "656",
        last_xmotivo: finalXMotivo,
        last_sync_at: new Date().toISOString(),
        environment,
      });
      return new Response(JSON.stringify({
        success: false, code: "SEFAZ_RATE_LIMIT", cStat: finalCStat, retryAfter: rateLimitUntil,
        message: "A SEFAZ bloqueou novas consultas por consumo indevido. Tente novamente após uma hora.",
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 });
    }
    console.log(`[sefaz-inbound-sync] Ciclo finalizado em ${durationMs}ms. iterações=${iteration}, cStat=${finalCStat}, ultNSU=${currentUltNsu}, maxNSU=${currentMaxNsu}, notas_persistidas=${totalPersisted}, erros_persistencia=${totalPersistenceErrors}, erro_persistencia_amostra=${firstPersistenceError ?? "nenhum"}, erros_processamento=${totalDocumentProcessingErrors}, erro_processamento_amostra=${firstDocumentProcessingError ?? "nenhum"}`);

    if (isAccessKeyQuery && (totalPersistenceErrors > 0 || totalDocumentProcessingErrors > 0)) {
      return new Response(
        JSON.stringify({
          success: false,
          code: "INBOUND_XML_PERSISTENCE_ERROR",
          queryType: "consChNFe",
          environment,
          cStat: finalCStat,
          xMotivo: finalXMotivo,
          durationMs,
          message: firstPersistenceError || firstDocumentProcessingError || "Falha ao processar ou salvar o XML retornado pela SEFAZ.",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        queryType: isAccessKeyQuery ? "consChNFe" : "distNSU",
        environment,
        cStat: finalCStat,
        xMotivo: finalXMotivo,
        ultNSU: currentUltNsu,
        maxNSU: currentMaxNsu,
        newDocsCount: totalPersisted,
        recoveryAttempted: automaticRecovery?.attempted || false,
        document: consultedDocument,
        durationMs,
        message: `Sincronização real com NFeDistribuicaoDFe concluída. cStat: ${finalCStat} (${finalXMotivo}).`,
        ...(confirmedStatusSnapshot && automaticRecovery?.success !== false
          ? {
              statusPersisted: true,
              statusUpdatedAt: confirmedStatusSnapshot.statusUpdatedAt,
              nextAllowedSyncAt: confirmedStatusSnapshot.nextAllowedSyncAt,
              statusDocsCount: confirmedStatusSnapshot.statusDocsCount,
            }
          : {}),
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
    );
  } catch (err: any) {
    console.error("[sefaz-inbound-sync] Falha fatal no ciclo de sincronização:", err);

    // Gravar erro no controle
    try {
      const supabaseClient = createClient(
        Deno.env.get("SUPABASE_URL") ?? "",
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
      );
      if (!isAccessKeyQuery && !isRecoveryQuery) {
        await supabaseClient
          .from("sefaz_nsu_control")
          .update({
            status: "error",
            last_error: err.message || "Erro desconhecido",
            ...(distNsuNextAllowedSyncAt ? { next_allowed_sync_at: distNsuNextAllowedSyncAt } : {}),
          })
          .eq("id", "default");
      }
    } catch {}

    return new Response(
      JSON.stringify({
        success: false,
        error: err.message || "Erro na conexão com SEFAZ.",
        message: err.message || "Erro na conexão com SEFAZ.",
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
    );
  }
});
