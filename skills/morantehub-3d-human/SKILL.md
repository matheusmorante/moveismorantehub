---
name: morantehub-3d-human
description: Modelar, revisar e refinar personagens humanos 3D (GLB) para o RoomPlanner do MoranteHub com anatomia realista, circunferências fiéis sem aspecto tubular, projeção facial PBR limpa, mãos/dedos articulados e validação visual multi-ângulo em WebGL headless.
---

# Modelagem 3D de Humanos — MoranteHub RoomPlanner

Use esta skill sempre que criar, corrigir ou auditar personagens humanos 3D (ex.: `person:rodrigo-morante`) em `erp/public/models/people/`, `erp/rod-study.local.js` ou `erp/src/pages/App/RoomPlanner/`.

## 1. Escolha do Melhor Processo (Hierarquia de Qualidade)

Sempre priorize o processo que entregue a melhor anatomia e fidelidade visual dentro das ferramentas disponíveis no ambiente:

1. **Preferencial — Base anatômica humana real (CC0/licenciada) + ajuste/bake para GLB:**
   - Quando Blender, MakeHuman / MPFB2 ou um base mesh humano anatômico licenciado estiver disponível, parta de uma malha com topologia humana contínua (dedos, palma, orelhas, ombros, joelhos e pescoço organicamente conectados) em vez de construir primitivas do zero.
   - Ajuste proporções reais, postura e roupas reais sobre a malha, projete fotos de referência de forma limpa (frente + perfis, quando disponíveis), faça *bake* de `normalMap`, `roughnessMap` e AO, e exporte GLB otimizado para o Three.js/RoomPlanner.
2. **Procedural / Híbrido em Three.js (quando não houver suíte de escultura/base mesh disponível):**
   - **Nunca** modele dedos, polegar, braços ou pescoço com `TubeGeometry` de raio constante, cilindros perfeitos ou esferas soltas nas pontas.
   - Modele membros, mãos e dedos com **lofting orientado ao eixo do osso (*parallel-transport / Bishop frame*)** — seções transversais sempre **perpendiculares** à tangente da curva 3D, jamais fatias horizontais paralelas ao chão em membros inclinados.

## 2. Regras Anatômicas Obrigatórias (Fim do Aspecto "Tubo")

### Mãos e Dedos
- **Palma anatômica:** seção elíptica-côncava (arco palmar por dentro, dorso levemente convexo), **eminência tenar** (volume muscular na base do polegar), **eminência hipotenar** na borda ulnar, tendões extensores sutis no dorso e **4 cabeças metacarpais (nós MCP)** alinhadas em arco natural (indicador/médio mais altos, mínimo mais recuado).
- **Dedos com 3 falanges reais (proximal, média e distal):**
  - Seção **oval achatada** no sentido dorso-palmar (`espessura ≈ 0,80–0,88 × largura`), nunca circular.
  - **Variação real de circunferência:** base proximal mais larga conectada à membrana interdigital (*webbing*), leve dilatação nos nós articulares **PIP** e **DIP**, estreitamento suave no corpo de cada falange e ponta fechada organicamente em domo suave (sem esfera colada).
  - **Dobra articulada por falange** (quebra de ângulo suave em PIP e DIP) e **leito ungueal** discreto achatado no dorso distal (sem "bolinhas brancas" artificiais).
- **Polegar com 2 falanges + metacarpo:** nasce organicamente da eminência tenar, com base larga e transição contínua, nunca espetado como tubo separado na lateral da palma.
- **Conexão Pulso → Palma:** sempre que possível, unifique **braço → antebraço → pulso → palma** em uma **única malha contínua** (*Bishop frame* com pronação suave até alinhar ao dorso da mão), eliminando qualquer linha de corte no punho; afine a espessura distal da palma nos nós MCP para casar rente ao dorso dos dedos (sem "prateleira") e aplique `rootTaper` nos primeiros ~14% embutidos da raiz de cada dedo/polegar para evitar rebarbas laterais.

### Braços, Ombros e Pescoço
- **Braço e antebraço em frame orientado ao osso:**
  - Volume diferenciado de **deltoide**, **bíceps** (cheio anterior-lateralmente), **tríceps** (posterior), **cotovelo** (fossa cubital anterior + olécrano posterior) e **antebraço em pronação** (mais cheio no terço proximal pelo braquiorradial, afinando em direção a um pulso elíptico achatado com discreta saliência da cabeça da ulna).
- **Pescoço e cabeça em malha contínua:**
  - Unifique **pescoço → submento → mandíbula → nuca → crânio** em uma única malha contínua (com altura `y(a)` variando suavemente entre frente, lateral e nuca e rotação cervical progressiva até `turn`), eliminando linhas diagonais abaixo da orelha e degraus de 90° no occipício; mantenha inclinação cervical natural, base alargada no **trapézio**, relevo suave dos **esternocleidomastóideos (SCM)** e pomo de Adão discreto.

