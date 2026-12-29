import { inventoryExample, receiptExample } from './workedExamples';
import { damageAtWarehouse } from './sharedLessonContent';
import { inboundQuickProductWalkthrough, productRegistrationLesson } from './productRegistrationLesson';
import type { AcademyModule } from '../types';
import actionsImage from '../images/16-menus-de-acoes.png';
import selectionImage from '../images/15-selecionar-etiquetas.png';

const receiptMenu = {
  src: actionsImage, width: 560, height: 290,
  alt: 'À direita, o menu de um recebimento com status Recebido. A impressão de etiquetas é a primeira opção.',
};
const labelSelection = {
  src: selectionImage, width: 672, height: 398,
  alt: 'Dois guarda-roupas e uma mesa selecionados. O rodapé indica três etiquetas no total.',
};

export const stockModule: AcademyModule = {
  id: 'estoque-inventario',
  title: 'Estoque e inventário',
  subtitle: 'Conferência da carga, recebimentos, etiquetas e contagem',
  description:
    'Da chegada da carga à conferência do saldo, veja como registrar recebimentos, vincular produtos, emitir etiquetas e resolver divergências.',
  icon: 'bi-box-seam-fill',
  accentBgClass: 'bg-emerald-50 dark:bg-emerald-900/30',
  accentTextClass: 'text-emerald-700 dark:text-emerald-400',
  resourceLink: {
    label: 'Abrir Guia Prático do Estoque (PDF ilustrado)',
    href: '/guias/guia-pratico-estoque.pdf',
    external: true,
  },
  lessons: [
    {
      id: 'est-caminho-carga',
      title: 'Chegada da carga e conferência física',
      summary: 'Confira a carga antes de dar entrada e identifique o caminho com ou sem nota fiscal.',
      durationMinutes: 4,
      topic: 'Chegada da carga',
      slides: [
        {
          id: 'est-cc-1',
          badge: 'Regra principal',
          title: 'Quando a mercadoria entra no saldo?',
          quickAnswer: 'A entrada ocorre ao confirmar o recebimento, depois da conferência física. Importar o XML ou confirmar um pedido de compra ainda não muda o saldo.',
          paragraphs: ['Importar a NF-e ou fazer um pedido de compra apenas registra o documento. A entrada acontece ao clicar em Confirmar recebimento, depois da conferência física.'],
          callouts: [
            { tone: 'danger', title: 'Houve divergência?', text: 'Cadastre toda NF destinada à empresa, mesmo com divergências. Resolva a diferença antes de confirmar. Nunca confirme unidades que não chegaram.' },
          ],
        },
        {
          id: 'est-cc-2',
          badge: 'Conferência física',
          title: 'Antes de escolher o tipo de recebimento',
          steps: [
            { label: 'Confira a empresa e o documento', detail: 'A NF deve ser destinada à Móveis Morante. Sem nota, compare a carga com o pedido, a etiqueta da caixa ou o catálogo do fornecedor.' },
            { label: 'Identifique a variação', detail: 'Compare nome, modelo, medida e cor.' },
            { label: 'Conte móveis completos', detail: 'Confira todos os volumes. Várias caixas de um único móvel contam como uma unidade.' },
            { label: 'Registre as diferenças', detail: 'Anote faltas, sobras, trocas ou avarias. Avise o responsável antes de lançar.' },
          ],
        },
        {
          id: 'est-cc-caminho',
          badge: 'Entrada no estoque',
          title: 'Qual caminho usar para dar entrada?',
          flow: {
            title: 'Da conferência ao recebimento',
            nodes: [{ id: 's1', label: 'Conclua a conferência física', detail: 'Resolva eventuais divergências antes de confirmar.', icon: 'bi-box-seam' }],
            decision: {
              question: 'A carga veio com nota fiscal?',
              branches: [
                { condition: 'Com NF', target: 'Abra a NF de entrada', detail: 'Obtenha o XML completo, confira os vínculos e clique em Gerar recebimento.', tone: 'primary' },
                { condition: 'Sem NF', target: 'Abra Recebimentos', detail: 'Escolha Sem nota fiscal. O pedido de compra serve para conferência. A opção Com pedido de compra está em beta e indisponível.', tone: 'warning' },
              ],
            },
            caption: 'Em ambos os caminhos, só Confirmar recebimento altera o saldo.',
          },
        },
      ],
    },
    {
      id: 'est-nfe-entrada',
      title: 'NF-e de entrada e importação do XML',
      summary: 'Como localizar notas, interpretar status, importar o XML completo e evitar duplicidade.',
      durationMinutes: 5,
      topic: 'NF-e e vínculos',
      slides: [
        {
          id: 'est-nf-1',
          badge: 'Status da nota',
          title: 'O que fazer com o aviso da NF de entrada?',
          subtitle: 'Confira o período e pesquise a nota com pelo menos três caracteres antes de importar. Se ela já aparecer, consulte a situação da própria nota.',
          table: {
            columns: ['O que aparece', 'Próximo passo'],
            rows: [
              ['NF incompleta', 'Use Obter XML para completar a nota ou corrigir itens zerados com o arquivo oficial. Após a Ciência automática, a busca do XML completo pode levar até 90 dias.'],
              ['Vinculações Pendentes', 'Abra Gerenciar vínculos e confira o fornecedor e cada item.'],
              ['Vinculação não se aplica', 'Para fornecedor exclusivo de Salvados, o sistema não gera recebimento pela nota.'],
              ['Disponível', 'Confira itens e vínculos antes de gerar o recebimento. O saldo só muda na confirmação.'],
            ],
          },
          link: { label: 'Abrir NF de entrada', to: '/estoque/notas-fiscais-entrada' },
        },
        {
          id: 'est-nf-2',
          badge: 'Importação do XML',
          title: 'Quando usar Importar ou Obter XML?',
          quickAnswer: 'Se a nota já consta como incompleta, use Obter XML. Para uma nota ausente da lista, use Importar. Tenha o XML oficial da NF-e em mãos.',
          subtitle: 'Baixe o XML oficial no Portal da NF-e. Uma foto ou um PDF do DANFE não carrega os produtos.',
          table: {
            columns: ['Situação', 'Caminho no ERP'],
            rows: [
              ['Nota ausente da lista', 'Nos três pontos, escolha Importar. Também é possível arrastar o XML sobre a lista até aparecer o painel azul.'],
              ['Nota já cadastrada e incompleta', 'Na própria nota, selecione Obter XML. Confira se a chave do arquivo corresponde à da nota.'],
            ],
          },
          paragraphs: ['A nota cadastrada permanece no histórico. Importar o XML completo da mesma chave atualiza os dados fiscais e preserva os vínculos e a situação do recebimento.'],
          callouts: [
            {
              tone: 'warning',
              title: 'Ciência sem confirmação',
              text: 'Se aparecer “Comunicação sem confirmação”, consulte o Histórico Fiscal antes de repetir. O envio pode já ter sido processado pela SEFAZ.',
            },
          ],
        },
      ],
    },
    {
      id: 'est-vinculos-cadastro',
      title: 'Vínculos de produtos, cadastro rápido e composição',
      summary: 'Associe fornecedor e itens corretamente e saiba escolher entre Simples, Variação e Composto.',
      durationMinutes: 6,
      topic: 'NF-e e vínculos',
      slides: [
        {
          id: 'est-vc-1',
          badge: 'Gerenciar vínculos',
          title: 'Como vincular o fornecedor e os produtos da nota?',
          steps: [
            { label: 'Confira o fornecedor pelo CNPJ', detail: 'O ERP reaproveita o cadastro do emitente. Se precisar trocar o fornecedor, desvincule antes os produtos associados.' },
            { label: 'Compare a descrição de cada linha', detail: 'Digite ao menos três caracteres. Único mostra até cinco variações e Composto mostra até cinco produtos compostos. Confira modelo, cor e medida antes de escolher.' },
            { label: 'Revise as exceções e aguarde o salvamento', detail: 'Use “Não se aplica” para linhas que ficam fora do estoque, como um kit de parafusos de consumo ou um item de Salvados.' },
          ],
          callouts: [
            { tone: 'warning', title: 'O vínculo vale para outras notas', text: 'A escolha se aplica às notas com o mesmo fornecedor e código completo. O XML, os custos e os recebimentos anteriores permanecem como estavam.' },
          ],
        },
        {
          id: 'est-vc-2',
          badge: 'Cadastro rápido',
          title: 'Simples, Variação ou Composto?',
          walkthrough: inboundQuickProductWalkthrough,
          table: {
            columns: ['O que chegou', 'Qual cadastro usar'],
            rows: [
              ['Item independente', 'Novo produto simples. Uma luminária sem outras versões continua simples, mesmo com várias unidades.'],
              ['Outra cor ou medida', 'Nova variação de um produto existente. O produto pai já existe para esse fornecedor. Se o NCM for diferente, confira as três opções.'],
              ['Conjunto', 'Novo produto composto. Informe ao menos duas peças distintas e as quantidades. Não use para cor ou medida.'],
            ],
          },
          callouts: [
            {
              tone: 'info',
              title: 'Pesquise antes de criar',
              text: 'No Cadastro rápido (disponível só no modo Único), o produto nasce ativo para uso interno, oculto do catálogo e com saldo zero até confirmar o recebimento.',
            },
          ],
        },
        {
          id: 'est-vc-3',
          badge: 'Liberação do recebimento',
          title: 'Quando “Gerar recebimento” fica liberado?',
          checklist: [
            { id: 'chk-est-nf-1', label: 'O XML da nota está completo e mostra todos os produtos.' },
            { id: 'chk-est-nf-2', label: 'O fornecedor está associado ao cadastro correto (origem Normal).' },
            { id: 'chk-est-nf-3', label: 'Todos os itens estão vinculados ou marcados como “Não se aplica”.' },
            { id: 'chk-est-nf-4', label: 'O sistema terminou de salvar os vínculos e a NF ainda não foi recebida.' },
          ],
        },
      ],
    },
    productRegistrationLesson,
    {
      id: 'est-recebimentos',
      title: 'Recebimentos, custos e frete fora da nota',
      summary: 'Como registrar entrada com ou sem NF, anexar comprovantes e evitar duplicidade.',
      durationMinutes: 6,
      topic: 'Recebimentos e etiquetas',
      slides: [
        {
          id: 'est-rec-1',
          badge: 'Origem do recebimento',
          title: 'Quais dados você precisa informar?',
          paragraphs: ['A opção Com pedido de compra (Beta) está indisponível. Use o pedido apenas para a conferência física.'],
          table: {
            columns: ['Origem do recebimento', 'O que preencher'],
            rows: [
              ['Com nota fiscal de entrada', 'Clique em Gerar recebimento na NF ou selecione a nota disponível. Consulte os itens e custos e informe só as despesas externas à nota.'],
              ['Sem nota fiscal', 'Selecione fornecedor, data de chegada, produtos, variações, quantidades e custo unitário. Anexe até cinco PDFs ou imagens, como a foto do pedido.'],
            ],
          },
          link: { label: 'Abrir Recebimentos', to: '/estoque/recebimentos' },
        },
        {
          id: 'est-rec-2',
          badge: 'Data, frete e despesas',
          title: 'Confira custos sem duplicar',
          bullets: [
            'Use sempre a data de chegada da mercadoria, não a data de emissão da nota.',
            'Informe frete e outras despesas cobradas fora da NF em % ou R$ — o sistema rateia entre os itens.',
            'Na alteração de um recebimento com NF já salvo, apenas data e observações podem ser editadas.',
          ],
        },
        {
          id: 'est-rec-rateio',
          badge: 'Exemplo de rateio',
          title: 'Quanto custa cada unidade com o frete?',
          subtitle: 'Chegaram 10 unidades a R$ 100,00 cada. O fornecedor cobrou R$ 100,00 de frete fora da nota.',
          example: {
            fields: [
              { label: 'Produtos', detail: '10 unidades × R$ 100,00 = R$ 1.000,00.' },
              { label: 'Frete por unidade', detail: 'R$ 100,00 ÷ 10 = R$ 10,00.' },
              { label: 'Custo total', detail: 'R$ 1.000,00 em produtos + R$ 100,00 de frete = R$ 1.100,00.' },
            ],
            result: 'R$ 1.100,00 ÷ 10 = R$ 110,00 por unidade com o frete.',
          },
        },
        {
          id: 'est-rec-3',
          badge: 'Confirmação única',
          title: 'Clique em Confirmar recebimento uma vez e aguarde',
          flow: {
            title: 'Confirmação e conferência do saldo',
            nodes: [
              { id: 'rascunho', label: 'Rascunho', detail: 'O saldo ainda não mudou.' },
              { id: 'confirmar', label: 'Confirmar recebimento', detail: 'Aguarde sem fechar a tela.', tone: 'primary' },
            ],
            decision: {
              question: 'O sistema confirmou a entrada?',
              branches: [
                { condition: 'Recebido', target: 'Confira Movimentações', detail: 'Verifique a entrada. Se for preciso corrigir, use a alteração ou o estorno.', tone: 'success' },
                { condition: 'Sem mensagem', target: 'Consulte a lista antes de repetir', detail: 'Duplicar e confirmar a mesma carga dobra o saldo. Só duplique para uma nova entrega.', tone: 'warning' },
              ],
            },
          },
          paragraphs: ['O status Estornado não libera a NF para outro recebimento. Desfazer estorno reativa a entrada.'],
        },
        receiptExample,
      ],
    },
    {
      id: 'est-etiquetas',
      title: 'Etiquetas de identificação e múltiplos volumes',
      summary: 'Identifique cada móvel completo, evite duplicatas na impressão e etiquete as unidades já vendidas.',
      durationMinutes: 4,
      topic: 'Recebimentos e etiquetas',
      slides: [
        {
          id: 'est-etq-1',
          badge: 'Regra dos volumes',
          title: 'Quantas etiquetas vão em um móvel com três caixas?',
          quickAnswer: 'Uma etiqueta de identificação por móvel completo. Confira todas as caixas e cole no volume 1 ou no volume principal definido pela equipe.',
          paragraphs: ['Confira se as caixas 1, 2 e 3 pertencem ao mesmo guarda-roupa. Juntas, elas contam como uma unidade no estoque e recebem uma etiqueta. Cole no volume 1 ou no volume principal combinado pela equipe.'],
          callouts: [
            { tone: 'warning', title: 'Evite duplicar a identificação', text: 'Cada impressão gera uma identificação nova. Se já imprimiu pela NF-e, não repita pelo recebimento. Mantenha juntos os volumes de cada unidade.' },
          ],
        },
        {
          id: 'est-etq-2',
          badge: 'Impressão de etiquetas',
          title: 'Onde abrir a impressão e qual modo escolher?',
          paragraphs: [
            'No ERP, abra os três pontos da nota vinculada ou do recebimento com status Recebido. No app, use os três pontos do recebimento com esse status.',
          ],
          walkthrough: {
            title: 'Como preparar etiquetas pelo recebimento no ERP',
            steps: [
              {
                image: receiptMenu, highlight: { x: 303, y: 55, width: 210, height: 48 },
                label: 'Clique em “Imprimir etiquetas de identificação”',
                detail: 'Use o menu do recebimento à direita. A opção exige permissão de impressão e produtos vinculados.',
              },
              {
                image: labelSelection, highlight: { x: 15, y: 200, width: 40, height: 108 },
                label: 'Confira quais produtos estão marcados',
                detail: 'Clique na linha para incluir ou retirar um produto. Se todos os itens certos já estão marcados, mantenha a seleção.',
              },
              {
                image: labelSelection, highlight: { x: 512, y: 205, width: 122, height: 98 },
                label: 'Ajuste as quantidades com − e +',
                detail: 'Conte móveis completos. Neste exemplo, dois guarda-roupas e uma mesa precisam de três etiquetas.',
              },
              {
                image: labelSelection, highlight: { x: 401, y: 337, width: 238, height: 40 },
                label: 'Clique em “Imprimir Etiquetas”',
                detail: 'Confira o total no rodapé antes de clicar. O ERP abre a tela de impressão com os itens escolhidos.',
              },
            ],
          },
          table: {
            columns: ['Modo de impressão', 'Como funciona'],
            rows: [
              ['Impressão normal', 'Clique em Imprimir para abrir a janela do dispositivo. A etiqueta contém nome do cadastro, SKU e código QR, sem foto.'],
              ['Impressão avançada (Beta)', 'Em Estoque → Etiquetas → Preços (tela Etiquetas de Preço), conecte a estação no computador da loja. Com o status Online, a fila compartilhada envia a etiqueta para a impressora configurada.'],
            ],
          },
          link: { label: 'Abrir Etiquetas de identificação', to: '/estoque/etiquetas?category=identificacao' },
        },
        {
          id: 'est-etq-venda-agendada',
          badge: 'Separação da venda',
          title: 'Identifique a unidade separada para o cliente',
          paragraphs: [
            'Antes de colar a etiqueta da venda, leia a descrição impressa na caixa e confira se o produto e a variação correspondem ao pedido. Escreva o nome do cliente e o dia/mês da retirada ou entrega daquele item e cole na caixa certa.',
          ],
          link: {
            label: 'Ver também como etiquetar a peça do mostruário',
            to: '/academia?tema=vendas&topico=ven-passo-a-passo&slide=ven-pp-etiqueta-venda',
          },
        },
      ],
    },
    {
      id: 'est-compras-inventario',
      title: 'Pedidos de compra e contagem de inventário',
      summary: 'Como registrar o combinado com fornecedor e os 4 modos de inventário sem zerar saldos por engano.',
      durationMinutes: 6,
      topic: 'Compras e inventário',
      slides: [
        {
          id: 'est-ci-1',
          badge: 'Pedido de compra',
          title: 'Como registrar uma compra com o fornecedor?',
          steps: [
            { label: 'Abra um pedido', detail: 'Em Estoque, abra Pedidos de compra. Selecione Novo pedido nos três pontos e escolha o fornecedor antes de incluir os itens.' },
            { label: 'Revise os valores', detail: 'Confira quantidade, custo base, desconto, IPI e frete. Nos campos com duas casas decimais, digitar 1234 resulta em 12,34. Confira se o campo indica % ou R$.' },
            { label: 'Salve ou confirme', detail: 'Se faltarem dados, mantenha o rascunho. Quando o pedido refletir o combinado com o fornecedor, use Confirmar Pedido.' },
          ],
          callouts: [
            { tone: 'warning', title: 'A mercadoria chegou?', text: 'A confirmação do pedido e o status Atendido ainda deixam o saldo inalterado. Confira a carga e registre a entrada em Recebimentos.' },
          ],
          link: { label: 'Abrir Pedidos de compra', to: '/estoque/pedidos-compra' },
        },
        {
          id: 'est-ci-2',
          badge: '4 modos de inventário',
          title: 'Escolha o escopo certo antes de contar',
          table: {
            columns: ['Modo de inventário', 'O que será contado'],
            rows: [
              ['Geral', 'Todos os itens ativos começam em Contado 0. Use o scanner ou o cartão do fornecedor.'],
              ['Livre', 'Inicie as etapas dos fornecedores que serão contados. As demais ficam fora da revisão.'],
              ['Produto', 'Escolha um produto pai ativo para contar suas variações ativas.'],
              ['Fornecedor', 'Inclua apenas os itens de um fornecedor.'],
            ],
          },
          callouts: [
            {
              tone: 'warning',
              title: 'O que fica fora do inventário',
              text: 'Produtos compostos, de teste, Salvados (mostram “-” em Estoque) e Usados ficam fora da contagem.',
            },
          ],
        },
        {
          id: 'est-ci-impacto',
          title: 'Por que conferir a cor se o total de cadeiras está certo?',
          subtitle: 'O ERP mostra duas cadeiras brancas e uma cinza. No depósito há uma branca e duas cinza. O total é três nos dois casos.',
          impact: {
            title: 'Um cliente quer duas cadeiras brancas',
            scenarios: [
              {
                label: 'A equipe confere só o total',
                events: [
                  'O saldo indica duas brancas e a loja combina a entrega do par.',
                  'Na separação, a equipe encontra apenas uma cadeira branca.',
                  'A loja precisa rever o combinado com o cliente.',
                ],
              },
              {
                label: 'A equipe confere cada cor',
                events: [
                  'A recontagem confirma uma branca e duas cinza.',
                  'A pessoa autorizada revisa os ajustes de −1 branca e +1 cinza e conclui o inventário.',
                  'Antes de fechar a venda, o atendente sabe que só a cor cinza forma um par.',
                ],
              },
            ],
          },
        },
        {
          id: 'est-ci-3',
          badge: 'Conferência da contagem',
          title: 'Como interpretar um ajuste positivo ou negativo?',
          quickAnswer: 'Ajuste é Contado menos Sistema. Registre em Contado a quantidade física de cada variação. Em caso de dúvida, use Voltar para contagem antes de concluir.',
          subtitle: 'Em Contado, informe quantas unidades encontrou. O ERP calcula Ajuste subtraindo Sistema de Contado. O total “Quantidades contadas” soma unidades físicas.',
          chart: {
            title: 'Quanto o saldo muda em cada caso',
            unit: 'units',
            values: [
              { label: 'Sistema 2, contado 1', value: -1 },
              { label: 'Sistema 3, contado 3', value: 0 },
              { label: 'Sistema −2, contado 0', value: 2 },
            ],
            caption: 'O sinal indica se o saldo diminui ou aumenta. No último caso, o ajuste de +2 leva o saldo de −2 a zero, mesmo sem chegada de mercadoria.',
          },
          callouts: [
            { tone: 'danger', title: 'Zero também precisa de conferência', text: 'No modo Geral, deixar Contado 0 pode zerar o saldo. Se houver dúvida, use Voltar para contagem e reconte. A pessoa autorizada deve concluir na mesma conta que iniciou a confirmação.' },
          ],
          link: { label: 'Abrir Inventário', to: '/estoque/inventarios' },
        },
        inventoryExample,
      ],
    },
    {
      id: 'est-movimentacoes-avarias',
      title: 'Movimentações, avarias e conferência final',
      summary: 'Leitura do histórico, o que fazer diante de avarias e conferência final do estoque.',
      durationMinutes: 5,
      topic: 'Auditoria e ocorrências',
      slides: [
        {
          id: 'est-ma-1',
          badge: 'Movimentações',
          title: 'Qual movimentação explica a mudança no saldo?',
          subtitle: 'Em Estoque, abra Movimentações e filtre por produto e período. Escolha Todos para pesquisar em qualquer data. Confira a variação e a situação do movimento.',
          table: {
            columns: ['Movimentação efetivada', 'Efeito no saldo'],
            rows: [
              ['Entrada', 'Acrescenta unidades, como na confirmação de um recebimento.'],
              ['Saída', 'Retira unidades, como na venda agendada de um produto cadastrado.'],
              ['Ajuste', 'Corrige a quantidade após uma contagem ou um acerto autorizado. Confira o sinal da diferença.'],
            ],
          },
          callouts: [
            { tone: 'info', title: 'Se a situação for Estornada', text: 'O registro continua no histórico, mas deixou de afetar o saldo atual. Para corrigir um movimento, consulte o documento de origem. Mudar apenas o preço de um pedido preserva a quantidade.' },
          ],
          link: { label: 'Abrir Movimentações', to: '/estoque/movimentacoes' },
        },
        {
          id: 'est-ma-2',
          badge: 'Produtos avariados',
          title: 'O que fazer ao encontrar um produto avariado?',
          subtitle: 'Encontrar uma avaria não altera o saldo do estoque.',
          steps: [
            { label: 'Separe e identifique', detail: 'Retire a unidade com problema da área de venda/uso para não ser vendida como disponível.' },
            { label: 'Avise o responsável', detail: 'Informe produto, variação, quantidade, local e condição observada ao gerente do estoque ou gerente da loja (como o Lucas ou a Rosilene).' },
            { label: 'Aguarde orientação', detail: 'Não faça ajuste manual por conta própria. Peças separadas para reaproveitamento também não entram automaticamente no saldo.' },
          ],
        },
        {
          id: 'est-ma-reposicao',
          badge: 'Avaria no depósito',
          title: 'E se o móvel estava pronto para entrega?',
          flow: damageAtWarehouse,
        },
        {
          id: 'est-ma-3',
          badge: 'Conferência final do estoque',
          title: 'Antes de encerrar o expediente ou a carga',
          checklist: [
            { id: 'chk-est-1', label: 'Carga conferida com NF ou com pedido/etiqueta/catálogo.' },
            { id: 'chk-est-2', label: 'Quando há NF, o destinatário é a empresa certa e o XML traz todos os produtos.' },
            { id: 'chk-est-3', label: 'Na NF, cada item está vinculado ou marcado como “Não se aplica”.' },
            { id: 'chk-est-4', label: 'Quantidades correspondem aos móveis completos que chegaram.' },
            { id: 'chk-est-5', label: 'Custos, descontos, frete e outras despesas revisados sem duplicidade.' },
            { id: 'chk-est-6', label: 'Recebimento como Recebido e entrada conferida em Movimentações.' },
            { id: 'chk-est-7', label: 'Etiquetas impressas 1 vez por unidade e coladas no volume principal.' },
            { id: 'chk-est-8', label: 'Avarias separadas e comunicadas ao responsável.' },
          ],
        },
      ],
    },
  ],
};
