import type { AcademyWalkthrough } from '../types';
import saleStart from '../images/venda-abrir.png';
import saleBasics from '../images/venda-dados.png';
import saleItems from '../images/venda-itens.png';
import saleCustomer from '../images/venda-cliente.png';
import saleLogistics from '../images/venda-logistica.png';
import saleDeliveryMethod from '../images/venda-modalidade.png';
import salePayment from '../images/venda-pagamento.png';
import agendaOrder from '../images/agenda-pedido.png';
import assemblyList from '../images/montagens-lista.png';
import inventoryType from '../images/inventario-tipo.png';
import inventoryCount from '../images/inventario-contagem.png';

export const saleOrderWalkthrough: AcademyWalkthrough = {
  title: 'Como lançar a venda do balcão no ERP',
  steps: [
    {
      image: { src: saleStart, width: 320, height: 330, alt: 'Menu Novo Pedido aberto, com Pedido de Venda na primeira opção.' },
      highlight: { x: 41, y: 97, width: 270, height: 74 },
      label: 'Abra Novo Pedido e escolha Pedido de Venda',
      detail: 'Na lista de pedidos de venda, escolha a opção Pedido de Venda para registrar uma entrega ou retirada.',
    },
    {
      image: { src: saleBasics, width: 900, height: 511, alt: 'Primeira etapa com os campos Vendedor e Data do Pedido preenchidos com dados de exemplo.' },
      highlight: { x: 77, y: 233, width: 746, height: 75 },
      label: 'Confira vendedor e data',
      detail: 'Selecione o vendedor, revise a data do pedido e avance com Próxima etapa.',
    },
    {
      image: { src: saleItems, width: 900, height: 623, alt: 'Etapa Itens com o botão Adicionar item e um balcão branco cadastrado no pedido.' },
      highlight: { x: 679, y: 153, width: 152, height: 32 },
      label: 'Inclua o produto e a variação',
      detail: 'Clique em Adicionar item, busque o balcão cadastrado e escolha a variação branca. Confira a quantidade e o preço.',
    },
    {
      image: { src: saleCustomer, width: 900, height: 459, alt: 'Etapa Cliente com Ana selecionada no campo de busca.' },
      highlight: { x: 77, y: 209, width: 746, height: 46 },
      label: 'Selecione a cliente',
      detail: 'Busque pelo nome ou telefone e escolha o cadastro de Ana. Confira o telefone e o endereço combinados para a entrega.',
    },
    {
      image: { src: saleLogistics, width: 900, height: 514, alt: 'Etapa Logística com a primeira operação pendente e o botão de edição à direita.' },
      highlight: { x: 778, y: 269, width: 32, height: 32 },
      label: 'Abra a primeira operação em Logística',
      detail: 'Clique no lápis da operação para preencher como e quando o balcão será entregue ou retirado.',
    },
    {
      image: { src: saleDeliveryMethod, width: 896, height: 285, alt: 'Janela Editar operação com as opções Entrega e Retirada na etapa Modalidade.' },
      highlight: { x: 25, y: 203, width: 417, height: 64 },
      label: 'Escolha Entrega e complete o agendamento',
      detail: 'Selecione Entrega neste exemplo. Avance para conferir o item, o endereço, o frete, a data e os avisos antes de confirmar a operação.',
    },
    {
      image: { src: salePayment, width: 900, height: 758, alt: 'Pagamento por Pix marcado como Pago, com restante a informar zerado e o botão Finalizar Cadastro.' },
      highlight: { x: 623, y: 673, width: 237, height: 52 },
      label: 'Confira o pagamento e finalize',
      detail: 'Escolha Pix e marque Pago depois de confirmar o recebimento. Confira o total e clique em Finalizar Cadastro para incluir o pedido na Agenda.',
    },
  ],
};

const agendaImage = {
  src: agendaOrder, width: 900, height: 461,
  alt: 'Agenda com a seção de 24 de dezembro aberta e o cartão de entrega do pedido de exemplo 000123.',
};

export const agendaWalkthrough: AcademyWalkthrough = {
  title: 'Como abrir um pedido na Agenda',
  steps: [
    {
      image: agendaImage,
      highlight: { x: 16, y: 8, width: 868, height: 58 },
      label: 'Abra a data combinada',
      detail: 'Em Logística, abra a Agenda. Clique na faixa da data, como 24 de dezembro, para ver os pedidos agendados naquele dia.',
    },
    {
      image: agendaImage,
      highlight: { x: 16, y: 78, width: 427, height: 367 },
      label: 'Selecione o cartão do pedido',
      detail: 'Identifique a entrega pelo código do pedido, pelo cliente e pelo horário. Clique no cartão para abrir os detalhes e conferir o endereço e os itens.',
    },
  ],
};

const assemblyImage = {
  src: assemblyList, width: 900, height: 196,
  alt: 'Lista de Montagens com a busca no topo e uma montagem agendada em 24/12 para um cliente fictício.',
};

export const assemblyListWalkthrough: AcademyWalkthrough = {
  title: 'Como localizar e abrir uma montagem',
  steps: [
    {
      image: assemblyImage,
      highlight: { x: 364, y: 15, width: 240, height: 46 },
      label: 'Busque na Lista de montagem',
      detail: 'Em Logística, abra Lista de montagem. No campo Buscar, informe o nome do cliente ou a descrição do móvel.',
    },
    {
      image: assemblyImage,
      highlight: { x: 16, y: 84, width: 868, height: 46 },
      label: 'Abra o dia agendado',
      detail: 'Confira Para hoje ou expanda a data marcada, como 24/12 neste exemplo.',
    },
    {
      image: assemblyImage,
      highlight: { x: 16, y: 138, width: 868, height: 42 },
      label: 'Abra o pedido da montagem',
      detail: 'Clique na linha do móvel e do cliente para conferir os detalhes da montagem vinculada ao pedido.',
    },
  ],
};

const inventoryCountImage = {
  src: inventoryCount, width: 900, height: 134,
  alt: 'Contagem de uma cadeira com Sistema 5, Contado 4 e Ajuste de menos uma unidade.',
};

export const inventoryWalkthrough: AcademyWalkthrough = {
  title: 'Como contar e conferir uma variação no ERP',
  steps: [
    {
      image: { src: inventoryType, width: 900, height: 416, alt: 'Seletor com os quatro tipos de inventário e a opção Produto específico e suas variações.' },
      highlight: { x: 16, y: 212, width: 426, height: 188 },
      label: 'Escolha Produto específico e suas variações',
      detail: 'Em Estoque, abra Inventário e escolha Novo inventário no menu de três pontos. Use esse tipo para conferir só as variações da cadeira escolhida.',
    },
    {
      image: inventoryCountImage,
      highlight: { x: 491, y: 32, width: 375, height: 62 },
      label: 'Informe a quantidade física em Contado',
      detail: 'Depois de indicar o responsável e o produto pai ativo, conte a cadeira da variação correta. Use os botões de diminuir ou aumentar para registrar as quatro unidades encontradas.',
    },
    {
      image: inventoryCountImage,
      highlight: { x: 31, y: 59, width: 133, height: 41 },
      label: 'Compare Sistema, Contado e Ajuste',
      detail: 'O sistema tinha cinco unidades e a equipe contou quatro. Confira o ajuste de menos uma unidade e reconte se houver dúvida antes de concluir o inventário.',
    },
  ],
};
