# Academia Morante

O treinamento da Móveis Morante fica em `/academia` no ERP. Ao criar ou revisar aulas, siga a [seção 27 das regras do projeto](../../../../../AGENTS.md#27-academia-morante-e-treinamento-da-equipe) e a [skill morantehub-academia](../../../../../skills/morantehub-academia/SKILL.md).

## Como o treinamento é organizado

| Nível | Onde editar | Exemplo |
| --- | --- | --- |
| Tema | `AcademyModule` em `data/index.ts` | Vendas |
| Módulo | Campo `topic` das aulas de um tema | Pagamentos e crediário |
| Tópico | Um `AcademyLesson` em `lessons` | Formas de pagamento, maquininhas e juros do Senff |
| Seção de leitura | Um `AcademySlide` em `slides` | Como a taxa muda com o parcelamento? |

O leitor mostra os tópicos disponíveis de cada módulo em uma página, na ordem do sumário. **Próximo tópico** avança sem marcar a conclusão. **Concluir e avançar** registra a conclusão voluntária. Use `inPreparation: true` para um tópico que depende inteiramente de confirmação da loja. Ele fica visível no sumário, fora da sequência de estudo, da busca, da duração e da contagem de progresso.

Cada tema tem um arquivo em `data/`.

- `integrationModule.ts` — Integração e cultura da empresa
- `salesModule.ts` — Vendas (formulário em 5 etapas, pagamentos, maquininhas e crediário)
- `salesOperationsLessons.ts` — Operações de venda, entrega, retirada, retirada imediata, endereços, agendamentos alternativos e avisos por operação
- `salesDocumentsLesson.ts` — Exemplos de papel de venda, papel da operação e recibo, e diferenças campo a campo
- `customerServiceModule.ts` — Atendimento ao cliente e pós-venda
- `stockModule.ts` — Estoque e inventário (baseado em `/guias/guia-pratico-estoque.pdf`)
- `deliveriesModule.ts` — Entregas
- `assemblyModule.ts` — Montagens
- `financeFiscalModule.ts` — Financeiro e fiscal (baseado no guia NF-e 55 / NFC-e 65)
- `sharedLessonContent.ts` — Orientações compartilhadas entre temas, como a tabela de maquininhas, o prazo de entrega e o fluxo de avaria no depósito
- `workedExamples.ts` — Casos resolvidos de venda, cadastro, recebimento e inventário
- `ruleUpdates.ts` — Avisos de mudanças na operação da loja

## Modelos de aula

Escolha os blocos conforme o que a equipe precisa aprender. Uma aula pode combinar vários modelos. Um procedimento, por exemplo, pode abrir com a visão geral, mostrar os cliques e terminar com um caso resolvido e os itens a conferir.

| Objetivo | Blocos de conteúdo | Aplicação |
| --- | --- | --- |
| Procedimento | Contexto, `steps` ou `flow.nodes`, `walkthrough`, alertas, caso demonstrado e `checklist` | As cinco etapas de uma venda |
| Relacionamentos | `graph` com entidades e explicação de cada ligação, seguido de um exemplo | O pedido liga cadastro, estoque, Agenda e entrega |
| Decisão | Situação, condições, `flow.decision.branches` e cenários comentados em `cards` ou `example` | Pagamento confirmado ou pendente |
| Comparação | `table` para critérios e valores exatos, `cards` para exemplos de aplicação | Simples, com variações e composto |
| Importância de uma prática | `impact` para cadeias de causa e consequência. Acrescente boas práticas e `chart` se a tendência, escala ou direção for relevante | O que acontece quando a contagem tem divergência |
| Interface | `hotspots` para explicar os controles de uma captura em qualquer ordem, ou `walkthrough` para cliques em sequência | Campos básicos de Produtos |
| Estudo de caso | Contexto, evidências, ação indicada e `example.result` | Uma porta avariada após a entrega |
| Documento impresso | `documentPreview` com folha simulada fiel e `highlights`, seguido de `table` comparando campos | Papel de venda, papel da operação e recibo |
| Processo entre setores | `swimlane` para responsabilidades e transferências, `timeline` para momentos e prazos | Do atendimento à entrega e da data combinada ao fim da visita |

## Como montar uma seção

Comece com a dúvida ou a ação do funcionário. Use `paragraphs` curtos e `bullets` para itens independentes. Reserve `callouts` para exceções, consequências importantes e falas sugeridas. Para uma correspondência direta, como bandeira e maquininha, use uma tabela com cabeçalhos que façam sentido em todas as linhas. Em telas estreitas a explicação aparece abaixo do rótulo. Use `table.compact: true` apenas para manter pares curtos lado a lado, como horários ou taxas.

Verifique rótulos e permissões antes de usar capturas de exemplo em `images/`. Use descrições alternativas e posicione os retângulos de destaque em pixels da imagem original. O modo **Ler todos os passos** usa os mesmos textos do carrossel, e os indicadores numerados permitem pular diretamente para qualquer passo (além das setas e teclas `Home`/`End`). Escreva cada orientação de forma que faça sentido sem a imagem. Nos pontos clicáveis, mantenha todas as explicações visíveis e permita destacar o campo tanto pela imagem quanto pela lista abaixo. As capturas de etiquetas vêm do [Guia Prático do Estoque](../../../../../docs/estoque/guia-pratico/imagens/).

No grafo, organize uma ou duas entidades por nível e ligue níveis consecutivos com um efeito escrito para cada ligação. Use raias quando a transferência entre equipes precisar ficar explícita. Em uma linha do tempo, use marcos com datas ou momentos da operação.

Os tipos ficam em `types.ts`. Ao incluir um formato, atualize também `AcademySlideBody` e a indexação em `academyCourse.ts`. Os diagramas se adaptam ao espaço disponível na aula. Mantenha rótulos e valores legíveis mesmo sem cor.

A prática fica demonstrada com dados fictícios e a solução aberta desde o início. Use `subtitle` para o contexto, `example.fields` para as evidências e decisões e `example.result` para a consequência. As listas de conferência, os resultados e as explicações ficam disponíveis sem tarefas, respostas, pontuação ou envio. As interações ajudam a localizar informação. Os IDs iniciados por `tour-` identificam os quatro casos originais.

A seção **Consulta rápida** usa o título e o campo `quickAnswer` de cada seção disponível, com filtro por tema e indicação de tema e tópico ao expandir. Expandir uma resposta mantém o ponto de leitura. O botão **Ver no tópico**, a busca (disponível também durante a leitura, com contagem e trecho correspondente) e o índice **Neste tópico** levam diretamente à seção. A rolagem atualiza o trecho ativo, preservando o parâmetro `slide` dos links anteriores. O modal **Atualizações de regras** usa `<dialog>` nativo para manter foco e fechamento acessíveis.

## Referências para manter as aulas

- Modelos didáticos e escolha da apresentação. [Modelos de aulas](https://chatgpt.com/s/t_6b2d4524bc7c8191ac2875daa1283589) · [Formatos para o módulo de cursos](https://chatgpt.com/s/t_6b2d4467dcd48191b634fdd384df2bed).
- A história e os horários vêm da [apresentação da empresa](../../../../../digital-catalog/src/components/sections/about-section.tsx) e da [página Sobre](../../../../../digital-catalog/src/app/sobre/page.tsx) do catálogo. O horário é de atendimento ao público.
- Confira as visualizações e ações em [Lista de montagens](../Logistics/AssemblyListPage.tsx), [filtros da lista](../Logistics/assembly-list/assemblyListUtils.ts) e [montagem de mostruário](../Logistics/components/ShowcaseAssemblyModal.tsx).
- Para consultas financeiras, confira o [menu](../../../components/layout/nav/menus/FinanceNavMenu.tsx), as [permissões](../../utils/auth/permissionConfig.ts) e as telas de [contas a pagar](../Finance/Payables/index.tsx) e [contas a receber](../Finance/Receivables/index.tsx).
- Ficam pendentes de orientação interna os turnos e o vestuário da equipe (`int-turnos-vestuario`), cuidados técnicos de acabamento (`mnt-cuidados-acabamento`), fechamento de caixa e conferência de taxas (`fin-fechamento-caixa`) — marcados com `inPreparation: true` no sumário — além das condições comerciais de entrada/juros e critérios de aprovação do crediário (sinalizados em `ven-cr-1`).

## Links, mudanças de regra e progresso

- Preserve os IDs publicados de temas, aulas, slides, checklists e avisos. Um exemplo de link direto é `/academia?tema=vendas&topico=ven-pagamentos&slide=ven-pg-2`.
- Ao mudar uma rotina, confira as aulas, os exemplos resolvidos e as respostas rápidas que a ensinam. Em `data/ruleUpdates.ts`, registre apenas mudanças reais na regra ou na operação. Revisões de texto, organização e ilustrações dispensam aviso.
- Mantenha a entrada mais recente primeiro, com `id` único, `date` no formato `YYYY-MM-DD`, `moduleId` do tema, `lessonId` do tópico e, quando necessário, `slideId` do trecho correspondente.
- `academyProgressStorage.ts` guarda o progresso, a última seção visitada, as marcações antigas e os avisos lidos no `localStorage` por usuário e navegador, na chave `morante-academy-progress-v1:<userId>`. Não há sincronização entre dispositivos nem consulta ao Supabase para carregar o conteúdo.
