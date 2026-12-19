export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_DOCUMENTS = 250;
export const EXPORT_PAGE_SIZE = 10;
const MODEL_OPTIONS = ['55', '65'] as const;
const DOCUMENT_TYPE_OPTIONS = ['outbound', 'estorno', 'return', 'inbound'] as const;
const STATUS_OPTIONS = ['autorizada', 'homologada', 'cancelada', 'denegada', 'rejeitada'] as const;

export type ExportFilters = {
  purpose: 'accounting' | 'custom';
  periodStart: string;
  periodEnd: string;
  environment: 1 | 2;
  models: Array<(typeof MODEL_OPTIONS)[number]>;
  documentTypes: Array<(typeof DOCUMENT_TYPE_OPTIONS)[number]>;
  statuses: Array<(typeof STATUS_OPTIONS)[number]>;
  includeEvents: boolean;
  includeReport: boolean;
};

const DOCUMENT_COLUMNS =
  'id,order_id,numero_nfe,serie,chave_acesso,modelo,ambiente,status,numero_protocolo,valor_total,created_at,document_type,original_document_id,supersedes_document_id';
export const DOCUMENT_XML_COLUMNS = `${DOCUMENT_COLUMNS},xml_nfe,xml_protocolo`;
const INBOUND_COLUMNS =
  'id,chave_acesso,numero_nfe,serie,modelo,ambiente,data_emissao,status_sefaz,status_recebimento,protocolo,valor_total,xml_conteudo';

function isValidDate(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function parseEnumArray<T extends readonly string[]>(
  value: unknown,
  allowed: T
): Array<T[number]> | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > allowed.length) return null;
  const entries = [...new Set(value)];
  if (entries.some((entry) => typeof entry !== 'string' || !allowed.includes(entry as T[number])))
    return null;
  return entries as Array<T[number]>;
}

export function parseExportFilters(value: unknown, accountantOnly: boolean): ExportFilters | null {
  if (!value || typeof value !== 'object') return null;
  const input = value as Record<string, unknown>;
  const models = parseEnumArray(input.models, MODEL_OPTIONS);
  const documentTypes = parseEnumArray(input.documentTypes, DOCUMENT_TYPE_OPTIONS);
  const statuses = parseEnumArray(input.statuses, STATUS_OPTIONS);
  const environment = input.environment;
  const purpose = input.purpose;
  const includeEvents = input.includeEvents;
  const includeReport = input.includeReport;

  if (
    (purpose !== 'accounting' && purpose !== 'custom') ||
    (environment !== 1 && environment !== 2) ||
    (accountantOnly && environment !== 1) ||
    !isValidDate(input.periodStart) ||
    !isValidDate(input.periodEnd) ||
    input.periodStart > input.periodEnd ||
    !models ||
    !documentTypes ||
    !statuses ||
    typeof includeEvents !== 'boolean' ||
    typeof includeReport !== 'boolean'
  )
    return null;

  const start = Date.parse(`${input.periodStart}T00:00:00.000Z`);
  const end = Date.parse(`${input.periodEnd}T00:00:00.000Z`);
  if (end - start > 366 * 24 * 60 * 60 * 1000) return null;

  if (
    purpose === 'accounting' &&
    (environment !== 1 ||
      documentTypes.includes('inbound') ||
      !includeEvents ||
      statuses.some((status) => status !== 'autorizada'))
  )
    return null;
  if (environment === 1 && statuses.includes('homologada')) return null;
  if (environment === 2 && statuses.includes('autorizada')) return null;

  return {
    purpose,
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    environment,
    models,
    documentTypes,
    statuses,
    includeEvents,
    includeReport,
  };
}

export function buildDocumentsQuery(
  db: any,
  filters: ExportFilters,
  includeXml = false,
  head = false
) {
  const columns = includeXml ? DOCUMENT_XML_COLUMNS : DOCUMENT_COLUMNS;
  const startInclusive = `${filters.periodStart}T00:00:00-03:00`;
  const endAt = new Date(
    Date.parse(`${filters.periodEnd}T00:00:00-03:00`) + 24 * 60 * 60 * 1000
  ).toISOString();
  const outboundTypes = filters.documentTypes.filter((type) => type !== 'inbound');
  if (!outboundTypes.length) return null;
  const typeConditions = outboundTypes.flatMap((type) =>
    type === 'outbound'
      ? ['document_type.eq.outbound', 'document_type.is.null']
      : [`document_type.eq.${type}`]
  );

  return db
    .from('nfe_documents')
    .select(columns, { count: 'exact', head })
    .eq('ambiente', filters.environment)
    .in('modelo', filters.models)
    .in('status', filters.statuses)
    .or(typeConditions.join(','))
    .gte('created_at', startInclusive)
    .lt('created_at', endAt)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true });
}

export function buildInboundQuery(
  db: any,
  filters: ExportFilters,
  includeXml = false,
  head = false
) {
  if (!filters.documentTypes.includes('inbound')) return null;
  const columns = includeXml
    ? INBOUND_COLUMNS
    : 'id,chave_acesso,numero_nfe,serie,modelo,ambiente,data_emissao,status_sefaz,status_recebimento,protocolo,valor_total';
  const endAt = new Date(
    Date.parse(`${filters.periodEnd}T00:00:00-03:00`) + 24 * 60 * 60 * 1000
  ).toISOString();
  return db
    .from('inbound_invoices')
    .select(columns, { count: 'exact', head })
    .eq('ambiente', filters.environment)
    .in('modelo', filters.models)
    .in('status_sefaz', filters.statuses)
    .gte('data_emissao', `${filters.periodStart}T00:00:00-03:00`)
    .lt('data_emissao', endAt)
    .not('xml_conteudo', 'is', null)
    .neq('xml_conteudo', '')
    .order('data_emissao', { ascending: true })
    .order('id', { ascending: true });
}

