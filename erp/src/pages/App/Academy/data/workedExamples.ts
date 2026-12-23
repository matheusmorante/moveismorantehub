import type { AcademySlide } from '../types';
import { inventoryWalkthrough, saleOrderWalkthrough } from './systemWalkthroughs';

// Os quatro casos mantêm os identificadores das demonstrações anteriores.
export const saleExample: AcademySlide = {
  id: 'tour-nova-venda',
  badge: 'Exemplo resolvido',
  title: 'Um balcão para pia com entrega a 3,8 km',
  subtitle: 'Ana escolheu um balcão branco, vai pagar por Pix na loja e pediu uma ligação antes da saída e outra na chegada.',
  walkthrough: saleOrderWalkthrough,
  example: {
    fields: [
      { label: 'Pedido', detail: 'O vendedor confere o código e a data e seleciona o balcão na variação branca. Assim, a saída será do item certo.' },
      { label: 'Cliente', detail: 'O cadastro de Ana já existe. O vendedor confirma o telefone e o endereço da entrega.' },
      { label: 'Frete', detail: 'A rota em Curitiba tem 3,8 km. O frete fica em R$ 0,00 e a modalidade continua sendo Entrega.' },
      { label: 'Avisos', detail: 'Ligar antes e ligar ao chegar ficam marcados. Como Ana já pagou na loja, a equipe não precisa levar maquininha para essa cobrança.' },
      { label: 'Pagamento', detail: 'O vendedor registra o Pix, confere o recebimento e seleciona Finalizar Cadastro.' },
      { label: 'Etiqueta da venda', detail: 'Com a entrega marcada para 24/12, a equipe lê a descrição da caixa e confirma que é o balcão branco do pedido. Depois cola a etiqueta “Ana · 24/12” na caixa separada.' },
    ],
    result: 'O pedido fica Agendado, aparece na Agenda e dá baixa em uma unidade do balcão branco. A equipe recebe os dois avisos de ligação.',
  },
};

export const customerExample: AcademySlide = {
  id: 'tour-cadastro-cliente',
  badge: 'Exemplo resolvido',
  title: 'Duas pessoas com o mesmo nome',
  subtitle: 'Ao pesquisar o nome de uma cliente, aparecem dois cadastros. A compra será entregue em casa.',
  example: {
    fields: [
      { label: 'Identificação', detail: 'A cliente informa o telefone. O vendedor compara o número com os resultados da busca para identificar o cadastro correto.' },
      { label: 'Entrega', detail: 'O vendedor confere o nome completo, o CPF ou CNPJ e o endereço. Se Ana informar o número da pessoa que vai receber o móvel, ele adiciona esse número em Contatos, seleciona De terceiro e registra o nome.' },
      { label: 'Se houver dúvida', detail: 'O vendedor confirma os dados com a cliente antes de vincular o pedido. Usa Novo cliente apenas se ela ainda não tiver cadastro.' },
    ],
    result: 'A venda fica associada à pessoa certa. A equipe de entrega consegue ligar para a cliente e localizar o endereço combinado.',
  },
};

export const receiptExample: AcademySlide = {
  id: 'tour-recebimento',
  badge: 'Exemplo resolvido',
  title: 'Seis caixas, dois guarda-roupas',
  subtitle: 'A nota traz dois guarda-roupas. Cada um chega em três volumes. O XML está completo e os produtos já estão vinculados.',
  example: {
    fields: [
      { label: 'Na descarga', detail: 'A equipe separa dois conjuntos de volumes 1, 2 e 3 e confere modelo, medida e cor. Cada conjunto completo vale uma unidade.' },
      { label: 'Na nota', detail: 'A equipe usa Gerar recebimento, informa a data de chegada física e revisa somente despesas que ficaram fora da nota.' },
      { label: 'Na entrada', detail: 'Depois da conferência, a equipe seleciona Confirmar recebimento uma vez e aguarda o status Recebido.' },
    ],
    result: 'Movimentações mostra a entrada de duas unidades. São duas etiquetas de identificação, uma no volume principal de cada guarda-roupa.',
  },
};

export const inventoryExample: AcademySlide = {
  id: 'tour-inventario',
  badge: 'Exemplo resolvido',
  title: 'O sistema indica cinco cadeiras e há quatro no depósito',
  subtitle: 'A equipe está conferindo apenas um produto e suas variações no modo Produto.',
  walkthrough: inventoryWalkthrough,
  example: {
    fields: [
      { label: 'Sistema', detail: 'O saldo da cadeira na cor escolhida é de 5 unidades.' },
      { label: 'Contado', detail: 'A equipe encontra 4 unidades daquela cor. Como há diferença, usa Voltar para contagem e confirma a quantidade física.' },
      { label: 'Ajuste', detail: 'O ERP calcula 4 − 5 = −1. O campo Contado recebe 4, e a diferença de uma unidade aparece em Ajuste.' },
    ],
    result: 'Depois da revisão e da conclusão pela pessoa autorizada, o saldo passa a quatro cadeiras dessa variação.',
  },
};
