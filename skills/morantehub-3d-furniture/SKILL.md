---
name: morantehub-3d-furniture
description: Modelar, revisar e corrigir móveis 3D/2D procedurais e composições moduladas no RoomPlanner do MoranteHub (especialmente Cozinha Florença e linhas de catálogo). Garantir fidelidade visual às imagens do produto, acabamentos PBR corretos (brilho vs fosco), pivôs/articulações sem colisão, pistões a gás reais, composições em escala 1:1 e snapshots 2D ortográficos sobrepostos.
---

# Modelagem 3D e 2D de Móveis — MoranteHub RoomPlanner

Use esta skill sempre que criar, ajustar ou auditar módulos procedurais, composições, materiais, portas/gavetas animadas, ferragens ou a visão 2D de móveis em `erp/src/pages/App/RoomPlanner/`.

## 1. Inspeção obrigatória das imagens e especificações do produto

Antes de alterar geometria ou material, confira cada detalhe visível nas fotos/vídeos e na ficha do fabricante:

- **Medidas e proporções reais:** largura, profundidade, altura, altura dos pés, tampo, porta passante inferior (`+20 mm` abaixo da caixa em aéreos/torre), altura exata de portas (ex.: torre superior `50 cm`, aéreos `61 cm`, basculante `34 cm`), alinhamento de topo (`2,20 m`) e altura de bancada (`0,90 m`).
- **Acabamento por cor (nunca copiar brilho de uma linha para outra):**
  - Diferencie explicitamente **alto brilho / laca** (ex.: `Canary / Off-White`: `clearcoat: 1`, `roughness` baixa, `reflectivity` e `envMapIntensity` ativos) de **cor sólida fosca sem brilho** (ex.: `Angelin / Cinza`, foto oficial Móveis Sul com RGB aparente `#938C89`–`#968F8C`: `roughness >= 0.9`, `clearcoat: 0`, `clearcoatRoughness: 1`, `reflectivity: 0`, `envMapIntensity: 0`).
  - Ao zerar `envMapIntensity` e `clearcoat` para superfícies foscas sob `ACESFilmicToneMapping` (Three.js 0.180), **remova** multiplicadores antigos de compensação de brilho (ex.: `multiplyScalar(0.56)`) e calibre o albedo (`#c4beb9` → `#95908c`–`#a19c98` na tela sob as luzes do `Plan3D`) para que a cor final renderizada não fique escura nem azulada (`#a1aaae`).
  - Se o material fosco mantiver `envMap` por compatibilidade de shader/teste, mantenha `envMapIntensity: 0` e `reflectivity: 0` para eliminar qualquer reflexo.
- **Direção de veios e detalhes construtivos:** veio vertical nas laterais/portas de giro, horizontal em tampos/prateleiras/basculantes, meia-esquadria 45° real em molduras de vidro, perfil fino metálico champagne/alumínio, serigrafia interna, vidro reflecta e fitas LED embutidas (quantidade exata de prateleiras e fitas).
- **Puxadores e cavas:** frente reta até a quina superior com chanfro 45° descendo para trás (`addChamferedFront`) e travessa recuada atrás da folha (`>= 1,5 mm` de folga para evitar z-fighting) quando for cava; porta passante inferior nos aéreos.
- **Interior real e eletros/louças separados:** caixaria oca em MDF 15 mm (laterais, base, topo/travessas, fundo recuado e prateleiras reais). Confira posição da cuba (ex.: centralizada com ralo, frisos e torneira), folga de forno/micro-ondas nos nichos e se cooktop/depurador são itens separados naquele módulo ou apenas na composição.

## 2. Pivôs, folgas, ferragens e zero colisões

- **Portas de giro (`hinge-y`) em módulos modulados (*full overlay*):**
  - Posicione o pivô sempre na **borda frontal externa** (`zFrontPlane`), com a folha se estendendo para `-Z`.
  - Com abertura `<= 90°` (padrão `0.488 * π` ≈ `87,8°`), nenhuma porta extrapola `[-w/2, +w/2]` nem atravessa paredes, módulos vizinhos ou gavetas abertas. Nunca use pivô na face traseira nem ângulos `> 90°` em módulos lado a lado.
- **Portas basculantes (`hinge-x`):**
  - Pivô na **quina frontal superior** (`y = yBottom + areaH`, `z = zFrontPlane`), folha em `localY ∈ [-areaH, 0]` e `localZ ∈ [-thickness, 0]`, impedindo que a folha invada o chapéu superior ao abrir.
- **Pistão a gás articulado:**
  - Calcule `barrelLen` e `rodLen` a partir das distâncias reais fechada (`dMin`) e aberta (`dMax`), garantindo que a haste **nunca desconecte aberta** (`dMax - barrelLen + engate <= rodLen`) nem **vaze pelo fundo fechada** (`rodLen <= dMin - folgaFundo`).
  - Atualize a haste diretamente por `dist - rodLen / 2` (sem clamps artificiais que desconectem a ponta da rótula).
  - Monte sempre suporte metálico fixo na lateral interna + braço em L na porta + **pinos horizontais paralelos ao eixo de giro `X`** + anel de vedação + rótula esférica na ponta.
  - Mantenha pistões em `userData.florencaStruts`, separando-os de `userData.florencaArticulations` (reservado a portas e gavetas).
