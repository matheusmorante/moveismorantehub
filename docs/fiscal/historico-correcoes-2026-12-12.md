# Histórico fiscal de 12/12/2026

## Prazos da conclusão automática

O seletor da conclusão automática repetia a verificação de pendências e o cálculo da validade dos prazos. Uma operação de venda pendente ou sem data já gera prazo nulo. O cron passou a verificar todos os prazos com `bool_and` e a selecionar o último com `max`. A lista implícita usa a data do pedido quando a venda não tem agendamentos próprios.

- Na migration, a função começa na linha 16. O seletor calcula o último prazo na linha 119, identifica pendências na linha 122 e reutiliza o agendamento e a data nas linhas 136 e 152. A guarda da linha 194 exige prazo em todas as operações de venda. As linhas 198 a 201 encaminham cada tipo de pedido ao cálculo correspondente. O laço de processamento a partir da linha 242 coincide com a definição anterior. [Migration operacional](../../supabase/migrations/20261212114534_reuse_fulfillment_operation_dates_and_validity.sql#L16)
- As leituras de sete cenários compararam os mesmos candidatos, datas de atualização, ordem e prazos. A conferência histórica encontrou 13 assistências e zero devoluções elegíveis. A regra de devolução foi conferida no código. Após a aplicação, os 17 candidatos do horizonte de 30 dias coincidiram e a rodada programada das 08h46 BRT concluiu com sucesso. O catálogo confirmou a função restrita a `postgres` e a cadência de dois minutos. [Medições e reversão](../auditorias/roadmap-otimizacao-consumo-supabase.md#12122026--conferir-os-temporários-e-reaproveitar-prazos-da-conclusão-automática-sce-435)
