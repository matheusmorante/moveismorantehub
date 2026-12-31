// Medidas da malha em metros. A estatura é medida até o topo da cabeça.
export const RODRIGO = {
  id: 'person:rodrigo-morante',
  name: 'Rodrigo Morante',
  height: 1.8,
  heightWithHat: 1.854,
  width: 0.603,
  depth: 0.432,
  asset: 'models/people/rodrigo-morante.glb',
  thumbnail: 'models/people/rodrigo-morante.png',
} as const;

export function personSize(height: number = RODRIGO.height) {
  const scale = height / RODRIGO.height;
  return { w: RODRIGO.width * scale, d: RODRIGO.depth * scale, h: height };
}
