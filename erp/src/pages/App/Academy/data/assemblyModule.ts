import { damageAtWarehouse } from './sharedDiagrams';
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
          flow: {
            title: 'Da lista ao pedido',
            nodes: [
              { id: 'lista', label: 'Abra Logística', detail: 'Escolha Lista de montagem.', icon: 'bi-list-ul' },
              { id: 'dia', label: 'Confira a data', detail: 'Veja Para hoje ou abra a seção do dia agendado.', icon: 'bi-calendar-day' },
              { id: 'busca', label: 'Use Buscar', detail: 'Pesquise pelo cliente ou pela descrição do item.', icon: 'bi-search' },
              { id: 'pedido', label: 'Abra o pedido', detail: 'Confira os detalhes em modo de leitura.', icon: 'bi-receipt', tone: 'success' },
            ],
          },
          paragraphs: ['A lista agrupa os serviços agendados de hoje em diante. Se não encontrar um pedido, limpe a busca e confira se ele já tem uma data definida.'],
          link: { label: 'Abrir Lista de montagem', to: '/logistics/assembly-list' },
        },
        {
          id: 'mnt-ls-compartilhar',
          badge: 'Agenda do depósito',
          title: 'Por que uma montagem não aparece no link?',
          quickAnswer: 'O link do WhatsApp abre a visão do depósito. As montagens externas de pedidos ficam na lista do ERP, em Logística → Lista de montagem.',
          relations: {
            root: 'Lista de montagens',
            items: [
              { icon: 'bi-display', label: 'Lista de Montagens no ERP', detail: 'Reúne os serviços internos e externos agendados. Abra a data e consulte o pedido para conferir uma visita ao cliente.' },
              { icon: 'bi-whatsapp', label: 'Montagem no Depósito', detail: 'O botão WhatsApp prepara uma mensagem com o link da lista interna. Nessa tela, use Recarregar lista para consultar as alterações.' },
            ],
          },
          callouts: [{ tone: 'info', title: 'Exemplo', text: 'Um roupeiro será montado na casa do cliente. Se ele aparecer no ERP e ficar fora do link do depósito, confira o local do serviço antes de supor que foi cancelado.' }],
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
          flow: {
            title: 'Registro após a entrega ou a montagem',
            nodes: [],
            decision: {
              question: 'De onde veio o móvel?',
              branches: [
                { condition: 'Montado no depósito ou na casa', target: 'Fotografe na casa do cliente', detail: 'Dê atenção especial aos móveis mais caros. A foto tirada antes do transporte não mostra a condição na chegada.', tone: 'primary' },
                { condition: 'Já estava no mostruário', target: 'A foto é dispensada', detail: 'Convide o cliente a conferir o móvel mesmo assim.', tone: 'success' },
              ],
            },
            caption: 'O registro inclui a hora da foto e ajuda a esclarecer uma reclamação de avaria.',
          },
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
          subtitle: 'O piso pode mudar de um ponto para outro e afetar o alinhamento das portas.',
          flow: {
            title: 'Regulagem em casa ou no mostruário',
            nodes: [],
            decision: {
              question: 'O cliente ainda vai mover o móvel?',
              branches: [
                { condition: 'Não', target: 'Regule as portas agora', detail: 'Confira a abertura e o alinhamento no local final.', tone: 'success' },
                { condition: 'Sim', target: 'Explique quando regular', detail: 'Recomende colocar o móvel no lugar definitivo antes do ajuste.', tone: 'warning' },
              ],
            },
          },
          callouts: [
            { tone: 'script', title: 'Se o cliente for mudar o móvel de lugar', text: '“Se ele já ficar aqui, eu regulo agora. Se você for mudar de lugar, o piso pode mudar o alinhamento. Dá para regular depois com uma chave Phillips. Tem vídeo no YouTube mostrando como fazer.”' },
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
          flow: {
            title: 'Exemplo de um roupeiro de mostruário',
            nodes: [
              { id: 'local', icon: 'bi-geo-alt', label: 'Local definitivo', detail: 'Confira onde o móvel vai ficar exposto.' },
              { id: 'portas', icon: 'bi-door-open', label: 'Portas', detail: 'Regule e confira o alinhamento nesse piso.' },
              { id: 'status', icon: 'bi-check2-circle', label: 'Registro', detail: 'Em Editar montagem de mostruário, escolha Concluído e Salvar Alterações.', tone: 'success' },
            ],
          },
          callouts: [{ tone: 'info', title: 'Registro fotográfico', text: 'A foto de entrega é dispensada para o mostruário. A alteração de status aqui se refere apenas à montagem da loja.' }],
        },
      ],
    },
  ],
};
