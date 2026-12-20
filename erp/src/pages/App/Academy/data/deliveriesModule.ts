import type { AcademyModule } from '../types';
import { deliveryTiming } from './sharedDiagrams';

export const deliveriesModule: AcademyModule = {
  id: 'entregas',
  title: 'Entregas',
  subtitle: 'Agenda, preparação da rota e visita ao cliente',
  description: 'Consulte os agendamentos, explique o prazo, confira os avisos de ligação e finalize a visita.',
  icon: 'bi-truck',
  accentBgClass: 'bg-cyan-50 dark:bg-cyan-900/30',
  accentTextClass: 'text-cyan-700 dark:text-cyan-400',
  lessons: [
    {
      id: 'ent-agenda-sistema',
      title: 'Agenda, prazo e conclusão da entrega',
      summary: 'Localize a visita, combine o dia com o cliente e confira os pagamentos antes de concluir.',
      durationMinutes: 3,
      topic: 'Planejamento e registro',
      slides: [
        {
          id: 'ent-as-1',
          badge: 'Agenda',
          title: 'O que está programado para hoje?',
          flow: {
            title: 'Consulta da Agenda',
            nodes: [
              { id: 'periodo', label: 'Escolha o período', icon: 'bi-calendar-week' },
              { id: 'tipo', label: 'Filtre a atividade', detail: 'Entrega, retirada ou assistência.', icon: 'bi-funnel' },
              { id: 'agenda', label: 'Confira a lista', detail: 'Todos os resultados aparecem na mesma página.', icon: 'bi-list-check', tone: 'success' },
            ],
          },
          paragraphs: ['A Agenda mostra os pedidos agendados. Os atendidos e cancelados saem da lista automaticamente.'],
          link: { label: 'Abrir Agenda', to: '/delivery-schedule' },
        },
        {
          id: 'ent-as-prazo',
          badge: 'Prazo e frete',
          title: 'Como combinar a entrega com o cliente?',
          flow: deliveryTiming,
          callouts: [
            { tone: 'info', title: 'Frete grátis', text: 'Em Curitiba e região metropolitana, o frete é R$ 0,00 quando a rota calculada pelo ERP tem menos de 5 km. Confira a distância antes de informar o valor.' },
          ],
        },
        {
          id: 'ent-as-local',
          badge: 'Na casa do cliente',
          title: 'Confira o móvel no local da entrega',
          steps: [
            { label: 'Regule as portas no lugar definitivo', detail: 'O piso pode mudar o alinhamento. Se o cliente ainda for mover o móvel, explique que pode ajustar depois com uma chave Phillips seguindo um vídeo no YouTube.' },
            { label: 'Registre a condição do móvel', detail: 'Fotografe na casa do cliente, especialmente os itens mais caros. A foto guarda o horário. Uma imagem feita antes do transporte não mostra como o móvel chegou. A foto é dispensada para peças de mostruário.' },
            { label: 'Chame o cliente', detail: 'Peça que confira o móvel e indique se faltou algum ajuste.' },
          ],
        },
        {
          id: 'ent-as-pagamento',
          badge: 'Em atendimento',
          title: 'Quando posso finalizar o atendimento?',
          flow: {
            title: 'Conferência do pagamento',
            nodes: [
              { id: 'pagamentos', label: 'Revise cada pagamento', detail: 'Confira a forma e o valor recebidos.', icon: 'bi-wallet2' },
            ],
            decision: {
              question: 'Todos os pagamentos estão como Pago?',
              branches: [
                { condition: 'Sim', target: 'Finalize o atendimento', detail: 'Confira a confirmação no sistema.', tone: 'success' },
                { condition: 'Não', target: 'Resolva a pendência', detail: 'Ajuste a forma e o valor quando necessário. Só confirme o que foi recebido.', tone: 'warning' },
              ],
            },
          },
          callouts: [
            { tone: 'danger', title: 'Atendimento já concluído', text: 'Para corrigir, comunique o responsável. Não cancele o pedido concluído.' },
          ],
        },
      ],
    },
    {
      id: 'ent-rotina-campo',
      title: 'Papel da entrega e avisos de ligação',
      summary: 'Confira o que levar e saiba quando telefonar para o cliente.',
      durationMinutes: 4,
      topic: 'Rotina de campo',
      slides: [
        {
          id: 'ent-rc-1',
          badge: 'Saída do depósito',
          title: 'Leia o papel da entrega antes de sair',
          checklist: [
            { id: 'ent-check-cor', label: 'Os itens e as cores correspondem ao pedido.' },
            { id: 'ent-check-ferramentas', label: 'As ferramentas necessárias estão separadas.' },
            { id: 'ent-check-avisos', label: 'Li os avisos e separei a maquininha se o pedido exigir.' },
          ],
          callouts: [
            { tone: 'warning', title: '“Ligar antes da entrega”', text: 'Ligue antes de sair para confirmar a presença do cliente. Uma viagem sem ninguém para receber pode atrasar o restante da rota.' },
          ],
        },
        {
          id: 'ent-rc-2',
          badge: 'Contato com o cliente',
          title: 'Quando ligar para o cliente?',
          quickAnswer: 'Siga os avisos do pedido. Se os dois estiverem marcados, ligue antes de sair e ao chegar. Em apartamento, casa nos fundos ou quitinete, fale com o cliente na chegada.',
          flow: {
            title: 'Dois momentos para conferir os avisos',
            nodes: [
              { id: 'd1', label: 'Antes de sair', detail: 'Se constar “Ligar antes da entrega”, telefone ainda no depósito.', icon: 'bi-telephone-outbound', tone: 'primary' },
              { id: 'd2', label: 'Ao chegar', detail: 'Ligue se houver o aviso “Ligar ao chegar” ou se for apartamento, casa nos fundos ou quitinete.', icon: 'bi-house-door', tone: 'success' },
            ],
            caption: 'Se os dois avisos estiverem marcados, faça as duas ligações. O aviso vale também para uma casa de família.',
          },
          paragraphs: ['Fale diretamente com o cliente. Um vizinho pode não conhecer o morador pelo nome e passar uma informação errada.'],
        },
        {
          id: 'ent-rc-apartamento',
          badge: 'Exemplo de entrega',
          title: 'Duas ligações para a mesma entrega',
          subtitle: 'No papel constam os dois avisos. O cliente mora em um apartamento e precisa descer para receber a equipe.',
          callouts: [
            { tone: 'script', title: 'Ainda no depósito', text: '“Bom dia, aqui é da Móveis Morante. Estamos preparando a saída para a sua entrega. Tem alguém no endereço para receber?”' },
            { tone: 'script', title: 'Na entrada do prédio', text: '“Olá, aqui é da Móveis Morante. Já chegamos à entrada do prédio. Pode nos encontrar aqui para receber o móvel?”' },
          ],
          paragraphs: ['A primeira ligação confirma a presença de alguém no endereço. A segunda permite que o cliente encontre a equipe na entrada.'],
        },
      ],
    },
  ],
};
