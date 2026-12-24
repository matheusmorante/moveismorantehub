import { damageAtWarehouse, deliveryTiming, paymentMachines } from './sharedLessonContent';
import type { AcademyModule } from '../types';

export const customerServiceModule: AcademyModule = {
  id: 'atendimento-cliente',
  title: 'Atendimento ao cliente',
  subtitle: 'Abordagem, pagamento e pós-venda',
  description:
    'Como abordar no primeiro contato, respeitar quem está apenas olhando, filtrar a necessidade certa, explicar pagamentos/Senff e consultar a garantia.',
  icon: 'bi-chat-dots-fill',
  accentBgClass: 'bg-emerald-50 dark:bg-emerald-900/30',
  accentTextClass: 'text-emerald-600 dark:text-emerald-400',
  lessons: [
    {
      id: 'atd-primeiro-contato',
      title: 'Primeiro contato, saudação e gentileza',
      summary: 'A primeira resposta do cliente indica se é hora de fazer uma pergunta ou de dar espaço.',
      durationMinutes: 2,
      topic: 'Abordagem ao cliente',
      slides: [
        {
          id: 'atd-pc-1',
          badge: 'Primeiro contato',
          title: 'Cumprimente e ofereça ajuda',
          subtitle: 'Cumprimente de acordo com o horário e dê tempo para o cliente responder. Se ele já procura algo, pergunte qual móvel tem em mente. Mantenha a gentileza mesmo se a resposta for curta ou ríspida.',
          callouts: [
            {
              tone: 'script',
              title: 'Uma forma de começar',
              text: '“Bom dia! Seja bem-vindo à Móveis Morante. Como posso ajudar?”',
            },
          ],
        },
      ],
    },
    {
      id: 'atd-dando-olhadinha',
      title: 'Quando o cliente prefere olhar sozinho',
      summary: 'Saiba encerrar a abordagem com gentileza e retomar a conversa se o cliente chamar.',
      durationMinutes: 2,
      topic: 'Abordagem ao cliente',
      slides: [
        {
          id: 'atd-ol-1',
          badge: 'Privacidade e calma',
          title: 'Como responder a “só estou olhando”?',
          quickAnswer: 'Dê espaço para a pessoa olhar com calma. Diga que está à disposição e retome a conversa quando ela pedir ajuda.',
          subtitle: 'Deixe a pessoa à vontade. Se ela chamar depois, retome a conversa pelo móvel que mencionou.',
          callouts: [
            {
              tone: 'script',
              title: 'Uma resposta breve',
              text: '“Claro, fique à vontade! Se precisar de ajuda, é só me chamar.”',
            },
          ],
        },
      ],
    },
    {
      id: 'atd-qualificacao',
      title: 'Como ajudar a escolher uma mesa',
      summary: 'Pergunte o tipo desejado antes de mostrar todas as opções.',
      durationMinutes: 3,
      topic: 'Abordagem ao cliente',
      slides: [
        {
          id: 'atd-qf-1',
          badge: 'Retomando a conversa',
          title: 'O cliente chamou para ver mesas. Por onde começar?',
          paragraphs: ['Pergunte quantas pessoas vão usar a mesa. Depois, confirme o espaço disponível. Uma mesa de seis lugares pode atender a família e ainda ficar grande demais para a cozinha.'],
          callouts: [
            {
              tone: 'script',
              title: 'Exemplo de pergunta',
              text: '“Você procura uma mesa de quatro ou seis lugares? Já tem as medidas de onde ela vai ficar?”',
            },
          ],
        },
        {
          id: 'atd-qf-2',
          badge: 'Escolha das opções',
          title: 'Quais mesas mostrar depois de ouvir o cliente?',
          table: {
            columns: ['O cliente diz', 'Como continuar a conversa'],
            rows: [
              ['“Ainda estou decidindo.”', 'Compare modelos que caibam no espaço e mostre o que muda entre quatro e seis lugares.'],
              ['“Quero seis lugares e tampo de madeira.”', 'Comece pelos modelos disponíveis que atendem aos dois pedidos.'],
              ['“Não sei as medidas.”', 'Mostre as dimensões do modelo e explique o que medir em casa antes de confirmar que a mesa cabe.'],
              ['“Só gostei desse modelo.”', 'Confira a disponibilidade no tamanho pedido. Se faltar, avise antes de sugerir outra opção.'],
            ],
          },
        },
        {
          id: 'atd-qf-alternativa',
          badge: 'Exemplo de atendimento',
          title: 'E se o modelo que a pessoa quer não estiver disponível?',
          subtitle: 'Uma cliente procura uma mesa de seis lugares, com tampo de vidro. Na loja, só há essa opção em quatro lugares.',
          callouts: [
            { tone: 'script', title: 'Confirme a prioridade', text: '“Nesse modelo com tampo de vidro, tenho a de quatro lugares. Você precisa dos seis lugares ou prefere manter o tampo de vidro?”' },
            { tone: 'script', title: 'Se os seis lugares forem essenciais', text: '“Entendi. Posso mostrar as mesas de seis lugares que temos com outro tipo de tampo?”' },
          ],
        },
      ],
    },
    {
      id: 'atd-pagamentos-senff',
      title: 'Como explicar pagamentos, Senff e prazo de entrega',
      summary: 'Oriente o cliente sobre parcelamento, maquininhas, prazo e montagem.',
      durationMinutes: 3,
      topic: 'Condições da venda',
      slides: [
        {
          id: 'atd-pg-1',
          badge: 'Pagamentos',
          title: 'O que explicar antes de cobrar?',
          table: paymentMachines,
          callouts: [
            { tone: 'script', title: 'Exemplo de resposta', text: '“Com Visa, Mastercard, Elo ou Hipercard, você pode parcelar em até dez vezes sem juros. No Senff há juros por causa da taxa da administradora.”' },
          ],
        },
        {
          id: 'atd-pg-prazo',
          badge: 'Prazo de entrega e montagem',
          title: 'Como falar do prazo sem prometer uma data?',
          ...deliveryTiming,
          callouts: [
            { tone: 'script', title: 'Como explicar', text: '“A entrega costuma levar de um a quatro dias. Vamos combinar o dia certo com você.”' },
          ],
        },
      ],
    },
    {
      id: 'atd-avaria-deposito',
      title: 'Avaria antes da entrega',
      summary: 'Quando não há reposição no estoque, o gerente trata diretamente com o cliente.',
      durationMinutes: 2,
      topic: 'Pós-venda e garantia',
      slides: [
        {
          id: 'atd-ad-1',
          badge: 'Tratativa de avaria',
          title: 'Quem conversa com o cliente se a avaria apareceu no depósito?',
          quickAnswer: 'Avise a gerência. Se faltar outra unidade para a entrega, o gerente negocia com o cliente. Se o cliente já recebeu o móvel, reúna as fotos e os documentos para avaliação.',
          flow: damageAtWarehouse,
          link: {
            label: 'O cliente já recebeu o móvel? Ver fotos e documentos para avaliação',
            to: '/academia?tema=atendimento-cliente&topico=atd-garantia-pos-venda&slide=atd-pv-documentos',
          },
        },
      ],
    },
    {
      id: 'atd-garantia-pos-venda',
      title: 'Garantia e documentos para avaliação',
      summary: 'Consulte a cobertura e veja como encaminhar para avaliação o relato de uma peça avariada.',
      durationMinutes: 4,
      topic: 'Pós-venda e garantia',
      slides: [
        {
          id: 'atd-pv-1',
          badge: 'Termo de garantia',
          title: 'O que o Termo de Garantia cobre?',
          paragraphs: ['O termo da loja prevê cobertura de defeitos de fabricação por 3 meses (90 dias) a partir da data da compra.'],
          bullets: [
            'Confira as exclusões do termo para uso indevido ou manutenção inadequada.',
            'O termo também exclui danos por acidentes, quedas, transporte, umidade, maresia, calor excessivo ou produtos abrasivos.',
            'Alterações ou reparos por terceiros estão entre as exclusões.',
          ],
        },
        {
          id: 'atd-pv-documentos',
          badge: 'Documentos',
          title: 'O que pedir ao cliente em caso de defeito?',
          quickAnswer: 'Peça fotos legíveis do produto, do recibo ou da nota fiscal e do termo de garantia. Explique que a solução depende da avaliação do defeito.',
          checklist: [
            { id: 'garantia-produto', label: 'Foto do móvel que mostre o problema relatado.' },
            { id: 'garantia-compra', label: 'Foto legível do recibo ou da nota fiscal da compra.' },
            { id: 'garantia-termo', label: 'Foto do termo de garantia.' },
          ],
          callouts: [
            { tone: 'script', title: 'Como explicar o próximo passo', text: '“Com essas fotos, conseguimos identificar a compra e avaliar o problema. Depois da avaliação, confirmamos se a solução é reparo, substituição ou devolução do valor.”' },
          ],
        },
        {
          id: 'atd-pv-caso-avaria',
          title: 'Uma porta do guarda-roupa chegou avariada',
          subtitle: 'Depois da entrega, a cliente entra em contato e informa que uma das portas foi recebida com um dano.',
          example: {
            fields: [
              { label: 'Identificar a compra', detail: 'Localize o pedido pelo recibo ou pela nota fiscal e confirme qual guarda-roupa foi entregue.' },
              { label: 'Registrar o relato', detail: 'Anote qual porta está avariada. Peça fotos legíveis da peça, do recibo ou nota e do termo de garantia.' },
              { label: 'Encaminhar para avaliação', detail: 'Mantenha o relato e as imagens junto do atendimento. Explique à cliente que a equipe confirmará a solução após avaliar a avaria.' },
            ],
            result: 'A avaliação recebe a compra identificada e o dano documentado. A cliente sabe qual é o próximo passo do atendimento.',
          },
        },
      ],
    },
  ],
};
