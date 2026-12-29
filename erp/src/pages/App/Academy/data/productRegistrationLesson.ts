import type { AcademyLesson, AcademyWalkthrough } from '../types';
import productMenu from '../images/produto-menu.png';
import productBasics from '../images/produto-dados.png';
import productPricing from '../images/produto-preco.png';
import productFinish from '../images/produto-cadastrar.png';
import productVariations from '../images/produto-variacoes.png';
import productVariationName from '../images/produto-variacao-nome.png';
import inboundQuickProduct from '../images/produto-cadastro-rapido.png';

const productMenuImage = {
  src: productMenu, width: 858, height: 295,
  alt: 'Lista de Produtos com busca e o menu de ações aberto na opção Novo Produto.',
};

const productBasicsImage = {
  src: productBasics, width: 858, height: 340,
  alt: 'Informações básicas com tipo Simples, nome da cadeira de exemplo, origem Convencional e categoria Cadeiras.',
};

const productPricingImage = {
  src: productPricing, width: 858, height: 307,
  alt: 'Estoque e Precificação com fornecedor de exemplo selecionado e preço de venda de R$ 320,00.',
};

const simpleProductWalkthrough: AcademyWalkthrough = {
  title: 'Como cadastrar um produto simples pelo menu Produtos',
  steps: [
    {
      image: productMenuImage,
      highlight: { x: 16, y: 25, width: 448, height: 34 },
      label: 'Pesquise se o produto já existe',
      detail: 'Abra Produtos e pesquise pelo nome ou código. Confira também as variações antes de abrir um novo cadastro.',
    },
    {
      image: productMenuImage,
      highlight: { x: 619, y: 81, width: 222, height: 52 },
      label: 'Abra os três pontos e escolha Novo Produto',
      detail: 'O menu de ações fica à direita da busca. A opção Novo Produto aparece para quem tem permissão de cadastro.',
    },
    {
      image: productBasicsImage,
      highlight: { x: 12, y: 12, width: 833, height: 173 },
      label: 'Escolha Simples e preencha os dados básicos',
      detail: 'Use Simples quando o cadastro representa uma única versão. Informe o nome e selecione a origem do estoque. O exemplo mostra uma cadeira convencional.',
    },
    {
      image: productBasicsImage,
      highlight: { x: 20, y: 214, width: 818, height: 80 },
      label: 'Selecione e confira a categoria',
      detail: 'Pesquise a categoria do móvel e confirme que ficou selecionada. Depois, revise na aba Características os campos obrigatórios para o produto.',
    },
    {
      image: productPricingImage,
      highlight: { x: 20, y: 20, width: 532, height: 111 },
      label: 'Vincule o fornecedor em Estoque e Precificação',
      detail: 'Para um produto adquirido de terceiros, pesquise e selecione o fornecedor correspondente. Confira o cadastro que aparece abaixo da busca.',
    },
    {
      image: productPricingImage,
      highlight: { x: 20, y: 210, width: 181, height: 78 },
      label: 'Informe o preço de venda',
      detail: 'Preencha Preço de Venda conforme o produto. A cadeira de exemplo foi preenchida com R$ 320,00.',
    },
    {
      image: { src: productFinish, width: 858, height: 103, alt: 'Rodapé do formulário com o botão Cadastrar produto.' },
      highlight: { x: 590, y: 34, width: 228, height: 36 },
      label: 'Revise os campos e conclua o cadastro',
      detail: 'Passe pelas abas restantes, resolva os campos obrigatórios que o ERP apontar e clique em Cadastrar produto ao final.',
    },
  ],
};

const productVariationsWalkthrough: AcademyWalkthrough = {
  title: 'Como adicionar uma variação à mesma família de produto',
  steps: [
    {
      image: productBasicsImage,
      highlight: { x: 722, y: 37, width: 105, height: 28 },
      label: 'Escolha Com variações quando houver versões',
      detail: 'No cadastro do produto pai, selecione Com variações para reunir versões do mesmo modelo, como a cadeira cinza e a branca.',
    },
    {
      image: { src: productVariations, width: 858, height: 233, alt: 'Aba Variações do produto pai com o botão Adicionar variação.' },
      highlight: { x: 662, y: 174, width: 184, height: 31 },
      label: 'Abra Variações e clique em Adicionar variação',
      detail: 'Quando o produto pai já existir, abra o cadastro dessa família para incluir a nova versão.',
    },
    {
      image: { src: productVariationName, width: 858, height: 102, alt: 'Campo Nome da variação com o nome da cadeira e a versão Cinza.' },
      highlight: { x: 16, y: 47, width: 826, height: 40 },
      label: 'Identifique e cadastre a nova versão',
      detail: 'Confira o nome que diferencia a versão, como Cinza, e revise suas características e preço. Cadastre a variação e conclua o cadastro do produto pai se ele ainda estiver em rascunho.',
    },
  ],
};

