import { damageAtWarehouse, deliveryPhoto } from './sharedLessonContent';
import { assemblyListWalkthrough } from './systemWalkthroughs';
import type { AcademyModule } from '../types';

export const assemblyModule: AcademyModule = {
  id: 'montagens',
  title: 'Montagens',
  subtitle: 'Lista de montagem, mostruário, fotos e avarias',
  description:
    'Consulte a lista por dia, identifique as montagens de mostruário e confira o móvel no local da entrega.',
  icon: 'bi-tools',
  accentBgClass: 'bg-amber-50 dark:bg-amber-900/30',
  accentTextClass: 'text-amber-700 dark:text-amber-400',
  lessons: [
    {
      id: 'mnt-lista-sistema',
      title: 'Onde consultar as montagens do dia',
      summary: 'Localize o serviço e veja a diferença entre a lista do ERP e o link enviado pelo WhatsApp.',
      durationMinutes: 3,
      topic: 'Sistema de montagens',
      slides: [
        {
          id: 'mnt-ls-1',
          badge: 'Logística',
          title: 'Como localizar uma montagem no ERP?',
          walkthrough: assemblyListWalkthrough,
          subtitle: 'Em Logística, abra Lista de montagem. Os serviços de hoje e dos próximos dias aparecem agrupados por data — inclusive vendas em Rascunho que já têm data agendada, identificadas pelo selo Rascunho.',
          link: { label: 'Abrir Lista de montagem', to: '/logistics/assembly-list' },
        },
        {
          id: 'mnt-ls-compartilhar',
          badge: 'Agenda do depósito',
          title: 'Por que a montagem aparece no ERP e fica fora do link?',
          quickAnswer: 'O link do WhatsApp mostra as montagens internas do depósito. Para uma visita à casa do cliente, abra Lista de montagem em Logística e confira a data agendada.',
          table: {
            columns: ['Lista de montagens', 'O que você encontra'],
            rows: [
              ['Lista de Montagens no ERP', 'Serviços internos e externos agendados de hoje em diante. O botão WhatsApp prepara a mensagem com o link do depósito.'],
              ['Montagem no Depósito', 'O link mostra os serviços internos a partir de ontem. Use Recarregar lista para consultar alterações recentes.'],
            ],
          },
        },
        {
          id: 'mnt-ls-localizar',
          badge: 'Busca de um pedido',
          title: 'O roupeiro do cliente sumiu da lista. O que conferir?',
          steps: [
            { label: 'Local da montagem', detail: 'Se o roupeiro será montado na casa do cliente, consulte a lista do ERP. É esperado que ele fique fora do link do depósito.' },
            { label: 'Data combinada', detail: 'Confira o agendamento no pedido. Datas passadas e pedidos que ainda aguardam agendamento ficam fora dos grupos de hoje em diante.' },
            { label: 'Busca e seção do dia', detail: 'Limpe o campo Buscar e expanda o dia marcado. Tente localizar pelo nome do cliente ou pela descrição do móvel.' },
          ],
          callouts: [{ tone: 'warning', title: 'O botão + cria uma montagem de mostruário', text: 'Se o móvel faz parte de uma venda, confira o pedido antes de criar outro registro.' }],
        },
      ],
    },
    {
      id: 'mnt-registro-fotografico',
      title: 'Registro com foto na casa do cliente',
      summary: 'Saiba quando a foto é necessária e o que o registro ajuda a esclarecer.',
      durationMinutes: 3,
      topic: 'Registro de entrega e montagem',
      slides: [
        {
          id: 'mnt-rf-1',
          badge: 'Registro com foto',
          title: 'Onde registrar o estado do móvel?',
          quickAnswer: 'Fotografe na casa do cliente após a entrega ou montagem, especialmente nos móveis mais caros. Para peças de mostruário, a foto é dispensada, mas a conferência com o cliente continua obrigatória.',
          subtitle: 'O registro inclui o horário e ajuda a esclarecer uma reclamação de avaria. Uma foto no depósito não mostra a condição do móvel depois do transporte.',
          table: deliveryPhoto,
          callouts: [
            { tone: 'script', title: 'Confira junto com o cliente', text: '“Pode dar uma olhada comigo? Está tudo certo ou faltou regular alguma coisa?”' },
          ],
        },
      ],
    },
    {
      id: 'mnt-regulagem-portas',
      title: 'Regulagem das portas no local definitivo',
      summary: 'Sempre regular no local final e o que falar quando o cliente for mover o móvel depois.',
      durationMinutes: 3,
      topic: 'Registro de entrega e montagem',
      slides: [
        {
          id: 'mnt-rp-1',
          badge: 'Regulagem no local',
          title: 'O móvel já está no lugar definitivo?',
          quickAnswer: 'Regule as portas sempre no local definitivo. Se o cliente ainda for mudar o móvel de lugar, explique que o piso pode alterar o alinhamento e indique a regulagem com chave Phillips.',
          subtitle: 'Pergunte onde o móvel vai ficar. O piso pode mudar de um ponto para outro e afetar o alinhamento das portas.',
          table: {
            columns: ['Posição do móvel', 'Como proceder'],
            rows: [
              ['No lugar definitivo', 'Regule as portas e confira a abertura e o alinhamento com o cliente.'],
              ['Ainda vai mudar de lugar', 'Recomende posicionar o móvel no local definitivo antes de regular. Explique que o ajuste pode ser refeito com uma chave Phillips.'],
            ],
          },
          callouts: [
            { tone: 'script', title: 'Se o cliente ainda estiver decidindo', text: '“Se o roupeiro ficar aqui, já posso regular as portas. Se você mudar de lugar depois, o piso pode alterar o alinhamento. Para ver como ajustar, procure no YouTube por ‘regulagem de portas com chave Phillips’.”' },
          ],
        },
      ],
    },
    {
      id: 'mnt-avaria-deposito',
      title: 'Avaria durante a montagem no depósito',
      summary: 'Quem avisar (Lucas ou Rosilene) e como proceder quando há ou não há reposição no estoque.',
      durationMinutes: 3,
      topic: 'Ocorrências e avarias',
      slides: [
        {
          id: 'mnt-ad-1',
          badge: 'Avaria na montagem no depósito',
          title: 'Comunique a avaria antes de prosseguir',
          flow: damageAtWarehouse,
        },
      ],
    },
    {
      id: 'mnt-rotina-montador',
      title: 'Montagem de mostruário e conferência final',
      summary: 'Saiba quando usar o botão de adicionar, como acompanhar o serviço e o que conferir no móvel pronto.',
      durationMinutes: 3,
      topic: 'Rotina de montagem',
      slides: [
        {
          id: 'mnt-rm-1',
          badge: 'Mostruário da loja',
          title: 'Para que serve o botão + da lista?',
          subtitle: 'Ele abre Nova Montagem de Mostruário. Um serviço que já pertence a um pedido deve ser consultado no próprio pedido.',
          steps: [
            { label: 'Identifique o móvel', detail: 'Em Descrição do Item, detalhe o modelo e a cor. Por exemplo, “Roupeiro de três portas branco”.' },
            { label: 'Confira a programação', detail: 'Preencha Quantidade e Data Prevista. Em Observações, inclua os detalhes úteis para a equipe.' },
            { label: 'Registre a situação real', detail: 'Use Pendente para o serviço a fazer e selecione Registrar Montagem. Confira o item na data prevista.' },
          ],
        },
        {
          id: 'mnt-rm-pronto',
          badge: 'Fim do serviço',
          title: 'O que conferir antes de marcar como concluído?',
          subtitle: 'Considere um roupeiro montado para o mostruário.',
          steps: [
            { label: 'Confira o local definitivo', detail: 'Veja onde o móvel vai ficar exposto.' },
            { label: 'Regule as portas', detail: 'Confira o alinhamento nesse piso.' },
            { label: 'Registre a conclusão', detail: 'Em Editar montagem de mostruário, escolha Concluído e Salvar Alterações.' },
          ],
          callouts: [{ tone: 'info', title: 'Registro fotográfico', text: 'A foto de entrega é dispensada para o mostruário. A alteração de status aqui se refere apenas à montagem da loja.' }],
        },
      ],
    },
    {
      id: 'mnt-cuidados-acabamento',
      title: 'Cuidados técnicos de acabamento e manuseio',
      summary: 'Padrões técnicos de manuseio, proteção de superfícies e conferência de ferragens — aguardando definição interna.',
      durationMinutes: 2,
      topic: 'Rotina de montagem',
      inPreparation: true,
      slides: [
        {
          id: 'mnt-ca-1',
          badge: 'Em preparação',
          title: 'Orientações técnicas de acabamento aguardam definição interna',
          paragraphs: [
            'Os cuidados específicos por tipo de material, acabamento e manuseio serão publicados aqui após confirmação da gerência.',
          ],
          callouts: [
            { tone: 'info', title: 'Diante de dúvida ou dano', text: 'Pare a montagem e consulte a gerência do estoque ou da loja antes de improvisar reparos.' },
          ],
        },
      ],
    },
  ],
};
