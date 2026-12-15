export type EffectMatrixRow = {
  action: string;
  stockEffect: string;
  financialEffect: string;
  operationEffect: string;
  reversibility: 'Reversível' | 'Irreversível' | 'Condicional';
  badgeColor: string;
};

export const EFFECT_MATRIX: EffectMatrixRow[] = [
  {
    action: 'Venda: Rascunho → Agendado',
    stockEffect: 'Gera baixa de estoque para itens reais (se configurado)',
    financialEffect: 'Registra previsão de receita (Contas a Receber)',
    operationEffect: 'Entra na agenda de entregas/montagens',
    reversibility: 'Reversível',
    badgeColor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  {
    action: 'Venda: Agendado → Atendido',
    stockEffect: 'Confirma baixa de estoque pendente (sem duplicar)',
    financialEffect: 'Efetiva o recebimento dos pagamentos',
    operationEffect: 'Remove o pedido da agenda ativa de entregas',
    reversibility: 'Reversível',
    badgeColor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  {
    action: 'Venda: Cancelamento',
    stockEffect: 'Estorna todas as saídas e recompõe o saldo físico',
    financialEffect: 'Cancela contas a receber e lança estorno',
    operationEffect: 'Remove da agenda e notifica App Mobile',
    reversibility: 'Irreversível',
    badgeColor: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300',
  },
  {
    action: 'Devolução: Coleta agendada → Devolvido',
    stockEffect: 'Gera entrada no estoque usando CMV histórico da venda',
    financialEffect: 'Gera crédito ao cliente ou saldo a reembolsar',
    operationEffect: 'Remove da lista de devoluções pendentes',
    reversibility: 'Irreversível',
    badgeColor: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300',
  },
  {
    action: 'Recebimento de Mercadoria',
    stockEffect:
      'Gera entrada e recalcula CMPM: (saldo×custo_antigo + rec_qtd×rec_custo) ÷ novo_saldo',
    financialEffect: 'Lança Contas a Pagar ao fornecedor',
    operationEffect: 'Disponibiliza novo saldo imediato para vendas',
    reversibility: 'Condicional',
    badgeColor: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  },
  {
    action: 'Inventário: Finalizar Contagem',
    stockEffect: 'Lança ajuste de divergência (positivo/negativo) sobre o saldo',
    financialEffect: 'Ajusta valor patrimonial do estoque em balanço',
    operationEffect: 'Grava responsável, data e histórico imutável',
    reversibility: 'Irreversível',
    badgeColor: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300',
  },
];

export const DECISION_TABLE_DATA = [
  {
    status: 'Rascunho',
    edit: 'Sim',
    stock: 'Não',
    reverse: 'Não (Pode Excluir)',
    rule: 'Sem movimentação nem reserva',
  },
  {
    status: 'Orçamento cadastrado',
    edit: 'Sim',
    stock: 'Não',
    reverse: 'Não (Pode Excluir)',
    rule: 'Sem estoque, financeiro ou notificações de venda',
  },
  {
    status: 'Agendado',
    edit: 'Sim (com confirmação)',
    stock: 'Reserva / Baixa na data',
    reverse: 'Sim (Estorna saídas)',
    rule: 'Entra na agenda e gera saídas reais',
  },
  {
    status: 'Atendido',
    edit: 'Não',
    stock: 'Saída Definitiva',
    reverse: 'Condicional (via Devolução)',
    rule: 'Venda concluída; gera devolução se retornar',
  },
  {
    status: 'Cancelado',
    edit: 'Não',
    stock: 'Saídas Estornadas',
    reverse: 'Não (Definitivo)',
    rule: 'Status final imutável; para refazer, usa Duplicar',
  },
];

export const ARCHITECTURE_ADRS = [
  {
    code: 'ADR-001',
    title: 'Fatos Históricos e Snapshots Imutáveis',
    summary:
      'Transações concluídas (vendas atendidas, recebimentos e movimentos) não alteram registros passados. Correções são feitas via estornos e novos lançamentos.',
    impact:
      'Garante auditabilidade total, rastreabilidade fiscal e impede corrupção de relatórios passados.',
  },
  {
    code: 'ADR-002',
    title: 'CMPM e CMV Ponderado Materializado',
    summary:
      'O Custo Médio Ponderado Móvel (CMPM) é atualizado nas entradas e gravado no momento de cada saída para compor o CMV exato.',
    impact:
      'Permite consultas ultrarrápidas de margem e lucro sem necessidade de reprocessar o histórico inteiro.',
  },
  {
    code: 'ADR-003',
    title: 'Identidade Única (UUID) por Variação Física',
    summary:
      'O Produto Pai é conceitual. Variações físicas possuem UUID próprio e recebem o saldo e o estoque real.',
    impact: 'Evita ambiguidade de estoque entre variações de cor, tamanho ou acabamento.',
  },
  {
    code: 'ADR-004',
    title: 'Offline-First com Ciclo de 4 Estados no Mobile',
    summary:
      'Operações em campo iniciam como PENDING no SQLite local e migram por SYNCING → CONFIRMED / REJECTED.',
    impact: 'Garante operação sem sinal de internet em entregas, montagens e vistorias de estoque.',
  },
  {
    code: 'ADR-005',
    title: 'Emissão Direta SEFAZ-PR sem Intermediários',
    summary:
      'Comunicação direta SOAP com SEFAZ-PR usando certificado A1 em memória, sem apis pagas de terceiros.',
    impact: 'Custo zero de transmissão fiscal e velocidade máxima de emissão de NF-e/NFC-e.',
  },
];