### Cabeça, Rosto, Orelhas e Cabelo
- **Rosto = escultura 3D + pintura PBR, NUNCA foto projetada:** é proibido projetar/colar a foto de referência como textura do rosto (gera aspecto de "imagem colada" e torta). A foto serve apenas como **referência de proporções e paleta**. Esculpa na geometria: arcada supraorbital, órbitas profundas, **globos oculares 3D esféricos** (íris com compensação equiretangular 2:1 e sombra da pálpebra), pálpebras espessas abraçando o globo, cílios, nariz (násio, dorso, ponta, asas, narinas escavadas), lábios com fenda oral e queixo. Use apenas funções **simétricas C∞** em `x = 0` (pares de gaussianas `g(x-x0)+g(x+x0)`, nunca `g(abs(x)-x0)` centrado) para evitar vinco vertical no meio da boca/nariz.
- **Pintura PBR procedural alinhada 1:1:** gere `albedo`, `roughnessMap` e `normalMap` pixel a pixel usando o mesmo avaliador de coordenadas da malha (zonas cromáticas: testa dourada, bochechas/nariz rosados, sombra de barba, AO periocular/nasal/labial, lábios, sobrancelhas fio a fio). Exporte texturas de cor como JPEG (`userData.mimeType='image/jpeg'`) para manter o GLB leve.
- **(Legado, só se houver projeção) UV lateral e cervical estritamente monotônico por hemisfério:** nunca interpole `px` cruzando o centro da foto (`a < 0` permanece no hemisfério esquerdo e `a >= 0` no hemisfério direito) e mantenha `py` do pescoço abaixo da zona borrada da máscara facial — isso impede matematicamente "boca/olho fantasma" na bochecha/nuca e listras verticais no pescoço.
- **Orelhas anatômicas arredondadas:** contorno elíptico-orgânico (sem ponta superior afilada), hélice, anti-hélice, concha e trago, usando faixa dedicada limpa no atlas.
- **Cabelo curto / degradê:** cor fiel às amostras da foto (sem multiplicador quente no material que avermelhe o castanho), transição suave nas têmporas e costeletas sem recortes triangulares duros.
- **`roughnessMap` facial PBR:** córneas úmidas (`~0.14`), lábios hidratados (`~0.48`), nariz/testa sutis (`~0.64`) e pele fosca (`~0.76–0.80`).

### Roupas e Caimento
- **Tronco, mangas e calça:** seções anatômicas não-circulares (peitoral, escápulas, glúteo, quadríceps, panturrilha), dobras direcionadas nos pontos reais de tensão (axilas, cintura, cavalo, atrás dos joelhos e sobre o peito do pé), evitando efeito "sanfona" uniforme ou cano rígido.
- **Transição quadril ↔ pernas:** sobreposição contínua na pelve/virilha sem degrau lateral.

## 3. Materiais PBR e Otimização do GLB

- **Texturas PBR no corpo e roupas:** evite superfícies lisas só de cor sólida. Use micro-textura / `bumpMap` (ou `normalMap`) + `roughnessMap` calibrados para:
  - Pele dos braços e mãos (poros sutis, leve rubor nos nós/pontas dos dedos, `roughness ~0.74–0.80`).
  - Jeans (trama diagonal *twill* + lavagem sutil + costuras, `roughness ~0.88–0.92`).
  - Malha de algodão (micro-trama fosca, `roughness ~0.92`).
  - Couro das botas (grão fino + brilho semi-fosco, `roughness ~0.42–0.50`) e feltro do chapéu (`roughness ~0.95`).
- **Orçamento de GLB:** manter o arquivo final leve para carregamento ágil no RoomPlanner (idealmente `<= 4,5 MB`), com medidas reais em metros (`units: 'm'`), pés apoiados exatamente em `y = 0` e dimensões sincronizadas em `erp/src/pages/App/RoomPlanner/personModel.ts`.

## 4. Validação Obrigatória em WebGL Headless

Antes de publicar em `erp/public/models/people/` e encerrar a tarefa:

1. **Renderizar e inspecionar visualmente (Playwright headless + Chromium/SwiftShader)** no mínimo:
   - `frontal`, `foto` (3/4 esquerdo), `angulo` (3/4 direito), `perfil`, `nuca`, `posicao` (corpo inteiro), `lado` (perfil do corpo), `costas`, `mini` e **close específico das mãos e antebraços** (`maos` / `maoDir` / `maoEsq`) para confirmar ausência de tubos, juntas quebradas ou dedos colados/flutuando.
2. **Validar no `Plan3D` real do ERP** (`rod-study.local.spec.ts` → teste `planta`):
   - `feet ≈ 0`, estatura exata sem chapéu (`1,80 m`) e altura total (`heightWithHat`), carregamento de todas as texturas sem erros de console e colisão de portas respeitando a malha (`gap > 5 mm`, `limited === true`).
3. **Executar testes unitários do RoomPlanner:**
   - `npx vitest run src/pages/App/RoomPlanner/plan.test.ts src/pages/App/RoomPlanner/MaterialPicker.test.tsx src/pages/App/RoomPlanner/topDownSnapshot.test.ts`
4. **Atualizar documentação:** sincronizar medidas em `personModel.ts` e registrar as melhorias/limitações (ex.: ausência de fotos de perfil) em `docs/planos/room-planner-ideias-pendentes.md`.
