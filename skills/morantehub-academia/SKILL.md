---
name: morantehub-academia
description: Criar e revisar aulas e a interface da Academia Morante no ERP MoranteHub. Escolher modelos de ensino, exemplos resolvidos e blocos de leitura conforme o objetivo. Usar também quando mudar uma rotina, condição comercial ou regra ensinada à equipe.
---

# Academia Morante

Use a pasta `erp/src/pages/App/Academy` na raiz do MoranteHub. Se estiver usando uma cópia instalada, consulte a versão do projeto em `skills/morantehub-academia/SKILL.md` e dê preferência às orientações vigentes do repositório. Leia a seção 27 de `AGENTS.md`, o `README.md` da Academia e os arquivos dos temas afetados.

## Descobrir o que ensinar

- Parta de uma pergunta real do funcionário. Identifique onde ele está, o que vê, o que deve fazer e qual resultado deve conferir. Explique por que o procedimento importa e qual problema previne.
- Confira os botões, campos, ordem, condições, permissões e consequências no ERP e, quando a aula incluir o app, no aplicativo. Para procedimentos de estoque e fiscais, siga as referências vigentes do projeto. Prefira a mesma fonte de dados do produto para taxas e limites. Em assuntos comerciais, preserve as condições e as exceções que a loja confirmou.
- Localize outras aulas, falas, gráficos, listas de conferência, exemplos e respostas rápidas que ensinam a mesma regra. Reaproveite o conteúdo em `data/sharedLessonContent.ts` nas orientações que se repetem. Avaria no depósito, por exemplo, envolve tanto a montagem quanto o estoque e o atendimento.
- Se faltar uma política da loja, mantenha a lacuna explícita. Se todo o tópico depender dela, use `inPreparation: true`. Se apenas parte estiver pendente, ensine a parte confirmada e sinalize o que falta. Não invente aprovação de crédito, percentuais, prazos ou falas obrigatórias.

## Organizar a aula

- **Tema** é a área em `data/index.ts`. Cada `AcademyModule` representa um tema. Use `lesson.topic` para agrupar um **módulo**, `AcademyLesson` para cada **tópico** e `lesson.slides` para seus **slides**. Agrupe tarefas na ordem de uso. Mantenha a mesma sequência no sumário e no avanço. Preserve IDs publicados e links de entrada.
- Dê ao tópico um título que ajude a encontrá-lo e um resumo do que a pessoa aprenderá. Em cada slide, use uma pergunta ou ação como título. A etiqueta curta dá contexto sem repetir o título nem fixar a numeração do slide.
- Separe ideias em `paragraphs` curtos. Use `steps` só quando a ordem importar e `bullets` para itens independentes. Prefira a linguagem do balcão aos termos internos do código. Dê exemplos concretos, como o destino de uma entrega ou uma contagem física.
- Reserve `callouts` para uma consequência relevante, uma exceção ou uma fala que a equipe possa usar. Identifique a fala sugerida com `tone: 'script'`. Mostre um alerta junto da ação arriscada. Evite repetir abaixo do gráfico tudo que ele já explica.
- Revise o módulo inteiro em leitura contínua. Se dois blocos repetem a mesma informação, mantenha o mais fácil de consultar ou use o segundo para mostrar uma exceção. Em exemplos numéricos, confira a conta, os valores exatos nos limites e o que os dados permitem concluir. Comparar dois prazos distantes não demonstra qual é o menor prazo possível.

## Escolher o modelo da aula

Combine os blocos na ordem em que cada explicação ajuda o funcionário. Uma aula pode ter mais de um modelo, como visão geral de uma venda, passos com capturas e um caso resolvido.

