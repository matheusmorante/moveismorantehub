import * as THREE from 'three';
import type { FlorencaFinishSpec } from './florencaCatalog';
import { BOARD_WIDTH_MM, sampleFlorencaGrain } from './florencaGrain';

const woods = new Map<string, THREE.DataTexture>();
let reflections: THREE.DataTexture | undefined;

// O mapa é amostrado na direção de reflexão de cada fragmento. A janela se
// desloca sobre as portas ao orbitar, mesmo numa planta vazia ou sem paredes.
export function florencaReflections() {
  if (reflections) return reflections;
  const width = 1024;
  const height = width / 2;
  const data = new Uint16Array(width * height * 4);
  const half = THREE.DataUtils.toHalfFloat;
  const smooth = THREE.MathUtils.smoothstep;
  const heights = Array.from({ length: height }, (_, y) =>
    Math.tan(((y + 0.5) / height - 0.5) * Math.PI));

  // Panorama linear HDR calibrado para laca Off-White: interior com contraste real
  // (sem inundar a irradiância difusa e branquear a porta) + duas folhas amplas de
  // janela clara e silhuetas suaves de ambiente refletidas nitidamente no verniz.
  for (let x = 0; x < width; x++) {
    const angle = (((x + 0.5) / (width / 4) + 0.5) % 1 - 0.5) * Math.PI / 2;
    const u = Math.tan(angle);
    const depth = 1 / Math.cos(angle);
    const strip = (center: number, radius: number, fade: number) =>
      1 - smooth(Math.abs(u - center), radius, radius + fade);
    // Janela dupla bem marcada (aparece como faixa vertical clara atravessando as portas)
    const sky = 5.4 * strip(0.11, 0.088, 0.014) + 4.8 * strip(0.32, 0.084, 0.014);
    // Entrada secundária de luz suave + contraste de ambiente interno (silhueta de mobília)
    const edge = 1.9 * strip(-0.58, 0.055, 0.025) + 1.6 * strip(0.72, 0.06, 0.03);
    const bounce = 0.24 * strip(0.22, 0.14, 0.25) + 0.14 * strip(-0.24, 0.16, 0.24);
    const roomObjects = 0.12 * strip(-0.18, 0.055, 0.025)
      + 0.11 * strip(-0.34, 0.045, 0.022)
      + 0.09 * strip(-0.46, 0.035, 0.02);
    const daylight = strip(-0.22, 0.22, 0.34);
    for (let y = 0; y < height; y++) {
      const v = heights[y] * depth;
      const windowLight = smooth(v, -0.58, -0.53) * (1 - smooth(v, 0.44, 0.49));
      const ambient = 0.045 + 0.065 * smooth(v, -0.78, 0.55) + 0.08 * smooth(v, 0.52, 1.75);
      const mullion = 0.12 + 0.88 * smooth(Math.abs(v + 0.12), 0.014, 0.022);
      const light = sky * windowLight * mullion;
      const warm = edge * smooth(v, -0.52, -0.1) * (1 - smooth(v, 0.52, 1.02));
      const floor = daylight * smooth(-v, 0.14, 0.44) * (1 - smooth(-v, 0.9, 1.75))
        * (0.32 + 0.45 * smooth(v - u * 0.65, -0.36, -0.31));
      const interiorShade = roomObjects * smooth(-v, -0.22, 0.12) * (1 - smooth(-v, 0.58, 0.92));
      const fill = Math.max(0.015, ambient + bounce * (1 - smooth(Math.abs(v), 0.28, 1.65)) - interiorShade);
      const offset = 4 * (y * width + x);
      data[offset] = half(fill * 1.04 + light * 1.02 + warm * 1.04 + floor * 1.02);
      data[offset + 1] = half(fill * 0.98 + light * 0.99 + warm * 0.97 + floor * 0.95);
      data[offset + 2] = half(fill * 0.90 + light * 0.93 + warm * 0.88 + floor * 0.85);
      data[offset + 3] = half(1);
    }
  }
  reflections = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  reflections.mapping = THREE.EquirectangularReflectionMapping;
  reflections.colorSpace = THREE.LinearSRGBColorSpace;
  reflections.magFilter = THREE.LinearFilter;
  reflections.minFilter = THREE.LinearFilter;
  reflections.needsUpdate = true;
  return reflections;
}

// Os módulos da mesma cena compartilham as chapas e o panorama filtrado.
// Só liberamos essas texturas ao sair do 3D, sem reenviá-las a cada edição.
export function disposeFlorencaFinishes() {
  for (const texture of woods.values()) texture.dispose();
  woods.clear();
  reflections?.dispose();
  reflections = undefined;
}

export function isFlorencaWood(texture?: THREE.Texture | null) {
  return texture?.name === 'florenca-wood';
}

