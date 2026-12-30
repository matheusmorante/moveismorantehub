# Ideias e Melhorias — Editor de Ambientes (RoomPlanner)

Registro atualizado em 2026-12-30 com o status das ferramentas baseadas na referência Planner 5D / Floorplanner / SketchUp.

## Concluído
- **Barra superior em 2 linhas (`56 px` + `44 px`):** projeto / `2D`–`3D` / Salvar na linha 1; Selecionar, Mover, **Medir (Régua livre `E`)**, Desfazer/Refazer, **Duplicar (`Ctrl+D`)**, Girar (`R`), Excluir (`Del`), Encaixe magnético, Grade e Cotas na linha 2.
- **Menu lateral esquerdo em Rail (`78 px`) + Painel contextual recolhível (`264 px`):**
  - **Construir:** Estrutura (**Parede**, **Ambiente**, **Pilar**, **Escada**) e Aberturas (**Porta**, **Janela**).
  - **Móveis:** **Pesquisa instantânea** (`Pesquisar móveis…`), **Básicos (36)** por cômodo, **Cozinha Florença — Móveis Sul (13 módulos procedurais 2D/3D em Canary/Off-White e Angelin/Cinza)**, **3D Grátis (135 modelos GLB CC0 instalados localmente — Kenney & Quaternius — + 84 modelos PBR CC0 do Poly Haven)** e **Produtos ERP** com medidas reais e vínculo automático com os modelos procedurais da linha Florença.
- **Edição 2D e 3D:** pisos, móveis e objetos podem ser selecionados, movidos e editados tanto no 2D quanto direto na maquete 3D; paredes e aberturas permanecem restritas ao 2D.
- **Modo Realidade Virtual / Primeira Pessoa (FPS):** acesso direto pela barra superior (`RV`) ou painel 3D, com caminhada por **`W A S D` / Setas** (`Shift` para andar mais rápido), rotação da câmera pelo **mouse** (Pointer Lock FPS com mira central + fallback por arraste), **altura da câmera na cabeça configurável** (`0,80 m` a `2,20 m` via slider, campo numérico validado com Zod, presets `1,15 m` / `1,50 m` / `1,65 m` / `1,80 m` ou teclas `Q`/`E`, persistida por projeto), **colisão suave em paredes com passagem livre em portas** (desligável) e teleporte por ambiente.
  - **Materiais:** **60 Pisos** e **60 Paredes** separados por tópicos com texturas procedurais 2D + 3D.
  - **Anotações:** **Texto / Nota livre**, **Linha auxiliar com cota**, **Régua livre** e lista clicável das anotações na planta.
  - **Camadas:** Visibilidade (`Móveis`, `Cotas`, `Nomes`, `Anotações`, `Grade`), **Bloqueio por camada** (`Estrutura e paredes`, `Móveis`, `Anotações`) e lista clicável de ambientes.
- **Painel direito contextual (`Properties` `272 px` / `MaterialPicker` `340 px`):**
  - **Móvel / Pilar / Escada:** Largura, **Altura**, Profundidade, Rotação, **troca de acabamento Florença (`Canary / Off-White` ↔ `Angelin / Cinza`)**, Encaixe magnético (`Desligado` / `Paredes` / `Máximo`) e **Travar/Destravar**.
  - **Parede:** Comprimento, **Espessura individual**, **Altura individual**, Material e Bloqueio.
  - **Ambiente:** Nome, Largura, Profundidade, Área, **Pé-direito individual**, Piso, Paredes e Bloqueio.
  - **Porta:** Largura, **Altura individual**, Inverter abertura e Bloqueio.
  - **Janela:** Largura, **Altura individual**, **Distância do piso (peitoril)** e Bloqueio.
  - **Anotação / Linha auxiliar:** Texto/Rótulo, Comprimento, Cor e Bloqueio.
- **Persistência isolada por projeto** no `localStorage` e JSON (geometria, materiais, altura/espessura, anotações, bloqueios e configurações do painel).

## Pendentes (melhorias futuras opcionais)
- Exportação de imagem/PDF da planta 2D ou captura da maquete 3D para envio ao cliente.
- Sincronização em nuvem (Supabase) das plantas por cliente/orçamento do ERP.
