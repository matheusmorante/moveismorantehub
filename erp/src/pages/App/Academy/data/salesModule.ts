import { customerExample, saleExample } from './workedExamples';
import { SENFF_CREDIT_OPTIONS } from '../../../../../../shared-utils/orders/senffCredit';
import { paymentMachines } from './sharedDiagrams';
import type { AcademyModule } from '../types';
import { appointmentWalkthrough, customerRegistrationWalkthrough, senffPaymentWalkthrough } from './salesWalkthroughs';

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
          subtitle: 'Confira o código de seis dígitos, selecione o vendedor e revise a data. Ao duplicar uma venda, o ERP gera outro código.',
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
                { condition: 'Sim', target: 'Status: Agendado', detail: 'O ERP dá baixa nos itens cadastrados e inclui a venda na Agenda.', tone: 'success' },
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
          flow: {
            title: 'Antes de abrir a etapa Logística',
            nodes: [
              { id: 'buscar', label: 'Procure o cadastro', detail: 'Pesquise pelo nome ou pelo telefone.', icon: 'bi-search' },
              { id: 'selecionar', label: 'Identifique o cliente', detail: 'Se não houver cadastro, use Novo cliente.', icon: 'bi-person-check', tone: 'primary' },
              { id: 'contato', label: 'Confira o telefone', detail: 'Obrigatório para entrega.', icon: 'bi-telephone' },
            ],
          },
          paragraphs: ['A etapa Logística só fica disponível para entrega depois de selecionar o cliente.'],
        },
        {
          id: 'ven-pp-3',
          badge: 'Etapa 4 · Logística',
          title: 'Quando o frete é grátis?',
          quickAnswer: 'Em Curitiba e região metropolitana, o frete é grátis se a rota calculada for menor que 5 km. A partir de 5 km, confira o valor no ERP.',
          flow: {
            title: 'Entrega em Curitiba e região metropolitana',
            caption: 'Se o endereço não for localizado, confirme rua, número, bairro e município antes de informar o valor. A loja não entrega fora dessa região.',
            nodes: [
              { id: 'rota', label: 'Calcule a rota', detail: 'Use Logística ou o botão Calcular Valor na Calculadora de Frete.', icon: 'bi-geo-alt' },
            ],
            decision: {
              question: 'Qual é a distância da loja até o endereço?',
              branches: [
                { condition: 'Menos de 5 km', target: 'Frete grátis', detail: 'Uma rota de 4,9 km entra na faixa gratuita. O frete é R$ 0,00.', tone: 'success' },
                { condition: '5 km ou mais', target: 'Consulte o valor calculado', detail: 'Aos 5,0 km exatos já se aplica o cálculo do ERP. Não arredonde a distância para baixo.', tone: 'primary' },
              ],
            },
          },
          callouts: [
            { tone: 'warning', title: 'Mesmo com frete grátis', text: 'Registre Entrega se a loja levar o móvel. Nunca use Retirada para dispensar o CPF/CNPJ ou o endereço.' },
          ],
          link: { label: 'Abrir Calculadora de Frete', to: '/sales-order/freight-calculation' },
        },
        {
          id: 'ven-pp-avisos',
          badge: 'Etapa 4 · Avisos',
          title: 'Registre as três respostas de entrega',
          subtitle: 'Responda de acordo com o combinado. A equipe de entrega usa essas informações para planejar a visita.',
          walkthrough: appointmentWalkthrough,
          relations: {
            root: 'Avisos do pedido',
            items: [
              { icon: 'bi-telephone', label: 'Ligar antes da entrega?', detail: 'A equipe precisa confirmar a presença do cliente antes de sair?' },
              { icon: 'bi-credit-card', label: 'Levar máquina de cartão?', detail: 'O pagamento no local exige a maquininha?' },
              { icon: 'bi-house-door', label: 'Ligar ao chegar?', detail: 'O cliente precisa receber a ligação no endereço?' },
            ],
          },
        },
        {
          id: 'ven-pp-4',
          badge: 'Etapa 5 · Pagamento e finalização',
          title: 'Pagamento real e status Agendado',
          steps: [
            { label: 'Pagamento', detail: 'Lance a forma de pagamento real (Dinheiro, Pix, Débito, Crédito até 10x sem juros nas bandeiras aceitas, Senff com juros, Crediário ou Promissória).' },
            { label: 'Finalizar Cadastro', detail: 'Ao concluir um pedido válido, ele muda para Agendado, baixa o estoque dos itens cadastrados e entra na Agenda.' },
          ],
        },
        {
          id: 'ven-pp-etiqueta-venda',
          badge: 'Depois de agendar',
          title: 'Como etiquetar o móvel vendido para entrega ou retirada?',
          quickAnswer: 'Escreva o nome do cliente e o dia/mês da entrega ou retirada daquele item. Leia a descrição da caixa e compare com o pedido antes de colar. Identifique a caixa separada no estoque ou a própria peça vendida do mostruário.',
          paragraphs: [
            'Ao agendar a entrega ou a retirada de um móvel convencional, de Salvados ou usado, escreva na etiqueta o nome do cliente e o dia/mês marcado para aquele item. A etiqueta avisa à equipe que a unidade já tem comprador e evita que seja vendida de novo.',
          ],
          flow: {
            title: 'Onde colocar a etiqueta da venda?',
            nodes: [],
            decision: {
              question: 'Qual unidade vai para o cliente?',
              branches: [
                {
                  condition: 'Unidade no estoque',
                  target: 'Cole na caixa separada',
                  detail: 'Sempre leia a descrição impressa na caixa e compare o produto e a variação com o pedido antes de colar.',
                  tone: 'primary',
                },
                {
                  condition: 'Peça vendida do mostruário',
                  target: 'Coloque na própria peça',
                  detail: 'Identifique a última unidade exposta, como em liquidação ou Salvados, ou a peça já montada que o cliente precisa porque não dá tempo de montar outra até a data combinada.',
                  tone: 'success',
                },
              ],
            },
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
          id: 'ven-cli-1',
          badge: 'Campos do cadastro',
          title: 'Quais dados do cliente são obrigatórios?',
          subtitle: 'Comece pelo nome completo. Confira os demais campos conforme a venda.',
          paragraphs: [
            'Em Contatos, a primeira linha começa como Próprio e fornece o telefone principal. Quando o número for de outra pessoa, selecione De terceiro e preencha o nome que aparece ao lado.',
            'Clique em Novo para incluir outro número. Cada linha extra começa como De terceiro. Preencha o telefone e o nome de quem atende. Se o número for do próprio cliente, selecione Próprio. Use a lixeira para retirar linhas extras.',
            'Nos detalhes da venda, no papel de venda e no recibo, os telefones próprios aparecem juntos em Cliente. Cada contato de terceiro aparece com o nome e o número.',
          ],
          walkthrough: customerRegistrationWalkthrough,
          relations: {
            root: 'Tipo de venda',
            items: [
              { icon: 'bi-bag', label: 'Retirada simples abaixo de R$ 10 mil', detail: 'O CPF ou CNPJ é opcional se o cliente não solicitar a identificação.' },
              { icon: 'bi-person-vcard', label: 'Retirada a partir de R$ 10 mil ou NF-e 55', detail: 'Informe o CPF ou CNPJ.' },
              { icon: 'bi-truck', label: 'Entrega de qualquer valor', detail: 'Informe telefone ou celular, CPF ou CNPJ e endereço completo. Rua, número e cidade são obrigatórios. Na NFC-e, o CEP é opcional e deve ser válido quando informado.' },
            ],
          },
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
          title: 'Como cada status afeta o estoque',
          flow: {
            title: 'Do preenchimento ao desfecho',
            nodes: [
              { id: 'rascunho', label: 'Rascunho', detail: 'Sem movimentação de estoque.', icon: 'bi-pencil-square' },
              { id: 'agendado', label: 'Agendado', detail: 'Os itens cadastrados saem do saldo e o pedido aparece na Agenda.', icon: 'bi-calendar-check', tone: 'primary' },
            ],
            decision: {
              question: 'Como terminou a venda?',
              branches: [
                { condition: 'Atendimento', target: 'Entregue ou retirado', detail: 'Na retirada imediata, a conclusão ocorre na hora. Sem confirmação manual, os demais agendamentos concluem à meia-noite do dia seguinte à última data marcada.', tone: 'success' },
                { condition: 'Cancelamento comercial', target: 'Cancelado', detail: 'As saídas são revertidas. O cancelamento é definitivo. Para refazer a venda, crie um novo pedido.', tone: 'danger' },
              ],
            },
          },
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
          relations: paymentMachines,
        },
        {
          id: 'ven-pg-2',
          badge: 'Cartão Senff',
          title: 'Como a taxa muda com o parcelamento?',
          walkthrough: senffPaymentWalkthrough,
          chart: {
            title: 'Taxa do Senff por número de parcelas',
            unit: 'percent',
            values: SENFF_CREDIT_OPTIONS.map(({ installments, rate }) => ({ label: `${installments}x`, value: rate })),
            caption: 'Use a linha correspondente ao número de parcelas escolhido no pedido. O percentual é o mesmo que o ERP aplica ao selecionar a opção Senff.',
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
      summary: 'Localize a ficha, envie o link ao cliente, preencha os dados no Multicrediário e interprete o limite mensal aprovado.',
      durationMinutes: 5,
      topic: 'Pagamentos e crediário',
      slides: [
        {
          id: 'ven-cr-1',
          badge: 'Acesso no ERP',
          title: 'Onde fica o formulário de crediário',
          paragraphs: [
            'A Ficha de crediário do ERP possui os mesmos campos do formulário do Multicrediário e serve para coletar os dados do cliente para que o atendente preencha o cadastro na financeira.',
          ],
          flow: {
            title: 'Para o cliente preencher pelo celular',
            nodes: [
              { id: 'vendas', label: 'Abra Vendas', detail: 'Escolha Fichas de crediário.', icon: 'bi-cart' },
              { id: 'menu', label: 'Abra o menu', detail: 'Clique nos três pontos.', icon: 'bi-three-dots' },
              { id: 'link', label: 'Copiar link do formulário', detail: 'O link abre a ficha pública para o cliente.', icon: 'bi-link-45deg', tone: 'success' },
            ],
          },
          callouts: [
            {
              tone: 'info',
              title: 'Aguardando orientações comerciais',
              text: 'As regras internas de entrada, taxas de juros e o texto exato do que falar ao cliente sobre o crediário ainda serão definidos e adicionados aqui.',
            },
          ],
          link: { label: 'Abrir Fichas de crediário', to: '/credit-applications' },
        },
        {
          id: 'ven-cr-2',
          badge: 'Campos obrigatórios do formulário',
          title: 'O que conferir antes de enviar a ficha?',
          relations: {
            root: 'Ficha de crediário',
            items: [
              { icon: 'bi-person-vcard', label: 'Dados pessoais', detail: 'Informe nome completo, tipo de documento, número do documento, UF do documento, data e UF de nascimento, nome completo da mãe, sexo, estado civil e escolaridade (selects obrigatórios).' },
              { icon: 'bi-house', label: 'Endereço', detail: 'Preencha o CEP de oito dígitos, rua ou avenida, número, bairro, cidade, UF (select), complemento e situação residencial (select).' },
              { icon: 'bi-briefcase', label: 'Comercial e renda', detail: 'Natureza da ocupação (select: Assalariado(a), Empresário(a), Autônomo(a) ou Aposentado(a)) e valor da renda são obrigatórios. Cargo (select), nome da empresa, tempo de serviço e telefone comercial só aparecem quando Assalariado(a) é selecionado e passam a ser obrigatórios.' },
              { icon: 'bi-bank', label: 'Dados bancários', detail: 'Selecione obrigatoriamente Sim ou Não em Possui conta corrente?. Banco (select) e agência só aparecem quando Sim é selecionado e passam a ser obrigatórios.' },
            ],
          },
        },
        {
          id: 'ven-cr-3',
          badge: 'Etapa Comercial · Multicrediário',
          title: 'Como preencher a etapa comercial no Multicrediário',
          subtitle: 'Use os dados coletados na ficha do cliente para preencher o formulário do Multicrediário. Além deles, informe os dados obrigatórios de referência do próprio atendente.',
          relations: {
            root: 'Etapa comercial (Multicrediário)',
            items: [
              { icon: 'bi-person-badge', label: 'Natureza da ocupação', detail: 'Obrigatório (select). Escolha entre Assalariado(a), Empresário(a), Autônomo(a) ou Aposentado(a).' },
              { icon: 'bi-briefcase', label: 'Cargo', detail: 'Select obrigatório somente quando a natureza da ocupação for Assalariado(a).' },
              { icon: 'bi-building', label: 'Nome da empresa', detail: 'Obrigatório somente se a natureza da ocupação for Assalariado(a).' },
              { icon: 'bi-clock-history', label: 'Tempo de serviço', detail: 'Obrigatório somente se a natureza da ocupação for Assalariado(a).' },
              { icon: 'bi-telephone', label: 'Telefone comercial', detail: 'Obrigatório somente se a natureza da ocupação for Assalariado(a).' },
              { icon: 'bi-cash-stack', label: 'Valor da renda', detail: 'Obrigatório em qualquer situação.' },
              { icon: 'bi-bank', label: 'Possui conta corrente?', detail: 'Obrigatório (opções Sim ou Não). Se marcar Sim, Banco (select) e Agência passam a ser obrigatórios.' },
              { icon: 'bi-person-check', label: 'Nome referência (atendente que está vendendo)', detail: 'Obrigatório e exclusivo do Multicrediário. Informe o nome do atendente que está vendendo ao cliente e preenchendo o formulário.' },
              { icon: 'bi-telephone-forward', label: 'Número / Telefone referência (atendente que está vendendo)', detail: 'Obrigatório e exclusivo do Multicrediário. Informe o telefone/número do atendente que está realizando a venda e preenchendo o formulário.' },
            ],
          },
          callouts: [
            {
              tone: 'info',
              title: 'O que não vai na ficha do cliente',
              text: 'A ficha pública existe para coletar os dados do cliente e repassá-los ao Multicrediário. Os campos Nome referência e Número / Telefone referência são do próprio atendente que faz a venda, por isso são preenchidos somente no Multicrediário e não aparecem na ficha do cliente.',
            },
          ],
        },
        {
          id: 'ven-cr-4',
          badge: 'Etapa final · Conclusão da análise',
          title: 'Como ler o resultado da análise e o limite mensal',
          quickAnswer: 'A última etapa do Multicrediário é a Conclusão com o resultado da análise. Quando aprovado, mostra o Limite de Crédito Mensal e o Limite Mensal Disponível — valor por mês que já considera o valor bruto (valor da venda + juros).',
          paragraphs: [
            'A última etapa do formulário do Multicrediário é apenas a Conclusão, onde a financeira exibe o resultado da análise de crédito.',
            'Quando o cadastro é aprovado, o sistema retorna o limite em base mensal. Nessa financeira, o limite mensal considera o valor bruto da compra — ou seja, o valor da venda somado aos juros, e não apenas o valor à vista.',
          ],
          example: {
            fields: [
              { label: 'Retorno na tela de conclusão', detail: 'Cadastro Aprovado com Sucesso.' },
              { label: 'Limite de Crédito Mensal', detail: 'R$ 2.176,55 (teto mensal total aprovado para o cliente).' },
              { label: 'Limite Mensal Disponível', detail: 'R$ 2.176,55 (margem mensal disponível no momento).' },
            ],
            result: 'O valor mensal da operação — considerando o valor bruto (valor da venda + juros) — precisa caber no Limite Mensal Disponível exibido (R$ 2.176,55 neste exemplo).',
          },
          callouts: [
            {
              tone: 'success',
              title: 'Atenção ao valor bruto (venda + juros)',
              text: 'Sempre verifique o Limite Mensal Disponível considerando o valor da venda já acrescido dos juros (valor bruto), e não somente o valor líquido da mercadoria.',
            },
          ],
        },
      ],
    },
  ],
};
