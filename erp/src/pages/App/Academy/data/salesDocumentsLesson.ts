import type { AcademyDocumentPreview, AcademyLesson } from '../types';

const SALE_INFO_PREVIEW: AcademyDocumentPreview = {
  title: 'Exemplo de Papel de Informações sobre a Venda (venda completa)',
  caption:
    'Impresso em Imprimir Pedido. Reúne todas as operações da venda em uma única folha interna para conferência geral.',
  variant: 'sale-info',
  headerTitle: 'INFORMAÇÕES SOBRE A VENDA',
  responsible: 'Paulo Exemplo',
  orderCode: '004821',
  issueDate: '24/12/2026',
  customerName: 'Ana de Exemplo',
  customerContacts: 'Cliente: (41) 99999-0101, Pedro (terceiro): (41) 98888-0202',
  customerObservation: 'Prefere receber ligações após as 13h.',
  itemsHeading: 'Especificações dos itens',
  items: [
    {
      description: 'Balcão para pia 120 cm Branco - Sem furação para cooktop',
      handling: 'Na caixa > Montagem no deposito > Entregue montado',
      quantity: '1 UN',
      unitPrice: 'R$ 850,00',
      discount: 'R$ 50,00',
      total: 'R$ 800,00',
    },
    {
      description: 'Cadeira Estofada Cinza',
      handling: 'Item não necessita de montagem',
      quantity: '2 UN',
      unitPrice: 'R$ 220,00',
      discount: 'R$ 0,00',
      total: 'R$ 440,00',
    },
  ],
  itemsSummary: {
    quantity: '3 UN',
    subtotal: 'R$ 1.290,00',
    discount: 'R$ 50,00',
    total: 'R$ 1.240,00',
  },
  operationsHeading: 'Logística',
  operations: [
    {
      heading: 'Operação 1 — Entrega',
      address: [
        { label: 'Logradouro', detail: 'Rua Araucária, 85' },
        { label: 'Complemento', detail: 'Apto 302' },
        { label: 'Bairro', detail: 'Guaraituba' },
        { label: 'Cidade', detail: 'Colombo - PR' },
        { label: 'Observações', detail: 'Prédio bege em frente à praça' },
      ],
      metrics: [
        { label: 'Distância', detail: '8,0 km' },
        { label: 'Tempo estimado', detail: '18 min' },
        { label: 'Valor do frete', detail: 'R$ 40,00' },
      ],
      schedule: '26/12/2026 · 13:00 às 18:00',
      alternatives: '27/12/2026 · 09:00 às 12:00',
      items: ['Balcão para pia 120 cm Branco - Sem furação para cooktop · 1 UN'],
      notices: [
        'Receber pagamento',
        'Ligar antes da entrega',
        'Levar máquina de cartão',
        'Ligar ao chegar',
        'Chamar no interfone 302',
      ],
    },
    {
      heading: 'Operação 2 — Retirada',
      schedule: 'Retirada imediata',
      items: ['Cadeira Estofada Cinza · 2 UN'],
      notices: ['Cliente levou montadas no porta-malas'],
    },
  ],
  payments: [
    { method: 'PIX', amount: 'R$ 480,00', status: 'Pago' },
    { method: 'CARTÃO DE CRÉDITO 3X', amount: 'R$ 800,00', status: 'Pendente' },
  ],
  totalFees: 'R$ 0,00',
  totalOrder: 'R$ 1.280,00',
  highlights: [
    {
      label: 'Visão interna completa',
      detail: 'Mostra cabeçalho azul, código do pedido, manuseio de cada item, observação interna sobre o cliente, distância/tempo/frete, todas as operações (inclusive Retirada imediata), avisos em vermelho e coluna Status (Pago/Pendente).',
    },
    {
      label: 'Sem dados sensíveis nem carimbo do cliente',
      detail: 'Não exibe o CPF/CNPJ do comprador, não traz CNPJ/telefone da loja nem carimbo de assinatura digital.',
    },
  ],
};

