import type { SupabaseClient } from '@supabase/supabase-js';
import type { AppSettings } from '../../../erp/src/pages/utils/settingsService';
import type { FiscalCfopConfiguration } from '../../../erp/src/pages/utils/nfe/fiscalCfopResolution';
import type {
  getFiscalFormRules,
  getFiscalFormXmlDefaults,
} from '../../../shared-utils/fiscalOperationContext';
import type { FiscalDatabase } from '../fiscalDatabaseTypes';
import type { loadReturnFiscalSourceContext } from '../returnFiscalRules';
import { asFiscalSettings } from './draftXmlAudit';
import {
  type DraftRecord,
  type SourceDocumentRecord,
  validateEstornoItems,
} from './draftValidation';
import { validateReturnDraftAllocationLinks } from './returnAllocationValidation';

export type LoadedDraftLine = Pick<
  FiscalDatabase['public']['Tables']['nfe_operation_draft_lines']['Row'],
  | 'id'
  | 'original_document_item_id'
  | 'fiscal_item_number'
  | 'quantity'
  | 'gross_value'
  | 'discount_value'
  | 'reviewed_cfop'
  | 'reviewed_product_xml'
  | 'reviewed_taxes_xml'
>;

export type LoadedOriginalLine = Pick<
  FiscalDatabase['public']['Tables']['nfe_document_items']['Row'],
  | 'id'
  | 'document_id'
  | 'item_number'
  | 'billed_quantity'
  | 'gross_value'
  | 'discount_value'
  | 'product_code'
  | 'description'
  | 'unit_value'
  | 'product_xml'
  | 'taxes_xml'
>;

export type DraftSettings = AppSettings & Record<string, unknown>;

type LoadResult =
  | {
      ok: true;
      lines: LoadedDraftLine[];
      originalById: Map<string, LoadedOriginalLine>;
      settings: DraftSettings;
    }
  | {
      ok: false;
      status: number;
      body: { success: false; error: string };
    };

export async function loadDraftLinesAndSettings(params: {
  db: SupabaseClient<FiscalDatabase>;
  draft: DraftRecord;
  validatedSource: SourceDocumentRecord;
  returnFiscalContext: Awaited<ReturnType<typeof loadReturnFiscalSourceContext>> | null;
  returnFormRules: ReturnType<typeof getFiscalFormRules> | null;
  returnXmlDefaults: ReturnType<typeof getFiscalFormXmlDefaults>;
}): Promise<LoadResult> {
  const { db, draft, validatedSource, returnFiscalContext, returnFormRules, returnXmlDefaults } =
    params;

  const { data: lines, error: linesError } = await db
    .from('nfe_operation_draft_lines')
    .select(
      'id,original_document_item_id,fiscal_item_number,quantity,gross_value,discount_value,reviewed_cfop,reviewed_product_xml,reviewed_taxes_xml'
    )
    .eq('draft_id', draft.id)
    .order('fiscal_item_number');

  if (
    linesError ||
    !lines?.length ||
    lines.some(
      (line) => !line.reviewed_cfop || !line.reviewed_product_xml || !line.reviewed_taxes_xml
    )
  ) {
    return {
      ok: false,
      status: 409,
      body: { success: false, error: 'Há itens sem CFOP ou blocos fiscais revisados.' },
    };
  }

  const originalIds = lines.map((line) => line.original_document_item_id);
  const { data: originalLines, error: originalLinesError } = await db
    .from('nfe_document_items')
    .select(
      'id,document_id,item_number,billed_quantity,gross_value,discount_value,product_code,description,unit_value,product_xml,taxes_xml'
    )
    .in('id', originalIds);

  if (originalLinesError || !originalLines || originalLines.length !== lines.length) {
    return {
      ok: false,
      status: 409,
      body: {
        success: false,
        error: 'Não foi possível carregar todos os itens da NF-e original.',
      },
    };
  }

  if (originalLines.some((line) => line.document_id !== validatedSource.id)) {
    return {
      ok: false,
      status: 409,
      body: { success: false, error: 'Item fiscal vinculado a outro documento original.' },
    };
  }
  const originalById = new Map(originalLines.map((line) => [line.id, line]));

  if (
    draft.operation_kind === 'return' &&
    returnFiscalContext &&
    'context' in returnFiscalContext
  ) {
    if (!returnFormRules || !returnXmlDefaults) {
      return {
        ok: false,
        status: 409,
        body: {
          success: false,
          error: 'O cenário da devolução não possui opções fiscais aprovadas.',
        },
      };
    }
    const allocationRows = returnFiscalContext.context.allocations;
    const sourceLineByNumber = new Map(originalLines.map((line) => [line.item_number, line]));
    const draftLineByOriginalId = new Map(
      lines.map((line) => [line.original_document_item_id, line])
    );
    const allocationsByNumber = new Map<number, typeof allocationRows>();
    for (const allocation of allocationRows) {
      const grouped = allocationsByNumber.get(allocation.original_item_number) || [];
      grouped.push(allocation);
      allocationsByNumber.set(allocation.original_item_number, grouped);
    }
    const { data: allocationLinks, error: allocationLinksError } = await db
      .from('nfe_operation_draft_allocations')
      .select('draft_line_id,allocation_id')
      .in(
        'draft_line_id',
        lines.map((line) => line.id)
      );
    if (allocationLinksError) {
      return {
        ok: false,
        status: 409,
        body: {
          success: false,
          error: 'Não foi possível validar a alocação dos itens da devolução.',
        },
      };
    }
    const allocationValidationError = validateReturnDraftAllocationLinks({
      allocationsByNumber,
      sourceLineByNumber,
      draftLineByOriginalId,
      lines,
      allocationLinks,
    });
    if (allocationValidationError) {
      return {
        ok: false,
        status: 409,
        body: { success: false, error: allocationValidationError },
      };
    }
  }

  const { data: settingsRow, error: settingsError } = await db
    .from('settings')
    .select('*')
    .eq('id', 'app')
    .maybeSingle();

  if (settingsError || !settingsRow) {
    return {
      ok: false,
      status: 503,
      body: { success: false, error: 'Configuração fiscal indisponível.' },
    };
  }
  const settings = asFiscalSettings(settingsRow.data || settingsRow) as DraftSettings;
  const fiscalDefaults = settings.fiscalDefaults as FiscalCfopConfiguration | undefined;

  if (draft.operation_kind === 'estorno') {
    const { data: sourceItems, error: sourceItemsError } = await db
      .from('nfe_document_items')
      .select('id')
      .eq('document_id', validatedSource.id);

    if (sourceItemsError || !sourceItems) {
      return {
        ok: false,
        status: 409,
        body: { success: false, error: 'Não foi possível ler os itens originais do estorno.' },
      };
    }

    const estornoItemError = validateEstornoItems({
      lines,
      sourceItemsCount: sourceItems.length,
      originalById,
      fiscalDefaults,
    });
    if (estornoItemError) {
      return {
        ok: false,
        status: 409,
        body: { success: false, error: estornoItemError },
      };
    }
  }

  return { ok: true, lines, originalById, settings };
}
