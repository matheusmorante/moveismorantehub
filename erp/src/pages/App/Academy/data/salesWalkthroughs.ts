import type { AcademyWalkthrough } from '../types';
import customerSelection from '../images/venda-cliente.png';
import customerName from '../images/cliente-identificacao.png';
import customerPhone from '../images/cliente-telefone.png';
import customerAddress from '../images/cliente-endereco.png';
import customerSave from '../images/cliente-criar.png';
import saleLogistics from '../images/venda-logistica.png';
import appointmentSchedule from '../images/operacao-agendamento.png';
import appointmentNotices from '../images/operacao-avisos.png';
import appointmentFinish from '../images/operacao-concluir.png';
import saleSenff from '../images/venda-senff.png';

const customerSelectionImage = {
  src: customerSelection, width: 900, height: 459,
  alt: 'Etapa Cliente com o campo de busca e o botão Novo cliente acima dele.',
};

export const customerRegistrationWalkthrough: AcademyWalkthrough = {
  title: 'Como selecionar ou cadastrar o cliente na venda',
  steps: [
    {
      image: customerSelectionImage,
      highlight: { x: 77, y: 209, width: 746, height: 46 },
      label: 'Pesquise antes de criar o cadastro',
      detail: 'Na etapa Cliente, busque pelo nome ou telefone. Se houver nomes iguais, compare o telefone e o endereço antes de selecionar o cadastro.',
    },
    {
      image: customerSelectionImage,
      highlight: { x: 726, y: 178, width: 100, height: 24 },
      label: 'Clique em Novo cliente quando o cadastro não existir',
      detail: 'O formulário abre dentro da venda. Confira o nome com o cliente antes de preencher os dados.',
    },
    {
      image: { src: customerName, width: 640, height: 305, alt: 'Cadastro com Pessoa Física selecionada e o nome completo fictício Ana de Exemplo.' },
      highlight: { x: 17, y: 204, width: 606, height: 63 },
      label: 'Informe a identificação do cliente',
      detail: 'Escolha Pessoa Física ou Pessoa Jurídica, informe o nome completo ou a razão social e preencha o documento conforme a operação da venda.',
    },
    {
      image: { src: customerPhone, width: 640, height: 227, alt: 'Lista Contatos com um número próprio conferido e um número de terceiro com nome preenchido.' },
      highlight: { x: 16, y: 50, width: 608, height: 161 },
      label: 'Preencha e confira os contatos',
      detail: 'Confira o telefone principal e marque a caixa ao lado dele. Clique em Novo para acrescentar outro telefone. Em De terceiro, preencha também o nome de quem atende.',
    },
    {
      image: { src: customerAddress, width: 640, height: 330, alt: 'Seção Endereço com CEP, Logradouro, Número, Bairro, Complemento, Cidade e UF.' },
      highlight: { x: 15, y: 56, width: 611, height: 257 },
      label: 'Preencha o endereço para entrega',
      detail: 'Confira logradouro, número, bairro, cidade e UF. Informe o complemento quando houver e confirme se a entrega será feita nesse endereço.',
    },
    {
      image: { src: customerSave, width: 670, height: 105, alt: 'Rodapé do formulário Novo Cliente com os botões Cancelar e Criar Cliente.' },
      highlight: { x: 469, y: 33, width: 169, height: 40 },
      label: 'Crie o cliente e confira a seleção',
      detail: 'Clique em Criar Cliente. Após a confirmação, o novo cadastro fica selecionado na etapa Cliente da venda.',
    },
  ],
};

export const appointmentWalkthrough: AcademyWalkthrough = {
  title: 'Como marcar a data e registrar os avisos da entrega',
  steps: [
    {
      image: { src: saleLogistics, width: 900, height: 514, alt: 'Etapa Logística com o lápis de edição da Operação 1.' },
      highlight: { x: 778, y: 269, width: 32, height: 32 },
      label: 'Abra a operação pelo lápis em Logística',
      detail: 'Confira a modalidade, os itens e, se for entrega, o endereço e o frete antes de avançar até Agendamento.',
    },
    {
      image: { src: appointmentSchedule, width: 896, height: 580, alt: 'Agendamento da operação com a entrega marcada para 24 de dezembro às 14 horas.' },
      highlight: { x: 25, y: 208, width: 846, height: 178 },
      label: 'Informe a data e o horário combinados',
      detail: 'Na etapa Agendamento, escolha Agendar e confira Data programada e Horário programado. Neste exemplo, a entrega ficou para 24/12 às 14h.',
    },
    {
      image: { src: appointmentNotices, width: 896, height: 506, alt: 'Etapa Avisos com as três perguntas da entrega e as opções Sim e Não.' },
      highlight: { x: 49, y: 270, width: 641, height: 63 },
      label: 'Confira os três avisos da entrega',
      detail: 'Marque se a equipe deve ligar antes de sair, levar maquininha e ligar ao chegar. As respostas seguem com essa operação.',
    },
    {
      image: { src: appointmentFinish, width: 894, height: 77, alt: 'Rodapé da etapa Avisos com Anterior e Concluir.' },
      highlight: { x: 784, y: 17, width: 86, height: 44 },
      label: 'Clique em Concluir para voltar à venda',
      detail: 'Confira a operação na etapa Logística e avance para Pagamento quando os itens estiverem vinculados à operação correta.',
    },
  ],
};

const senffImage = {
  src: saleSenff, width: 858, height: 292,
  alt: 'Pagamento Senff em 3x, com valor de R$ 480,00 e taxa preenchida em R$ 24,48 e 5,10%.',
};

export const senffPaymentWalkthrough: AcademyWalkthrough = {
  title: 'Onde escolher Senff e conferir a taxa no ERP',
  steps: [
    {
      image: senffImage,
      highlight: { x: 59, y: 135, width: 690, height: 60 },
      label: 'Selecione a opção Senff com o número de parcelas',
      detail: 'Em Pagamentos, abra Forma de pagamento e escolha a opção do Senff de 1x a 10x conforme a venda. A imagem mostra 3x.',
    },
    {
      image: senffImage,
      highlight: { x: 214, y: 205, width: 284, height: 62 },
      label: 'Confira os campos de taxa preenchidos pelo ERP',
      detail: 'Em 3x, a taxa é de 5,10%. Na venda de exemplo de R$ 480,00, o campo Taxa R$ exibe R$ 24,48.',
    },
  ],
};