const OPERATION_DELIVERY_PREVIEW: AcademyDocumentPreview = {
  title: 'Exemplo de Papel de Informações sobre a Operação (ficha da Entrega)',
  caption:
    'Impresso em Ações Pós-Venda → Informações sobre a venda → Imprimir informações sobre a operação 1 — Entrega. Isola apenas o que a equipe precisa para aquela viagem.',
  variant: 'operation-delivery',
  headerTitle: 'INFORMAÇÕES SOBRE A ENTREGA',
  responsible: 'Paulo Exemplo',
  operationLabel: 'Operação 1/2',
  orderCode: '004821',
  issueDate: '24/12/2026',
  customerName: 'Ana de Exemplo',
  customerContacts: 'Cliente: (41) 99999-0101, Pedro (terceiro): (41) 98888-0202',
  customerObservation: 'Prefere receber ligações após as 13h.',
  itemsHeading: 'Itens',
  items: [
    {
      description: 'Balcão para pia 120 cm Branco - Sem furação para cooktop',
      handling: 'Na caixa > Montagem no deposito > Entregue montado',
      quantity: '1 UN',
      unitPrice: 'R$ 850,00',
      discount: 'R$ 50,00',
      total: 'R$ 800,00',
    },
  ],
  itemsSummary: {
    quantity: '1 UN',
    subtotal: 'R$ 850,00',
    discount: 'R$ 50,00',
    total: 'R$ 800,00',
  },
  operationsHeading: 'Logística',
  operations: [
    {
      address: [
        { label: 'Logradouro', detail: 'Rua Araucária, 85' },
        { label: 'Complemento', detail: 'Apto 302' },
        { label: 'Bairro', detail: 'Guaraituba' },
        { label: 'Cidade', detail: 'Colombo - PR' },
      ],
      locationLink: 'https://maps.google.com/?q=-25.3590,-49.1850',
      metrics: [
        { label: 'Distância', detail: '8,0 km' },
        { label: 'Tempo estimado', detail: '18 min' },
        { label: 'Valor do frete', detail: 'R$ 40,00' },
      ],
      schedule: '26/12/2026 · 13:00 às 18:00',
      alternatives: '27/12/2026 · 09:00 às 12:00',
      notices: [
        'Receber pagamento',
        'Ligar antes da entrega',
        'Levar máquina de cartão',
        'Ligar ao chegar',
        'Chamar no interfone 302',
      ],
    },
  ],
  payments: [
    { method: 'PIX', amount: 'R$ 480,00', status: 'Pago' },
    { method: 'CARTÃO DE CRÉDITO 3X', amount: 'R$ 800,00', status: 'Pendente' },
  ],
  totalFees: 'R$ 0,00',
  totalOrder: 'R$ 840,00',
  highlights: [
    {
      label: 'Foco na operação',
      detail: 'Traz cabeçalho verde (ou roxo, se for Retirada) com “Operação 1/2”, somente os itens da Operação 1 (as cadeiras retiradas na loja não entram) e apenas os pagamentos já pagos junto com os pendentes vinculados a esta operação.',
    },
    {
      label: 'Link + QR Code da localização exata',
      detail: 'Quando o endereço de entrega tem link do Google Maps cadastrado, a ficha da operação imprime o link acompanhado de QR Code para o entregador abrir a rota direto no celular.',
    },
  ],
};