| Objetivo | Como montar | Exemplo na Academia |
| --- | --- | --- |
| Executar um procedimento | Apresente finalidade e resultado verificável. Use `steps` para ações curtas, `flow.nodes` para etapas dependentes e `walkthrough` para cliques em ordem. Inclua alertas sobre erros, uma demonstração com dados fictícios e `checklist` para conferência quando fizer sentido. | Registrar a venda do balcão e conferir o pedido agendado. |
| Entender relacionamentos | Apresente as entidades e use `graph` para ligações que explicam dependências reais. Escreva o efeito de cada ligação de forma que possa ser lido sem clicar. Use um exemplo para situar o mapa. | A venda agendada alimenta as consultas de estoque e logística. |
| Tomar uma decisão | Descreva a situação, as regras e os limites. Use `flow.decision` para ramos com ações e consequências diferentes. Mostre cenários comentados com `cards` ou `example`. | Atendimento com pagamento confirmado ou ainda pendente. |
| Comparar conceitos ou regras | Defina cada opção em `table` com cabeçalhos que façam sentido em todas as linhas. Use `cards` para casos que ajudem a reconhecê-las. | Produto simples, com variações ou composto. |
| Entender a importância de uma prática | Apresente o problema e compare, em `impact`, os encadeamentos com e sem a prática. Indique o que observar e a ação para evitar recorrência. Use `chart` com unidade, valores em texto e zero de referência quando o sinal ou a magnitude explicar o efeito. Use dados conhecidos ou marcados como exemplo. | Divergência de estoque que muda o combinado da entrega. |
| Conhecer uma interface | Use `hotspots` com uma captura sem dados pessoais para explicar controles em qualquer ordem. Mantenha todas as descrições abaixo da imagem e dê um nome acessível a cada ponto. | Tipo, nome, origem e categoria no cadastro de produtos. |
| Aprender com um caso | Descreva o contexto em `subtitle`. Apresente em `example.fields` as evidências e a ação indicada, e em `example.result` o desfecho. Mostre o raciocínio antes de apresentar novas alternativas. | Porta de guarda-roupa avariada após a entrega. |
| Acompanhar o trabalho entre setores | Use `swimlane` para identificar a área, o que ela faz e o que entrega à próxima. Use `timeline` quando a data, o prazo ou o momento forem a informação principal. | Uma mesa passa por Atendimento, Vendas, Estoque e Entrega. |

Uma associação direta cabe em `table` ou `bullets`. Reserve `table.compact` para pares curtos que precisam continuar lado a lado no celular, como parcelas e taxas. Em `walkthrough`, escreva os passos para que a sequência também seja clara em **Ler todos os passos**. Use `quickAnswer` para responder às dúvidas frequentes na página inicial e preservar o acesso à seção com a orientação completa.

A Academia é para leitura e consulta. Apresente a prática como demonstração comentada e as perguntas de revisão como explicações prontas. Todos os exemplos, resultados e listas de conferência devem estar disponíveis sem tarefa, marcação, resposta, pontuação ou envio. Use interações opcionais para navegar por capturas e destacar regiões ou ligações. Mantenha o progresso como marcação voluntária. Links para o ERP devem identificar o destino e apenas abrir a tela correspondente.

## Manter a Academia ao longo do tempo

- Revise `data/ruleUpdates.ts` somente quando houver mudança real na regra ou no funcionamento da loja. Adicione uma entrada com ID único, data ISO, resumo do que mudou e `moduleId` e `lessonId` válidos. Use `slideId` para apontar direto à orientação se necessário. Mantenha os mais recentes no topo e preserve os IDs já lidos. Redação, layout, novos exemplos ou diagramas da mesma regra não geram aviso.
- Preserve a rota `/academia` com `tema`, `topico` e `slide`. Inclua o conteúdo visível de novos formatos em `searchCourse`. A busca deve encontrar palavras sem acento e permitir abrir cada slide pertinente. Conferir uma resposta rápida na página inicial deve preservar o ponto de leitura.
- Preserve a chave de progresso por usuário, as marcações anteriores, a retomada e a leitura das atualizações. Alterações editoriais usam o conteúdo local. Não introduza uma consulta ao banco para montar uma aula estática.
- Na revisão visual, considere a largura disponível dentro do ERP. Evite setas desconectadas, títulos cortados, texto minúsculo e rolagem horizontal. Em telas estreitas, empilhe os nós na ordem de leitura. Mantenha o sumário acessível, os rótulos em texto, foco visível, contraste nos dois temas e navegação por teclado.
- Informe o que foi revisto e quais orientações da loja continuam pendentes. Diferencie prévia visual, verificação de tipos e validação funcional ao relatar o resultado.
