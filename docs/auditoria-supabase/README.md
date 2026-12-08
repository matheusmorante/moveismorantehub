# Auditoria contínua de consumo e desempenho do Supabase

Este diretório guarda os diagnósticos incrementais, propostas, decisões e métricas da auditoria do MoranteHub. A automação está ativa e executa uma vez por dia no projeto local do Codex desde 28/11/2026. Avisos automáticos são limitados a falhas de execução para evitar alertas repetidos; achados e pedidos de aprovação ficam nos arquivos e no resultado de cada execução.

Desde 07/12/2026, a automação cobre duas frentes: acompanhar Log Query e Log Ingestion sem consultar logs em ciclos agendados; e auditar consultas SQL candidatas por métricas de Query Performance e Database Observability quando estiverem disponíveis em uma interface de leitura segura. A automação não altera código funcional, banco ou configuração. Consulte os registros [Log Query](causa-raiz-log-query.md), [Log Ingestion](causa-raiz-log-ingestion.md), [linha do tempo](linha-do-tempo-consumo.md), [experimentos propostos](experimentos-isolamento.md), [diagnósticos](diagnosticos.md) e [propostas](propostas.md).

## Estado inicial — 26/11/2026

- Projeto Supabase operacional consultado: MoranteHub, referência hkoxhourxwlddgsfdgws, região sa-east-1.
- A primeira execução analisou somente leitura o intervalo de logs de 10:55 a 11:20 BRT e os contadores cumulativos do PostgreSQL.
- Os valores de Log Query e Log Ingestion informados na solicitação são uma linha de base relatada pelo operador, não uma leitura atual do medidor oficial.
- Nenhum código, dado, configuração do Supabase, cron job, migration, commit, deploy ou OTA foi alterado.

## Propostas aprovadas em 26/11/2026

As otimizações da agenda, da listagem de pedidos, dos alertas e do dispatcher fiscal foram aplicadas ao Supabase operacional. O recorte do `auto_explain` tem uma medição amostral e aguarda comparação com o medidor oficial. [Decisões e resultados](historico.md#2026-11-26--implementação-das-quatro-propostas-aprovadas).

## Arquivos

- [Diagnósticos](diagnosticos.md): problemas observados, evidências, impacto e confiança.
- [Propostas](propostas.md): opções de correção e decisões por identificador.
- [Histórico](historico.md): execuções, decisões e validações.
- [Métricas](metricas.md): valores medidos e limitações de cada fonte.
- [Causa raiz de Log Query](causa-raiz-log-query.md): histórico acessível de consultas, suspeitas e limites de atribuição.
- [Causa raiz de Log Ingestion](causa-raiz-log-ingestion.md): fontes candidatas e evidências de volume de logs.
- [Linha do tempo do consumo](linha-do-tempo-consumo.md): medições, janelas consultadas e lacunas de histórico.
- [Experimentos de isolamento](experimentos-isolamento.md): próximos passos propostos; nenhum teste de isolamento foi iniciado.

## Histórico existente

Antes de iniciar novos recortes, consulte também o [roadmap anterior de otimização de consumo](../auditorias/roadmap-otimizacao-consumo-supabase.md) e a [auditoria dos filtros de pedidos no servidor](../auditorias/pedidos-filtros-servidor-2026-11-04.md). O SCE-033 já removeu a segunda avaliação desnecessária de agenda para ERP e logística, e a migration 20261121155207 já estendeu o timeout somente das RPCs de pedidos revisadas. Não reabrir essas correções sem regressão ou alteração relevante.

## Guardas

As execuções da automação podem ler código e configurações locais não sensíveis, metadados/advisors e métricas de observabilidade por interfaces somente de leitura que não consultem logs. Não executar SQL de exploração no banco operacional, consultas ao serviço de logs, testes, migrations, DML, deploy, commit ou push. Atualizar somente estes documentos de auditoria e apenas quando houver evidência nova. Implementações ficam para uma tarefa separada e revisável.

Registrar Log Query, Log Ingest, custo SQL, chamadas e egress com a fonte e a janela de cada medida. Nos ciclos agendados, acompanhar Log Query/Log Ingest somente por documentação, históricos locais, código/configuração não sensíveis e Usage quando uma interface estritamente de Usage estiver disponível; nunca consultar o serviço de logs. Um pedido manual futuro, direto e específico sobre um período poderá ser avaliado fora da automação, em uma única leitura read-only inédita de até 15 minutos, com limites ISO explícitos, filtro estreito e sem payload sensível. Não repetir intervalos anteriores.
