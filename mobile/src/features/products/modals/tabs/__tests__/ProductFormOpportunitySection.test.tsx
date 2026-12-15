import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  Image: ({ source, accessibilityLabel }: any) =>
    React.createElement('img', {
      src: typeof source === 'object' && source?.uri ? source.uri : String(source),
      'aria-label': accessibilityLabel,
    }),
  Modal: ({ children, visible }: any) => (visible ? React.createElement('div', null, children) : null),
  Platform: { OS: 'android' },
  ScrollView: ({ children }: any) => React.createElement('div', null, children),
  StyleSheet: { create: (styles: unknown) => styles },
  Text: ({ children }: any) => React.createElement('span', null, children),
  TouchableOpacity: ({ children, disabled, onPress }: any) =>
    React.createElement('button', { disabled, onClick: onPress }, children),
  View: ({ children }: any) => React.createElement('div', null, children),
}));

vi.mock('lucide-react-native', () => ({
  Check: () => null,
  ChevronDown: () => null,
  X: () => null,
}));

import { OpportunitySelectModal } from '../../components/OpportunitySelectModal';
import { ProductFormOpportunitySection } from '../general/ProductFormOpportunitySection';

describe('ProductFormOpportunitySection & OpportunitySelectModal', () => {
  const opportunities = [
    {
      id: '344ad767-a385-4854-8042-52c2623f4aef',
      name: 'Mega Liquidação',
      slug: 'liquidacao',
      image_url:
        'https://hkoxhourxwlddgsfdgws.supabase.co/storage/v1/object/public/products/marketing/seals/mega-liquidacao-oficial.png',
    },
    {
      id: '9d8bedae-b366-4f8c-ac49-74b85b882bde',
      name: 'Queima dos Salvados',
      slug: 'salvado',
      image_url:
        'https://hkoxhourxwlddgsfdgws.supabase.co/storage/v1/object/public/products/marketing/seals/9d8bedae-b366-4f8c-ac49-74b85b882bde-1787790409290.png',
    },
    {
      id: '8c15c9fa-f98c-49f1-8116-220c1374c567',
      name: 'Última Unidade',
      slug: 'mostruario',
      image_url: null,
    },
  ];

  it.each([
    [opportunities[0], '/images/mega-liquidacao-badge.png'],
    [opportunities[1], '/images/queima-salvados-badge.png'],
    [opportunities[2], '/images/ultima-unidade-badge.png'],
  ])('exibe o selo do catálogo digital para $name no formulário mobile', (selectedOpportunity, expectedPath) => {
    const markup = renderToStaticMarkup(
      <ProductFormOpportunitySection
        itemType="product"
        productKind="normal"
        selectedOpportunity={selectedOpportunity}
        isDisabled={false}
        dark={false}
        onOpenSelector={vi.fn()}
      />
    );

    expect(markup).toContain(expectedPath);
    expect(markup).toContain(`Selo vinculado: ${selectedOpportunity.name}`);
    expect(markup).not.toContain('1787790409290.png');
  });

  it('exibe os selos do catálogo digital nas opções do modal seletor mobile', () => {
    const markup = renderToStaticMarkup(
      <OpportunitySelectModal
        visible
        opportunities={opportunities}
        selectedOpportunityId={opportunities[2].id}
        onSelect={vi.fn()}
        onClose={vi.fn()}
        dark={false}
      />
    );

    expect(markup).toContain('/images/mega-liquidacao-badge.png');
    expect(markup).toContain('/images/queima-salvados-badge.png');
    expect(markup).toContain('/images/ultima-unidade-badge.png');
    expect(markup).not.toContain('1787790409290.png');
  });
});
