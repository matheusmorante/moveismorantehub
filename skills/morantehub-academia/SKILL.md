---
name: morantehub-academia
description: Criar e revisar aulas, slides, diagramas, exemplos resolvidos e a interface da Academia Morante no ERP MoranteHub. Usar também quando uma rotina, condição comercial ou regra ensinada à equipe mudar e for preciso atualizar o treinamento correspondente.
---

# Academia Morante

Use a pasta `erp/src/pages/App/Academy` na raiz do MoranteHub. Se estiver usando uma cópia instalada, consulte a versão do projeto em `skills/morantehub-academia/SKILL.md` e dê preferência às orientações vigentes do repositório. Leia a seção 27 de `AGENTS.md`, o `README.md` da Academia e os arquivos dos temas afetados.

## Descobrir o que ensinar

- Parta de uma pergunta real do funcionário. Identifique onde ele está, o que vê, o que deve fazer e qual resultado deve conferir. Explique por que o procedimento importa e qual problema previne.
- Confira os botões, campos, ordem, condições, permissões e consequências no ERP e, quando a aula incluir o app, no aplicativo. Para procedimentos de estoque e fiscais, siga as referências vigentes do projeto. Prefira a mesma fonte de dados do produto para taxas e limites. Em assuntos comerciais, preserve as condições e as exceções que a loja confirmou.
- Localize outras aulas, falas, gráficos, listas de conferência, exemplos e respostas rápidas que ensinam a mesma regra. Reaproveite diagramas em `data/sharedDiagrams.ts` quando a decisão for idêntica. Avaria no depósito, por exemplo, envolve tanto a montagem quanto o estoque e o atendimento.
- Se faltar uma política da loja, mantenha a lacuna explícita. Se todo o tópico depender dela, use `inPreparation: true`. Se apenas parte estiver pendente, ensine a parte confirmada e sinalize o que falta. Não invente aprovação de crédito, percentuais, prazos ou falas obrigatórias.

## Organizar a aula

- **Tema** é a área em `data/index.ts`. Cada `AcademyModule` representa um tema. Use `lesson.topic` para agrupar um **módulo**, `AcademyLesson` para cada **tópico** e `lesson.slides` para seus **slides**. Agrupe tarefas na ordem de uso. Mantenha a mesma sequência no sumário e no avanço. Preserve IDs publicados e links de entrada.
- Dê ao tópico um título que ajude a encontrá-lo e um resumo do que a pessoa aprenderá. Em cada slide, use uma pergunta ou ação como título. A etiqueta curta dá contexto sem repetir o título nem fixar a numeração do slide.
- Separe ideias em `paragraphs` curtos. Use `steps` só quando a ordem importar e `bullets` para itens independentes. Prefira a linguagem do balcão aos termos internos do código. Dê exemplos concretos, como o destino de uma entrega ou uma contagem física.
- Reserve `callouts` para uma consequência relevante, uma exceção ou uma fala que a equipe possa usar. Identifique a fala sugerida com `tone: 'script'`. Mostre um alerta junto da ação arriscada. Evite repetir abaixo do gráfico tudo que ele já explica.

## Escolher a representação

| O que o funcionário precisa entender | Campo e decisão |
| --- | --- |
| Ordem de ações | Use `flow.nodes` com verbos curtos, passos conectados e resultado observável. Duas ligações que podem ocorrer na mesma entrega formam uma sequência. |
| Escolha entre caminhos | Use `flow.decision` com pergunta, condição, ação e consequência por ramo. Confira limites exatos e exceções. Se a decisão for direta, use `nodes: []`. |
| Associação sem ordem | Use `relations` com uma raiz e relações nomeadas. Exemplo de uso é ligar cada forma de pagamento à maquininha correspondente. |
| Comparação de quantidades | Use `chart` com rótulos, unidades, valores em texto e legenda que explique a leitura. Use dados do ERP ou exemplos identificados. Preserve o zero e o sinal nas comparações. |
| Conferência prática | Liste os itens em `checklist` para leitura imediata. Preserve os IDs. |
| Caso concreto | Use `subtitle` para situar o caso, `example.fields` para as decisões e `example.result` para o resultado. Mostre como chegar ao resultado com dados fictícios. |
| Dúvida frequente | Escreva a pergunta em `title` e uma resposta curta em `quickAnswer`. O leitor pode consultá-la na página inicial e abrir o slide se precisar de detalhes. |

A Academia é para leitura e consulta. Não crie exercícios, questionários, formulários de treinamento, notas ou respostas obrigatórias. Mantenha os exemplos resolvidos visíveis sem exigir interação. Use falas sugeridas e situações da loja. Links para o ERP devem identificar o destino e não executar ações nos registros da loja.

## Manter a Academia ao longo do tempo

- Revise `data/ruleUpdates.ts` somente quando houver mudança real na regra ou no funcionamento da loja. Adicione uma entrada com ID único, data ISO, resumo do que mudou e `moduleId` e `lessonId` válidos. Use `slideId` para apontar direto à orientação se necessário. Mantenha os mais recentes no topo e preserve os IDs já lidos. Redação, layout, novos exemplos ou diagramas da mesma regra não geram aviso.
- Preserve a rota `/academia` com `tema`, `topico` e `slide`. Inclua o conteúdo visível de novos formatos em `searchCourse`. A busca deve encontrar palavras sem acento e permitir abrir cada slide pertinente. Conferir uma resposta rápida na página inicial deve preservar o ponto de leitura.
- Preserve a chave de progresso por usuário, as marcações anteriores, a retomada e a leitura das atualizações. Alterações editoriais usam o conteúdo local. Não introduza uma consulta ao banco para montar uma aula estática.
- Na revisão visual, considere a largura disponível dentro do ERP. Evite setas desconectadas, títulos cortados, texto minúsculo e rolagem horizontal. Em telas estreitas, empilhe os nós na ordem de leitura. Mantenha o sumário acessível, os rótulos em texto, foco visível, contraste nos dois temas e navegação por teclado.
- Informe o que foi revisto e quais orientações da loja continuam pendentes. Diferencie prévia visual, verificação de tipos e validação funcional ao relatar o resultado.
