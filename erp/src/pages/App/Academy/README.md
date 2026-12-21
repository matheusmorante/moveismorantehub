# Academia Morante

O treinamento da Móveis Morante fica em `/academia` no ERP. Ao criar ou revisar aulas, siga a [seção 27 das regras do projeto](../../../../../AGENTS.md#27-academia-morante-e-treinamento-da-equipe) e a [skill morantehub-academia](../../../../../skills/morantehub-academia/SKILL.md).

## Como o treinamento é organizado

| Nível | Onde editar | Exemplo |
| --- | --- | --- |
| Tema | `AcademyModule` em `data/index.ts` | Vendas |
| Módulo | Campo `topic` das aulas de um tema | Pagamentos e crediário |
| Tópico | Um `AcademyLesson` em `lessons` | Formas de pagamento, maquininhas e juros do Senff |
| Seção de leitura | Um `AcademySlide` em `slides` | Como a taxa muda com o parcelamento? |

O leitor mostra todos os tópicos disponíveis do mesmo módulo em uma página, na ordem do sumário. A equipe pode rolar entre seções e tópicos sem precisar marcar nada. A conclusão de cada tópico é manual. Use `inPreparation: true` para um tópico que depende inteiramente de confirmação da loja. Ele fica visível no sumário, fora da sequência de estudo, da busca, da duração e da contagem de progresso.

Cada tema tem um arquivo em `data/`.

- `integrationModule.ts` — Integração e cultura da empresa
- `salesModule.ts` — Vendas (incluindo pagamentos, maquininhas e crediário)
- `customerServiceModule.ts` — Atendimento ao cliente e pós-venda
- `stockModule.ts` — Estoque e inventário (baseado em `/guias/guia-pratico-estoque.pdf`)
- `deliveriesModule.ts` — Entregas
- `assemblyModule.ts` — Montagens
- `financeFiscalModule.ts` — Financeiro e fiscal (baseado no guia NF-e 55 / NFC-e 65)
- `sharedDiagrams.ts` — Diagramas compartilhados entre temas, como as opções de maquininha, o prazo de entrega e a avaria no depósito
- `workedExamples.ts` — Casos resolvidos de venda, cadastro, recebimento e inventário
- `ruleUpdates.ts` — Avisos de mudanças na operação da loja

## Como montar uma seção

Comece com a dúvida ou a ação do funcionário. Divida o texto em `paragraphs` curtos. Reserve `steps` para uma sequência de texto e `bullets` para itens independentes. Use `callouts` para explicar uma exceção, uma consequência ou uma fala sugerida à equipe. Textos, gráficos e exemplos ficam abertos na página.

| Recurso | Quando usar | Exemplo |
| --- | --- | --- |
| `flow.nodes` | Mostrar a ordem das ações | Identificação de um móvel com três volumes |
| `flow.decision.branches` | Mostrar como cada resposta muda a próxima ação | Recebimento com ou sem nota. Use `nodes: []` para começar pela pergunta |
| `relations` | Ligar um assunto a opções sem ordem fixa | Bandeiras e maquininhas |
| `chart` | Comparar valores com unidade e legenda | Taxas do Senff, frete por unidade e ajustes positivos ou negativos no inventário |
| `checklist` | Mostrar itens de conferência, sem exigir marcações | Preparação da rota de entrega |
| `example` | Mostrar uma situação, as decisões e o desfecho | Seis caixas, dois guarda-roupas |
| `quickAnswer` | Responder à dúvida do título direto na tela inicial | Quando o frete é grátis? |
| `walkthrough` | Ensinar onde clicar em uma sequência de capturas do sistema | Preparar etiquetas pelo recebimento no ERP |

Use o carrossel somente em `walkthrough`. Cada passo traz a captura, uma orientação de clique, a descrição da imagem e o retângulo de destaque nas coordenadas originais em pixels. Confira o controle e sua permissão no sistema. Use imagens de exemplo sem dados pessoais em `images/`. As capturas de etiquetas vêm do [Guia Prático do Estoque](../../../../../docs/estoque/guia-pratico/imagens/). O deploy do ERP exclui a pasta `docs/`.

Os tipos ficam em `types.ts`. Ao incluir um formato, atualize também `AcademySlideBody` e a indexação em `academyCourse.ts`. Os diagramas se adaptam ao espaço disponível na aula. Mantenha rótulos e valores legíveis mesmo sem cor.

O conteúdo é de leitura e consulta, sem exercícios, respostas obrigatórias ou pontuação. Em uma situação resolvida, apresente o contexto em `subtitle`, cada decisão em `example.fields` e a consequência em `example.result`. Os IDs iniciados por `tour-` identificam os quatro casos já existentes.

A seção **Consulta rápida** usa o título e o campo `quickAnswer` de cada seção disponível. Expandir uma resposta mantém o ponto de leitura. O botão **Ver no tópico**, a busca e o índice **Neste tópico** levam diretamente à seção. A rolagem atualiza o trecho ativo, preservando o parâmetro `slide` dos links anteriores.

## Referências para manter as aulas

- A história e os horários vêm da [apresentação da empresa](../../../../../digital-catalog/src/components/sections/about-section.tsx) e da [página Sobre](../../../../../digital-catalog/src/app/sobre/page.tsx) do catálogo. O horário é de atendimento ao público.
- Confira as visualizações e ações em [Lista de montagens](../Logistics/AssemblyListPage.tsx), [filtros da lista](../Logistics/assembly-list/assemblyListUtils.ts) e [montagem de mostruário](../Logistics/components/ShowcaseAssemblyModal.tsx).
- Para consultas financeiras, confira o [menu](../../../components/layout/nav/menus/FinanceNavMenu.tsx), as [permissões](../../utils/auth/permissionConfig.ts) e as telas de [contas a pagar](../Finance/Payables/index.tsx) e [contas a receber](../Finance/Receivables/index.tsx).
- Ficam pendentes de orientação interna os turnos e o vestuário da equipe, cuidados técnicos de acabamento, fechamento de caixa, conferência de taxas e critérios de aprovação do crediário.

## Links, mudanças de regra e progresso

- Preserve os IDs publicados de temas, aulas, slides, checklists e avisos. Um exemplo de link direto é `/academia?tema=vendas&topico=ven-pagamentos&slide=ven-pg-2`.
- Ao mudar uma rotina, confira as aulas, os exemplos resolvidos e as respostas rápidas que a ensinam. Em `data/ruleUpdates.ts`, registre apenas mudanças reais na regra ou na operação. Revisões de texto, organização e ilustrações dispensam aviso.
- Mantenha a entrada mais recente primeiro, com `id` único, `date` no formato `YYYY-MM-DD`, `moduleId` do tema, `lessonId` do tópico e, quando necessário, `slideId` do trecho correspondente.
- `academyProgressStorage.ts` guarda o progresso, a última seção visitada, as marcações antigas e os avisos lidos no `localStorage` por usuário e navegador, na chave `morante-academy-progress-v1:<userId>`. Não há sincronização entre dispositivos nem consulta ao Supabase para carregar o conteúdo.
