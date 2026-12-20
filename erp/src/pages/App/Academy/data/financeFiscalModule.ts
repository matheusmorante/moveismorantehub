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
          relations: {
            root: 'Operação de venda',
            items: [
              { icon: 'bi-receipt', label: 'NFC-e 65', detail: 'Varejo compatível para consumidor final dentro do Paraná, com total abaixo de R$ 200 mil. Pode ser retirada ou entrega, com os demais dados corretos.' },
              { icon: 'bi-file-earmark-text', label: 'NF-e 55', detail: 'Revenda, operação interestadual, total a partir de R$ 200 mil ou exigência fiscal especial. Uma entrega em Santa Catarina é um exemplo de operação interestadual.' },
            ],
          },
          callouts: [
            {
              tone: 'warning',
              title: 'Regra do guia oficial',
              text: 'Registre sempre o que vai acontecer de verdade. Empresa também pode ser consumidora final quando compra para uso próprio — pergunte pela finalidade real.',
            },
          ],
        },
        {
          id: 'fin-m-2',
          badge: 'Os 4 filtros',
          title: 'Confira as quatro condições antes de emitir',
          flow: {
            title: 'Venda normal de varejo no Paraná',
            nodes: [
              { id: 'f1', label: 'Finalidade', detail: 'Uso próprio ou revenda?' },
              { id: 'f2', label: 'Destino', detail: 'Paraná ou outro estado?' },
              { id: 'f3', label: 'Valor total', detail: 'Abaixo de R$ 200 mil?' },
              { id: 'f4', label: 'Exigência especial', detail: 'Há crédito fiscal ou outra exigência?' },
            ],
            decision: {
              question: 'Em qual situação a venda se encaixa?',
              branches: [
                { condition: 'Varejo elegível', target: 'NFC-e 65', detail: 'Uso próprio no Paraná, abaixo de R$ 200 mil, sem exigência especial e com os dados corretos.', tone: 'success' },
                { condition: 'Fora dos limites', target: 'NF-e 55', detail: 'Revenda, entrega em outra UF ou total a partir de R$ 200 mil.', tone: 'primary' },
                { condition: 'Exige conferência', target: 'Valide antes de emitir', detail: 'Retirada no PR com destino a outro estado, contribuinte, crédito fiscal ou tributação fora do padrão.', tone: 'warning' },
              ],
            },
          },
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
          title: 'O que muda em cada limite de valor?',
          relations: {
            root: 'Condições da venda',
            items: [
              { icon: 'bi-person-vcard', label: 'Retirada presencial · R$ 10 mil', detail: 'A partir desse valor, informe CPF ou CNPJ. Abaixo do limite, a identificação pode ser opcional, salvo solicitação do cliente.' },
              { icon: 'bi-truck', label: 'Entrega ou venda não presencial · Qualquer valor', detail: 'Informe CPF ou CNPJ e endereço. O CEP é opcional, mas precisa ser válido quando informado.' },
              { icon: 'bi-receipt', label: 'Modelo da nota · R$ 200 mil', detail: 'A partir desse valor, emita NF-e 55 em vez de NFC-e 65.' },
            ],
          },
          callouts: [
            {
              tone: 'danger',
              title: 'Nunca falseie retirada',
              text: 'Mesmo em entrega gratuita, marque Entrega. Nunca escolha Retirada para evitar CPF/CNPJ ou endereço.',
            },
          ],
        },
        {
          id: 'fin-lt-2',
          badge: 'Transporte e correção fiscal',
          title: 'Quem faz o transporte da mercadoria?',
          relations: {
            root: 'Modalidade de transporte',
            items: [
              { icon: 'bi-truck', label: 'Própria empresa', detail: 'A frota da loja faz a entrega.' },
              { icon: 'bi-building', label: 'Terceiro contratado', detail: 'Informe a transportadora real e quem paga o frete. Pode ser remetente, destinatário ou terceiro.' },
              { icon: 'bi-bag', label: 'Retirada pelo cliente', detail: 'Na NFC-e 65, a nota sai sem transporte informado.' },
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
          relations: {
            root: 'Financeiro',
            items: [
              { icon: 'bi-box-arrow-up-right', label: 'Contas a pagar', detail: 'Para conferir uma cobrança do fornecedor, pesquise pela descrição ou pelo credor. Veja o vencimento, o valor e o status.' },
              { icon: 'bi-box-arrow-in-down-left', label: 'Contas a receber', detail: 'Para localizar um valor devido à loja, pesquise pela descrição ou pelo cliente. Confira o vencimento e o status da conta.' },
              { icon: 'bi-arrow-left-right', label: 'Movimentações', detail: 'Para consultar o histórico de entradas e saídas, escolha o mês, procure a descrição e refine pela categoria.' },
            ],
          },
          callouts: [{ tone: 'info', title: 'Se o menu estiver bloqueado', text: 'O selo Beta pode aparecer para outros perfis. A consulta pelo menu exige um perfil de administrador.' }],
        },
        {
          id: 'fin-ri-situacao',
          badge: 'Leitura da conta',
          title: 'Vencimento e pagamento são a mesma coisa?',
          subtitle: 'O vencimento informa a data prevista. O status mostra a situação registrada no ERP.',
          example: {
            fields: [
              { label: 'Fornecedor', detail: 'A parcela do fornecedor vence hoje e está Pendente. A data sozinha não confirma que a loja pagou a conta.' },
              { label: 'Cliente', detail: 'Na conta de um cliente, o status Recebido indica que o recebimento já foi registrado.' },
              { label: 'Histórico', detail: 'Para localizar o lançamento, a administração consulta o mês e a descrição em Movimentações.' },
            ],
            result: 'Na consulta, a equipe distingue um compromisso pendente de um recebimento registrado sem alterar nenhuma conta.',
          },
        },
      ],
    },
  ],
};
