import type { AcademyFlowDiagram, AcademyReferenceTable, AcademySlide } from '../types';

// A mesma orientação é consultada no atendimento, no depósito e na montagem.
export const damageAtWarehouse: AcademyFlowDiagram = {
  title: 'Avaria na montagem antes da entrega',
  nodes: [
    { id: 'a1', label: 'Identifique a avaria', detail: 'Confira o móvel ainda no depósito.', icon: 'bi-search', tone: 'danger' },
    { id: 'a2', label: 'Avise a gerência', detail: 'Fale com o gerente do estoque ou da loja, como Lucas ou Rosilene.', icon: 'bi-person-lines-fill', tone: 'warning' },
  ],
  decision: {
    question: 'Há outra unidade em estoque?',
    branches: [
      { condition: 'Sim', target: 'Substitua o móvel para a entrega', detail: 'Para a unidade danificada, peça a troca da peça à fábrica ou siga a orientação de venda como avariado.', tone: 'success' },
      { condition: 'Não', target: 'O gerente negocia com o cliente', detail: 'As opções incluem devolução, troca, desconto ou um item de outra cor.', tone: 'warning' },
    ],
  },
};

export const paymentMachines: AcademyReferenceTable = {
  columns: ['Forma de pagamento', 'Onde cobrar'],
  rows: [
    ['Pix', 'Prefira a Rede (laranja). A Stone cobra taxa no Pix. Use a verde só se for a única disponível.'],
    ['Hiper ou Hipercard', 'Somente na Stone (verde), em até 10x sem juros. A Rede não aceita essa bandeira.'],
    ['Visa, Mastercard e Elo', 'Na Stone ou na Rede, em até 10x sem juros.'],
    ['Senff', 'Na Stone ou na Rede, com juros devido à taxa da administradora.'],
  ],
};

export const deliveryPhoto: AcademyReferenceTable = {
  columns: ['Origem do móvel', 'Registro na casa do cliente'],
  rows: [
    ['Montado no depósito ou na casa', 'Fotografe após a entrega ou a montagem. Dê atenção especial aos móveis de maior valor.'],
    ['Peça de mostruário', 'A foto é dispensada. Confira o estado do móvel com o cliente mesmo assim.'],
  ],
};

export const deliveryTiming = {
  paragraphs: ['Informe a estimativa de entrega, geralmente de 1 a 4 dias, e combine a data certa com o cliente.'],
  table: {
    columns: ['Montagem, se incluída', 'O que explicar ao cliente'],
    rows: [
      ['No mesmo dia', 'Em 99% dos casos, a montagem ocorre na entrega ou, com o terceirizado, minutos ou horas depois.'],
      ['Em outro dia', 'Avise o cliente e explique por que a montagem não poderá ocorrer junto com a entrega.'],
    ],
  },
} satisfies Pick<AcademySlide, 'paragraphs' | 'table'>;
