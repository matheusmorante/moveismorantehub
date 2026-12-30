# Ideias e Melhorias — Editor de Ambientes (RoomPlanner)

Registro atualizado em 2026-12-30 com o status das ferramentas baseadas na referência Planner 5D / Floorplanner / SketchUp.

## Concluído
- **Barra superior em 2 linhas (`56 px` + `44 px`):** projeto / `2D`–`3D` / Salvar na linha 1; Selecionar, Mover, **Medir (Régua livre `E`)**, Desfazer/Refazer, **Duplicar (`Ctrl+D`)**, Girar (`R`), Excluir (`Del`), Encaixe magnético, Grade e Cotas na linha 2.
- **Menu lateral esquerdo em Rail (`78 px`) + Painel contextual recolhível (`264 px`):**
  - **Construir:** Estrutura (**Parede**, **Ambiente**, **Pilar**, **Escada**) e Aberturas (**Porta**, **Janela**).
  - **Móveis:** **Pesquisa instantânea** (`Pesquisar móveis…`), **Básicos (36)** por cômodo, **3D Grátis (84 modelos PBR CC0 do Poly Haven)** e **Produtos ERP** com medidas reais.
  - **Materiais:** **60 Pisos** e **60 Paredes** separados por tópicos com texturas procedurais 2D + 3D.
  - **Anotações:** **Texto / Nota livre**, **Linha auxiliar com cota**, **Régua livre** e lista clicável das anotações na planta.
  - **Camadas:** Visibilidade (`Móveis`, `Cotas`, `Nomes`, `Anotações`, `Grade`), **Bloqueio por camada** (`Estrutura e paredes`, `Móveis`, `Anotações`) e lista clicável de ambientes.
- **Painel direito contextual (`Properties` `272 px` / `MaterialPicker` `340 px`):**
  - **Móvel / Pilar / Escada:** Largura, **Altura**, Profundidade, Rotação, Encaixe magnético (`Desligado` / `Paredes` / `Máximo`) e **Travar/Destravar**.
  - **Parede:** Comprimento, **Espessura individual**, **Altura individual**, Material e Bloqueio.
  - **Ambiente:** Nome, Largura, Profundidade, Área, **Pé-direito individual**, Piso, Paredes e Bloqueio.
  - **Porta:** Largura, **Altura individual**, Inverter abertura e Bloqueio.
  - **Janela:** Largura, **Altura individual**, **Distância do piso (peitoril)** e Bloqueio.
  - **Anotação / Linha auxiliar:** Texto/Rótulo, Comprimento, Cor e Bloqueio.
- **Persistência isolada por projeto** no `localStorage` e JSON (geometria, materiais, altura/espessura, anotações, bloqueios e configurações do painel).

## Pendentes (melhorias futuras opcionais)
- Exportação de imagem/PDF da planta 2D ou captura da maquete 3D para envio ao cliente.
- Sincronização em nuvem (Supabase) das plantas por cliente/orçamento do ERP.
