import type { AcademyRuleUpdate } from '../types';

/**
 * Registre aqui SOMENTE mudanças reais de regra ou lógica de funcionamento da loja
 * (ex.: mudança de taxa do Senff, regra de maquininha, política de entrega, fiscal ou estoque).
 * Não registre melhorias apenas de texto ou formatação.
 * Mantenha a entrada mais recente no topo.
 */
export const ACADEMY_RULE_UPDATES: readonly AcademyRuleUpdate[] = [
  {
    id: '2026-12-22-etiqueta-venda-agendada',
    date: '2026-12-22',
    title: 'Identifique a peça vendida com nome e data',
    areaLabel: 'Vendas, Estoque e Entregas',
    moduleId: 'vendas',
    lessonId: 'ven-passo-a-passo',
    slideId: 'ven-pp-etiqueta-venda',
    summary: 'Ao agendar entrega ou retirada, coloque uma etiqueta com o nome do cliente e o dia/mês na caixa conferida no estoque ou na própria peça do mostruário que foi vendida.',
  },
  {
    id: '2026-12-20-entregas-papel-avisos-ligacao',
    date: '2026-12-20',
    title: 'Confira os avisos de ligação antes de sair',
    areaLabel: 'Entregas',
    moduleId: 'entregas',
    lessonId: 'ent-rotina-campo',
    summary: 'Antes de sair, confira itens, cores, ferramentas e avisos no papel. Se os dois avisos estiverem marcados, ligue antes de sair e ao chegar. Em apartamento, casa nos fundos ou quitinete, fale diretamente com o cliente na chegada.',
  },
  {
    id: '2026-12-20-regulagem-portas-local',
    date: '2026-12-20',
    title: 'Regulagem de portas sempre no local final',
    areaLabel: 'Montagens e Entregas',
    moduleId: 'montagens',
    lessonId: 'mnt-regulagem-portas',
    summary: 'Regule as portas onde o móvel vai ficar, na casa do cliente ou no mostruário. Se o cliente quiser movê-lo, explique que o piso pode alterar o alinhamento e indique como encontrar no YouTube a regulagem com chave Phillips.',
  },
  {
    id: '2026-12-20-avaria-montagem-deposito',
    date: '2026-12-20',
    title: 'Avaria no depósito antes da entrega',
    areaLabel: 'Montagens, Estoque e Atendimento',
    moduleId: 'montagens',
    lessonId: 'mnt-avaria-deposito',
    details: [
      'Com reposição, solicite a troca da peça à fábrica ou siga a orientação de venda como avariado.',
      'Sem reposição, a gerência pode negociar devolução, troca, desconto ou outra cor.',
    ],
    summary: 'Avise a gerência do estoque ou da loja. Se houver reposição, substitua o móvel para a entrega. Sem reposição, o gerente negocia com o cliente.',
  },
  {
    id: '2026-12-20-registro-foto-casa-cliente',
    date: '2026-12-20',
    title: 'Onde fotografar o móvel entregue',
    areaLabel: 'Entregas e Montagens',
    moduleId: 'montagens',
    lessonId: 'mnt-registro-fotografico',
    summary: 'Tire a foto na casa do cliente, principalmente nos móveis mais caros. A foto feita no depósito não mostra a condição após o transporte. Para peças de mostruário, a foto é dispensada. Em ambos os casos, confira o móvel com o cliente.',
  },
  {
    id: '2026-12-20-prazo-entrega-1-4-dias',
    date: '2026-12-20',
    title: 'Como comunicar o prazo de entrega e montagem',
    areaLabel: 'Atendimento, Entregas e Montagens',
    moduleId: 'entregas',
    lessonId: 'ent-agenda-sistema',
    slideId: 'ent-as-prazo',
    summary: 'Informe a estimativa de um a quatro dias e combine a data. Em 99% dos casos, a montagem ocorre no mesmo dia, durante a entrega ou um pouco depois. Avise o cliente se houver uma exceção.',
  },
  {
    id: '2026-12-20-maquininhas-senff-pix-hiper',
    date: '2026-12-20',
    title: 'Regras de maquininha (Stone vs Rede), Pix e juros do Senff',
    areaLabel: 'Vendas, Atendimento e Geral',
    moduleId: 'vendas',
    lessonId: 'ven-pagamentos',
    summary: 'Confira a forma de pagamento e a bandeira antes de escolher a maquininha.',
    details: [
      'Visa, Mastercard e Elo passam na Stone ou na Rede em até 10 vezes sem juros.',
      'Hiper e Hipercard passam somente na Stone, em até 10 vezes sem juros.',
      'Senff passa nas duas maquininhas, com juros devido à taxa da administradora.',
      'Para Pix, prefira a Rede (laranja). A Stone (verde) cobra taxa e só deve ser usada se for a única disponível.',
    ],
  },
  {
    id: '2026-12-20-frete-gratis-5km',
    date: '2026-12-20',
    title: 'Frete grátis abaixo de 5 km e cálculo de distância na venda',
    areaLabel: 'Vendas e Entregas',
    moduleId: 'vendas',
    lessonId: 'ven-passo-a-passo',
    slideId: 'ven-pp-3',
    summary: 'Em Curitiba e região metropolitana, a gratuidade vale para rotas menores que 5 km. Confira a distância em Logística ou pelo botão Calcular Valor.',
  },
  {
    id: '2026-12-20-crediario-ficha',
    date: '2026-12-20',
    title: 'Como compartilhar a ficha de crediário',
    areaLabel: 'Vendas',
    moduleId: 'vendas',
    lessonId: 'ven-crediario',
    summary: 'Em Vendas, abra Fichas de crediário. No menu de três pontos, escolha Copiar link do formulário para enviar a ficha ao cliente.',
  },
  {
    id: '2026-12-20-politica-sem-cce',
    date: '2026-12-20',
    title: 'Correção de nota sem CC-e',
    areaLabel: 'Financeiro e fiscal',
    moduleId: 'financeiro-fiscal',
    lessonId: 'fin-limites-transporte',
    slideId: 'fin-lt-2',
    summary: 'Para corrigir uma nota, confira se a operação permite cancelamento fiscal ou estorno fiscal direto da NF. A loja não utiliza Carta de Correção Eletrônica.',
  },
];
