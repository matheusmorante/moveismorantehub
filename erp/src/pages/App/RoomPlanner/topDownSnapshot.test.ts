import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { buildFlorencaModelId, FLORENCA_MODULES, parseFlorencaModelId } from './florencaCatalog';
import { disposeFlorencaFinishes } from './florencaFinishes';
import { buildFlorenca3D } from './florencaModels';
import { createItem } from './plan';
import { getTopDownCacheKey, isItemOverlay2D } from './topDownSnapshot';

function countOverlayRoots(root: THREE.Object3D) {
  let count = 0;
  root.traverse(node => {
    if (node.userData.florencaOverlay) count++;
  });
  return count;
}

describe('Snapshots 2D vistos de cima (igual 3D)', () => {
  afterAll(disposeFlorencaFinishes);

  it('separa aéreos e depurador na camada sobreposta das composições Florença', () => {
    const mod6 = FLORENCA_MODULES.find(m => m.moduleId === 'cozinha-6p-320')!;
    const id6 = buildFlorencaModelId(mod6.moduleId, 'canary');
    const root6 = buildFlorenca3D(new THREE.Group(), createItem(mod6.kind, { x: 0, y: 0 }, id6, 0, { ...mod6, modelId: id6 }), parseFlorencaModelId(id6)!);
    // Aéreo 120 + Aéreo Basculante 80 + Depurador
    expect(countOverlayRoots(root6)).toBe(3);

    const modL = FLORENCA_MODULES.find(m => m.moduleId === 'cozinha-12p-l')!;
    const idL = buildFlorencaModelId(modL.moduleId, 'angelin');
    const rootL = buildFlorenca3D(new THREE.Group(), createItem(modL.kind, { x: 0, y: 0 }, idL, 0, { ...modL, modelId: idL }), parseFlorencaModelId(idL)!);
    // Aéreo 120 + Aéreo 40 + Aéreo Canto + Aéreo 2P 80 + Aéreo Basculante 80 + Depurador
    expect(countOverlayRoots(rootL)).toBe(6);
  });

  it('classifica corretamente itens sobrepostos e gera chaves de cache distintas por modelo/medida', () => {
    const aereoId = buildFlorencaModelId('aereo-120', 'canary');
    const balcaoId = buildFlorencaModelId('balcao-pia-120', 'canary');
    const aereo = createItem('cabinet', { x: 0, y: 0 }, aereoId, 0, { w: 1.2, d: 0.32, h: 0.61, modelId: aereoId });
    const balcao = createItem('sink', { x: 0, y: 0 }, balcaoId, 0, { w: 1.2, d: 0.53, h: 0.9, modelId: balcaoId });
    const hood = createItem('rangeHood', { x: 0, y: 0 }, 'hood', 0, { w: 0.8, d: 0.44, h: 0.08 });
    const cooktop = createItem('cooktop', { x: 0, y: 0 }, 'ct', 0, { w: 0.68, d: 0.45, h: 0.06 });

    expect(isItemOverlay2D(aereo)).toBe(true);
    expect(isItemOverlay2D(hood)).toBe(true);
    expect(isItemOverlay2D(balcao)).toBe(false);
    expect(isItemOverlay2D(cooktop)).toBe(false);

    expect(getTopDownCacheKey(aereo)).not.toBe(getTopDownCacheKey(balcao));
    expect(getTopDownCacheKey(aereo)).not.toBe(getTopDownCacheKey({ ...aereo, modelId: buildFlorencaModelId('aereo-120', 'angelin') }));
  });
});