export const productRegistrationLesson: AcademyLesson = {
  id: 'est-cadastro-produto-erp',
  title: 'Como cadastrar um produto no ERP',
  summary: 'Compare os tipos de cadastro, conheça os campos de Produtos e veja como cadastrar o móvel e suas variações.',
  durationMinutes: 7,
  topic: 'Cadastro de produtos',
  slides: [
    {
      id: 'est-cp-tipos',
      title: 'Que tipo de cadastro representa o móvel?',
      subtitle: 'Considere as versões do modelo e as peças que formam o que o cliente compra.',
      cards: {
        title: 'Uma cadeira, suas versões e o conjunto de jantar',
        items: [
          { label: 'Simples', detail: 'O modelo só existe em cinza. Dez cadeiras idênticas continuam sendo dez unidades de um único produto simples.' },
          { label: 'Com variações', detail: 'O mesmo modelo existe em cinza e branco. Reúna as duas versões no cadastro e confira o saldo de cada cor separadamente.' },
          { label: 'Composto', detail: 'A loja vende um conjunto de jantar. Na composição, selecione os componentes cadastrados e informe uma mesa e quatro cadeiras.' },
        ],
      },
    },
    {
      id: 'est-cp-campos',
      title: 'Para que servem os campos de Informações básicas?',
      hotspots: {
        title: 'Campos do cadastro de produtos',
        image: productBasicsImage,
        points: [
          { label: 'Tipo do produto', detail: 'Indica se o cadastro representa uma versão simples ou uma família com variações.', highlight: { x: 650, y: 35, width: 181, height: 33 } },
          { label: 'Nome do produto', detail: 'Identifica o móvel na busca e no cadastro. Use um nome que permita reconhecê-lo.', highlight: { x: 20, y: 143, width: 393, height: 40 } },
          { label: 'Origem do estoque', detail: 'Classifica de onde vem o móvel. A cadeira da imagem é de origem Convencional.', highlight: { x: 444, y: 134, width: 394, height: 42 } },
          { label: 'Categorias', detail: 'A categoria ajuda a localizar o móvel e define quais características devem ser conferidas.', highlight: { x: 20, y: 245, width: 818, height: 49 } },
        ],
      },
      callouts: [
        {
          tone: 'info',
          title: 'O que o asterisco vermelho indica',
          text: 'O asterisco vermelho marca apenas os campos necessários para concluir o cadastro no ERP. Marca, Modelo/Linha, Peso, Tipo de portas e Material das portas são opcionais; em Cômodas e Guarda-Roupas, Quantidade de portas e Quantidade de gavetas são obrigatórias no ERP.',
        },
      ],
    },
    {
      id: 'est-cp-simples',
      title: 'Cadastre um produto simples',
      subtitle: 'Siga o exemplo de uma cadeira comprada de um fornecedor.',
      walkthrough: simpleProductWalkthrough,
      link: { label: 'Abrir Produtos', to: '/products' },
    },
    {
      id: 'est-cp-variacoes',
      title: 'Cadastre outra cor ou medida como variação',
      walkthrough: productVariationsWalkthrough,
    },
  ],
};

const inboundQuickImage = {
  src: inboundQuickProduct, width: 768, height: 662,
  alt: 'Cadastro rápido na nota de entrada com três tipos de cadastro, dados sugeridos pelo item e o botão Cadastrar e vincular.',
};

export const inboundQuickProductWalkthrough: AcademyWalkthrough = {
  title: 'Como criar um produto simples a partir da nota de entrada',
  steps: [
    {
      image: inboundQuickImage,
      highlight: { x: 21, y: 232, width: 237, height: 77 },
      label: 'Abra Cadastro rápido e escolha Novo produto simples',
      detail: 'Em Gerenciar vínculos, confira o fornecedor e pesquise o item. Se precisar criar um cadastro independente, abra Cadastro rápido na linha em modo Único.',
    },
    {
      image: inboundQuickImage,
      highlight: { x: 38, y: 367, width: 692, height: 162 },
      label: 'Confira os dados sugeridos e escolha a categoria',
      detail: 'Compare o nome sugerido com o produto da nota. Confira a categoria e preencha os campos exigidos para aquele cadastro.',
    },
    {
      image: inboundQuickImage,
      highlight: { x: 574, y: 608, width: 178, height: 36 },
      label: 'Use Cadastrar e vincular',
      detail: 'Com as pendências resolvidas, confirme o cadastro. Volte à lista da nota e confira se a linha ficou vinculada ao produto correto.',
    },
  ],
};
