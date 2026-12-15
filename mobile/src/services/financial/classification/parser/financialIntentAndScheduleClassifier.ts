import type { ParsedFinancialIntent } from '../../extraction/financialTypes';

export function isQueryOrUpdateText(text: string): boolean {
  const normText = text
    .replace(/[áàâã]/g, 'a')
    .replace(/[éèê]/g, 'e')
    .replace(/[íï]/g, 'i')
    .replace(/[óôõö]/g, 'o')
    .replace(/[úü]/g, 'u');
  const isQueryOrUpdate =
    text.includes('editar') ||
    text.includes('alterar') ||
    text.includes('mudar') ||
    text.includes('corrigir') ||
    text.includes('trocar') ||
    text.includes('cancelar') ||
    text.includes('consulta') ||
    text.includes('procura') ||
    text.includes('vê pra mim') ||
    text.includes('ve pra mim') ||
    /\bve\b/i.test(normText) ||
    text.includes('não lembro') ||
    text.includes('nao lembro') ||
    text.includes('não sei') ||
    text.includes('nao sei') ||
    text.includes('sabe') ||
    text.includes('qual foi') ||
    text.includes('quanto foi');

  const isPaymentExecution =
    (text.includes('paguei') || text.includes('quitei')) &&
    !text.includes('como paguei') &&
    !text.includes('quanto paguei') &&
    !text.includes('não lembro') &&
    !text.includes('nao lembro') &&
    !text.includes('editar') &&
    !text.includes('corrigir');

  return isQueryOrUpdate && !isPaymentExecution;
}

export function detectFutureCommitmentQuestion(text: string): string | null {
  const isRealizedEvent =
    text.includes('paguei') ||
    text.includes('recebi') ||
    text.includes('quitei') ||
    text.includes('transferi') ||
    text.includes('entrou') ||
    text.includes('saiu') ||
    text.includes('foi recebida') ||
    text.includes('foi pago') ||
    text.includes('acabei de pagar') ||
    text.includes('paguei este mês') ||
    text.includes('paguei este mes') ||
    text.includes('paguei hoje') ||
    text.includes('fiz um pagamento') ||
    text.includes('fiz um recebimento') ||
    text.includes('deu entrada') ||
    text.includes('baixei');

  const isFutureOrCommitment =
    text.includes('vou pagar') ||
    text.includes('tenho que pagar') ||
    text.includes('preciso pagar') ||
    text.includes('vence mês que vem') ||
    text.includes('vence mes que vem') ||
    text.includes('vence amanhã') ||
    text.includes('vence amanha') ||
    text.includes('vou receber') ||
    text.includes('vou transferir') ||
    text.includes('vou quitar') ||
    /\bpago\b.*?\btodo\s+(?:mês|mes)\b/i.test(text) ||
    /\btodo\s+(?:mês|mes)\b.*?\bpago\b/i.test(text) ||
    /\btenho\s+\d+\s+parcelas\b/i.test(text) ||
    /\b(?:comprei|fiz\s+uma\s+compra|compra)\b.*?\b(?:em|\d+)\s*(?:x|vezes|parcelas)\b/i.test(text);

  if (!isFutureOrCommitment || isRealizedEvent) return null;
  if (text.includes('vou pagar') || text.includes('vence')) {
    return 'Essa movimentação ainda não foi realizada. Quando efetuar o pagamento, informe algo como "Paguei R$ 1.000 hoje".';
  }
  if (text.includes('todo mês') || text.includes('todo mes')) {
    return 'Nenhuma movimentação realizada foi registrada. Quando efetuar o pagamento, informe algo como "Paguei R$ 2.000 hoje".';
  }
  return 'Você quer registrar alguma parcela que já foi paga?';
}

export function buildInstallmentDescription(
  text: string,
  isIncome: boolean,
  supplier: string | null,
  activeDraft?: ParsedFinancialIntent | null
): string | null {
  const ordMatch = text.match(
    /(terceira|3ª|3a|segunda|2ª|2a|primeira|1ª|1a|quarta|4ª|4a|quinta|5ª|5a)\s+parcela/i
  );
  if (!ordMatch && !text.includes('parcela')) return activeDraft?.description || null;

  let ordStr = 'parcela';
  if (ordMatch) {
    const rawOrd = ordMatch[1].toLowerCase();
    if (rawOrd.includes('terceira') || rawOrd.includes('3')) ordStr = '3ª parcela';
    else if (rawOrd.includes('segunda') || rawOrd.includes('2')) ordStr = '2ª parcela';
    else if (rawOrd.includes('primeira') || rawOrd.includes('1')) ordStr = '1ª parcela';
    else if (rawOrd.includes('quarta') || rawOrd.includes('4')) ordStr = '4ª parcela';
    else if (rawOrd.includes('quinta') || rawOrd.includes('5')) ordStr = '5ª parcela';
  }

  const partyName = supplier || (text.includes('joao') || text.includes('joão') ? 'João' : null);
  const verbLabel = isIncome ? 'Recebimento' : 'Pagamento';
  if (ordMatch) {
    return partyName ? `${verbLabel} da ${ordStr} — ${partyName}` : `${verbLabel} da ${ordStr}`;
  }
  return partyName ? `${verbLabel} de parcela — ${partyName}` : `${verbLabel} de parcela`;
}

export function resolveEventDateStr(text: string, todayStr: string): string {
  if (text.includes('ontem')) {
    return new Date(Date.now() - 86400000).toISOString().split('T')[0];
  }
  let eventDate = todayStr;
  const dayKeywordMatch = text.match(/\bdia\s*(\d{1,2})\b/i);
  if (dayKeywordMatch) {
    const dNum = parseInt(dayKeywordMatch[1], 10);
    if (dNum >= 1 && dNum <= 31) {
      const today = new Date(todayStr || Date.now());
      let y = today.getFullYear();
      let m = today.getMonth();
      if (dNum > today.getDate()) {
        m -= 1;
        if (m < 0) {
          m = 11;
          y -= 1;
        }
      }
      eventDate = `${y}-${String(m + 1).padStart(2, '0')}-${String(dNum).padStart(2, '0')}`;
    }
  }
  return eventDate;
}
