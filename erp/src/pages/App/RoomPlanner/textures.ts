import * as THREE from 'three';
import type { MaterialOption } from './materials';
import { getMaterialCanvas } from './materialCanvas';

export function createMaterialTexture(
  material: MaterialOption,
  width: number,
  height: number,
  uv?: { alongStart: number; yBottom: number; flipX?: boolean },
): THREE.CanvasTexture | null {
  const canvas = getMaterialCanvas(material);
  if (!canvas) return null;
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  const [tileW, tileH] = material.tileSize ?? [1.5, 1.5];
  if (uv) {
    // Mapeamento contínuo no plano da parede: impede costuras e distorção abaixo/acima de janelas.
    texture.repeat.set(width / tileW, height / tileH);
    const offsetX = uv.flipX ? -(uv.alongStart + width) / tileW : uv.alongStart / tileW;
    texture.offset.set(offsetX, uv.yBottom / tileH);
  } else {
    texture.repeat.set(Math.max(0.5, width / tileW), Math.max(0.5, height / tileH));
  }
  return texture;
}
