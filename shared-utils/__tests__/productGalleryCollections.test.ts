import { describe, expect, it } from 'vitest';
import {
  ALL_GALLERY_COLLECTION_ID,
  buildProductGalleryCollections,
  formatGalleryPhotoCount,
  reorderVariationGalleryImages,
  resolveGalleryVariationLabel,
} from '../productGalleryCollections';

describe('productGalleryCollections', () => {
  it('retorna lista vazia para produto simples ou com apenas uma variação', () => {
    expect(buildProductGalleryCollections({ name: 'Sofá', images: ['a.jpg'], variations: [] })).toEqual([]);
    expect(
      buildProductGalleryCollections({
        name: 'Sofá',
        images: ['a.jpg'],
        variations: [{ id: 'v1', name: 'Sofá Azul', images: ['a.jpg'] }],
      })
    ).toEqual([]);
  });

  it('resolve o nome da coleção usando o nome completo quando há complemento e Variação N caso contrário', () => {
    expect(
      resolveGalleryVariationLabel({ name: 'Guarda-Roupa Branco 6 Portas' }, 'Guarda-Roupa', 0)
    ).toBe('Guarda-Roupa Branco 6 Portas');
    expect(
      resolveGalleryVariationLabel({ name: 'Guarda-Roupa - Preto 4 Portas' }, 'Guarda-Roupa', 1)
    ).toBe('Guarda-Roupa Preto 4 Portas');
    expect(
      resolveGalleryVariationLabel({ name: 'Guarda-Roupa' }, 'Guarda-Roupa', 0)
    ).toBe('Variação 1');
    expect(
      resolveGalleryVariationLabel({ name: 'Guarda-Roupa - Nova Variação' }, 'Guarda-Roupa', 1)
    ).toBe('Variação 2');
    expect(
      resolveGalleryVariationLabel({ name: 'Variação' }, 'Guarda-Roupa', 2)
    ).toBe('Variação 3');
    expect(resolveGalleryVariationLabel({ name: '' }, 'Guarda-Roupa', 3)).toBe('Variação 4');
    expect(
      resolveGalleryVariationLabel({ name: 'Guarda-Roupa Variação 2' }, 'Guarda-Roupa', 1)
    ).toBe('Variação 2');
    // Não confunde prefixo parcial ("Mesa" em "Mesinha Azul")
    expect(
      resolveGalleryVariationLabel({ name: 'Mesinha Azul' }, 'Mesa', 0)
    ).toBe('Mesinha Azul');
  });

  it('coloca Todos em primeiro e exibe fotos compartilhadas em todas as coleções que as utilizam', () => {
    const collections = buildProductGalleryCollections({
      name: 'Sofá Conforto',
      images: ['shared.jpg', 'azul.jpg', 'cinza.jpg'],
      variations: [
        { id: 'v-azul', name: 'Sofá Conforto Azul', images: ['shared.jpg', 'azul.jpg'] },
        { id: 'v-cinza', name: 'Sofá Conforto', images: ['shared.jpg', 'cinza.jpg'] },
        { id: 'v-vazia', name: '', images: [] },
      ],
    });

    expect(collections.map((c) => ({ id: c.id, kind: c.kind, label: c.label }))).toEqual([
      { id: ALL_GALLERY_COLLECTION_ID, kind: 'all', label: 'Todos' },
      { id: 'v-azul', kind: 'variation', label: 'Sofá Conforto Azul' },
      { id: 'v-cinza', kind: 'variation', label: 'Variação 2' },
      { id: 'v-vazia', kind: 'variation', label: 'Variação 3' },
    ]);

    expect(collections[0].images).toEqual(['shared.jpg', 'azul.jpg', 'cinza.jpg']);
    expect(collections[0].coverUrl).toBe('shared.jpg');
    expect(collections[1].images).toEqual(['shared.jpg', 'azul.jpg']);
    expect(collections[2].images).toEqual(['shared.jpg', 'cinza.jpg']);
    expect(collections[3].images).toEqual([]);
    expect(collections[3].coverUrl).toBeNull();
  });

  it('reordena fotos apenas da variação alvo sem alterar o pai ou outras variações', () => {
    const product = {
      images: ['p1.jpg', 'p2.jpg', 'p3.jpg'],
      variations: [
        { id: 'v1', name: 'Var 1', images: ['p1.jpg', 'p2.jpg'] },
        { id: 'v2', name: 'Var 2', images: ['p2.jpg', 'p3.jpg'] },
      ],
    };

    const next = reorderVariationGalleryImages(product, 1, 1, 0);
    expect(next.images).toEqual(['p1.jpg', 'p2.jpg', 'p3.jpg']);
    expect(next.variations[0].images).toEqual(['p1.jpg', 'p2.jpg']);
    expect(next.variations[1].images).toEqual(['p3.jpg', 'p2.jpg']);
  });

  it('formata a contagem de fotos no singular e plural', () => {
    expect(formatGalleryPhotoCount(0)).toBe('0 fotos');
    expect(formatGalleryPhotoCount(1)).toBe('1 foto');
    expect(formatGalleryPhotoCount(3)).toBe('3 fotos');
  });
});
