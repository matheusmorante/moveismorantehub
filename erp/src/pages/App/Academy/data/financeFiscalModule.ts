import type { AcademyModule } from '../types';

export const financeFiscalModule: AcademyModule = {
  id: 'financeiro-fiscal',
  title: 'Financeiro e fiscal',
  subtitle: 'Notas, identificação e consulta de contas',
  description:
    'Consulte o guia de notas de saída, os dados de transporte e a localização das contas no Financeiro.',
  icon: 'bi-wallet2',
  accentBgClass: 'bg-indigo-50 dark:bg-indigo-900/30',
  accentTextClass: 'text-indigo-600 dark:text-indigo-400',
  lessons: [
    {
      id: 'fin-modelo-55-65',
      title: 'Qual nota emitir: NFC-e 65 ou NF-e 55?',
      summary: 'Confira a finalidade da compra, o destino, o valor e as exigências especiais da venda.',
      durationMinutes: 5,
      topic: 'Fiscal de saída',
      slides: [
        {
          id: 'fin-m-1',
          badge: 'Modelos de nota',
          title: 'Qual documento corresponde à venda?',
          quickAnswer: 'NFC-e 65 para consumidor final no Paraná, abaixo de R$ 200 mil e sem exigência especial. NF-e 55 para revenda, outro estado, a partir de R$ 200 mil ou exigência fiscal específica.',
          subtitle: 'Comece pela finalidade da compra. Uma empresa que compra um móvel para uso próprio também pode ser consumidora final.',
          flow: {
            title: 'Escolha entre NFC-e 65 e NF-e 55 na venda normal',
            nodes: [],
            decision: {
              question: 'Consumidor final no Paraná, abaixo de R$ 200 mil e sem exigência fiscal especial?',
              branches: [
                { condition: 'Sim', target: 'NFC-e 65', detail: 'Varejo para uso próprio no Paraná (retirada ou entrega), com os dados exigidos para a modalidade.', tone: 'success' },
                { condition: 'Não', target: 'NF-e 55', detail: 'Revenda, operação interestadual, total fiscal a partir de R$ 200 mil ou exigência fiscal específica.', tone: 'primary' },
              ],
            },
          },
          callouts: [
            { tone: 'warning', title: 'Atenção ao destino real', text: 'Se o cliente retirar no Paraná e levar para outro estado como parte da venda combinada, confirme o destino e a regra aplicável com a gerência. Uma operação interestadual exige matriz fiscal aprovada.' },
          ],
        },
        {
          id: 'fin-m-2',
          badge: 'Conferência antes da emissão',
          title: 'Quais informações podem mudar a escolha da nota?',
          checklist: [
            { id: 'fin-finalidade', label: 'Finalidade da compra confirmada com o cliente. O móvel é para uso próprio ou para revenda?' },
            { id: 'fin-destino', label: 'Modalidade e destino real conferidos. Onde o cliente vai receber ou retirar a mercadoria?' },
            { id: 'fin-valor', label: 'Total fiscal revisado, inclusive se a venda atingir exatamente R$ 200 mil.' },
            { id: 'fin-exigencia', label: 'Situação do comprador e exigências especiais verificadas, como inscrição estadual ou pedido de crédito fiscal.' },
          ],
          callouts: [
            { tone: 'warning', title: 'Quando consultar a gerência', text: 'Se houver indicação de contribuinte de ICMS, inscrição estadual, pedido de crédito ou tributação fora do padrão, valide a operação com a gerência antes de emitir.' },
          ],
        },
      ],
    },
    {
      id: 'fin-limites-transporte',
      title: 'Identificação, transporte e correção da nota',
      summary: 'Quando CPF/CNPJ e endereço são obrigatórios e como corrigir nota emitida.',
      durationMinutes: 4,
      topic: 'Fiscal de saída',
      slides: [
        {
          id: 'fin-lt-1',
          badge: 'Identificação e modelo',
          title: 'O que muda em R$ 10 mil e em R$ 200 mil?',
          quickAnswer: 'Na retirada presencial com NFC-e, a identificação é obrigatória a partir de R$ 10 mil. A partir de R$ 200 mil, a venda exige NF-e 55. Entrega exige identificação e endereço em qualquer valor.',
          table: {
            columns: ['Operação', 'Identificação e endereço'],
            rows: [
              ['NFC-e com retirada presencial', 'Abaixo de R$ 10 mil, o CPF ou CNPJ pode ser dispensado se o cliente não solicitar identificação. A partir de R$ 10 mil, informe o documento.'],
              ['NFC-e com entrega ou venda não presencial', 'Em qualquer valor, informe CPF ou CNPJ e endereço. O CEP é opcional e deve ser válido quando informado.'],
              ['NF-e 55 na venda normal nacional', 'Informe CPF ou CNPJ e endereço do destinatário, inclusive na retirada. A partir de R$ 200 mil, o modelo 55 é obrigatório.'],
            ],
          },
          cards: {
            title: 'A mesma compra de R$ 569,00 no Paraná, elegível para NFC-e',
            items: [
              { label: 'Retirada presencial', detail: 'O comprador não pediu identificação. Nessa situação, o CPF pode ficar em branco.' },
              { label: 'Entrega com frete grátis', detail: 'Registre Entrega e informe o CPF e o endereço do comprador. Mesmo com frete de R$ 0,00, nunca marque Retirada para dispensar esses dados.' },
            ],
          },
        },
        {
          id: 'fin-lt-2',
          badge: 'Transporte e correção fiscal',
          title: 'Quem faz o transporte da mercadoria?',
          table: {
            columns: ['Modalidade de transporte', 'O que registrar'],
            rows: [
              ['Própria empresa', 'A frota da loja faz a entrega.'],
              ['Terceiro contratado', 'Informe a transportadora real e quem paga o frete. Pode ser remetente, destinatário ou terceiro.'],
              ['Retirada pelo cliente', 'Na NFC-e 65, a nota sai sem transporte informado.'],
            ],
          },
          callouts: [
            {
              tone: 'danger',
              title: 'Correção de nota emitida',
              text: 'O MoranteHub não utiliza Carta de Correção Eletrônica (CC-e). Confira a elegibilidade da nota para cancelamento fiscal ou estorno fiscal direto da NF.',
            },
          ],
          link: { label: 'Abrir NF de saída', to: '/fiscal-documents' },
        },
      ],
    },
    {
      id: 'fin-rotina-interna',
      title: 'Como consultar contas e movimentações',
      summary: 'O Financeiro está em fase beta, com acesso restrito a administradores. Veja onde consultar um compromisso, um recebimento ou um lançamento.',
      durationMinutes: 3,
      topic: 'Financeiro',
      slides: [
        {
          id: 'fin-ri-1',
          badge: 'Consultas no ERP',
          title: 'Onde consultar as contas da loja?',
          quickAnswer: 'No Financeiro, administradores consultam cobranças de fornecedores em Contas a pagar e valores de clientes em Contas a receber. O histórico fica em Movimentações.',
          table: {
            columns: ['Tela do Financeiro', 'Como consultar'],
            rows: [
              ['Contas a pagar', 'Para conferir uma cobrança do fornecedor, pesquise pela descrição ou pelo credor. Veja o vencimento, o valor e o status.'],
              ['Contas a receber', 'Para localizar um valor devido à loja, pesquise pela descrição ou pelo cliente. Confira o vencimento e o status da conta.'],
              ['Movimentações', 'Para consultar o histórico de entradas e saídas, escolha o mês, procure a descrição e refine pela categoria.'],
            ],
          },
          callouts: [{ tone: 'info', title: 'Se o menu estiver bloqueado', text: 'O selo Beta pode aparecer para outros perfis. A consulta pelo menu exige um perfil de administrador.' }],
        },
        {
          id: 'fin-ri-situacao',
          badge: 'Leitura da conta',
          title: 'A conta vence hoje. Como saber se já foi paga?',
          subtitle: 'A data mostra quando a conta vence. Para conferir o que já foi registrado, consulte o status.',
          example: {
            fields: [
              { label: 'Na manhã de 24/12', detail: 'Uma parcela do fornecedor vence em 24/12 e aparece como Pendente em Contas a pagar. A tela ainda não confirma o pagamento.' },
              { label: 'Depois do registro', detail: 'A mesma parcela passa a Pago. O vencimento continua em 24/12.' },
              { label: 'Conferência do lançamento', detail: 'Em Movimentações, a administração consulta o mês do pagamento, a descrição e o valor da saída.' },
            ],
            result: 'A parcela aparece como paga sem mudar a data de vencimento. Em Contas a receber, o status equivalente para um valor recebido de cliente é Recebido.',
          },
        },
      ],
    },
    {
      id: 'fin-fechamento-caixa',
      title: 'Fechamento de caixa e conferência de taxas',
      summary: 'Rotina diária de fechamento de caixa e conferência de taxas das maquininhas — aguardando definição interna.',
      durationMinutes: 2,
      topic: 'Financeiro',
      inPreparation: true,
      slides: [
        {
          id: 'fin-fc-1',
          badge: 'Em preparação',
          title: 'Rotina de fechamento de caixa aguarda definição interna',
          paragraphs: [
            'O passo a passo de conferência diária de caixa e batimento das taxas das maquininhas será publicado aqui após confirmação da administração.',
          ],
          callouts: [
            { tone: 'info', title: 'Enquanto isso', text: 'Siga a orientação da gerência no fechamento do expediente e consulte Contas a pagar, Contas a receber e Movimentações conforme a permissão do perfil.' },
          ],
        },
      ],
    },
  ],
};
