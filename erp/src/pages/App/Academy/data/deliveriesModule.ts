import type { AcademyModule } from '../types';
import { deliveryPhoto, deliveryTiming } from './sharedLessonContent';
import { agendaWalkthrough } from './systemWalkthroughs';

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
      durationMinutes: 4,
      topic: 'Planejamento e registro',
      slides: [
        {
          id: 'ent-as-1',
          badge: 'Agenda',
          title: 'O que está programado para hoje?',
          walkthrough: agendaWalkthrough,
          paragraphs: [
            'A Agenda mostra os pedidos agendados e também vendas em Rascunho que já têm data programada. Os atendidos e cancelados saem da lista automaticamente.',
          ],
          callouts: [
            {
              tone: 'warning',
              title: 'Viu o selo Rascunho na Agenda?',
              text: 'Esse agendamento ainda não foi finalizado nem deu baixa no estoque. Confirme com Vendas antes de separar a saída.',
            },
          ],
          link: { label: 'Abrir Agenda', to: '/delivery-schedule' },
        },
        {
          id: 'ent-as-prazo',
          badge: 'Prazo e frete',
          title: 'Como combinar a entrega com o cliente?',
          ...deliveryTiming,
          callouts: [
            { tone: 'info', title: 'Frete grátis', text: 'Em Curitiba e região metropolitana, o frete é R$ 0,00 quando a rota calculada pelo ERP tem menos de 5 km. Confira a distância antes de informar o valor.' },
          ],
        },
        {
          id: 'ent-as-local',
          badge: 'Na casa do cliente',
          title: 'Confira o móvel no local da entrega',
          subtitle: 'Confirme a posição definitiva antes de regular as portas. Convide o cliente a conferir o móvel e veja se falta algum ajuste.',
          table: deliveryPhoto,
          link: { label: 'Ver como regular as portas no local definitivo', to: '/academia?tema=montagens&topico=mnt-regulagem-portas&slide=mnt-rp-1' },
        },
        {
          id: 'ent-as-pagamento',
          badge: 'Em atendimento',
          title: 'Quando posso finalizar o atendimento?',
          quickAnswer: 'Confira cada recebimento. Só conclua quando todos os pagamentos estiverem como Pago. Se faltar a confirmação de um Pix, mantenha o atendimento em aberto.',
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
        {
          id: 'ent-as-pagamento-parcial',
          badge: 'Exemplo de cobrança',
          title: 'Parte da compra já foi paga na loja. Quanto receber na entrega?',
          subtitle: 'O pedido soma R$ 800,00. O cliente pagou R$ 300,00 na loja e combinou pagar o restante por Pix na entrega.',
          example: {
            fields: [
              { label: 'Na loja', detail: 'Os R$ 300,00 já constam como Pago. O saldo é R$ 800,00 − R$ 300,00 = R$ 500,00.' },
              { label: 'Na entrega', detail: 'A equipe confere o Pix de R$ 500,00. Enquanto o recebimento estiver sem confirmação, essa parte continua pendente.' },
              { label: 'Após a confirmação', detail: 'A equipe marca o segundo pagamento como Pago, revisa os dois valores e finaliza o atendimento.' },
            ],
            result: 'O cliente paga apenas o saldo de R$ 500,00 na entrega. Os dois pagamentos juntos cobrem os R$ 800,00 do pedido.',
          },
        },
        {
          id: 'ent-as-cronologia',
          title: 'Quando cada etapa da entrega acontece?',
          subtitle: 'Neste exemplo, o cliente compra em 22/12 e combina a entrega para 24/12 às 14h. Ele pediu uma ligação antes de a equipe sair.',
          timeline: {
            title: 'Da venda ao fim da visita',
            steps: [
              { label: '22/12 · Venda', detail: 'Vendas combina a data com o cliente, registra o aviso e finaliza o pedido agendado.' },
              { label: '24/12 · Antes da saída', detail: 'A equipe confere o pedido na Agenda e liga para confirmar que haverá alguém no endereço.' },
              { label: '24/12 · Às 14h', detail: 'No horário combinado, a equipe entrega o móvel e convida o cliente a conferi-lo no local.' },
              { label: '24/12 · Fim da visita', detail: 'A equipe confere os valores recebidos e finaliza o atendimento quando todos constam como Pago.' },
            ],
          },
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
            { id: 'ent-check-etiqueta-venda', label: 'O nome do cliente e o dia/mês da entrega na etiqueta conferem com o pedido.' },
            { id: 'ent-check-contatos', label: 'O endereço e os contatos foram conferidos. Os números próprios aparecem em Cliente e os de terceiros vêm com o nome de quem atende.' },
            { id: 'ent-check-ferramentas', label: 'As ferramentas necessárias estão separadas.' },
            { id: 'ent-check-avisos', label: 'Os avisos de ligação foram lidos e a maquininha está separada se houver cobrança no cartão.' },
          ],
          link: {
            label: 'Ver exemplo do papel da operação e diferença para o recibo',
            to: '/academia?tema=vendas&topico=ven-documentos-venda&slide=ven-doc-exemplo-operacao',
          },
        },
        {
          id: 'ent-rc-2',
          badge: 'Contato com o cliente',
          title: 'Quando ligar para o cliente?',
          quickAnswer: 'Siga os avisos do pedido. Se os dois estiverem marcados, ligue antes de sair e ao chegar. Em apartamento, casa nos fundos ou quitinete, fale com o cliente na chegada.',
          table: {
            columns: ['Momento', 'Quando telefonar'],
            rows: [
              ['Antes de sair', 'Se constar “Ligar antes da entrega”, confirme ainda no depósito que haverá alguém para receber.'],
              ['Ao chegar', 'Ligue se houver o aviso “Ligar ao chegar” ou se for apartamento, casa nos fundos ou quitinete.'],
            ],
          },
          subtitle: 'Com os dois avisos marcados, faça as duas ligações, inclusive para uma casa de família. Fale diretamente com o cliente para evitar enganos de identificação com vizinhos.',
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
        },
      ],
    },
  ],
};
