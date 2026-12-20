import type { AcademyModule } from '../types';
import { paymentMachines } from './sharedDiagrams';

export const integrationModule: AcademyModule = {
  id: 'integracao-cultura',
  title: 'Integração e cultura da empresa',
  subtitle: 'História, horários e primeiros passos no ERP',
  description: 'Conheça a Móveis Morante, o atendimento em Colombo e o caminho de uma venda no MoranteHub.',
  icon: 'bi-building',
  accentBgClass: 'bg-slate-100 dark:bg-slate-800',
  accentTextClass: 'text-slate-700 dark:text-slate-200',
  lessons: [
    {
      id: 'int-principios-loja',
      title: 'Conheça a Móveis Morante',
      summary: 'Conheça a origem da loja, saiba orientar quem quer nos visitar e veja como a equipe acompanha uma venda.',
      durationMinutes: 3,
      topic: 'A loja e a equipe',
      slides: [
        {
          id: 'int-pl-1',
          badge: 'Nossa história',
          title: 'Como a loja começou em Colombo?',
          subtitle: 'Rosilene Morante fundou a Móveis Morante em 2017, em Colombo, na região metropolitana de Curitiba. No início, trabalhava com móveis usados.',
          chart: {
            title: 'Espaço da loja',
            unit: 'area',
            values: [
              { label: 'Em 2017', value: 150 },
              { label: 'Loja atual', value: 570 },
            ],
            caption: 'A loja ganhou 420 m² e ampliou a oferta para móveis novos e salvados.',
          },
          paragraphs: ['A proposta da Morante é facilitar a compra de móveis. No atendimento, isso começa por ouvir o cliente e explicar as opções de pagamento, entrega e montagem antes de fechar o pedido.'],
        },
        {
          id: 'int-pl-visita',
          badge: 'Atendimento presencial',
          title: 'Onde fica a loja e que horas abre?',
          quickAnswer: 'Rua Cascavel, 306, Guaraituba, Colombo (PR). De segunda a sexta, das 9h às 18h. Aos sábados, das 9h às 17h.',
          relations: {
            root: 'Visita à loja',
            items: [
              { icon: 'bi-geo-alt', label: 'Endereço', detail: 'Rua Cascavel, 306, bairro Guaraituba, em Colombo (PR).' },
              { icon: 'bi-calendar-week', label: 'Segunda a sexta', detail: 'Atendimento ao público das 9h às 18h.' },
              { icon: 'bi-calendar-event', label: 'Sábado', detail: 'Atendimento ao público das 9h às 17h.' },
            ],
          },
          callouts: [
            { tone: 'script', title: 'Se o cliente quiser vir no sábado', text: '“No sábado, abrimos às 9h e fechamos às 17h. Ficamos na Rua Cascavel, número 306, em Guaraituba, Colombo.”' },
          ],
        },
        {
          id: 'int-pl-equipe',
          badge: 'Como a equipe trabalha',
          title: 'O que acompanha o móvel até a casa do cliente?',
          subtitle: 'Um cliente escolheu uma mesa com seis cadeiras e pediu que a equipe ligasse antes de sair. Cada área usa uma parte dessa informação.',
          flow: {
            title: 'Do atendimento à entrega',
            nodes: [
              { id: 'atender', icon: 'bi-chat-dots', label: 'Atendimento', detail: 'Confirma o modelo e os seis lugares.' },
              { id: 'vender', icon: 'bi-cart', label: 'Vendas', detail: 'Registra os itens, o telefone e o aviso de ligação.', tone: 'primary' },
              { id: 'separar', icon: 'bi-box-seam', label: 'Estoque', detail: 'Confere a variação e os volumes.' },
              { id: 'entregar', icon: 'bi-truck', label: 'Entrega', detail: 'Telefona antes de sair e confere o móvel com o cliente.', tone: 'success' },
            ],
          },
          callouts: [
            { tone: 'info', title: 'Por que registrar o combinado?', text: 'Quem vai entregar pode não ter participado da venda. O aviso no pedido evita que a equipe saia sem confirmar se haverá alguém para receber.' },
          ],
        },
      ],
    },
    {
      id: 'int-regras-sistema',
      title: 'Mapa do MoranteHub e histórico dos pedidos',
      summary: 'Veja o que fica registrado em cada operação e onde consultar essas informações.',
      durationMinutes: 3,
      topic: 'Primeiros passos no ERP',
      slides: [
        {
          id: 'int-rs-2',
          badge: 'Painel esquerdo',
          title: 'Onde encontro cada rotina?',
          relations: {
            root: 'Menu do ERP',
            items: [
              { icon: 'bi-box', label: 'Produtos', detail: 'Cadastros, campanhas, características, categorias e sincronização do catálogo.' },
              { icon: 'bi-boxes', label: 'Estoque', detail: 'Movimentações, inventário, recebimentos, notas de entrada, compras, fornecedores e etiquetas.' },
              { icon: 'bi-cart', label: 'Vendas', detail: 'Pedidos, crediário, orçamentos, assistências, devoluções e notas de saída.' },
              { icon: 'bi-truck', label: 'Logística', detail: 'Agenda e lista de montagem.' },
              { icon: 'bi-chat-dots', label: 'Central de Atendimento', detail: 'Conversas com clientes pelo WhatsApp.' },
              { icon: 'bi-wallet2', label: 'Financeiro', detail: 'Movimentações financeiras e contas a pagar e a receber.' },
            ],
          },
          link: { label: 'Abrir Documentação do Sistema', to: '/system-docs' },
        },
        {
          id: 'int-rs-1',
          badge: 'Histórico',
          title: 'O que acontece ao editar um cadastro?',
          flow: {
            title: 'Exemplo de uma venda já feita',
            nodes: [
              { id: 'pedido', label: 'Venda registrada', detail: 'O pedido guarda os dados daquele momento.', icon: 'bi-receipt', tone: 'primary' },
              { id: 'edicao', label: 'Cadastro editado', detail: 'O telefone do cliente muda.', icon: 'bi-pencil' },
              { id: 'historico', label: 'Histórico preservado', detail: 'O pedido antigo mantém o telefone original.', icon: 'bi-clock-history', tone: 'success' },
            ],
          },
          paragraphs: [
            'Devoluções, recebimentos e notas também preservam os dados da operação. Cancelamentos e estornos mantêm o registro e recompõem o saldo quando aplicável.',
            'Cada variação de produto tem identidade e saldo próprios. Antes de conferir o saldo, confira a cor e a medida.',
          ],
        },
      ],
    },
    {
      id: 'int-pagamentos-maquininhas',
      title: 'Formas de pagamento, maquininhas e Senff',
      summary: 'Aprenda a orientar o cliente e escolher a maquininha no caixa.',
      durationMinutes: 4,
      topic: 'Atendimento no caixa',
      slides: [
        {
          id: 'int-pm-1',
          badge: 'No caixa',
          title: 'Como o cliente vai pagar?',
          subtitle: 'A loja aceita dinheiro e débito. Para Pix e crédito, confira a opção abaixo antes de cobrar.',
          relations: paymentMachines,
          callouts: [
            { tone: 'script', title: 'Se perguntarem pelos juros', text: '“No Senff, a taxa da administradora é mais alta. Por isso, o pagamento nesse cartão tem juros.”' },
          ],
        },
      ],
    },
  ],
};
