import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { getSupabaseSecretKey } from '../supabaseSecretKey';
import { authorizeFiscalExporter } from './fiscalAuthorization';
import {
  parseExportFilters,
  serializeFilterColumns,
  summarizeExport,
  UUID_PATTERN,
} from './export-documents/exportQueriesAndSummary';
import { loadExportPage } from './export-documents/loadExportPage';

const supabaseUrl =
  process.env.VITE_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  'https://hkoxhourxwlddgsfdgws.supabase.co';
const serviceKey = getSupabaseSecretKey() || '';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST')
    return res.status(405).json({ success: false, error: 'Método não permitido.' });
  if (!supabaseUrl || !serviceKey)
    return res.status(503).json({ success: false, error: 'Serviço fiscal indisponível.' });

  const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const authorization = await authorizeFiscalExporter(db, req.headers.authorization);
  if (!authorization.ok)
    return res.status(authorization.status).json({ success: false, error: authorization.message });

  const action = req.body?.action;
  if (action === 'history') {
    const { data, error } = await db
      .from('nfe_document_export_history')
      .select(
        'id,created_at,purpose,period_start,period_end,environment,document_count,event_count,total_value,archive_name'
      )
      .eq('requested_by', authorization.userId)
      .order('created_at', { ascending: false })
      .limit(15);
    if (error)
      return res
        .status(503)
        .json({ success: false, error: 'Não foi possível carregar o histórico de exportações.' });
    return res.status(200).json({ success: true, history: data || [] });
  }

  const filters = parseExportFilters(req.body?.filters, authorization.accountantOnly);
  if (!filters) {
    return res
      .status(422)
      .json({ success: false, error: 'Filtros de exportação inválidos ou incompatíveis com o perfil.' });
  }

  if (action === 'preview') {
    try {
      return res.status(200).json({ success: true, ...(await summarizeExport(db, filters)) });
    } catch (error) {
      const status = Number((error as { statusCode?: number })?.statusCode || 503);
      return res.status(status).json({
        success: false,
        error:
          error instanceof Error ? error.message : 'Não foi possível pré-visualizar a exportação.',
      });
    }
  }

  if (action === 'page') {
    const pageResult = await loadExportPage(db, filters, req.body?.offset);
    return res.status(pageResult.status).json(pageResult.body);
  }

  if (action === 'record') {
    const exportId = String(req.body?.exportId || '');
    const archiveName = String(req.body?.archiveName || '');
    if (!UUID_PATTERN.test(exportId) || !/^[A-Za-z0-9._-]{1,116}\.zip$/.test(archiveName)) {
      return res
        .status(422)
        .json({ success: false, error: 'Identificação do arquivo de exportação inválida.' });
    }
    try {
      const summary = await summarizeExport(db, filters);
      const { error } = await db.from('nfe_document_export_history').upsert(
        {
          id: exportId,
          requested_by: authorization.userId,
          ...serializeFilterColumns(filters),
          document_count: summary.totalCount,
          event_count: summary.eventCount,
          total_value: summary.totalValue,
          archive_name: archiveName,
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );
      if (error) {
        return res
          .status(503)
          .json({ success: false, error: 'Não foi possível registrar a exportação no histórico.' });
      }
      return res.status(200).json({ success: true, exportId });
    } catch (error) {
      const status = Number((error as { statusCode?: number })?.statusCode || 503);
      return res.status(status).json({
        success: false,
        error: error instanceof Error ? error.message : 'Não foi possível registrar a exportação.',
      });
    }
  }

  return res.status(400).json({ success: false, error: 'Ação de exportação inválida.' });
}
