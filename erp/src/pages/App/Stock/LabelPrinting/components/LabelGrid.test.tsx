// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import LabelGrid from './LabelGrid';
import { createInitialLabelConfig } from '../services/labelModelMapper';

afterEach(cleanup);

describe('LabelGrid - borda conforme formato da etiqueta', () => {
  it('usa borda e recorte circulares quando type é round no preview', () => {
    const config = {
      ...createInitialLabelConfig(),
      category: 'logos' as const,
      type: 'round' as const,
      columns: 4,
      rows: 6,
    };
    const { container } = render(
      <LabelGrid
        config={config}
        image={null}
        logoItems={[{ image: 'https://example.com/logo.png', quantity: 1, name: 'Logo' }]}
        previewMode
      />
    );

    const sheet = container.querySelector('.label-sheet')!;
    const cells = Array.from(sheet.children) as HTMLElement[];
    expect(cells).toHaveLength(24);
    expect(cells[0].style.borderRadius).toBe('50%');
    expect(cells[0].style.overflow).toBe('visible');
    expect(Number(cells[0].style.zIndex)).toBeGreaterThan(Number(cells[4].style.zIndex));
    expect(Number(cells[4].style.zIndex)).toBeGreaterThan(Number(cells[23].style.zIndex));
    expect(cells[1].style.borderRadius).toBe('50%');

    const bleed = container.querySelector('.label-item-bleed-container') as HTMLElement;
    const inner = container.querySelector('.label-item-container') as HTMLElement;
    expect(bleed.style.borderRadius).toBe('50%');
    expect(bleed.style.overflow).toBe('visible');
    expect(inner.style.overflow).toBe('visible');
    expect(inner.style.borderStyle).toBe('none');
  });

  it('mantém borda retangular quando type é rect no preview', () => {
    const config = {
      ...createInitialLabelConfig(),
      category: 'logos' as const,
      type: 'rect' as const,
      columns: 2,
      rows: 2,
    };
    const { container } = render(
      <LabelGrid config={config} image={null} logoItems={[]} previewMode />
    );

    const sheet = container.querySelector('.label-sheet')!;
    const firstCell = sheet.children[0] as HTMLElement;
    expect(firstCell.style.borderRadius).toBe('4px');
    expect(firstCell.style.overflow).toBe('visible');
  });

  it('aplica escala de conteúdo na arte de preço avançada mantendo o fundo da etiqueta', () => {
    const config = {
      ...createInitialLabelConfig(),
      category: 'precos' as const,
      type: 'rect' as const,
      columns: 2,
      rows: 5,
      artConfig: {
        globalSnapshot: {
          bgColor: '#ffffff',
          showTitle: true,
          title: 'Produto Teste',
          showPromoPrice: true,
        },
      },
    };
    const readScale = (itemScale: number) => {
      const view = render(
        <LabelGrid
          config={config}
          image={null}
          labelItems={[
            {
              printingMode: 'advanced',
              name: 'Produto Teste',
              price: '100,00',
              scale: itemScale,
              quantity: 1,
            },
          ]}
          previewMode
        />
      );
      const itemContainer = view.container.querySelector('.label-item-container')!;
      const node = Array.from(itemContainer.querySelectorAll('div')).find((el) =>
        el.style.transform?.includes('scale(')
      );
      const match = node?.style.transform?.match(/scale\(([^)]+)\)/);
      const value = match ? Number(match[1]) : Number.NaN;
      view.unmount();
      return value;
    };

    const baseScale = readScale(1);
    const reducedScale = readScale(0.8);
    expect(baseScale).toBeGreaterThan(0);
    expect(reducedScale / baseScale).toBeCloseTo(0.8, 5);
  });
});
