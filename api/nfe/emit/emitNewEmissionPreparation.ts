import type { SupabaseClient } from '@supabase/supabase-js';
import type { FiscalDatabase } from '../fiscalDatabaseTypes';
import {
  appendResponsibleTechnician,
  getResponsibleTechnicianConfig,
} from '../responsibleTechnician';
import { validateNfeAgainstOfficialSchema } from '../schemaValidator';

type PrerequisiteResult =
  | { ok: true; xml: string }
  | { ok: false; status: number; body: Record<string, unknown> };

export async function validateLegacyNewEmissionPrerequisites(params: {
  supabase: SupabaseClient<FiscalDatabase>;
  xml: string;
  orderId: string;
  model: string;
  selectedEnvironment: number;
  nfeNumber: unknown;
  series: unknown;
  accessKey: unknown;
  emissionRequestId: unknown;
  fiscalSnapshotId: unknown;
  fiscalSnapshotHash: unknown;
}): Promise<PrerequisiteResult> {
  const {
    supabase,
    orderId,
    model,
    selectedEnvironment,
    nfeNumber,
    series,
    accessKey,
    emissionRequestId,
    fiscalSnapshotId,
    fiscalSnapshotHash,
  } = params;
  let xml = params.xml;

  const { data: fiscalSnapshot, error: snapshotError } = await supabase
    .from('nfe_fiscal_snapshots')
    .select(
      'id,emission_request_id,order_id,requested_model,environment,series,reserved_number,snapshot_sha256'
    )
    .eq('id', String(fiscalSnapshotId))
    .maybeSingle();

  if (
    snapshotError ||
    !fiscalSnapshot ||
    fiscalSnapshot.emission_request_id !== String(emissionRequestId) ||
    fiscalSnapshot.order_id !== String(orderId) ||
    fiscalSnapshot.requested_model !== String(model) ||
    Number(fiscalSnapshot.environment) !== selectedEnvironment ||
    fiscalSnapshot.series !== String(series || '1') ||
    Number(fiscalSnapshot.reserved_number) !== Number(nfeNumber) ||
    fiscalSnapshot.snapshot_sha256 !== String(fiscalSnapshotHash)
  ) {
    return {
      ok: false,
      status: 409,
      body: {
        success: false,
        error: 'O snapshot fiscal não corresponde a esta tentativa de emissão.',
      },
    };
  }

  const { data: settingsRow, error: settingsErr } = await supabase
    .from('settings')
    .select('data')
    .eq('id', 'app')
    .maybeSingle();
  if (settingsErr || !settingsRow?.data) {
    return {
      ok: false,
      status: 503,
      body: {
        success: false,
        error: 'Configuração fiscal indisponível para validar o estabelecimento.',
      },
    };
  }
  const settings = settingsRow.data as Record<string, unknown>;

  const configuredMunicipality = String(settings.companyCMun || '');
  const xmlMunicipality = String(xml).match(/<cMunFG>(\d{7})<\/cMunFG>/)?.[1];
  if (!/^\d{7}$/.test(configuredMunicipality) || xmlMunicipality !== configuredMunicipality) {
    return {
      ok: false,
      status: 409,
      body: {
        success: false,
        error:
          'O município do fato gerador no XML não corresponde ao município configurado para o estabelecimento.',
      },
    };
  }

  if (String(model) === '55') {
    const responsibleTechnician = getResponsibleTechnicianConfig(
      process.env,
      selectedEnvironment as 1 | 2
    );
    if (!responsibleTechnician) {
      return {
        ok: false,
        status: 503,
        body: {
          success: false,
          error: 'Configuração segura do responsável técnico/CSRT indisponível para NF-e.',
        },
      };
    }
    try {
      xml = appendResponsibleTechnician(xml, String(accessKey), responsibleTechnician);
      await validateNfeAgainstOfficialSchema(xml);
    } catch {
      return {
        ok: false,
        status: 400,
        body: {
          success: false,
          error: 'Não foi possível preparar o grupo do responsável técnico da NF-e.',
        },
      };
    }
  }

  return { ok: true, xml };
}

type ReserveResult =
  | { ok: true; documentId: string }
  | { ok: false; status: number; body: Record<string, unknown> };

export async function reserveNewEmissionDocument(params: {
  supabase: SupabaseClient<FiscalDatabase>;
  orderId: string;
  model: string;
  selectedEnvironment: number;
  emissionRequestId: unknown;
  accessKey: unknown;
  xml: string;
  nfeNumber: unknown;
  series: unknown;
}): Promise<ReserveResult> {
  const {
    supabase,
    orderId,
    model,
    selectedEnvironment,
    emissionRequestId,
    accessKey,
    xml,
    nfeNumber,
    series,
  } = params;

  const isHomologacao = selectedEnvironment === 2;
  const documentStatus = isHomologacao ? 'homologada' : 'autorizada';
  const { data: existingAuthorized } = await supabase
    .from('nfe_documents')
    .select('id')
    .eq('order_id', orderId)
    .eq('status', documentStatus)
    .limit(1)
    .maybeSingle();
  if (existingAuthorized) {
    // Bloqueia emissão múltipla para o mesmo pedido temporariamente caso necessário, ou ajusta regra
    // O usuário pediu: "Não bloquear múltiplas NF-e legítimas". Então não barramos aqui se a constraint não barra.
  }

  try {
    const { data: reservedId, error: rpcErr } = await supabase.rpc(
      'reserve_nfe_outbound_emission',
      {
        p_order_id: orderId,
        p_modelo: String(model),
        p_ambiente: selectedEnvironment,
        p_emission_request_id: emissionRequestId,
        p_chave_acesso: accessKey,
        p_xml_nfe: xml,
        p_numero_nfe: Number(nfeNumber),
        p_serie: String(series || '1'),
      }
    );

    if (rpcErr) {
      if (rpcErr.message.includes('ALREADY_ACTIVE')) {
        return {
          ok: false,
          status: 409,
          body: {
            success: false,
            pending: true,
            documentId: rpcErr.message.split(':')[2],
            error:
              'Já existe uma tentativa ativa ou em andamento para esse pedido. Consulte a situação.',
          },
        };
      }
      if (rpcErr.message.includes('DUPLICATE_IDEMPOTENCY')) {
        return {
          ok: false,
          status: 409,
          body: {
            success: false,
            error: 'Esta tentativa (ID de requisição) já foi registrada.',
          },
        };
      }
      throw rpcErr;
    }

    return { ok: true, documentId: String(reservedId) };
  } catch {
    return {
      ok: false,
      status: 503,
      body: {
        success: false,
        error: 'Não foi possível reservar a emissão de forma atômica. Tente novamente.',
      },
    };
  }
}
