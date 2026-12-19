import type { SupabaseClient } from '@supabase/supabase-js';
import { generateNfeAccessKey } from '../../../erp/src/pages/utils/nfe/nfeAccessKey';
import { originalItemCfop } from '../../../erp/src/pages/utils/nfe/fiscalCfopResolution';
import { buildReviewedFiscalOperationXml } from '../../../erp/src/pages/utils/nfe/fiscalOperationXml';
import { getAuthorizedAt } from '../../../erp/src/pages/utils/nfe/nfeEventRules';
import { resolveNfeSequenceSettings } from '../../../erp/src/pages/utils/nfe/nfeSequenceSettings';
import type { FiscalDatabase } from '../fiscalDatabaseTypes';
import { signNfeXml } from '../nfeSigner';
import {
  appendResponsibleTechnician,
  getResponsibleTechnicianConfig,
  hasResponsibleTechnicianCsrt,
} from '../responsibleTechnician';
import type { loadReturnFiscalSourceContext } from '../returnFiscalRules';
import { validateNfeAgainstOfficialSchema, validateUnsignedNfeStructure } from '../schemaValidator';
import type { DraftSettings, LoadedDraftLine, LoadedOriginalLine } from './draftLinesLoader';
import {
  claimReadyDraftForTransmission,
  executePrepareDraftAttemptRpc,
} from './draftPersistence';
import type { DraftRecord, SourceDocumentRecord } from './draftValidation';
import {
  type Environment,
  assertDraftXmlMatchesReview,
  brazilTimestamp,
  readTag,
} from './draftXmlAudit';

type PreparationResult =
  | {
      kind: 'ready';
      accessKey: string;
      signedXml: string;
      transmissionVersion: string;
      reservedNfeNumber?: number;
    }
  | {
      kind: 'response';
      status: number;
      body: Record<string, unknown>;
    };