const RECEIPT_PREVIEW: AcademyDocumentPreview = {
  title: 'Exemplo de Recibo do Cliente (mesma venda #004821)',
  caption:
    'Impresso em Imprimir Recibo. É o comprovante entregue ao cliente: reúne todos os itens e pagamentos da compra, mas oculta comandos internos da equipe.',
  variant: 'receipt',
  headerTitle: 'RECIBO DE VENDA',
  responsible: 'Paulo Exemplo',
  companyDetails: [
    { label: 'CNPJ', detail: '44.512.248.0001/07' },
    { label: 'Endereço', detail: 'Rua Cascavel, 306, Guaraituba, Colombo-PR, CEP 83410-270' },
    { label: 'Contato', detail: '41 99749-3547 | 41 99224-4631' },
  ],
  customerName: 'Ana de Exemplo',
  customerContacts: 'Cliente: (41) 99999-0101, Pedro (terceiro): (41) 98888-0202',
  customerDocument: '123.456.789-00',
  customerAddress: [
    { label: 'Endereço', detail: 'Rua das Flores, 410' },
    { label: 'Bairro', detail: 'Centro' },
    { label: 'Cidade', detail: 'Curitiba' },
  ],
  itemsHeading: 'Itens da compra',
  items: [
    {
      description: 'Balcão para pia 120 cm Branco - Sem furação para cooktop',
      quantity: '1 UN',
      unitPrice: 'R$ 850,00',
      discount: 'R$ 50,00',
      total: 'R$ 800,00',
    },
    {
      description: 'Cadeira Estofada Cinza',
      quantity: '2 UN',
      unitPrice: 'R$ 220,00',
      discount: 'R$ 0,00',
      total: 'R$ 440,00',
    },
  ],
  itemsSummary: {
    quantity: '3 UN',
    subtotal: 'R$ 1.290,00',
    discount: 'R$ 50,00',
    total: 'R$ 1.240,00',
  },
  operationsHeading: 'Agendamentos',
  operations: [
    {
      heading: 'Entrega',
      schedule: '26/12/2026 · 13:00 às 18:00',
      alternatives: '27/12/2026 · 09:00 às 12:00',
    },
  ],
  payments: [
    { method: 'Pix', amount: 'R$ 480,00' },
    { method: 'Cartão de Crédito 3x', amount: 'R$ 800,00' },
  ],
  totalFees: 'R$ 0,00',
  totalOrder: 'R$ 1.280,00',
  digitalSignature: {
    badge: 'ICP-BRASIL / A1',
    company: 'Móveis Morante',
    cnpj: '44.512.248.0001/07',
    issuer: 'Paulo Exemplo',
    issuedAt: '24/12/2026 às 14:15',
    validationCode: '0048-21EX-EMPL-0001',
    orderCode: '004821',
  },
  mascotQuote: {
    quote: 'Ah, que alegria! Ficamos muito felizes em fazer parte do seu lar.',
    thanks: 'Muito obrigado pela preferência!',
  },
  highlights: [
    {
      label: 'Comprovante do comprador',
      detail: 'Traz CNPJ, endereço e telefones da Móveis Morante, CPF/CNPJ do cliente, carimbo de assinatura digital ICP-BRASIL / A1 com QR Code de consulta e a mensagem de agradecimento do Seu Lizandro.',
    },
    {
      label: 'Sem dados operacionais internos',
      detail: 'Não mostra manuseio interno, avisos de equipe, distância em km, tempo estimado, status Pago/Pendente nem a operação de Retirada (a seção Agendamentos lista apenas entregas).',
    },
  ],
};

