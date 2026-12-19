import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { authorizeFiscalOperator } from './fiscalAuthorization';
import {
  AUTOMATIC_RETURN_WORKER_SECRET_HEADER,
  isAutomaticReturnWorkerAuthorized,
} from './automaticReturnWorkerAuthorization';
import { extractCertificateAndKey } from './nfeSigner';
import type { FiscalDatabase } from './fiscalDatabaseTypes';
import { loadReturnFiscalSourceContext } from './returnFiscalRules';
import {
  getFiscalFormRules,
  getFiscalFormXmlDefaults,
} from '../../shared-utils/fiscalOperationContext';
import { getSupabaseSecretKey } from '../supabaseSecretKey';
import { type Environment, readTag } from './operation-draft/draftXmlAudit';
import {
  type SourceDocumentRecord,
  validateDraftPreconditions,
  validateEstornoPreconditions,
  validateReturnDraftReview,
  validateSourceDocument,
} from './operation-draft/draftValidation';
import { reconcileStoredDraftAttempt } from './operation-draft/draftPersistence';
import { loadDraftLinesAndSettings } from './operation-draft/draftLinesLoader';
import { prepareDraftAttempt } from './operation-draft/draftAttemptPreparation';
import { dispatchDraftToSefaz } from './operation-draft/draftSefazDispatch';

const supabaseUrl =
  process.env.VITE_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  'https://hkoxhourxwlddgsfdgws.supabase.co';
