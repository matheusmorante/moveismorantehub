# Histórico fiscal de 11/12/2026

## Contagens da sincronização de NCM

A aplicação da sincronização contava códigos incluídos, inativados e alterados antes de percorrer os mesmos registros para gravar os respectivos eventos de auditoria. A função passou a usar a quantidade de linhas gravadas em cada inserção para montar o resumo fiscal da sincronização.

- A definição começa na linha 56. As contagens são obtidas nas linhas 90, 98 e 118. [Migration](../../supabase/migrations/20261211132100_read_notification_payloads_and_reuse_ncm_audit_counts.sql#L56)
- A rotina aplica a confirmação de acesso, a validade da prévia, o volume mínimo da fonte e a vigência dos códigos antes de completar a importação. [Índice fiscal](README.md#referências-atuais)

As três contagens antigas usavam os mesmos predicados dos eventos. O plano de leitura comparou os 10.516 códigos da última execução e o histórico confirmou que os contadores coincidiram com os eventos em quatro execuções com alterações. O catálogo confirmou a definição instalada, as permissões e a agenda ativa. A próxima rodada do cron usará a definição instalada. [Medições e reversão](../auditorias/roadmap-otimizacao-consumo-supabase.md#11122026--reaproveitar-as-contagens-da-auditoria-na-sincronização-ncm-sce-417)
