import { customerExample, saleExample } from './workedExamples';
import { SENFF_CREDIT_OPTIONS } from '../../../../../../shared-utils/orders/senffCredit';
import { formatChartValue } from '../academyCourse';
import type { AcademyModule } from '../types';
import { paymentMachines } from './sharedLessonContent';
import { appointmentWalkthrough, customerRegistrationWalkthrough, senffPaymentGuide } from './salesWalkthroughs';

export const salesModule: AcademyModule = {
  id: 'vendas',
  title: 'Vendas',
  subtitle: 'Etapas da venda, frete, maquininhas e crediário',
  description:
    'Passo a passo das 5 etapas do formulário de venda, cálculo de distância para frete grátis (< 5 km), formas de pagamento, maquininhas e módulo de crediário.',
  icon: 'bi-cart-fill',
  accentBgClass: 'bg-blue-50 dark:bg-blue-900/30',
  accentTextClass: 'text-blue-600 dark:text-blue-400',
  lessons: [
    {
      id: 'ven-passo-a-passo',
      title: 'As cinco etapas de uma venda',
      summary: 'Do primeiro item ao pedido agendado, veja o que conferir para que a entrega saia como o cliente combinou.',
      durationMinutes: 6,
      topic: 'Operação de vendas',
      slides: [
        {
          id: 'ven-pp-1',
          badge: 'Etapa 1 · Informações básicas',
          title: 'Código do pedido, vendedor e data',
          subtitle: 'O objetivo é deixar o pedido pronto para a entrega ou retirada combinada. Confira o código de seis dígitos, selecione o vendedor e revise a data. Ao duplicar uma venda, o ERP gera outro código.',
          flow: {
            title: 'Fluxo completo da venda (5 etapas)',
            nodes: [
              { id: 'v1', label: 'Dados iniciais', tone: 'primary' },
              { id: 'v2', label: 'Itens' },
              { id: 'v3', label: 'Cliente' },
              { id: 'v4', label: 'Logística' },
              { id: 'v5', label: 'Pagamento', tone: 'success' },
            ],
            decision: {
              question: 'Pedido finalizado?',
              branches: [
                { condition: 'Sim, com data marcada', target: 'Status: Agendado', detail: 'O pedido entra na Agenda e os itens cadastrados saem do estoque.', tone: 'success' },
                { condition: 'Sim, com retirada imediata', target: 'Retirada concluída', detail: 'A baixa dos itens cadastrados e a conclusão ocorrem na hora.', tone: 'success' },
                { condition: 'Ainda não', target: 'Status: Rascunho', detail: 'Você pode continuar o preenchimento sem movimentar estoque.', tone: 'warning' },
              ],
            },
          },
          link: { label: 'Abrir módulo de Vendas', to: '/sales-order' },
        },
        {
          id: 'ven-pp-2',
          badge: 'Etapa 2 · Itens',
          title: 'Confira o produto e a variação',
          paragraphs: ['Somente os produtos cadastrados movimentam o estoque. Um item temporário fica no pedido sem gerar uma saída.'],
          callouts: [
            { tone: 'info', title: 'Observação do item', text: 'Anote ali o detalhe que precisa acompanhar o produto. Ele aparecerá no pedido, no recibo e na mensagem do WhatsApp.' },
          ],
        },
        {
          id: 'ven-pp-cliente',
          badge: 'Etapa 3 · Cliente',
          title: 'Vincule o cliente ao pedido',
          subtitle: 'A etapa Logística só fica disponível para entrega depois de selecionar o cliente.',
          steps: [
            { label: 'Procure o cadastro', detail: 'Pesquise pelo nome ou pelo telefone.' },
            { label: 'Identifique o cliente', detail: 'Selecione o cadastro encontrado. Se não houver, use Novo cliente.' },
            { label: 'Confira o telefone', detail: 'Para a entrega, confirme quem atende e qual número a equipe deve usar. Se o cliente não tiver telefone, registre essa condição no cadastro.' },
          ],
        },
        {
          id: 'ven-pp-3',
          badge: 'Etapa 4 · Logística',
          title: 'Quando o frete é grátis?',
          quickAnswer: 'Em Curitiba e região metropolitana, o frete é grátis se a rota calculada for menor que 5 km. A partir de 5 km, confira o valor no ERP.',
          paragraphs: [
            'Para entregas em Curitiba e região metropolitana, calcule a rota em Logística ou use o botão Calcular Valor na Calculadora de Frete.',
            'Se o endereço não for localizado, confirme rua, número, bairro e município antes de informar o valor. A loja não entrega fora dessa região.',
          ],
          table: {
            columns: ['Distância da loja ao endereço', 'Valor do frete'],
            rows: [
              ['Menos de 5 km', 'Frete grátis (R$ 0,00). Uma rota de 4,9 km entra na faixa gratuita.'],
              ['5 km ou mais', 'Consulte o valor calculado no ERP. Aos 5,0 km exatos, já se aplica o cálculo. Não arredonde a distância para baixo.'],
            ],
          },
          callouts: [
            { tone: 'warning', title: 'Mesmo com frete grátis', text: 'Registre Entrega se a loja levar o móvel. Nunca use Retirada para dispensar o CPF/CNPJ ou o endereço.' },
          ],
          link: { label: 'Abrir Calculadora de Frete', to: '/sales-order/freight-calculation' },
        },
        {
          id: 'ven-pp-avisos',
          badge: 'Etapa 4 · Avisos',
          title: 'Quais avisos marcar no agendamento?',
          subtitle: 'Confira cada resposta com o cliente. Os avisos acompanham a operação de entrega.',
          table: {
            columns: ['Aviso', 'Quando marcar Sim'],
            rows: [
              ['Ligar antes da entrega?', 'O cliente quer uma ligação antes de a equipe sair da loja.'],
              ['Levar máquina de cartão?', 'Há um valor a receber no cartão na entrega.'],
              ['Ligar ao chegar?', 'A equipe precisa avisar que já está no endereço.'],
            ],
          },
          walkthrough: appointmentWalkthrough,
        },
        {
          id: 'ven-pp-4',
          badge: 'Etapa 5 · Pagamento e finalização',
          title: 'O que conferir antes de finalizar a venda?',
          subtitle: 'Registre a forma combinada com o cliente. As opções incluem Dinheiro, Pix, Débito, Crédito, Senff, Crediário e Promissória.',
          checklist: [
            { id: 'ven-confere-itens', label: 'Produto, variação e quantidade conferem com o pedido.' },
            { id: 'ven-confere-cliente', label: 'O cadastro é do comprador e os contatos identificam quem atende.' },
            { id: 'ven-confere-operacao', label: 'Cada item está na entrega ou retirada certa. Confira data, endereço, frete e avisos quando houver.' },
            { id: 'ven-confere-pagamento', label: 'Os valores pagos e os que ainda serão cobrados correspondem ao combinado, inclusive as parcelas e os juros aplicáveis.' },
          ],
          callouts: [
            { tone: 'success', title: 'Finalizar Cadastro', text: 'Depois da conferência, selecione Finalizar Cadastro. Procure o pedido agendado na Agenda. Se o cliente retirou o produto na hora, a operação já fica concluída.' },
          ],
        },
        {
          id: 'ven-pp-etiqueta-venda',
          badge: 'Depois de agendar',
          title: 'Como etiquetar o móvel vendido para entrega ou retirada?',
          quickAnswer: 'Anote o nome do cliente e o dia/mês da entrega ou retirada de cada item. Identifique a caixa separada no estoque ou a peça vendida do mostruário.',
          subtitle: 'A etiqueta reserva a unidade vendida, seja ela convencional, de Salvados ou usada. Escreva o nome do cliente e a data combinada para aquele item, como “Ana · 24/12”.',
          table: {
            columns: ['Unidade vendida', 'Onde colocar a etiqueta'],
            rows: [
              ['Em estoque', 'Compare a descrição da caixa com o produto e a variação do pedido. Cole na caixa que separou.'],
              ['No mostruário', 'Cole na própria peça vendida. Isso vale também para a última unidade exposta ou para um móvel que o cliente vai levar já montado.'],
            ],
          },
        },
        saleExample,
      ],
    },
    {
      id: 'ven-cadastro-cliente',
      title: 'Cadastro de cliente',
      summary: 'Localize o cadastro correto e confira os dados de retirada e entrega.',
      durationMinutes: 4,
      topic: 'Operação de vendas',
      slides: [
        {
          id: 'ven-cli-dados',
          badge: 'Identificação e endereço',
          title: 'Quais dados do cliente são obrigatórios?',
          subtitle: 'Confirme o nome completo ou a razão social. Depois, confira os dados da operação.',
          table: {
            columns: ['Operação', 'Dados a conferir'],
            rows: [
              ['Retirada presencial com NFC-e', 'Abaixo de R$ 10 mil, o CPF ou CNPJ é opcional se o cliente não solicitar identificação. A partir de R$ 10 mil, informe o documento.'],
              ['Entrega de qualquer valor', 'Confira telefone, CPF ou CNPJ e endereço completo. Rua, número e cidade são obrigatórios. Na NFC-e, o CEP é opcional e deve ser válido quando informado.'],
              ['NF-e 55 na venda normal nacional', 'Informe CPF ou CNPJ e endereço do destinatário, inclusive na retirada.'],
            ],
          },
          walkthrough: customerRegistrationWalkthrough,
        },
        {
          id: 'ven-cli-1',
          badge: 'Contatos',
          title: 'Como cadastrar os telefones do cliente e de terceiros?',
          quickAnswer: 'Use Novo para acrescentar um número. Escolha Próprio para o cliente ou De terceiro para informar também o nome de quem atende. Confirme o primeiro telefone na caixa ao lado.',
          subtitle: 'A primeira linha começa como Próprio. Confira o número principal e marque a caixa ao lado dele. Se o cliente não tiver telefone, use “Não possui?”.',
          table: {
            columns: ['Tipo', 'O que preencher em cada linha'],
            rows: [
              ['Próprio', 'Informe o número do cliente. Ele pode ter mais de um telefone próprio.'],
              ['De terceiro', 'Informe o número e, no campo à direita, o nome de quem atende. Isso vale também para a primeira linha.'],
            ],
          },
          bullets: [
            'Use Novo para acrescentar uma linha. Ela começa como De terceiro. Mude o tipo se o número for do cliente.',
            'Preencha o número em cada linha adicionada. A lixeira remove as linhas extras a partir da segunda.',
            'Nos detalhes da venda, no papel de venda e no recibo, os números próprios ficam juntos em Cliente, separados por vírgulas. Cada terceiro aparece com nome e número.',
          ],
          link: { label: 'Abrir Cadastro de Clientes', to: '/registrations/customers' },
        },
        customerExample,
      ],
    },
    {
      id: 'ven-status-alteracoes',
      title: 'Status do pedido e cancelamento',
      summary: 'Veja quando os itens saem do saldo e o que acontece se o pedido for cancelado.',
      durationMinutes: 4,
      topic: 'Acompanhamento do pedido',
      slides: [
        {
          id: 'ven-st-1',
          badge: 'Ciclo do pedido',
          title: 'O que cada status do pedido significa?',
          table: {
            columns: ['Status', 'O que aconteceu'],
            rows: [
              ['Rascunho', 'A venda pode ser retomada. O pedido ainda não movimentou o estoque.'],
              ['Agendado', 'Os itens cadastrados saíram do saldo e a operação aparece na Agenda.'],
              ['Entregue ou Retirado', 'O atendimento está concluído. A retirada imediata já fica concluída na hora da operação.'],
              ['Cancelado', 'O cancelamento comercial reverte as saídas. Ele é definitivo. Para refazer a venda, crie um novo pedido.'],
            ],
          },
          callouts: [
            { tone: 'info', title: 'Quando o pedido sai da Agenda sozinho?', text: 'Sem confirmação manual, o ERP conclui o pedido à meia-noite do dia seguinte à última data agendada. Se houver entregas em 22/12 e 24/12, a conclusão automática ocorre à meia-noite de 25/12.' },
          ],
        },
      ],
    },
    {
      id: 'ven-pagamentos',
      title: 'Formas de pagamento, maquininhas e juros do Senff',
      summary: 'Parcelamento em até 10x sem juros, Hipercard só na Stone, Pix priorizando a Rede e taxas do Senff.',
      durationMinutes: 4,
      topic: 'Pagamentos e crediário',
      slides: [
        {
          id: 'ven-pg-1',
          badge: 'Bandeiras e maquininhas',
          title: 'Qual maquininha usar para Pix e cartão?',
          quickAnswer: 'Prefira a Rede para Pix. Hiper e Hipercard passam só na Stone. Visa, Mastercard, Elo e Senff passam em ambas. No Senff há juros.',
          table: paymentMachines,
        },
        {
          id: 'ven-pg-2',
          badge: 'Cartão Senff',
          title: 'Como a taxa muda com o parcelamento?',
          hotspots: senffPaymentGuide,
          subtitle: 'Localize o número de parcelas escolhido e confira a taxa que o ERP aplicou.',
          table: {
            compact: true,
            columns: ['Parcelamento', 'Taxa do Senff'],
            rows: SENFF_CREDIT_OPTIONS.map(({ installments, rate }) => [`${installments}x`, formatChartValue(rate, 'percent')] as const),
          },
          callouts: [
            { tone: 'script', title: 'Se o cliente perguntar', text: '“O cartão Senff tem juros porque a taxa da administradora é mais alta.”' },
          ],
        },
      ],
    },
    {
      id: 'ven-crediario',
      title: 'Crediário: módulo Fichas de crediário',
      summary: 'Envie o link da ficha, preencha o Multicrediário, confira o limite mensal em até 12x e entenda a revisão de limite.',
      durationMinutes: 6,
      topic: 'Pagamentos e crediário',
      slides: [
        {
          id: 'ven-cr-1',
          badge: 'Acesso no ERP',
          title: 'Como enviar o link e encontrar a ficha de crediário?',
          quickAnswer: 'Em Vendas, abra Fichas de crediário e use os três pontos do alto da página para copiar o link. Para consultar uma resposta, use os três pontos da ficha e selecione Ver ficha.',
          steps: [
            { label: 'Envie o formulário', detail: 'Em Vendas, abra Fichas de crediário. Nos três pontos do alto da página, escolha Copiar link do formulário e envie o link ao cliente.' },
            { label: 'Localize a resposta', detail: 'Após o envio pelo cliente, use Atualizar fichas e busque pelo nome ou telefone.' },
            { label: 'Confira os dados', detail: 'Abra os três pontos da ficha encontrada e escolha Ver ficha. Use esses dados no cadastro do Multicrediário.' },
          ],
          callouts: [
            { tone: 'info', title: 'Condições comerciais', text: 'As orientações internas sobre entrada, juros e como apresentar o crediário ao cliente ainda estão em definição.' },
          ],
          link: { label: 'Abrir Fichas de crediário', to: '/credit-applications' },
        },
        {
          id: 'ven-cr-2',
          badge: 'Ficha do cliente',
          title: 'Quais dados a ficha de crediário pede ao cliente?',
          table: {
            columns: ['Grupo', 'Dados obrigatórios'],
            rows: [
              ['Identificação', 'Nome completo, tipo, número e UF do documento.'],
              ['Dados pessoais', 'Data e UF de nascimento, nome completo da mãe, sexo, estado civil e escolaridade.'],
              ['Endereço', 'CEP de oito dígitos, rua ou avenida, número, complemento, bairro, cidade, UF e situação residencial.'],
              ['Ocupação e renda', 'Valor da renda e natureza da ocupação. Escolha Assalariado(a), Empresário(a), Autônomo(a) ou Aposentado(a).'],
              ['Conta corrente', 'Responda Sim ou Não em “Possui conta corrente?”.'],
            ],
          },
          cards: {
            title: 'Quando aparecem campos extras?',
            items: [
              { label: 'Ocupação Assalariado(a)', detail: 'Informe também cargo, nome da empresa, tempo de serviço e telefone comercial.' },
              { label: 'Conta corrente marcada como Sim', detail: 'Informe também banco e agência, qualquer que seja a ocupação.' },
            ],
          },
        },
        {
          id: 'ven-cr-3',
          badge: 'Etapa Comercial · Multicrediário',
          title: 'Como preencher a etapa comercial no Multicrediário',
          subtitle: 'Transfira os dados da ficha do cliente. Os dois campos de referência aparecem só no Multicrediário e identificam o atendente responsável pela venda.',
          table: {
            columns: ['Campo obrigatório', 'De quem é o dado?'],
            rows: [
              ['Nome referência (atendente que está vendendo)', 'Nome do atendente que faz a venda.'],
              ['Número / Telefone referência (atendente que está vendendo)', 'Telefone desse mesmo atendente.'],
            ],
          },
          callouts: [
            { tone: 'info', title: 'Exemplo de preenchimento', text: 'Ana é a compradora e Paulo faz a venda. A renda e a ocupação são de Ana. Paulo informa o próprio nome e telefone nos campos de referência.' },
          ],
        },
        {
          id: 'ven-cr-4',
          badge: 'Etapa final · Limite mensal em até 12x',
          title: 'Como ler o resultado da análise e o limite mensal',
          quickAnswer: 'Compare a parcela com juros ao Limite Mensal Disponível. Procure o menor número de parcelas que caiba, até 12x. Se nem em 12x couber, não é possível financiar o total.',
          subtitle: 'Na Conclusão do Multicrediário, leia o resultado da análise. Se houver aprovação, compare a parcela final, já com juros, ao valor disponível por mês.',
          example: {
            fields: [
              { label: 'Resultado da análise', detail: 'Cadastro Aprovado com Sucesso.' },
              { label: 'Limite de Crédito Mensal', detail: 'R$ 2.176,55 é o teto mensal aprovado para o cliente.' },
              { label: 'Limite Mensal Disponível', detail: 'R$ 2.176,55 é a margem para a parcela com juros. Neste caso, o cliente tem o teto inteiro disponível.' },
            ],
            result: 'Uma parcela de R$ 2.100,00 cabe nessa margem. Uma de R$ 2.200,00 ultrapassa o disponível em R$ 23,45.',
          },
          callouts: [
            { tone: 'info', title: 'Como encontrar o menor prazo', text: 'Confira as simulações em ordem crescente de parcelas, até 12x. A primeira em que a parcela com juros fica igual ou abaixo do disponível é o menor prazo que cabe. Se nem em 12x couber, não é possível financiar o valor total.' },
          ],
        },
        {
          id: 'ven-cr-simulacoes',
          badge: 'Cinco simulações de crediário',
          title: 'Como comparar a parcela com juros e o limite disponível?',
          subtitle: 'Os valores com juros são ilustrativos. Na venda, use a parcela calculada pelo Multicrediário para cada prazo.',
          table: {
            columns: ['Compra e margem mensal', 'Comparação das simulações'],
            rows: [
              ['Móvel de R$ 999,00 com R$ 140,00 disponíveis', '10x de R$ 150,00 excedem a margem. 12x de R$ 135,00 cabem. Confira também 11x antes de afirmar que 12x é o menor prazo.'],
              ['Móvel de R$ 1.100,00 com R$ 250,00 disponíveis', '5x de R$ 300,00 excedem a margem. 8x de R$ 220,00 cabem. Para encontrar o menor prazo, verifique as opções intermediárias.'],
              ['Guarda-roupa de R$ 2.500,00 com R$ 250,00 disponíveis', 'O total com juros é R$ 3.600,00 em 12x. A parcela de R$ 300,00 excede o limite em R$ 50,00 mesmo no prazo máximo.'],
              ['Conjunto de mesa de R$ 1.600,00 com R$ 450,00 disponíveis', 'O total de R$ 2.100,00 em 6x dá R$ 350,00 por mês. Sobram R$ 100,00 na margem.'],
              ['Cômoda de R$ 800,00 com R$ 150,00 disponíveis', 'Dos R$ 400,00 aprovados, R$ 250,00 já estão comprometidos. A parcela de R$ 180,00 em 6x excede os R$ 150,00 restantes. A de R$ 130,00 em 10x cabe.'],
            ],
          },
        },
        {
          id: 'ven-cr-5',
          badge: 'Revisão periódica · Financeira',
          title: 'Como funciona o aumento de limite no crediário?',
          quickAnswer: 'A financeira reavalia o crédito periodicamente e pode manter ou aumentar o limite. Comprar na loja não garante aumento.',
          subtitle: 'O limite depende da análise geral de crédito conduzida pela financeira. A loja não pode liberar um aumento nem prometer que uma compra ou o pagamento em dia vai mudar o limite.',
          callouts: [
            { tone: 'script', title: 'Se o cliente perguntar sobre aumento', text: '“A financeira revisa o crédito de tempos em tempos. Ela pode manter ou aumentar o limite. Vamos conferir o valor disponível hoje?”' },
          ],
        },
      ],
    },
  ],
};