const serviceKey = getSupabaseSecretKey() || '';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Método não permitido.' });
  }

  if (!supabaseUrl || !serviceKey) {
    return res.status(503).json({ success: false, error: 'Serviço fiscal indisponível.' });
  }

  const db = createClient<FiscalDatabase>(supabaseUrl, serviceKey);
  const automaticReturnWorker = isAutomaticReturnWorkerAuthorized(
    req.headers[AUTOMATIC_RETURN_WORKER_SECRET_HEADER]
  );
  const fiscalAuthorization = automaticReturnWorker
    ? { ok: true as const, userId: null as string | null, isAdministrator: false }
    : await authorizeFiscalOperator(db, req.headers.authorization);
  if (!fiscalAuthorization.ok) {
    return res.status(fiscalAuthorization.status).json({
      success: false,
      error: fiscalAuthorization.message,
    });
  }

  const draftId = String(req.body?.draftId || '');
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(draftId)
  ) {
    return res.status(400).json({ success: false, error: 'Rascunho fiscal inválido.' });
  }

  const previewOnly = req.body?.previewOnly === true;
  if (previewOnly && !fiscalAuthorization.isAdministrator) {
    return res.status(403).json({
      success: false,
      code: 'FISCAL_XML_PREVIEW_ADMIN_REQUIRED',
      error: 'Somente administradores podem visualizar a prévia do XML fiscal.',
    });
  }

  let reservedNfeNumber: number | undefined;
  try {
    const { data: draft, error: draftError } = await db
      .from('nfe_operation_drafts')
      .select('*')
      .eq('id', draftId)
      .maybeSingle();

    if (draftError || !draft) {
      return res.status(404).json({ success: false, error: 'Rascunho fiscal não encontrado.' });
    }

    const draftPreconditions = validateDraftPreconditions(
      draft,
      automaticReturnWorker,
      req.body?.productionConfirmed,
      previewOnly
    );
    if (draftPreconditions.earlyAuthorized) {
      if (previewOnly) {
        return res.status(200).json({
          success: true,
          preview: true,
          xml: draft.signed_xml || draft.generated_xml || '',
          documentId: draft.document_id,
          accessKey: draft.access_key,
        });
      }
      return res.status(200).json({
        success: true,
        status: 'authorized',
        documentId: draft.document_id,
        accessKey: draft.access_key,
      });
    }
    if (draftPreconditions.error) {
      return res
        .status(draftPreconditions.status || 409)
        .json({ success: false, error: draftPreconditions.error });
    }

    const environment = Number(draft.environment) as Environment;
    const { data: source, error: sourceError } = await db
      .from('nfe_documents')
      .select(
        'id,order_id,document_type,status,ambiente,modelo,chave_acesso,numero_protocolo,xml_protocolo,xml_nfe,numero_nfe,serie'
      )
      .eq('id', draft.original_document_id)
      .maybeSingle();

    const sourceDocError = validateSourceDocument(
      sourceError ? null : (source as SourceDocumentRecord),
      draft,
      environment
    );
    if (sourceDocError) {
      return res.status(409).json({ success: false, error: sourceDocError });
    }
    const validatedSource = source as SourceDocumentRecord;

    const isStoredAttempt = draft.status === 'transmitting' || draft.status === 'unknown';
    const sourceDestinationIndicator = Number(
      readTag(String(validatedSource.xml_nfe || ''), 'idDest')
    );
    const sourceOperationTypeText = readTag(String(validatedSource.xml_nfe || ''), 'tpNF');
    const sourceOperationType = Number(sourceOperationTypeText);

    let returnFiscalContext: Awaited<ReturnType<typeof loadReturnFiscalSourceContext>> | null = null;
    let returnFormRules: ReturnType<typeof getFiscalFormRules> | null = null;
    let returnXmlDefaults: ReturnType<typeof getFiscalFormXmlDefaults> = null;

    if (!isStoredAttempt) {
      if (draft.operation_kind === 'estorno') {
        const estornoError = await validateEstornoPreconditions({
          db,
          source: validatedSource,
          draft,
          environment,
          sourceDestinationIndicator,
          sourceOperationTypeText,
        });
        if (estornoError) {
          return res.status(409).json({ success: false, error: estornoError });
        }
      }

      if (draft.operation_kind === 'return') {
        if (!draft.return_order_id) {
          return res
            .status(409)
            .json({ success: false, error: 'Devolução comercial ausente no rascunho.' });
        }
        returnFiscalContext = await loadReturnFiscalSourceContext(
          db,
          draft.original_document_id,
          draft.return_order_id,
          environment
        );
        if ('error' in returnFiscalContext) {
          return res.status(409).json({ success: false, error: returnFiscalContext.error });
        }
        returnFormRules = getFiscalFormRules(
          'return',
          returnFiscalContext.context.operationContext
        );
        returnXmlDefaults = getFiscalFormXmlDefaults(returnFormRules);
        if (
          !returnXmlDefaults ||
          !returnFormRules.allowedModels.includes(String(validatedSource.modelo) as '55' | '65') ||
          !returnFormRules.allowedFinalidades.includes(Number(draft.finalidade))
        ) {
          return res.status(409).json({
            success: false,
            error: 'Modelo, finalidade ou opções fiscais incompatíveis com a devolução.',
          });
        }
      }
    }

    const loaded = await loadDraftLinesAndSettings({
      db,
      draft,
      validatedSource,
      returnFiscalContext,
      returnFormRules,
      returnXmlDefaults,
    });
    if (!loaded.ok) {
      return res.status(loaded.status).json(loaded.body);
    }
    const { lines, originalById, settings } = loaded;

    const pfx = process.env.NFE_CERTIFICATE_BASE64;
    const password = process.env.NFE_CERTIFICATE_PASSWORD;
    if (!pfx) {
      return res
        .status(503)
        .json({ success: false, error: 'Certificado digital não configurado.' });
    }
    const certificate = extractCertificateAndKey(pfx, password || '');

    if (draft.status === 'transmitting' || draft.status === 'unknown') {
      if (previewOnly && draft.signed_xml) {
        return res.status(200).json({
          success: true,
          preview: true,
          xml: draft.signed_xml,
          accessKey: draft.access_key,
        });
      }
      return reconcileStoredDraftAttempt({
        res,
        db,
        draft,
        lines,
        environment,
        certificate,
        allowRetryAfterNotFound: true,
      });
    }

    const review = draft.review_data as Record<string, unknown>;
    if (draft.operation_kind === 'return') {
      if (!draft.return_order_id || !returnFiscalContext || !('context' in returnFiscalContext)) {
        return res.status(409).json({
          success: false,
          error: 'A NF-e de devolução não possui vínculo fiscal elegível com a devolução comercial.',
        });
      }
      if (!returnFormRules || !returnXmlDefaults) {
        return res.status(409).json({
          success: false,
          error: 'O cenário da devolução não possui opções fiscais aprovadas.',
        });
      }
      const returnReviewError = validateReturnDraftReview({
        sourceXml: String(validatedSource.xml_nfe || ''),
        review,
        returnXmlDefaults,
        lines,
        originalById,
      });
      if (returnReviewError) {
        return res.status(409).json({ success: false, error: returnReviewError });
      }
    }

    const prepared = await prepareDraftAttempt({
      db,
      draft,
      review,
      lines,
      originalById,
      validatedSource,
      settings,
      environment,
      certificate,
      sourceOperationType,
      sourceDestinationIndicator,
      returnFiscalContext,
      previewOnly,
    });
    if (prepared.kind === 'response') {
      return res.status(prepared.status).json(prepared.body);
    }
    reservedNfeNumber = prepared.reservedNfeNumber;

    return await dispatchDraftToSefaz({
      res,
      db,
      draft,
      lines,
      environment,
      certificate,
      accessKey: prepared.accessKey,
      signedXml: prepared.signedXml,
      initialTransmissionVersion: prepared.transmissionVersion,
    });
  } catch (error) {
    console.error(
      '[NF-e Draft] Erro no fluxo de emissão:',
      error instanceof Error ? error.message : 'erro desconhecido'
    );
    const message = error instanceof Error ? error.message : 'Erro interno na emissão fiscal.';
    const schemaFailure = message.startsWith('XML da NF-e não passou pelo schema oficial');
    return res.status(schemaFailure ? 422 : 500).json({
      success: false,
      ...(reservedNfeNumber
        ? { numberReserved: true, reservedNumber: reservedNfeNumber }
        : { numberReserved: false }),
      error:
        schemaFailure && reservedNfeNumber
          ? `${message} O número ${reservedNfeNumber} já foi consumido pela sequência; nenhuma transmissão foi feita. Uma nova tentativa reservará outro número.`
          : message,
    });
  }
}