- **Dobradiças caneco (`addCupHinge`):** sempre recuadas em `-Z` atrás da face traseira da folha fechada.
- **Gavetas (`slide-z`) e cuba da pia:**
  - Eleve a base da caixa da gaveta inferior acima da base de MDF (`>= 4 mm` livres).
  - Mantenha divisória e gaveteiro inteiramente fora da largura da cuba afundada da pia (zero intersecção fechada ou deslizando).
  - Escalone a abertura (`start`/`end` com `easeInOutCubic`) para portas abrirem antes das gavetas deslizarem e fecharem depois de as gavetas recolherem.
- **Tampos, chapéus e cantos oblíquos em L:**
  - Largura de tampos, chapéus e pia inox sempre rente às laterais `w` (saliência apenas para a frente `+Z`), impedindo invasão do módulo vizinho.
  - Em cantos oblíquos 45°, recue a largura das folhas proporcionalmente à espessura (`diagLen - 2 * zDoorFront - folga`) e feche as pontas com testeiras laterais.
  - Quando o aéreo de canto ficar ao lado de depurador ou item saliente, limite sua abertura (`ex.: 0.26 * π` ≈ `46,8°`).

## 3. Composições moduladas e proteção contra deformação

- **Soma exata por parede:** verifique que a soma das larguras/profundidades dos módulos bate exatamente com `spec.w` e `spec.d` em `florencaCatalog.ts` e com os módulos individuais.
- **Escala 1:1 obrigatória em composições fixas (`cozinha-6p-320`, `cozinha-12p-l`):**
  - Nunca aplique `sx = item.w / spec.w` ou `sz = item.d / spec.d` em composições moduladas; isso deforma larguras reais (ex.: Torre Quente de `70 cm` virando `51,9 cm` quando uma planta antiga salva com `d = 2,30 m` é aberta em um catálogo com `d = 3,10 m`).
  - Use `normalizeFlorencaCompositionShape` ao carregar do `localStorage` e importar JSON (`usePlans.ts`), deslocando o centro para manter o canto encostado nas paredes (`y - d/2` e, no L, `x + w/2`), inclusive quando rotacionado.
  - Em `erpProducts.ts`, force `spec.w`, `spec.d` e `spec.h` para composições vinculadas ao ERP.

## 4. Estado e animação de abrir/fechar portas

- Use `openDoorIds: Record<string, boolean>` como fonte única da verdade em `Planner.tsx`, derivando `allDoorsOpen` e `openDoorsCount` (exibindo contagem parcial quando nem todas estiverem abertas).
- Limpe chaves órfãs em `doorProgressRef` quando itens saírem da planta.
- No loop `requestAnimationFrame` de `Plan3D.tsx`, só marque `renderer.shadowMap.needsUpdate = true` e chame `draw()` quando houver mudança efetiva no frame.

## 5. Visão 2D igual ao 3D visto de cima (sobreposição)

- Em `topDownSnapshot.ts` + `Drawing.tsx`, renderize os móveis usando **um único `WebGLRenderer` offscreen compartilhado** com `THREE.OrthographicCamera` alinhada à planta (`up = (0, 0, -1)`), reaproveitando `buildFlorenca3D`, `furnishing` e modelos GLB de `gltfLibrary.ts` (com fallback vetorial SVG sem WebGL).
- Marque aéreos e depuradores com `userData.florencaOverlay = true`. Em composições, gere duas passadas (`baseUrl` opaca embaixo e `overlayUrl` com `opacity="0.62"` e contorno tracejado por cima) para mostrar pia, cuba, torneira, cooktop e balcões simultaneamente aos aéreos/depurador.
- Não descarte texturas ou `envMap` cacheados globalmente ao liberar objetos temporários do snapshot.
- Ordene por camada vertical (`rug` → piso por `elev + h` → cooktop/bancada → aéreos/depurador/suspensos). Atenção: em `plan.ts`, `furniture[kind][3]` é a categoria (string), nunca a altura.

## 6. Validação obrigatória antes de encerrar

Execute a partir de `erp/`:

- `npx vitest run src/pages/App/RoomPlanner/florencaCollisions.test.ts src/pages/App/RoomPlanner/florencaModels.test.ts src/pages/App/RoomPlanner/topDownSnapshot.test.ts`
- Confirme **zero colisões e zero extrapolações** em todos os módulos (`t = 0..1` em 21 amostras), lembrando de restringir a extração pentagonal às chapas horizontais (`y < 0.05 && x >= 0.4 && z >= 0.4`) para não confundir frentes chanfradas (`ExtrudeGeometry` de 5 pontos).
- Confirme curso telescópico e ancoragem real dos pistões (`< 2 mm` da rótula, sem vazar nem desconectar).
- Confirme escala `1:1` e largura real da Torre Quente (`0,70 m`) mesmo com item legado (`d = 2,30 m`).
- Confirme asserções de brilho vs fosco (`clearcoat === 0`, `reflectivity === 0`, `envMapIntensity === 0`, `roughness >= 0.9` no cinza fosco).
- Faça checagem de tipos nos arquivos alterados (`tsc --noEmit` focado se o check completo estourar o heap padrão do Node) e atualize `docs/planos/room-planner-ideias-pendentes.md` quando houver mudança de modelo ou comportamento.
- Para mudanças em imagens/visualização, informe claramente se a validação foi apenas via Vitest/jsdom (sem captura WebGL real) ou se foi conferida no navegador.