export const salesDocumentsLesson: AcademyLesson = {
  id: 'ven-documentos-venda',
  title: 'Papel de venda, papel da operação e recibo',
  summary:
    'Veja exemplos completos do papel de informações sobre a venda, da ficha da operação e do recibo, e entenda por que alguns campos só aparecem em um deles.',
  durationMinutes: 7,
  topic: 'Operações, agendamentos e documentos',
  slides: [
    {
      id: 'ven-doc-tipos',
      badge: 'Documentos da venda',
      title: 'Qual é a diferença entre Papel de Venda, Papel da Operação e Recibo?',
      quickAnswer:
        'O Papel de Venda e o Papel da Operação são folhas internas para depósito, montagem e entrega (com manuseio, rota, avisos e status de cobrança). O Recibo é o comprovante do cliente (com CNPJ da loja, CPF/CNPJ do comprador, assinatura digital e agradecimento).',
      subtitle:
        'Depois de clicar em Finalizar Cadastro, o ERP abre Ações Pós-Venda. Cada botão gera um documento com finalidade diferente.',
      table: {
        columns: ['Documento e onde abrir', 'Para quem serve'],
        rows: [
          [
            'Papel de informações sobre a venda (Imprimir Pedido)',
            'Uso interno. Cabeçalho azul “INFORMAÇÕES SOBRE A VENDA”. Mostra a venda inteira com todas as operações, itens, manuseios, avisos e pagamentos.',
          ],
          [
            'Papel de informações sobre a operação (Ações Pós-Venda → Informações sobre a venda → Imprimir informações sobre a operação X)',
            'Uso interno da equipe de campo. Cabeçalho verde (Entrega) ou roxo (Retirada) com “Operação X/Y”. Isola apenas os itens, endereço, QR Code de localização, avisos e cobranças pendentes daquela operação.',
          ],
          [
            'Recibo (Imprimir Recibo)',
            'Comprovante entregue ao cliente. Mostra os dados da loja, identificação do comprador, todos os itens comprados, agendamentos de entrega, formas/valores de pagamento e assinatura digital.',
          ],
        ],
      },
      callouts: [
        {
          tone: 'warning',
          title: 'Quando o Recibo fica indisponível',
          text: 'Não é possível imprimir o Recibo para pedidos sem cliente associado (como Consumidor Final). Se o cliente pedir recibo, edite o pedido e vincule o cadastro dele na etapa Cliente.',
        },
      ],
    },
    {
      id: 'ven-doc-exemplo-venda',
      badge: 'Exemplo · Uso interno',
      title: 'Como é o Papel de Informações sobre a Venda?',
      subtitle:
        'Abaixo está a venda fictícia #004821 de Ana de Exemplo, com Operação 1 (Entrega de um balcão em endereço diferente) e Operação 2 (Retirada imediata de duas cadeiras). Compare este modelo com o Papel da Operação e com o Recibo nas seções seguintes.',
      documentPreview: SALE_INFO_PREVIEW,
    },
    {
      id: 'ven-doc-exemplo-operacao',
      badge: 'Exemplo · Equipe de campo',
      title: 'Como é o Papel de Informações sobre a Operação?',
      subtitle:
        'Ao imprimir somente a Operação 1 — Entrega em Ações Pós-Venda, o ERP gera uma folha enxuta voltada para o motorista e a montagem.',
      documentPreview: OPERATION_DELIVERY_PREVIEW,
      callouts: [
        {
          tone: 'info',
          title: 'Pagamentos na ficha de uma operação',
          text: 'A ficha da operação exibe os pagamentos já pagos da venda e somente os pagamentos Pendentes vinculados a essa operação. Se houvesse um valor pendente na Operação 2, ele não apareceria na folha da Operação 1.',
        },
      ],
    },
    {
      id: 'ven-doc-exemplo-recibo',
      badge: 'Exemplo · Comprovante do cliente',
      title: 'Como é o Recibo entregue ao cliente?',
      subtitle:
        'Esta é exatamente a mesma venda #004821 impressa pelo botão Imprimir Recibo. Repare nos dados que entram para o cliente e nos detalhes internos que somem.',
      documentPreview: RECEIPT_PREVIEW,
    },
    {
      id: 'ven-doc-so-papel-venda',
      badge: 'Exclusivo do papel interno',
      title: 'Quais campos só aparecem no Papel de Venda ou da Operação — e por quê?',
      quickAnswer:
        'Cabeçalho colorido por modalidade e número da operação, manuseio dos itens, avisos importantes, distância/tempo/frete detalhados, QR Code da localização exata, observações internas sobre o cliente, status Pago/Pendente e operações de Retirada só aparecem no papel interno porque orientam o trabalho da equipe.',
      subtitle:
        'Cada campo abaixo existe para evitar erro no depósito, no caminhão ou na cobrança — e foi deixado fora do Recibo de propósito.',
      table: {
        columns: ['Campo exclusivo do papel interno', 'Por que só aparece lá?'],
        rows: [
          [
            'Cabeçalho colorido por modalidade e “Operação X/Y”',
            'Permite reconhecer à distância na prancheta se a folha é Venda geral (azul), Entrega (verde) ou Retirada (roxo), e qual etapa está sendo cumprida.',
          ],
          [
            'Manuseio de cada item',
            'Informa ao depósito, à montagem e ao motorista se o móvel sai na caixa, vai montado do depósito ou será montado na casa do cliente. Não é informação necessária no comprovante do cliente.',
          ],
          [
            'Avisos importantes da operação',
            'São comandos internos de execução (“Receber pagamento”, “Ligar antes da entrega”, “Levar máquina de cartão”, “Ligar ao chegar” e instruções livres). O cliente não precisa receber lembretes operacionais da loja no recibo.',
          ],
          [
            'Distância (km), tempo estimado (min) e frete detalhado por operação',
            'Ajudam a logística a planejar a rota e conferir o frete de cada viagem. No Recibo, o valor do frete já entra somado no Total do Pedido, sem poluir a folha com km e minutos.',
          ],
          [
            'Link e QR Code da localização exata (no papel da operação)',
            'Serve para o motorista escanear o papel com o celular e abrir o ponto exato no Google Maps — recurso exclusivo de navegação em campo.',
          ],
          [
            'Observações sobre o cliente e ponto de referência do endereço',
            'Auxiliam o atendimento e a equipe a localizar o endereço. Expor anotações internas sobre o cliente no Recibo seria inadequado.',
          ],
          [
            'Status do pagamento (Pago / Pendente)',
            'Mostra imediatamente à equipe se há dinheiro, Pix ou cartão a receber naquela visita. No Recibo constam apenas forma e valor, sem virar lista interna de cobrança.',
          ],
          [
            'Itens separados por operação e operações de Retirada / Retirada imediata',
            'Funciona como romaneio de separação para a equipe saber o que carregar e o que já foi retirado. No Recibo, o bloco Agendamentos exibe apenas as entregas programadas.',
          ],
        ],
      },
    },
    {
      id: 'ven-doc-so-recibo',
      badge: 'Exclusivo do Recibo',
      title: 'Quais campos só aparecem no Recibo — e por quê?',
      quickAnswer:
        'CNPJ, endereço e telefones da loja, CPF/CNPJ do cliente, carimbo de assinatura digital ICP-BRASIL / A1 e a mensagem do Seu Lizandro só aparecem no Recibo porque servem para comprovação formal, privacidade e acolhimento ao comprador.',
      subtitle:
        'O Recibo é um documento voltado para fora da loja. Por isso carrega identificação formal, autenticidade e contato, enquanto protege dados pessoais fora do depósito.',
      table: {
        columns: ['Campo exclusivo do Recibo', 'Por que só aparece lá?'],
        rows: [
          [
            'CNPJ, endereço e telefones da Móveis Morante',
            'O recibo fica guardado com o cliente como comprovante oficial e canal de contato para dúvidas, garantia ou pós-venda. A equipe interna já conhece os dados da própria loja.',
          ],
          [
            'Documento do cliente (CPF ou CNPJ)',
            'Identifica formalmente o comprador no comprovante dele. É omitido do papel de entrega/venda para não expor dado pessoal sensível em folhas que circulam no depósito e no caminhão.',
          ],
          [
            'Carimbo de Assinatura Digital (ICP-BRASIL / A1) com QR Code e código de validação',
            'Garante ao cliente a autenticidade do recibo emitido pela Móveis Morante. O papel de venda ou operação é ficha interna de trabalho, não comprovante assinado.',
          ],
          [
            'Mensagem de agradecimento do Seu Lizandro',
            'Encerra o comprovante de forma acolhedora para o cliente. Na folha interna da equipe, ocuparia espaço destinado à leitura rápida de itens, endereço e avisos.',
          ],
        ],
      },
      cards: {
        title: 'O que aparece nos dois documentos (em formatos adaptados)',
        items: [
          {
            label: 'Cliente, contatos e responsável',
            detail: 'Nos dois papéis aparecem o vendedor responsável, o nome do comprador e os telefones (próprios juntos em Cliente e terceiros com nome e número).',
          },
          {
            label: 'Itens, observação do item e valores',
            detail: 'Descrição, observação do item, quantidade, preço unitário, desconto e total aparecem em ambos — no papel da operação, filtrados só para aquela etapa e acompanhados do manuseio.',
          },
          {
            label: 'Entregas, alternativas e total financeiro',
            detail: 'Data principal e datas alternativas de entrega, formas de pagamento, total de taxas e total do pedido constam nos dois papéis.',
          },
        ],
      },
      link: {
        label: 'Ver a rotina da equipe ao conferir o papel da entrega',
        to: '/academia?tema=entregas&topico=ent-rotina-campo&slide=ent-rc-1',
      },
    },
  ],
};
