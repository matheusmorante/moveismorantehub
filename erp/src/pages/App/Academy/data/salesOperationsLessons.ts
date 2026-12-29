import type { AcademyLesson } from '../types';

export const salesOperationsLesson: AcademyLesson = {
  id: 'ven-operacoes-logistica',
  title: 'Operações, entrega, retirada e endereços',
  summary:
    'Entenda o que é cada operação da venda, por que um pedido pode ter várias operações, quando usar Retirada imediata ou Retirada agendada e como funciona o endereço diferente.',
  durationMinutes: 8,
  topic: 'Operações, agendamentos e documentos',
  slides: [
    {
      id: 'ven-op-conceito',
      badge: 'Etapa 4 · Logística',
      title: 'O que é uma operação no formulário de venda?',
      quickAnswer:
        'Uma operação é cada entrega ou retirada independente dentro da venda. Ela reúne modalidade, itens e quantidades, manuseio, endereço e frete (se entrega), agendamento, avisos e cobranças pendentes daquela etapa.',
      subtitle:
        'Na venda do ERP, a modalidade não fica mais travada no pedido inteiro. Ela é definida dentro de cada operação na etapa Logística.',
      paragraphs: [
        'Cada linha da lista Operações representa uma ida da equipe de entrega ou uma vinda do cliente para retirar. Ao clicar no lápis de edição ou em Adicionar operação, o ERP abre uma janela própria com até cinco subetapas: Modalidade, Itens, Endereço e frete (só para entrega), Agendamento e Avisos.',
        'Na lista da etapa Logística, os selos ajudam a conferir o estado de cada linha antes de avançar: Entrega ou Retirada, Retirada imediata, Falta preencher (quando há campo obrigatório em aberto) e Agendamento pendente.',
      ],
      graph: {
        title: 'Como a venda se divide em operações independentes',
        levels: [
          [{ id: 'venda', label: 'Pedido de venda' }],
          [
            { id: 'op1', label: 'Operação 1 (Entrega)' },
            { id: 'op2', label: 'Operação 2 (Retirada)' },
          ],
          [
            { id: 'agenda', label: 'Agenda e impressão por operação' },
            { id: 'cobranca', label: 'Pagamentos pendentes e avisos' },
          ],
        ],
        connections: [
          {
            from: 'venda',
            to: 'op1',
            detail: 'Recebe os itens, quantidades, manuseio, endereço, frete e data da entrega.',
          },
          {
            from: 'venda',
            to: 'op2',
            detail: 'Recebe os itens levados na loja, com agendamento ou Retirada imediata.',
          },
          {
            from: 'op1',
            to: 'agenda',
            detail: 'Aparece na Agenda na sua própria data e gera uma folha de operação exclusiva.',
          },
          {
            from: 'op1',
            to: 'cobranca',
            detail: 'Recebe os pagamentos pendentes daquela entrega e dispara avisos de cobrança só nela.',
          },
          {
            from: 'op2',
            to: 'agenda',
            detail: 'Se for agendada, aparece na data da retirada; se for Retirada imediata, conclui essa parte na hora.',
          },
        ],
      },
      link: { label: 'Abrir Pedidos de Venda', to: '/sales-order' },
    },
    {
      id: 'ven-op-multiplas',
      badge: 'Múltiplas operações',
      title: 'Por que uma mesma venda pode ter várias operações?',
      quickAnswer:
        'Use mais de uma operação quando os itens da mesma venda tiverem modalidades, datas, endereços ou cobranças diferentes. Assim o cliente fecha uma única compra e a equipe recebe instruções separadas para cada viagem ou retirada.',
      subtitle:
        'Clique em Adicionar operação na etapa Logística sempre que a venda não sair inteira no mesmo dia, no mesmo endereço ou da mesma forma.',
      cards: {
        title: 'Quatro situações reais para usar mais de uma operação',
        items: [
          {
            label: 'Parte retirada na hora e parte entregue depois',
            detail: 'O cliente leva duas cadeiras no carro agora (Operação 1 — Retirada imediata) e recebe a mesa em casa na sexta-feira (Operação 2 — Entrega).',
          },
          {
            label: 'Datas diferentes na mesma compra',
            detail: 'O balcão em estoque sai amanhã (Operação 1) e o guarda-roupa sob encomenda vai na semana seguinte (Operação 2).',
          },
          {
            label: 'Endereços diferentes no mesmo pedido',
            detail: 'Um móvel vai para a casa do comprador (Operação 1 — endereço do cliente) e outro vai de presente para a casa da mãe (Operação 2 — endereço diferente), com distância e frete próprios.',
          },
          {
            label: 'Mesmo produto dividido em quantidades',
            detail: 'Na venda de seis cadeiras, duas podem ficar na Operação 1 (retirada) e quatro na Operação 2 (entrega). O ERP bloqueia o excesso e avisa quando todas as unidades já foram alocadas.',
          },
        ],
      },
      bullets: [
        'Cada operação escolhe o próprio manuseio de cada produto e, quando houver montagem na entrega, define se o responsável é Nossa equipe ou Montador terceirizado.',
        'Os fretes das operações de entrega são somados automaticamente no total do pedido.',
        'Na etapa Pagamento, se houver pagamento com status Pendente, você escolhe em qual operação esse valor será cobrado.',
        'Na Agenda, no Cronograma e nas Ações Pós-Venda, cada operação aparece separada com seus próprios itens, horários e avisos.',
      ],
      callouts: [
        {
          tone: 'warning',
          title: 'Não deixe unidades fora das operações',
          text: 'Confira na coluna Itens da tabela Operações se todos os produtos e todas as quantidades da venda foram distribuídos corretamente antes de finalizar.',
        },
      ],
    },
    {
      id: 'ven-op-modalidades',
      badge: 'Modalidade',
      title: 'O que são Entrega e Retirada — e o que muda entre elas?',
      quickAnswer:
        'Entrega é quando a loja transporta o móvel até o endereço em Curitiba ou região metropolitana (exige endereço, distância, frete e os três avisos). Retirada é quando o cliente busca na loja, sem endereço nem frete.',
      subtitle:
        'A modalidade é a primeira subetapa de cada operação e define quais campos o ERP vai exigir a seguir.',
      table: {
        columns: ['Critério', 'Entrega vs. Retirada'],
        rows: [
          [
            'Quem leva o móvel',
            'Entrega: a equipe da Móveis Morante transporta até o endereço combinado. Retirada: o cliente ou alguém autorizado busca na loja ou no depósito.',
          ],
          [
            'Subetapa Endereço e frete',
            'Entrega: aparece e exige endereço completo (rua, número e cidade) e Distância KM maior que zero. Retirada: não aparece e o frete fica em R$ 0,00.',
          ],
          [
            'Frete grátis (< 5 km)',
            'Entrega: em Curitiba e região metropolitana, rota menor que 5 km tem frete R$ 0,00, mas continua sendo Entrega. Retirada: não há cálculo de rota.',
          ],
          [
            'Opções de programação',
            'Entrega: Agendar ou Agendar depois. Retirada: Agendar, Agendar depois ou Retirada imediata.',
          ],
          [
            'Subetapa Avisos',
            'Entrega: exige responder Sim ou Não às três perguntas (ligar antes, máquina de cartão, ligar ao chegar) e aceita instruções livres. Retirada: mostra apenas instruções específicas para a retirada.',
          ],
          [
            'Dados do cliente e documento',
            'Entrega: exige telefone, CPF/CNPJ e endereço completo para qualquer valor. Retirada presencial com NFC-e abaixo de R$ 10 mil: CPF/CNPJ é opcional se o cliente não solicitar (na NF-e 55 ou a partir de R$ 10 mil, informe documento).',
          ],
          [
            'Status ao concluir',
            'Entrega concluída aparece como Entregue. Retirada concluída aparece como Retirado.',
          ],
        ],
      },
      callouts: [
        {
          tone: 'warning',
          title: 'Frete grátis não vira Retirada',
          text: 'Mesmo quando a distância for menor que 5 km e o frete ficar R$ 0,00, mantenha a modalidade como Entrega. Nunca marque Retirada para pular endereço ou documento.',
        },
      ],
    },
    {
      id: 'ven-op-retirada-imediata',
      badge: 'Retirada imediata vs. Retirada',
      title: 'O que é Retirada imediata e quando usar Retirada agendada?',
      quickAnswer:
        'Marque Retirada imediata só quando o cliente leva o móvel na hora da venda. Se ele vai buscar mais tarde ou em outro dia, use Retirada com Agendar (ou Agendar depois, se ainda não definiu a data).',
      subtitle:
        'Dentro de uma operação de Retirada, a pergunta “Como será a programação?” decide se a saída já foi concluída no balcão ou se ainda precisa ficar reservada para depois.',
      flow: {
        title: 'Como escolher a programação de uma Retirada',
        nodes: [],
        decision: {
          question: 'Quando o cliente vai levar o móvel da loja?',
          branches: [
            {
              condition: 'Agora, no ato da venda',
              target: 'Retirada imediata',
              detail: 'O ERP grava a data e a hora atuais, dispensa escolher horário/alternativas e já conclui essa operação na hora.',
              tone: 'success',
            },
            {
              condition: 'Mais tarde ou em outro dia combinado',
              target: 'Agendar (Retirada)',
              detail: 'Defina data e horário. O pedido fica Agendado e entra na Agenda para a equipe separar e etiquetar a peça.',
              tone: 'primary',
            },
            {
              condition: 'Ainda não sabe o dia',
              target: 'Agendar depois',
              detail: 'A operação fica como Agendamento pendente até o cliente confirmar quando vem retirar.',
              tone: 'warning',
            },
          ],
        },
      },
      table: {
        columns: ['Programação na Retirada', 'Efeito no estoque, no status e na Agenda'],
        rows: [
          [
            'Retirada imediata',
            'Se todas as operações da venda forem retirada imediata, o pedido já finaliza como Retirado, dá baixa imediata nos itens cadastrados e não fica pendente na Agenda.',
          ],
          [
            'Retirada com Agendar',
            'Ao finalizar, dá baixa nos itens cadastrados, fica com status Agendado e aparece na Agenda na data marcada. Cole a etiqueta com nome do cliente e dia/mês na caixa ou peça reservada.',
          ],
          [
            'Retirada com Agendar depois',
            'Dá baixa nos itens cadastrados ao finalizar e fica como Agendado com selo Agendamento pendente até a definição da data.',
          ],
        ],
      },
      callouts: [
        {
          tone: 'info',
          title: 'Venda mista com Retirada imediata + Entrega',
          text: 'Se a Operação 1 for Retirada imediata e a Operação 2 for Entrega agendada para sexta-feira, o pedido continua Agendado até a entrega ser concluída. A Operação 1 aparece marcada como Retirada imediata para a equipe não carregá-la no caminhão.',
        },
      ],
    },
    {
      id: 'ven-op-endereco',
      badge: 'Endereço na operação',
      title: 'Usar endereço do cliente ou usar endereço diferente na operação?',
      quickAnswer:
        'Mantenha “Usar o mesmo endereço do cliente” quando a entrega for no endereço do cadastro. Escolha “Usar endereço diferente” quando aquela entrega específica for para outro local (presente, casa de parente ou obra), sem alterar o cadastro fixo do cliente.',
      subtitle:
        'Na subetapa Endereço e frete de qualquer operação de Entrega, cada viagem pode apontar para um destino independente.',
      table: {
        columns: ['Opção na operação', 'Quando usar e o que acontece'],
        rows: [
          [
            'Usar o mesmo endereço do cliente',
            'Opção padrão. Puxa o endereço principal do cadastro selecionado na etapa Cliente. Se o cadastro do cliente estiver desatualizado porque ele se mudou, edite o cadastro do cliente na etapa 3.',
          ],
          [
            'Usar endereço diferente',
            'Abre o botão Adicionar endereço (e depois Editar ou remover) para informar um endereço exclusivo daquela operação. O endereço salvo no cadastro fixo do cliente permanece intacto.',
          ],
        ],
      },
      cards: {
        title: 'O que o formulário de endereço diferente permite informar',
        items: [
          {
            label: 'Dados obrigatórios da entrega',
            detail: 'Rua/Avenida (com busca automática), Número e Cidade, além de CEP, Complemento, Bairro e UF.',
          },
          {
            label: 'Tipo de moradia e ponto de referência',
            detail: 'Casa, Apartamento, Condomínio Residencial, Kitnet, Estabelecimento Comercial ou Chácara, mais o campo Ponto de referência / observação de entrega.',
          },
          {
            label: 'Link da localização exata',
            detail: 'Campo opcional para colar o link do ponto exato no Google Maps. Esse link vira QR Code na impressão de Informações sobre a operação e segue no WhatsApp da equipe.',
          },
        ],
      },
      callouts: [
        {
          tone: 'success',
          title: 'Recálculo automático de distância e frete',
          text: 'Sempre que você alterna entre o endereço do cliente e um endereço diferente — ou salva a alteração do endereço — o ERP limpa a rota anterior e recalcula distância, tempo estimado e frete especificamente para aquele destino.',
        },
      ],
    },
    {
      id: 'ven-op-exemplo',
      badge: 'Exemplo resolvido',
      title: 'Uma venda com Retirada imediata e Entrega em outro endereço',
      subtitle:
        'Ana comprou duas cadeiras cinzas para levar no carro agora e um balcão branco para entregar na casa da mãe dela, em Colombo, a 8,0 km da loja.',
      example: {
        fields: [
          {
            label: 'Operação 1 · Entrega',
            detail: 'Modalidade Entrega, 1 balcão branco com manuseio “Na caixa > Montagem no deposito > Entregue montado”. Em Endereço e frete, o vendedor marca Usar endereço diferente e cadastra o endereço da mãe de Ana com o link do Google Maps. O ERP calcula 8,0 km e o frete dessa operação.',
          },
          {
            label: 'Operação 2 · Retirada',
            detail: 'Modalidade Retirada, 2 cadeiras cinzas (o balcão já está todo alocado na Operação 1). Na programação, o vendedor marca Retirada imediata porque Ana vai colocar as cadeiras no porta-malas agora.',
          },
          {
            label: 'Pagamento',
            detail: 'Ana paga R$ 480,00 por Pix na loja (status Pago) e deixa o saldo de R$ 800,00 no Cartão de Crédito 3x (status Pendente), vinculado na coluna Operação à Operação 1 — Entrega.',
          },
        ],
        result:
          'O cadastro de Ana não perde o endereço residencial dela. As duas cadeiras saem como Retirada imediata, o balcão entra na Agenda na data da entrega com o endereço da mãe e o aviso de levar maquininha sai somente na Operação 1.',
      },
    },
  ],
};

