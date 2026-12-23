import { supabase } from '../supabaseClient';
import { MobileAgentClient } from '../aiAgent/mobileAgentClient';
import {
  buildCanonicalSummaryPayload,
  generateCanonicalFingerprint,
  CanonicalSummaryPayload,
} from './canonicalSummaryInput';
import {
  getSavedSummaryRecord,
  saveSummaryRecord,
  isLeaseExpired,
  DeliverySummaryRecord,
} from '../logistics/deliverySummaryService';
import { getLocalDateString } from '../../utils/orderUtils';
import { formatDistanceNatural, formatProductNameWithArticle } from '../../utils/aiSummaryHelper';
import { buildDeliverySummaryPrompt } from './aiSummaryPrompt';
import { withTimeout } from '../../../../shared-utils/core/withTimeout';

// Camada quente da sessão: evita nova geração quando o operador alterna entre
// Hoje e Dias seguintes antes mesmo da leitura persistida terminar.
const summaryTextMemoryCache = new Map<string, string>();
const inFlightSummaries = new Map<string, Promise<string>>();

export function clearSummaryTextMemoryCache() {
  summaryTextMemoryCache.clear();
}

// Estado reativo em tempo real de cota de IA no Mobile
let isAiQuotaExceededState = false;
const quotaListeners = new Set<(exceeded: boolean) => void>();

export function isSummaryQuotaExceeded(): boolean {
  return isAiQuotaExceededState;
}

export function setSummaryQuotaExceeded(exceeded: boolean) {
  if (isAiQuotaExceededState !== exceeded) {
    isAiQuotaExceededState = exceeded;
    quotaListeners.forEach((cb) => {
      try {
        cb(exceeded);
      } catch {
        /* listener seguro */
      }
    });
  }
}

export function subscribeSummaryQuota(callback: (exceeded: boolean) => void): () => void {
  quotaListeners.add(callback);
  callback(isAiQuotaExceededState);
  return () => {
    quotaListeners.delete(callback);
  };
}

let cachedSummaryHandlingSettings: { data: any; fetchedAt: number } | null = null;
let inFlightSummaryHandlingSettings: Promise<any> | null = null;
const SUMMARY_SETTINGS_CACHE_TTL_MS = 5 * 60_000;

async function getCachedSummaryHandlingSettings(): Promise<any> {
  if (
    cachedSummaryHandlingSettings &&
    Date.now() - cachedSummaryHandlingSettings.fetchedAt < SUMMARY_SETTINGS_CACHE_TTL_MS
  ) {
    return cachedSummaryHandlingSettings.data;
  }
  if (inFlightSummaryHandlingSettings) return inFlightSummaryHandlingSettings;

  const request = (async () => {
    try {
      const response = await withTimeout(
        supabase
          .from('settings')
          .select('data->handlingOptions,data->orderTypes')
          .eq('id', 'app')
          .maybeSingle()
          .then((result) => ({ result })),
        15_000,
        null,
        'resumo:configuracoes'
      );
      if (!response) throw new Error('Tempo de leitura das configurações excedido.');
      const data = response.result.data ?? null;
      cachedSummaryHandlingSettings = { data, fetchedAt: Date.now() };
      return data;
    } finally {
      inFlightSummaryHandlingSettings = null;
    }
  })();

  inFlightSummaryHandlingSettings = request;
  return request;
}

