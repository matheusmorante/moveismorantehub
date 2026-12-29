import type { AcademyModule } from '../types';
import { paymentMachines } from './sharedLessonContent';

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
          paragraphs: [
            'A loja cresceu de 150 m² para 570 m² e passou a vender também móveis novos e salvados.',
            'A proposta da Morante é facilitar a compra de móveis. No atendimento, isso começa por ouvir o cliente e explicar as opções de pagamento, entrega e montagem antes de fechar o pedido.',
          ],
        },
        {
          id: 'int-pl-visita',
          badge: 'Atendimento presencial',
          title: 'Onde fica a loja e que horas abre?',
          quickAnswer: 'Rua Cascavel, 306, Guaraituba, Colombo (PR). De segunda a sexta, das 9h às 18h. Aos sábados, das 9h às 17h.',
          paragraphs: ['Rua Cascavel, 306, bairro Guaraituba, em Colombo (PR).'],
          table: {
            compact: true,
            columns: ['Dia', 'Horário de atendimento'],
            rows: [
              ['Segunda a sexta', 'Das 9h às 18h'],
              ['Sábado', 'Das 9h às 17h'],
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
          swimlane: {
            title: 'Responsabilidades do atendimento à entrega',
            lanes: [
              { label: 'Atendimento', detail: 'Confirma o modelo e os seis lugares.', handoff: 'Vendas recebe a escolha e o pedido de ligar antes da saída.' },
              { label: 'Vendas', detail: 'Registra os itens, o telefone e o aviso de ligação.', handoff: 'Estoque usa a variação e a quantidade registradas no pedido.' },
              { label: 'Estoque', detail: 'Confere a variação e os volumes da unidade separada.', handoff: 'Entrega recebe os volumes conferidos e consulta os avisos do pedido.' },
              { label: 'Entrega', detail: 'Telefona antes de sair e confere o móvel com o cliente.' },
            ],
          },
          callouts: [
            { tone: 'info', title: 'Por que registrar o combinado?', text: 'Quem vai entregar pode não ter participado da venda. O aviso no pedido evita que a equipe saia sem confirmar se haverá alguém para receber.' },
          ],
        },
      ],
    },
    {
      id: 'int-turnos-vestuario',
      title: 'Turnos, escalas e vestuário da equipe',
      summary: 'Orientações internas sobre jornada, intervalos e uniforme — aguardando confirmação da gerência.',
      durationMinutes: 2,
      topic: 'A loja e a equipe',
      inPreparation: true,
      slides: [
        {
          id: 'int-tv-1',
          badge: 'Em preparação',
          title: 'Orientações de turnos e vestuário aguardam definição interna',
          paragraphs: [
            'Os horários exibidos em “Conheça a Móveis Morante” referem-se ao atendimento ao público.',
            'As regras internas de escalas, intervalos e vestuário da equipe serão incluídas aqui assim que forem confirmadas pela gerência.',
          ],
          callouts: [
            { tone: 'info', title: 'Em caso de dúvida hoje', text: 'Confirme sua escala, horário de intervalo e orientação de uniforme diretamente com a gerência da loja.' },
          ],
        },
      ],
    },
    {
      id: 'int-regras-sistema',
      title: 'Mapa do MoranteHub e histórico dos pedidos',
      summary: 'Veja onde consultar as rotinas e como o pedido liga cadastro, estoque e entrega.',
      durationMinutes: 4,
      topic: 'Primeiros passos no ERP',
      slides: [
        {
          id: 'int-rs-2',
          badge: 'Menus do ERP',
          title: 'Onde encontro cada rotina?',
          subtitle: 'As opções disponíveis dependem das permissões do seu perfil.',
          table: {
            columns: ['Menu do ERP', 'O que encontrar'],
            rows: [
              ['Pessoas', 'Clientes, Colaboradores e Necessidades de clientes. Para conferir um telefone, abra Clientes.'],
              ['Produtos', 'Cadastros, Campanhas, Características, Ambientes e categorias, Conciliação de fornecedores e Sincronizar Catálogo.'],
              ['Vendas', 'Pedidos de venda, Fichas de crediário, Orçamentos, Assistências, Devoluções e NF de saída.'],
              ['Estoque', 'Movimentações, Inventário, Recebimentos, NF de entrada, Pedidos de compra, Fornecedores, Etiquetas (Identificação e Preços) e Guia Prático do Estoque.'],
              ['Logística', 'Agenda para consultar entregas e Lista de montagem para localizar os serviços agendados.'],
              ['Marketing', 'Elementos do site, Modelos de imagem e Impressão de logotipos.'],
              ['Central de Atendimento', 'Conversas com clientes pelo WhatsApp.'],
              ['Financeiro', 'Movimentações, Contas a pagar e Contas a receber. Acesso de administrador durante o Beta.'],
            ],
          },
          link: { label: 'Abrir Documentação do Sistema', to: '/system-docs' },
        },
        {
          id: 'int-rs-venda',
          title: 'Onde a venda produz efeitos no ERP?',
          subtitle: 'Acompanhe um balcão branco com entrega agendada e veja onde conferir o saldo, a visita e os dados do cliente.',
          graph: {
            title: 'Ligações entre o pedido, o estoque e a logística',
            levels: [
              [{ id: 'cliente', label: 'Cadastro do cliente' }],
              [{ id: 'venda', label: 'Venda agendada' }],
              [{ id: 'estoque', label: 'Estoque' }, { id: 'agenda', label: 'Agenda' }],
              [{ id: 'entrega', label: 'Entrega' }],
            ],
            connections: [
              { from: 'cliente', to: 'venda', detail: 'O pedido registra os contatos e o endereço usados na operação.' },
              { from: 'venda', to: 'estoque', detail: 'A finalização do pedido dá baixa no balcão branco cadastrado. A saída pode ser conferida em Movimentações.' },
              { from: 'venda', to: 'agenda', detail: 'A entrega aparece na data programada. É possível localizar o compromisso pelo código do pedido.' },
              { from: 'estoque', to: 'entrega', detail: 'A equipe de entrega recebe a unidade e os volumes já conferidos no depósito.' },
              { from: 'agenda', to: 'entrega', detail: 'A equipe abre o compromisso para consultar o horário, o endereço e os avisos da visita.' },
            ],
          },
          link: {
            label: 'Ver o exemplo completo da venda do balcão',
            to: '/academia?tema=vendas&topico=ven-passo-a-passo&slide=tour-nova-venda',
          },
        },
        {
          id: 'int-rs-1',
          badge: 'Histórico',
          title: 'Como conferir diferenças entre o pedido e os dados atuais?',
          subtitle: 'O pedido guarda os dados do momento da venda. Devoluções, recebimentos e notas também preservam os dados de cada operação.',
          table: {
            columns: ['O que mudou', 'Onde conferir'],
            rows: [
              ['O cliente trocou de telefone', 'Consulte o número atualizado em Pessoas, na opção Clientes. O pedido antigo conserva o contato original.'],
              ['O saldo do balcão parece diferente', 'Compare a cor e a medida do pedido com a variação em Movimentações. Cada variação tem saldo próprio.'],
              ['Houve cancelamento ou estorno', 'Consulte a operação original e a reversão em Movimentações. O histórico fica registrado e o saldo é recomposto quando aplicável.'],
            ],
          },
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
          table: paymentMachines,
          callouts: [
            { tone: 'script', title: 'Se perguntarem pelos juros', text: '“No Senff, a taxa da administradora é mais alta. Por isso, o pagamento nesse cartão tem juros.”' },
          ],
        },
      ],
    },
  ],
};
