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

  // Panorama linear HDR. Luz lateral, duas folhas de janela separadas por
  // um montante e uma faixa mais quente se repetem nas quatro orientações.
  for (let x = 0; x < width; x++) {
    const angle = (((x + 0.5) / (width / 4) + 0.5) % 1 - 0.5) * Math.PI / 2;
    const u = Math.tan(angle);
    const depth = 1 / Math.cos(angle);
    const strip = (center: number, radius: number, fade: number) =>
      1 - smooth(Math.abs(u - center), radius, radius + fade);
    const sky = 26 * strip(0.14, 0.043, 0.012) + 21 * strip(0.279, 0.039, 0.012);
    const edge = 7 * strip(-0.48, 0.033, 0.025) + 6 * strip(0.64, 0.044, 0.035);
    const bounce = 0.75 * strip(0.22, 0.1, 0.22) + 0.32 * strip(-0.46, 0.1, 0.26);
    const daylight = strip(-0.26, 0.17, 0.38);
    for (let y = 0; y < height; y++) {
      const v = heights[y] * depth;
      const windowLight = smooth(v, -0.34, -0.315) * (1 - smooth(v, 0.34, 0.375));
      const ambient = 0.04 + 0.11 * smooth(v, -0.86, 0.64) + 0.18 * smooth(v, 0.57, 1.8);
      const light = sky * windowLight * (0.13 + 0.87 * smooth(Math.abs(v + 0.215), 0.015, 0.022));
      const warm = edge * smooth(v, -0.45, -0.07) * (1 - smooth(v, 0.52, 1.05));
      // Abaixo do horizonte aparece a luz difusa do vão e do piso. A
      // sombra oblíqua do caixilho acompanha o observador no verniz.
      const floor = daylight * smooth(-v, 0.15, 0.44) * (1 - smooth(-v, 0.85, 1.7))
        * (1.4 + 1.7 * smooth(v - u * 0.8, -0.37, -0.34));
      const fill = ambient + bounce * (1 - smooth(Math.abs(v), 0.26, 1.65));
      const offset = 4 * (y * width + x);
      data[offset] = half(fill * 0.86 + light * 0.75 + warm + floor * 0.38);
      data[offset + 1] = half(fill + light + warm * 0.89 + floor * 0.78);
      data[offset + 2] = half(fill * 1.12 + light * 1.18 + warm * 0.74 + floor);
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
  frame?: 'rail' | 'stile',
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
  const angelin = woodMat.map?.userData.finish === 'angelin';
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

    // O tampo recebe mais luz do céu que a fita vertical. Compensar em
    // espaço linear seguindo a normal mantém a transição suave no raio.
    const up = Math.max(0, normals.getY(i)) ** 2;
    const depth = THREE.MathUtils.clamp(z / 0.53 + 0.5, 0, 1);
    const top = angelin ? 0.26 + 0.56 * depth : 0.63 + 0.18 * depth;
    // A travessa inferior da moldura tem a face mais escura que o montante.
    const bottom = frame === 'rail' && vertices.getY(i) < 0.05;
    const shade = bottom ? 0.75 : frame === 'stile' ? 0.94 : 1;
    const light = shade * THREE.MathUtils.lerp(1, top, up);
    const blue = 1 - (angelin ? 0.18 : 0.04) * up + (bottom ? 0.06 : 0);
    colors.setXYZ(i, light, light, light * blue);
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