function mapGroups(documents: any[]) {
  const groups = new Map<
    string,
    { documentType: string; status: string; count: number; total: number }
  >();
  for (const document of documents) {
    const documentType = document.document_type || 'outbound';
    const key = `${documentType}:${document.status}`;
    const row = groups.get(key) || { documentType, status: document.status, count: 0, total: 0 };
    row.count += 1;
    row.total += Number(document.valor_total || 0);
    groups.set(key, row);
  }
  return Array.from(groups.values()).map((row) => ({ ...row, total: Number(row.total.toFixed(2)) }));
}

export async function summarizeExport(db: any, filters: ExportFilters) {
  let outboundData: any[] = [];
  let outboundCount = 0;
  const outboundQuery = buildDocumentsQuery(db, filters);
  if (outboundQuery) {
    const { data, error, count } = await outboundQuery.range(0, MAX_DOCUMENTS - 1);
    if (error || !Array.isArray(data))
      throw new Error('Não foi possível consultar as notas fiscais de saída para exportação.');
    outboundData = data;
    outboundCount = Number(count || 0);
  }

  let inboundData: any[] = [];
  let inboundCount = 0;
  const inboundQuery = buildInboundQuery(db, filters);
  if (inboundQuery) {
    const { data, error, count } = await inboundQuery.range(0, MAX_DOCUMENTS - 1);
    if (error || !Array.isArray(data))
      throw new Error('Não foi possível consultar as notas fiscais de entrada para exportação.');
    inboundData = data;
    inboundCount = Number(count || 0);
  }

  const totalCount = outboundCount + inboundCount;
  if (totalCount > MAX_DOCUMENTS) {
    const error = new Error(
      `O período encontrou mais de ${MAX_DOCUMENTS} documentos. Reduza o período para exportar com segurança.`
    );
    Object.assign(error, { statusCode: 413 });
    throw error;
  }

  const documents = [
    ...outboundData,
    ...inboundData.map((document: any) => ({
      ...document,
      document_type: 'inbound',
      status: document.status_sefaz,
      created_at: document.data_emissao,
    })),
  ];
  const documentIds = outboundData.map((document: any) => String(document.id));
  const linkedIds = [
    ...new Set(
      outboundData
        .flatMap((document: any) => [document.original_document_id, document.supersedes_document_id])
        .filter(Boolean)
        .map(String)
    ),
  ].filter((id) => !documentIds.includes(id));
  let eventDocumentIds = documentIds;
  if (linkedIds.length) {
    const { data: originals, error: originalError } = await db
      .from('nfe_documents')
      .select('id,status')
      .in('id', linkedIds)
      .eq('ambiente', filters.environment);
    if (originalError)
      throw new Error('Não foi possível carregar as referências fiscais dos documentos.');
    const eventLinkedIds = (originals || [])
      .filter((document: any) => filters.purpose !== 'accounting' || document.status !== 'cancelada')
      .map((document: any) => String(document.id));
    eventDocumentIds = [...documentIds, ...eventLinkedIds];
  }
  let eventCount = 0;
  if (filters.includeEvents && eventDocumentIds.length) {
    const { count: countEvents, error: eventsError } = await db
      .from('nfe_document_events')
      .select('id', { count: 'exact', head: true })
      .in('document_id', eventDocumentIds)
      .eq('environment', filters.environment)
      .eq('event_type', '110111')
      .eq('status', 'registered');
    if (eventsError) throw new Error('Não foi possível contar os eventos fiscais registrados.');
    eventCount = Number(countEvents || 0);
  }
  if (filters.includeEvents && inboundData.length) {
    const accessKeys = inboundData
      .map((document: any) => String(document.chave_acesso))
      .filter(Boolean);
    const { count: manifestationCount, error: manifestationError } = await db
      .from('inbound_manifestation_events')
      .select('id', { count: 'exact', head: true })
      .in('access_key', accessKeys)
      .eq('environment', filters.environment)
      .eq('event_type', '210210')
      .eq('status', 'registered');
    if (manifestationError)
      throw new Error('Não foi possível contar os eventos de manifestação de entrada registrados.');
    eventCount += Number(manifestationCount || 0);
  }

  const totalValue = Number(
    documents
      .reduce((sum: number, document: any) => sum + Number(document.valor_total || 0), 0)
      .toFixed(2)
  );
  return {
    totalCount,
    inboundCount,
    eventCount,
    totalValue,
    groups: mapGroups(documents),
  };
}

export function serializeFilterColumns(filters: ExportFilters) {
  return {
    purpose: filters.purpose,
    period_start: filters.periodStart,
    period_end: filters.periodEnd,
    environment: filters.environment,
    models: filters.models,
    document_types: filters.documentTypes,
    statuses: filters.statuses,
    includes_events: filters.includeEvents,
    includes_report: filters.includeReport,
  };
}