export const generateDeliveryAISummary = async (
  mode: 'today' | 'tomorrow' | 'next_days' | 'next5days',
  forceRefresh: boolean = false,
  setAiSummaryToday?: (val: string) => void,
  setAiSummaryTomorrow?: (val: string) => void,
  setIsGeneratingAISummary?: (val: boolean) => void,
  initialOrders?: any[]
) => {
  try {
    let rawOrders = initialOrders;
    if (!rawOrders || rawOrders.length === 0) {
      const response = await withTimeout(
        supabase
        .from('orders')
        .select('id, status, deleted, scheduled_date, created_at, order_data')
        .or(
          'deleted.is.null,deleted.eq.false,order_data->>deleted.is.null,order_data->>deleted.eq.false'
        )
        .order('created_at', { ascending: false })
        .limit(300)
        .then((result) => ({ result })),
        15_000,
        null,
        'resumo:pedidos'
      );
      if (!response) throw new Error('Tempo de leitura dos pedidos excedido.');
      rawOrders = response.result.data || [];
    }

    let settingsData: any = null;
    try {
      settingsData = await getCachedSummaryHandlingSettings();
    } catch {
      console.warn('Configurações de IA não carregadas.');
    }

    const settings = settingsData?.data || settingsData || {};
    const handlingOptions: any[] = settings.handlingOptions || settings.orderTypes || [];

    // 1. Montar payload canônico e calcular a fingerprint determinística dos dados
    const canonicalPayload: CanonicalSummaryPayload = buildCanonicalSummaryPayload(
      rawOrders || [],
      mode,
      handlingOptions
    );
    const currentFingerprint = generateCanonicalFingerprint(canonicalPayload);
    const memoryCacheKey = `${mode}:${currentFingerprint}`;
    const memoryText = summaryTextMemoryCache.get(memoryCacheKey);

    if (!forceRefresh && memoryText) {
      if (mode === 'today' && setAiSummaryToday) setAiSummaryToday(memoryText);
      else if ((mode === 'tomorrow' || mode === 'next_days') && setAiSummaryTomorrow)
        setAiSummaryTomorrow(memoryText);
      return memoryText;
    }

    // Identidade exata local; refresh explícito não reutiliza uma geração comum.
    const requestKey = JSON.stringify([canonicalPayload, forceRefresh]);
    let pending = inFlightSummaries.get(requestKey);
    if (!pending) {
      pending = (async () => {
        // 2. Verificar se já existe um resumo persistido para a mesma fingerprint
        const savedResponse = await withTimeout(
          getSavedSummaryRecord(mode, currentFingerprint).then((record) => ({ record })),
          15_000,
          null,
          'resumo:registro'
        );
        // Timeout não comprova ausência de cache ou lease: não iniciar outra geração.
        if (!savedResponse) throw new Error('Tempo de leitura do resumo excedido.');
        const savedRecord = savedResponse.record;

        if (!forceRefresh && savedRecord) {
          if (savedRecord.text_status === 'READY' && savedRecord.text) {
            // Mesmo estado dos pedidos -> mesmo texto e nenhuma chamada adicional ao modelo.
            summaryTextMemoryCache.set(memoryCacheKey, savedRecord.text);
            return savedRecord.text;
          }

          if (
            savedRecord.text_status === 'GENERATING' &&
            !isLeaseExpired(savedRecord.generation_started_at)
          ) {
            // Lease observado em outro dispositivo; não comprova aquisição atômica.
            return savedRecord.text || '';
          }
        }

        // 3. Registrar GENERATING; a exclusão local pertence à promessa compartilhada
        await saveSummaryRecord({
          scope: mode,
          data_fingerprint: currentFingerprint,
          text: savedRecord?.text || null,
          text_status: 'GENERATING',
          generation_started_at: new Date().toISOString(),
        });

        // Se já existir um texto válido, reutiliza o texto.
        let smartText = '';
        const shouldReuseText =
          savedRecord?.text_status === 'READY' && Boolean(savedRecord.text) && !forceRefresh;

        if (shouldReuseText && savedRecord?.text) {
          smartText = savedRecord.text;
        } else {
          // 4. Gerar o texto com o modelo de logística
          smartText = generateLocalSmartText(canonicalPayload);

          if (canonicalPayload.orders.length > 0) {
            try {
              const prompt = buildDeliverySummaryPrompt(smartText);
              const resJson = await MobileAgentClient.generateContent({
                model: 'gpt-6-luna',
                contents: [{ role: 'user', parts: [{ text: prompt }] }],
              });
              const aiText = resJson?.candidates?.[0]?.content?.parts?.[0]?.text;
              if (aiText && aiText.trim()) {
                smartText = aiText
                  .trim()
                  .replace(/[*#]/g, '')
                  .replace(/:/g, ' ')
                  .replace(/[()]/g, '')
                  .replace(/\s+/g, ' ');
              }
              setSummaryQuotaExceeded(false);
            } catch (aiErr: any) {
              const errMsg = String(aiErr?.message || aiErr || '');
              if (/429|quota|resource_exhausted/i.test(errMsg)) {
                setSummaryQuotaExceeded(true);
              }
              console.warn(
                'Erro ao chamar GPT-6 Luna para resumo (usando texto estruturado local).'
              );
            }
          }
        }

        // 5. Salvar o resumo gerado com sucesso com estado READY
        await saveSummaryRecord({
          scope: mode,
          data_fingerprint: currentFingerprint,
          text: smartText,
          text_status: 'READY',
          generation_started_at: null,
          error_message: null,
        });

        summaryTextMemoryCache.set(memoryCacheKey, smartText);

        return smartText;
      })();
      inFlightSummaries.set(requestKey, pending);
      const request = pending;
      const clearRequest = () => {
        if (inFlightSummaries.get(requestKey) === request) inFlightSummaries.delete(requestKey);
      };
      void request.then(clearRequest, clearRequest);
    }

    if (setIsGeneratingAISummary) setIsGeneratingAISummary(true);
    const smartText = await pending;
    if (smartText && mode === 'today' && setAiSummaryToday) setAiSummaryToday(smartText);
    else if (smartText && (mode === 'tomorrow' || mode === 'next_days') && setAiSummaryTomorrow)
      setAiSummaryTomorrow(smartText);
    return smartText;
  } catch {
    console.warn('Erro durante geração de resumo.');
    const fallbackText = 'Não foi possível atualizar o resumo agora. Tente novamente.';

    if (mode === 'today' && setAiSummaryToday) setAiSummaryToday(fallbackText);
    else if ((mode === 'tomorrow' || mode === 'next_days') && setAiSummaryTomorrow)
      setAiSummaryTomorrow(fallbackText);

    return fallbackText;
  } finally {
    if (setIsGeneratingAISummary) setIsGeneratingAISummary(false);
  }
};

export function formatExtendDateLabel(
  dateStr: string,
  todayStr: string,
  tomorrowStr: string
): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return `Para a data ${dateStr}`;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  const d = new Date(year, month, day, 12, 0, 0);

  const weekDays = [
    'domingo',
    'segunda-feira',
    'terça-feira',
    'quarta-feira',
    'quinta-feira',
    'sexta-feira',
    'sábado',
  ];
  const months = [
    'janeiro',
    'fevereiro',
    'março',
    'abril',
    'maio',
    'junho',
    'julho',
    'agosto',
    'setembro',
    'outubro',
    'novembro',
    'dezembro',
  ];

  const weekDayName = weekDays[d.getDay()];
  const monthName = months[d.getMonth()];

  if (dateStr === tomorrowStr) {
    return `Para amanhã, ${weekDayName}, dia ${day} de ${monthName}`;
  }
  return `Para ${weekDayName}, dia ${day} de ${monthName}`;
}

function formatOrdersGroup(orders: CanonicalSummaryPayload['orders']): string {
  const morningOrders = orders.filter(
    (o) =>
      o.period.includes('manhã') ||
      o.period.includes('manha') ||
      /^(06|07|08|09|10|11):/.test(o.scheduledTime)
  );
  const afternoonOrders = orders.filter(
    (o) => o.period.includes('tarde') || /^(12|13|14|15|16|17|18):/.test(o.scheduledTime)
  );
  const unspecOrders = orders.filter(
    (o) => !morningOrders.includes(o) && !afternoonOrders.includes(o)
  );

  const formatList = (list: typeof orders) =>
    list.map((o) => {
      const cityPart = o.city && o.city !== 'colombo' ? ` em ${o.city}` : '';
      const custPart = o.customerName ? ` para ${o.customerName}` : '';
      const itemCount = o.items.reduce((acc, it) => acc + it.quantity, 0);
      const itemsText = itemCount === 1 ? 'um item' : `${itemCount} itens`;

      let distPart = '';
      if (typeof o.distanceKm === 'number' && !isNaN(o.distanceKm) && o.distanceKm > 0) {
        if (o.distanceKm <= 8) {
          distPart = ', pertinho';
        } else {
          distPart = `, ${formatDistanceNatural(o.distanceKm)}`;
        }
      }

      const assemblyItems = o.items
        .filter((it) => it.isAssemblyOutside)
        .map((it) => formatProductNameWithArticle(it.name, it.quantity));

      const activityName =
        o.activityType === 'assistance'
          ? 'assistência'
          : o.activityType === 'return'
            ? 'devolução'
            : 'entrega';
      let base = '';
      if (assemblyItems.length > 0) {
        base = `uma ${activityName}${custPart}${cityPart}${distPart}, de ${itemsText}, sendo ${assemblyItems.join(' e ')}, com montagem no endereço`;
      } else {
        base = `uma ${activityName}${custPart}${cityPart}${distPart}, de ${itemsText}`;
      }

      if (o.notices.length > 0) {
        base += `, com atenção para ${o.notices.join(' e ')}`;
      }

      return base;
    });

  const parts: string[] = [];

  if (morningOrders.length > 0) {
    parts.push(`Pela manhã, temos ${formatList(morningOrders).join(', ')}.`);
  }
  if (afternoonOrders.length > 0) {
    parts.push(`À tarde, temos ${formatList(afternoonOrders).join(', ')}.`);
  }
  if (unspecOrders.length > 0) {
    parts.push(`Também temos ${formatList(unspecOrders).join(', ')}.`);
  }

  return parts.join(' ');
}

export function generateLocalSmartText(payload: CanonicalSummaryPayload): string {
  const orders = payload.orders || [];

  if (orders.length === 0) {
    return payload.scope === 'next_days'
      ? 'Não há atividades operacionais agendadas para os próximos dias. Operação e frota disponíveis para novos lançamentos.'
      : 'Sem atividades operacionais para hoje.';
  }

  if (payload.scope === 'next_days') {
    const now = new Date();
    const todayStr = getLocalDateString(now);
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = getLocalDateString(tomorrow);

    // Agrupar todos os pedidos agendados para os dias seguintes cronologicamente por data
    const ordersByDate = new Map<string, typeof orders>();
    for (const order of orders) {
      const dateKey = order.scheduledDate || 'sem_data';
      if (!ordersByDate.has(dateKey)) {
        ordersByDate.set(dateKey, []);
      }
      ordersByDate.get(dateKey)!.push(order);
    }

    const sortedDates = Array.from(ordersByDate.keys()).sort();
    const firstScheduledDate = sortedDates[0];
    const dayBlocks: string[] = [];

    for (const dateKey of sortedDates) {
      const dayOrders = ordersByDate.get(dateKey) || [];
      if (dayOrders.length === 0) continue;

      const dateLabel = formatExtendDateLabel(dateKey, todayStr, firstScheduledDate || tomorrowStr);
      const countByType = (type: string) =>
        dayOrders.filter((order) => (order.activityType || 'delivery') === type).length;
      const describe = (count: number, singular: string, plural: string) =>
        count ? `${count} ${count === 1 ? singular : plural}` : '';
      const dayActivities = [
        describe(countByType('delivery'), 'entrega', 'entregas'),
        describe(countByType('assistance'), 'assistência', 'assistências'),
        describe(countByType('return'), 'devolução', 'devoluções'),
      ]
        .filter(Boolean)
        .join(', ');
      const dayOverview = `${dateLabel}, temos ${dayActivities}.`;
      const dayDetails = formatOrdersGroup(dayOrders);

      dayBlocks.push(`${dayOverview} ${dayDetails}`.trim());
    }

    return dayBlocks.join(' ').trim().replace(/\s+/g, ' ');
  }

  // Escopo de Hoje ou Amanhã individual
  const isToday = payload.scope === 'today';
  const countByType = (type: string) =>
    orders.filter((order) => (order.activityType || 'delivery') === type).length;
  const describe = (count: number, singular: string, plural: string) =>
    count ? `${count} ${count === 1 ? singular : plural}` : '';
  const activities = [
    describe(countByType('delivery'), 'entrega', 'entregas'),
    describe(countByType('assistance'), 'assistência', 'assistências'),
    describe(countByType('return'), 'devolução', 'devoluções'),
  ]
    .filter(Boolean)
    .join(', ');
  const overview = `Para ${isToday ? 'hoje' : 'amanhã'}, temos ${activities}.`;
  const details = formatOrdersGroup(orders);

  return `${overview} ${details}`.trim().replace(/\s+/g, ' ');
}