export const salesSchedulingNoticesLesson: AcademyLesson = {
  id: 'ven-agendamento-avisos',
  title: 'Agendamento, datas alternativas e avisos',
  summary:
    'Aprenda a programar data e horário de cada operação, usar o agendamento alternativo e entender por que existem avisos por operação e onde eles aparecem.',
  durationMinutes: 7,
  topic: 'Operações, agendamentos e documentos',
  slides: [
    {
      id: 'ven-ag-programacao',
      badge: 'Agendamento por operação',
      title: 'Como preencher o agendamento específico de cada operação?',
      quickAnswer:
        'Em cada operação, escolha Agendar (definindo Data e Horário específicos ou por período), Agendar depois ou, na retirada, Retirada imediata. Cada operação tem agenda própria porque cada viagem ou retirada ocorre em um dia e turno.',
      subtitle:
        'Definir o agendamento dentro da operação garante que uma venda com duas entregas ou uma retirada e uma entrega apareça na Agenda exatamente nos dias certos.',
      table: {
        columns: ['Campo na etapa Agendamento', 'Opções disponíveis no ERP'],
        rows: [
          [
            'Como será a programação?',
            'Agendar (data e horário combinados), Agendar depois (fica com selo Agendamento pendente) ou Retirada imediata (apenas na modalidade Retirada).',
          ],
          [
            'Data programada · Específico',
            'Atalhos rápidos (Hoje, Amanhã e próximos dias úteis sem domingo) ou Selecionar outra data no calendário.',
          ],
          [
            'Data programada · Período',
            'Intervalo com data inicial e data final (por exemplo, de 26/12 até 28/12), quando o cliente aceita receber dentro de uma janela de dias.',
          ],
          [
            'Horário programado · Específico',
            'Turnos prontos — De manhã (09:00 às 12:00), À tarde (13:00 às 18:00), O dia todo (09:00 às 18:00) — ou um horário exato digitado.',
          ],
          [
            'Horário programado · Período',
            'Faixa personalizada com hora inicial e hora final (por exemplo, 14:00 às 16:30).',
          ],
        ],
      },
      callouts: [
        {
          tone: 'info',
          title: 'Por que o agendamento é específico por operação?',
          text: 'Cada operação entra na Agenda e no Cronograma na sua própria data e gera sua própria folha de impressão. Em uma venda com duas entregas em dias diferentes, cada viagem é acompanhada no dia certo sem confundir a equipe.',
        },
      ],
      link: {
        label: 'Ver o passo a passo visual de agendamento e avisos',
        to: '/academia?tema=vendas&topico=ven-passo-a-passo&slide=ven-pp-avisos',
      },
    },
    {
      id: 'ven-ag-alternativo',
      badge: 'Datas alternativas',
      title: 'O que é o agendamento alternativo e como ele age na Agenda?',
      quickAnswer:
        'O agendamento alternativo registra uma ou mais datas/horários de reserva combinados com o cliente caso a entrega ou retirada não aconteça na data principal. Se a data principal vencer sem concluir, a Agenda reposiciona o cartão automaticamente para a próxima alternativa.',
      subtitle:
        'Quando o cliente diz “pode ser quinta à tarde, mas se não der, sexta de manhã também tem gente em casa”, cadastre quinta como principal e sexta em Alternativas → Adicionar.',
      paragraphs: [
        'As datas alternativas aceitam os mesmos formatos de data e horário da programação principal (específico ou período) e podem ser várias (1ª alternativa, 2ª alternativa...), desde que não repitam uma opção já informada.',
        'Na prática, o agendamento alternativo é informativo e não duplica o pedido: continua existindo um único cartão daquela operação na Agenda. Ele também nunca bloqueia a equipe de realizar a entrega antes ou na data principal.',
      ],
      flow: {
        title: 'O que o sistema faz com o agendamento alternativo',
        nodes: [
          {
            id: 'alt-1',
            label: 'Cadastre principal + alternativas',
            detail: 'Ex.: principal 26/12 à tarde · 1ª alternativa 27/12 de manhã.',
            tone: 'primary',
          },
        ],
        decision: {
          question: 'A data e o horário principais já passaram sem concluir a operação?',
          branches: [
            {
              condition: 'Não, ainda está no prazo',
              target: 'Fica na data principal (+1 alt.)',
              detail: 'O cartão aparece na data principal com o indicador discreto de quantas alternativas existem.',
              tone: 'success',
            },
            {
              condition: 'Sim, e não foi concluída',
              target: 'Reposiciona para a alternativa',
              detail: 'ERP e aplicativo movem o cartão automaticamente para a próxima alternativa válida com o selo ALTERNATIVO.',
              tone: 'warning',
            },
            {
              condition: 'Já foi entregue ou retirada',
              target: 'Permanece fixada',
              detail: 'Operações concluídas não avançam para datas alternativas.',
              tone: 'default',
            },
          ],
        },
      },
      bullets: [
        'Nos Detalhes do pedido, o bloco de agendamento lista todas as Datas Alternativas Combinadas e avisa quando houve reposicionamento.',
        'As alternativas também aparecem no papel de informações sobre a venda, no papel da operação, no WhatsApp da equipe e no Recibo (para entregas).',
      ],
    },
    {
      id: 'ven-ag-avisos-porque',
      badge: 'Avisos por operação',
      title: 'Por que existem avisos para cada operação — e quais são automáticos?',
      quickAnswer:
        'Cada operação tem avisos próprios porque cada entrega ou retirada tem exigências diferentes de ligação, cobrança e acesso. Além das respostas marcadas pelo vendedor, o ERP gera automaticamente avisos de cobrança e máquina de cartão quando há pagamento pendente vinculado.',
      subtitle:
        'Separar os avisos por operação evita que a equipe leve maquininha em uma visita já paga ou ligue para o local errado quando a venda tem mais de uma etapa.',
      table: {
        columns: ['Aviso na operação', 'Como funciona'],
        rows: [
          [
            'Ligar antes da entrega? (Entrega · obrigatório)',
            'Responda Sim quando o cliente pediu ligação antes de a equipe sair do depósito. Se ele pediu antecedência específica (ex.: 30 min antes), anote também nas instruções livres.',
          ],
          [
            'Levar máquina de cartão? (Entrega · obrigatório)',
            'Responda Sim se houver cobrança no cartão na entrega. Se você vinculou um pagamento Pendente em Cartão de Débito ou Crédito a essa operação, o ERP trava essa resposta como Sim automaticamente.',
          ],
          [
            'Ligar ao chegar? (Entrega · obrigatório)',
            'Responda Sim quando o cliente precisa ser avisado assim que o caminhão chegar ao endereço.',
          ],
          [
            'Instruções livres (Entrega e Retirada)',
            'Espaço para detalhes práticos daquela operação: interfone, entrada pela garagem, nome de quem vai retirar ou se o cliente levará o móvel montado.',
          ],
          [
            'Receber pagamento (Automático)',
            'Gerado automaticamente pelo ERP sempre que houver qualquer pagamento com status Pendente vinculado àquela operação na etapa 5.',
          ],
          [
            'Montagem na entrega (Automático)',
            'Quando um item da entrega exige montagem no local, o sistema registra se será feita pela nossa equipe ou por montador terceirizado.',
          ],
        ],
      },
      callouts: [
        {
          tone: 'info',
          title: 'Na modalidade Retirada',
          text: 'As três perguntas de entrega (ligar antes, levar máquina e ligar ao chegar) não são exibidas. Aparece apenas o campo de instruções específicas para a retirada.',
        },
      ],
    },
    {
      id: 'ven-ag-avisos-onde',
      badge: 'Visibilidade dos avisos',
      title: 'Onde os avisos de cada operação aparecem — e onde não aparecem?',
      quickAnswer:
        'Os avisos aparecem na Agenda (ERP e app), nos Detalhes do pedido, no checklist de preparação do app, no WhatsApp enviado à equipe e no papel de informações sobre a venda/operação. Eles NÃO aparecem no Recibo nem no WhatsApp do cliente.',
      subtitle:
        'Um aviso bem preenchido na venda chega até a equipe de campo em todos os pontos de conferência, sem poluir os documentos entregues ao cliente.',
      table: {
        columns: ['Lugar no sistema ou documento', 'Como o aviso aparece'],
        rows: [
          [
            'Agenda (ERP e aplicativo)',
            'Aparece em destaque vermelho no bloco Observações do cartão daquela operação (quando a exibição de avisos está ativa).',
          ],
          [
            'Detalhes do pedido (ERP e app)',
            'Abre no topo do modal em “Avisos importantes sobre o pedido”, em etiquetas destacadas.',
          ],
          [
            'Checklist de preparação da entrega (app)',
            'O aplicativo lê os avisos da operação e cria itens de conferência antes da saída, como “Carregado: Máquina de cartão” e “Ligar antes de sair” (inclusive com o tempo de antecedência se informado).',
          ],
          [
            'WhatsApp para a Equipe',
            'Em Ações Pós-Venda → Informações sobre a venda → Enviar para a Equipe, cada operação sai com o próprio bloco “Avisos importantes”.',
          ],
          [
            'Papel de venda e Papel da operação',
            'Sai destacado em vermelho no quadro “Avisos importantes” dentro do cartão de cada operação (no papel individual, apenas os avisos daquela operação).',
          ],
          [
            'Recibo e WhatsApp do cliente (NÃO aparece)',
            'Ficam de fora de propósito: são comandos internos da equipe (como “Receber pagamento” ou “Levar máquina de cartão”), não informações do comprovante do cliente.',
          ],
        ],
      },
      link: {
        label: 'Ver como a equipe usa os avisos no dia da entrega',
        to: '/academia?tema=entregas&topico=ent-rotina-campo&slide=ent-rc-2',
      },
    },
    {
      id: 'ven-ag-exemplo',
      badge: 'Exemplo resolvido',
      title: 'Duas operações com agendamentos e avisos independentes',
      subtitle:
        'Na mesma venda, o guarda-roupa vai ser entregue na quinta à tarde com saldo no cartão e o criado-mudo será retirado na loja no sábado de manhã pelo filho do cliente.',
      example: {
        fields: [
          {
            label: 'Operação 1 · Entrega',
            detail: 'Agendamento principal: quinta 26/12 à tarde (13:00 às 18:00). 1ª alternativa: sexta 27/12 de manhã (09:00 às 12:00). Como o cartão pendente está vinculado à Operação 1, “Levar máquina de cartão?” trava em Sim e “Receber pagamento” entra automaticamente. Vendedor marca Sim em “Ligar antes” e “Ligar ao chegar” e escreve “Chamar no interfone 302”.',
          },
          {
            label: 'Operação 2 · Retirada',
            detail: 'Agendamento: sábado 28/12 de manhã (09:00 às 12:00). Já está paga. Não aparecem as perguntas de entrega; nas instruções da retirada o vendedor anota “Filho Marcos vai retirar com carro próprio”.',
          },
        ],
        result:
          'Na quinta, o motorista vê somente a entrega do guarda-roupa com os avisos de ligação, maquininha e cobrança. Se não der tempo na quinta, a Agenda move automaticamente essa entrega para sexta de manhã (ALTERNATIVO). No sábado, a loja vê a retirada do criado-mudo com a instrução sobre o filho Marcos, sem avisos de maquininha.',
      },
    },
  ],
};