export async function prepareDraftAttempt(params: {
  db: SupabaseClient<FiscalDatabase>;
  draft: DraftRecord;
  review: Record<string, unknown>;
  lines: LoadedDraftLine[];
  originalById: Map<string, LoadedOriginalLine>;
  validatedSource: SourceDocumentRecord;
  settings: DraftSettings;
  environment: Environment;
  certificate: { certPem: string; privateKeyPem: string; certDerBase64: string };
  sourceOperationType: number;
  sourceDestinationIndicator: number;
  returnFiscalContext: Awaited<ReturnType<typeof loadReturnFiscalSourceContext>> | null;
  previewOnly: boolean;
}): Promise<PreparationResult> {
  const {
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
  } = params;

  let accessKey = draft.access_key;
  let signedXml = draft.signed_xml;
  let nfeNumber = 0;
  let series = '';
  let transmissionVersion = '';
  let reservedNfeNumber: number | undefined;

  if (!accessKey || !signedXml) {
    for (let preparation = 0; preparation < 3; preparation++) {
      const issuedAt = brazilTimestamp(new Date());
      const sourceAuthorizedAt = getAuthorizedAt(String(validatedSource.xml_protocolo || ''), '');
      const fiscalPeriod = (value: string) => value.match(/^(\d{4}-\d{2})/)?.[1] || '';
      const periodAdjustmentText = String(review.period_adjustment_text || '').trim();
      if (
        draft.operation_kind === 'estorno' &&
        (review.apportionment_review_confirmed !== true ||
          !fiscalPeriod(sourceAuthorizedAt) ||
          !fiscalPeriod(issuedAt) ||
          (fiscalPeriod(issuedAt) !== fiscalPeriod(sourceAuthorizedAt) &&
            Array.from(periodAdjustmentText).length < 15))
      ) {
        return {
          kind: 'response',
          status: 409,
          body: {
            success: false,
            error:
              'Confirme a revisão do período de apuração e informe diferenças/acréscimos do art. 298, §2º, ou justifique por que não se aplicam.',
          },
        };
      }
      const responsibleTechnician = getResponsibleTechnicianConfig(process.env, environment);
      if (!responsibleTechnician) {
        return {
          kind: 'response',
          status: 503,
          body: {
            success: false,
            error:
              'Configuração obrigatória de responsável técnico/CSRT da NF-e indisponível no servidor.',
          },
        };
      }
      const municipalityCode = String(settings.companyCMun || '').trim();
      if (!/^\d{7}$/.test(municipalityCode)) {
        return {
          kind: 'response',
          status: 503,
          body: {
            success: false,
            error: 'Código IBGE do município do estabelecimento inválido na configuração fiscal.',
          },
        };
      }

      const sequence = resolveNfeSequenceSettings(settings, '55', environment);
      series = sequence.series;
      const minimumNumber = sequence.minimumNumber;
      const { data: suggestedNumber, error: numberError } = await db.rpc(
        'peek_nfe_outbound_number',
        {
          p_issuer_cnpj: String(validatedSource.chave_acesso).slice(6, 20),
          p_model: '55',
          p_series: series,
          p_environment: environment,
          p_minimum: minimumNumber,
        }
      );
      if (numberError || typeof suggestedNumber !== 'number' || suggestedNumber < 1) {
        return {
          kind: 'response',
          status: 503,
          body: {
            success: false,
            numberReserved: false,
            error: 'Não foi possível consultar a sequência fiscal para preparar o rascunho.',
          },
        };
      }
      nfeNumber = suggestedNumber;
      const generatedKey = generateNfeAccessKey({
        ufCode: '41',
        yearMonth: `${issuedAt.slice(2, 4)}${issuedAt.slice(5, 7)}`,
        cnpj: String(settings.companyCnpj || ''),
        model: '55',
        series,
        number: nfeNumber,
        emissionType: '1',
      });
      accessKey = generatedKey.accessKey;
      const baseXml = buildReviewedFiscalOperationXml({
        kind: draft.operation_kind === 'estorno' ? 'estorno' : 'return',
        returnMethod:
          draft.operation_kind === 'return' &&
          returnFiscalContext &&
          'context' in returnFiscalContext
            ? returnFiscalContext.context.returnOrder.returnMethod || undefined
            : undefined,
        returnScenario:
          draft.operation_kind === 'return' &&
          returnFiscalContext &&
          'context' in returnFiscalContext
            ? returnFiscalContext.context.operationContext
            : undefined,
        environment,
        originalEnvironment: environment,
        originalStatus: environment === 1 ? 'autorizada' : 'homologada',
        originalProtocol: String(validatedSource.numero_protocolo),
        originalAccessKey: String(validatedSource.chave_acesso),
        accessKey,
        randomCode: generatedKey.randomCode,
        checkDigit: generatedKey.checkDigit,
        nfeNumber,
        series,
        issuedAt,
        settings,
        natureOfOperation: String(draft.nature_of_operation || ''),
        originalOperationType:
          draft.operation_kind === 'estorno' ? (sourceOperationType as 0 | 1) : undefined,
        destinationIndicator:
          draft.operation_kind === 'estorno'
            ? (sourceDestinationIndicator as 1 | 2 | 3)
            : undefined,
        recipientXml: String(review.recipient_xml || ''),
        totalsXml: String(review.totals_xml || ''),
        transportXml: String(review.transport_xml || ''),
        paymentXml: String(review.payment_xml || ''),
        reason: String(review.reason || draft.reason || ''),
        periodAdjustmentText,
        lines: lines.map((line) => {
          const original = originalById.get(line.original_document_item_id);
          if (!original) {
            throw new Error(`Item original ${line.fiscal_item_number} não encontrado.`);
          }
          return {
            originalItemNumber: Number(original.item_number),
            originalProductCode: original.product_code,
            originalDescription: original.description,
            originalNcm: readTag(String(original.product_xml), 'NCM') || undefined,
            originalCfop: originalItemCfop(original.product_xml) || undefined,
            originalTaxesXml: original.taxes_xml,
            originalUnitValue: Number(original.unit_value),
            billedQuantity: Number(original.billed_quantity),
            originalGrossValue: Number(original.gross_value),
            originalDiscountValue: Number(original.discount_value),
            quantity: Number(line.quantity),
            grossValue: Number(line.gross_value),
            discountValue: Number(line.discount_value),
            cfop: String(line.reviewed_cfop),
            productXml: String(line.reviewed_product_xml),
            taxesXml: String(line.reviewed_taxes_xml),
          };
        }),
      });

      const xml = appendResponsibleTechnician(baseXml, accessKey, responsibleTechnician)
        .replace(/>\s+</g, '><')
        .trim();
      await validateUnsignedNfeStructure(xml);
      signedXml = signNfeXml(xml, certificate.privateKeyPem, certificate.certDerBase64);
      await validateNfeAgainstOfficialSchema(signedXml);
      assertDraftXmlMatchesReview({
        signedXml,
        certificatePem: certificate.certPem,
        draft,
        review,
        lines: lines as Array<Record<string, unknown>>,
        originalById,
        sourceAccessKey: String(validatedSource.chave_acesso),
        environment,
        accessKey,
        series,
        number: nfeNumber,
        sourceOperationType,
        sourceDestinationIndicator,
      });

      if (previewOnly) {
        return {
          kind: 'response',
          status: 200,
          body: {
            success: true,
            preview: true,
            xml: signedXml,
            accessKey,
            nfeNumber,
            series,
          },
        };
      }

      let prepared = null;
      try {
        prepared = await executePrepareDraftAttemptRpc(db, {
          draftId: draft.id,
          expectedUpdatedAt: draft.updated_at,
          reviewData: review,
          lines,
          signedXml,
          accessKey,
          minimumNumber,
        });
      } catch {
        return {
          kind: 'response',
          status: 503,
          body: {
            success: false,
            pending: true,
            error:
              'A gravação da tentativa não foi confirmada. Atualize a situação fiscal antes de repetir; nenhuma transmissão foi iniciada por esta requisição.',
          },
        };
      }
      const { data: claimed, error: claimError } = prepared;
      if (claimError?.message?.includes('FISCAL_SEQUENCE_CHANGED') && preparation < 2) continue;

      if (
        claimError ||
        claimed?.created !== true ||
        claimed.draftId !== draft.id ||
        claimed.accessKey !== accessKey ||
        claimed.number !== nfeNumber ||
        !claimed.updatedAt
      ) {
        return {
          kind: 'response',
          status: 409,
          body: {
            success: false,
            pending: true,
            error: claimError?.message?.includes('FISCAL_SEQUENCE_CHANGED')
              ? 'A numeração mudou durante a preparação. Atualize a situação fiscal antes de repetir.'
              : 'A preparação não foi confirmada ou outro processo alterou este rascunho. Atualize a situação fiscal antes de repetir.',
          },
        };
      }
      reservedNfeNumber = nfeNumber;
      transmissionVersion = claimed.updatedAt;
      break;
    }
  } else {
    nfeNumber = Number(accessKey.slice(25, 34));
    series = String(Number(accessKey.slice(22, 25)));

    if (!hasResponsibleTechnicianCsrt(signedXml)) {
      return {
        kind: 'response',
        status: 409,
        body: {
          success: false,
          pending: true,
          error:
            'O XML assinado desta tentativa não contém CSRT. Não é seguro alterá-lo durante retry; faça reconciliação fiscal antes de retransmitir.',
        },
      };
    }
    await validateNfeAgainstOfficialSchema(signedXml);
    assertDraftXmlMatchesReview({
      signedXml,
      certificatePem: certificate.certPem,
      draft,
      review,
      lines: lines as Array<Record<string, unknown>>,
      originalById,
      sourceAccessKey: String(validatedSource.chave_acesso),
      environment,
      accessKey,
      series,
      number: nfeNumber,
      sourceOperationType,
      sourceDestinationIndicator,
    });
    const { data: claimed, error: claimError } = await claimReadyDraftForTransmission(db, {
      draftId: draft.id,
      accessKey,
      expectedUpdatedAt: draft.updated_at,
    });

    if (claimError || !claimed) {
      return {
        kind: 'response',
        status: 409,
        body: {
          success: false,
          pending: true,
          error: 'Outro processo iniciou o rascunho. Consulte o estado antes de repetir.',
        },
      };
    }
    transmissionVersion = claimed.updated_at;
  }

  if (!accessKey || !signedXml) {
    throw new Error('Tentativa fiscal sem chave/XML confirmados.');
  }

  return {
    kind: 'ready',
    accessKey,
    signedXml,
    transmissionVersion,
    reservedNfeNumber,
  };
}
