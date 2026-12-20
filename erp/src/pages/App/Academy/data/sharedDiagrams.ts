import type { AcademyFlowDiagram, AcademyRelationMap } from '../types';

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

export const paymentMachines: AcademyRelationMap = {
  root: 'Forma de pagamento',
  items: [
    { icon: 'bi-qr-code', label: 'Pix', detail: 'Prefira a Rede (laranja). A Stone cobra taxa no Pix. Use a verde só se for a única disponível.' },
    { icon: 'bi-credit-card', label: 'Hiper ou Hipercard', detail: 'Somente na Stone (verde), em até 10x sem juros. A Rede não aceita essa bandeira.' },
    { icon: 'bi-credit-card-2-front', label: 'Visa, Mastercard e Elo', detail: 'Na Stone ou na Rede, em até 10x sem juros.' },
    { icon: 'bi-percent', label: 'Senff', detail: 'Na Stone ou na Rede, com juros devido à taxa da administradora.' },
  ],
};

export const deliveryTiming: AcademyFlowDiagram = {
  title: 'Do prazo estimado à montagem',
  nodes: [
    { id: 'prazo', label: 'Informe a estimativa', detail: 'Geralmente de 1 a 4 dias.', icon: 'bi-calendar-range', tone: 'primary' },
    { id: 'data', label: 'Combine a data', detail: 'Agende o dia certo com o cliente.', icon: 'bi-calendar-check' },
  ],
  decision: {
    question: 'Quando será a montagem, se estiver incluída?',
    branches: [
      { condition: 'No mesmo dia', target: 'Explique como será a visita', detail: 'Em 99% dos casos, a montagem ocorre na entrega ou, com o terceirizado, minutos ou horas depois.', tone: 'success' },
      { condition: 'Em outro dia', target: 'Avise o cliente', detail: 'Se houver uma exceção, explique por que a montagem não poderá ocorrer junto com a entrega.', tone: 'warning' },
    ],
  },
};
