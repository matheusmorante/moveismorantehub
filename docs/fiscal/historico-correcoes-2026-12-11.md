# Histórico fiscal de 11/12/2026

## Contagens da sincronização de NCM

A aplicação da sincronização contava códigos incluídos, inativados e alterados antes de percorrer os mesmos registros para gravar os respectivos eventos de auditoria. A função passou a usar a quantidade de linhas gravadas em cada inserção para montar o resumo fiscal da sincronização.

- A definição começa na linha 56. As contagens são obtidas nas linhas 90, 98 e 118. [Migration](../../supabase/migrations/20261211132100_read_notification_payloads_and_reuse_ncm_audit_counts.sql#L56)
- A rotina aplica a confirmação de acesso, a validade da prévia, o volume mínimo da fonte e a vigência dos códigos antes de completar a importação. [Índice fiscal](README.md#referências-atuais)

As três contagens antigas usavam os mesmos predicados dos eventos. O plano de leitura comparou os 10.516 códigos da última execução e o histórico confirmou que os contadores coincidiram com os eventos em quatro execuções com alterações. O catálogo confirmou a definição instalada, as permissões e a agenda ativa. A próxima rodada do cron usará a definição instalada. [Medições e reversão](../auditorias/roadmap-otimizacao-consumo-supabase.md#11122026--reaproveitar-as-contagens-da-auditoria-na-sincronização-ncm-sce-417)

## Leitura dos marcadores de teste nos pedidos

A listagem do ERP e do app e o sino do ERP checavam metadados de teste em cada pedido e montavam a lista dos textos antes de procurar o marcador. A checagem passou a usar o leitor de metadados quando há estruturas elegíveis e a comparar os textos diretamente.

- A função começa na linha 23. O filtro que precede a leitura de metadados começa na linha 33, e a comparação textual começa na linha 32. [Migration](../../supabase/migrations/20261211133722_skip_unneeded_order_artifact_reads.sql#L23)
- A comparação constatou os mesmos 72 pedidos marcados entre 1.200, inclusive ao ler a função instalada. As listagens de ERP e app coincidiram nos 15 IDs, no total e nas somas. O sino devolveu os mesmos 25 rascunhos. O catálogo confirmou as permissões.

As medições e a reversão estão no ciclo SCE-418, com provas de leitura no banco operacional. [Roadmap de consumo](../auditorias/roadmap-otimizacao-consumo-supabase.md#11122026--ler-metadados-de-teste-sob-demanda-na-listagem-sce-418)