// Fibras estreitas que perdem intensidade nas pontas. O Canary tem riscos
// escuros bem definidos. No Angelin predominam faixas suaves e mais longas.
function woodFibers(width: number, height: number, angelin: boolean, random: () => number) {
  const fibers = new Float32Array(width * height);
  const count = angelin ? 5200 : 9700;
  for (let n = 0; n < count; n++) {
    const x = Math.floor(random() * width);
    const start = Math.floor(random() * height);
    const length = Math.floor((0.006 + random() ** 2 * (angelin ? 0.21 : 0.14)) * height);
    const contrast = (0.2 + random() ** 2 * 0.8) * (angelin ? 14 : 38);
    const spread = random() * 0.25;
    for (let j = 0; j < length; j++) {
      const t = j / length;
      const value = 4 * t * (1 - t) * contrast * (0.5 + random());
      const row = ((start + j) % height) * width;
      fibers[row + x] -= value;
      fibers[row + (x + 1) % width] -= value * spread;
    }
  }
  return fibers;
}

// O padrão precisa ser idêntico ao selecionar, mover ou recarregar a peça.
function woodImage(palette: FlorencaFinishSpec) {
  const angelin = palette.id === 'angelin';
  let seed = angelin ? 119 : 41;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const width = 2048;
  const height = 1024;
  const data = new Uint8Array(width * height * 4);
  const grain = sampleFlorencaGrain(width, angelin, random);
  const secondary = sampleFlorencaGrain(width, angelin, random);
  const fibers = woodFibers(width, height, angelin, random);
  const base = [palette.wood >> 16, (palette.wood >> 8) & 255, palette.wood & 255];
  const turn = 2 * Math.PI;
  const warp = Array.from({ length: width }, (_, x) =>
    Math.sin(turn * 3 * x / width) + Math.sin(turn * 13 * x / width) * 0.33);
  const variation = Array.from({ length: width }, (_, x) => Math.cos(turn * 23 * x / width));
  for (let y = 0; y < height; y++) {
    const angle = turn * y / height;
    const drift = 2.8 * Math.sin(angle) + 0.45 * Math.sin(4 * angle);
    const bend = 2.7 * Math.sin(2 * angle - 1.4);
    const fade = 0.45 + 0.23 * Math.cos(angle * 3);
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const u = (width + x + drift + bend * warp[x]) % width;
      const i = Math.floor(u);
      const next = (i + 1) % width;
      const main = THREE.MathUtils.lerp(grain[i], grain[next], u - i);
      const detail = THREE.MathUtils.lerp(secondary[i], secondary[next], u - i);
      const figure = THREE.MathUtils.lerp(main, detail, fade + variation[i] * 0.18);
      const pore = THREE.MathUtils.lerp(fibers[row + i], fibers[row + next], u - i);
      const tone = Math.max(-72, figure + pore + (random() - 0.5) * (angelin ? 9 : 15));
      const offset = (row + x) * 4;
      data[offset] = Math.max(0, Math.min(255, base[0] + tone * 0.87));
      data[offset + 1] = Math.max(0, Math.min(255, base[1] + tone));
      data[offset + 2] = Math.max(0, Math.min(255, base[2] + tone * 0.94));
      data[offset + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, width, height);
  texture.name = 'florenca-wood';
  texture.userData.finish = palette.id;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1000 / BOARD_WIDTH_MM, 1 / 0.86);
  texture.anisotropy = 4;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// As coordenadas seguem a chapa em metros. A fita de uma prateleira de 16 mm
// recebe um recorte do mesmo padrão, sem comprimir a textura da porta inteira.
export function mapFlorencaWood(
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>,
  pivot?: THREE.Vector3,
  _frame?: 'rail' | 'stile',
) {
  const { geometry, material, position } = mesh;
  const woodMat = (Array.isArray(material) ? material : [material]).find(
    (entry): entry is THREE.MeshStandardMaterial =>
      entry instanceof THREE.MeshStandardMaterial && isFlorencaWood(entry.map),
  );
  if (!woodMat) return;
  const vertices = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv');
  const colors = new THREE.BufferAttribute(new Float32Array(vertices.count * 3), 3);
  // Amostrar a chapa com a folha fechada. O recorte acompanha a dobradiça
  // durante a abertura, sem duplicar o padrão nas folhas de mesmo tamanho.
  const origin = position.clone();
  if (pivot) origin.add(pivot);
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i) + origin.x;
    const y = vertices.getY(i) + origin.y;
    const z = vertices.getZ(i) + origin.z;
    // Nas caixas arredondadas mantenha a mesma projeção até o fim do raio.
    const axis = geometry instanceof THREE.BoxGeometry
      ? Math.floor(i * 3 / vertices.count)
      : Math.abs(normals.getY(i)) > 0.7 ? 1 : Math.abs(normals.getX(i)) > 0.7 ? 0 : 2;
    uv.setXY(i, axis === 0 ? z : x, axis === 1 ? z : y);
    // Sem sombreamento pintado nos vértices: luz e sombra ficam exclusivamente
    // a cargo da iluminação da cena e da camada real de sombras.
    colors.setXYZ(i, 1, 1, 1);
  }
  geometry.setAttribute('color', colors);
}

export function florencaWood(palette: FlorencaFinishSpec, horizontal = false): THREE.DataTexture {
  const key = palette.id + (horizontal ? '-horizontal' : '-vertical');
  const existing = woods.get(key);
  if (existing) return existing;
  const texture = horizontal ? florencaWood(palette).clone() : woodImage(palette);
  if (horizontal) {
    texture.center.set(0.5, 0.5);
    texture.rotation = Math.PI / 2;
  }
  woods.set(key, texture);
  return texture;
}
