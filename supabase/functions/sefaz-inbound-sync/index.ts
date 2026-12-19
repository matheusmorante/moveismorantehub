import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.38.4";
import { processNextNsuRecovery } from "./utils/nsuRecovery.ts";
import { buildSyncStatusData } from "./utils/syncStatusPayload.ts";
import { resolveCompanyCnpj } from "./utils/resolveCompanyCnpj.ts";
import {
  reserveDirectAccessKeyConsult,
  reserveOrReadSyncState,
} from "./utils/syncIntervalReservation.ts";
import { runDistDfeSyncCycle } from "./utils/distDfeCycle.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const DIST_NSU_INTERVAL_MS = 60 * 60 * 1000;

function jsonResponse(payload: Record<string, unknown>) {
  return new Response(JSON.stringify(payload), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status: 200,
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const startTime = Date.now();
  console.log(`[sefaz-inbound-sync] Iniciando ciclo de sincronização DF-e...`);
  let isAccessKeyQuery = false;
  let isRecoveryQuery = false;
  let distNsuNextAllowedSyncAt: string | null = null;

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

      return jsonResponse({
        success: true,
        data: statusData,
      });
    }

    const { cnpj: requestedCnpj } = body;
    const environment = body.environment === "homologation" ? "homologation" : "production";
    const accessKey = String(body.accessKey || "").replace(/\D/g, "");
    isAccessKeyQuery = Boolean(accessKey);
    isRecoveryQuery = body.action === "recover-missing-nsu";
    if (isAccessKeyQuery && accessKey.length !== 44) {
      return jsonResponse({
        success: false,
        code: "ACCESS_KEY_INVALID",
        message: "A chave de acesso deve conter exatamente 44 dígitos.",
      });
    }

    // A ponte Node.js faz mTLS com o A1 guardado no próprio servidor.
    const cleanCnpj = await resolveCompanyCnpj(
      supabaseClient,
      requestedCnpj,
      Deno.env.get("SEFAZ_CNPJ"),
    );

    const state = await reserveOrReadSyncState({
      supabaseClient,
      cleanCnpj,
      environment,
      isAccessKeyQuery,
      isRecoveryQuery,
      distNsuIntervalMs: DIST_NSU_INTERVAL_MS,
    });
    if (!state.allowed) {
      return jsonResponse(state.payload);
    }

    distNsuNextAllowedSyncAt = state.distNsuNextAllowedSyncAt;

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
      return jsonResponse({
        success: recovery.success,
        queryType: "consNSU",
        environment,
        recoveryAttempted: recovery.attempted,
        newDocsCount: recovery.newDocsCount,
        message: recovery.message || (recovery.attempted
          ? "Recuperação pontual de NSU concluída."
          : "Nenhum NSU pendente para recuperação."),
      });
    }

    if (isAccessKeyQuery) {
      const directConsult = await reserveDirectAccessKeyConsult(supabaseClient, cleanCnpj);
      if (!directConsult.allowed) {
        return jsonResponse(directConsult.payload);
      }
    }

    const cycle = await runDistDfeSyncCycle({
      supabaseClient,
      cleanCnpj,
      environment,
      tpAmb,
      accessKey,
      isAccessKeyQuery,
      isRecoveryQuery,
      initialUltNsu: state.currentUltNsu,
      initialMaxNsu: state.currentMaxNsu,
      distNsuNextAllowedSyncAt,
      distNsuIntervalMs: DIST_NSU_INTERVAL_MS,
      nodeBridgeUrl,
      bridgeToken,
    });

    let totalPersisted = cycle.totalPersisted;
    let automaticRecovery: { attempted: boolean; success: boolean; newDocsCount: number; message?: string } | null = null;
    if (!isAccessKeyQuery && !cycle.rateLimitUntil && (cycle.finalCStat === "138" || cycle.finalCStat === "137")) {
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
    if (cycle.rateLimitUntil) {
      await supabaseClient.from("sefaz_nsu_control").upsert({
        id: "default",
        cnpj: cleanCnpj,
        status: "rate_limited",
        last_error: cycle.finalXMotivo,
        next_allowed_sync_at: cycle.rateLimitUntil,
        last_cstat: cycle.finalCStat || "656",
        last_xmotivo: cycle.finalXMotivo,
        last_sync_at: new Date().toISOString(),
        environment,
      });
      return jsonResponse({
        success: false,
        code: "SEFAZ_RATE_LIMIT",
        cStat: cycle.finalCStat,
        retryAfter: cycle.rateLimitUntil,
        message: "A SEFAZ bloqueou novas consultas por consumo indevido. Tente novamente após uma hora.",
      });
    }
    console.log(`[sefaz-inbound-sync] Ciclo finalizado em ${durationMs}ms. iterações=${cycle.iteration}, cStat=${cycle.finalCStat}, ultNSU=${cycle.currentUltNsu}, maxNSU=${cycle.currentMaxNsu}, notas_persistidas=${totalPersisted}, erros_persistencia=${cycle.totalPersistenceErrors}, erro_persistencia_amostra=${cycle.firstPersistenceError ?? "nenhum"}, erros_processamento=${cycle.totalDocumentProcessingErrors}, erro_processamento_amostra=${cycle.firstDocumentProcessingError ?? "nenhum"}`);

    if (isAccessKeyQuery && (cycle.totalPersistenceErrors > 0 || cycle.totalDocumentProcessingErrors > 0)) {
      return jsonResponse({
        success: false,
        code: "INBOUND_XML_PERSISTENCE_ERROR",
        queryType: "consChNFe",
        environment,
        cStat: cycle.finalCStat,
        xMotivo: cycle.finalXMotivo,
        durationMs,
        message: cycle.firstPersistenceError || cycle.firstDocumentProcessingError || "Falha ao processar ou salvar o XML retornado pela SEFAZ.",
      });
    }

    return jsonResponse({
      success: true,
      queryType: isAccessKeyQuery ? "consChNFe" : "distNSU",
      environment,
      cStat: cycle.finalCStat,
      xMotivo: cycle.finalXMotivo,
      ultNSU: cycle.currentUltNsu,
      maxNSU: cycle.currentMaxNsu,
      newDocsCount: totalPersisted,
      recoveryAttempted: automaticRecovery?.attempted || false,
      document: cycle.consultedDocument,
      durationMs,
      message: `Sincronização real com NFeDistribuicaoDFe concluída. cStat: ${cycle.finalCStat} (${cycle.finalXMotivo}).`,
      ...(cycle.confirmedStatusSnapshot && automaticRecovery?.success !== false
        ? {
            statusPersisted: true,
            statusUpdatedAt: cycle.confirmedStatusSnapshot.statusUpdatedAt,
            nextAllowedSyncAt: cycle.confirmedStatusSnapshot.nextAllowedSyncAt,
            statusDocsCount: cycle.confirmedStatusSnapshot.statusDocsCount,
          }
        : {}),
    });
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

    return jsonResponse({
      success: false,
      error: err.message || "Erro na conexão com SEFAZ.",
      message: err.message || "Erro na conexão com SEFAZ.",
    });
  }
});
