import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/ui/input', () => ({
  Input: (props: React.InputHTMLAttributes<HTMLInputElement>) => <input {...props} />,
}));
vi.mock('@/components/ui/checkbox', () => ({
  Checkbox: ({ checked, onCheckedChange }: any) => (
    <input
      type="checkbox"
      checked={Boolean(checked)}
      onChange={(event) => onCheckedChange?.(event.target.checked)}
    />
  ),
}));
vi.mock('@/components/ui/select', () => ({
  Select: ({ children }: any) => <div>{children}</div>,
  SelectTrigger: ({ children }: any) => <div>{children}</div>,
  SelectValue: ({ placeholder }: any) => <span>{placeholder}</span>,
  SelectContent: ({ children }: any) => <div>{children}</div>,
  SelectItem: ({ children }: any) => <div>{children}</div>,
}));

import { Step2Identification } from '../../../digital-catalog/src/features/products/components/admin-modal/steps/Step2Identification';

afterEach(() => cleanup());

describe('Step2Identification opportunity seal preview', () => {
  const opportunities: any[] = [
    {
      id: '344ad767-a385-4854-8042-52c2623f4aef',
      name: 'Mega Liquidação',
      slug: 'liquidacao',
      badge_color: 'bg-amber-400',
      image_url:
        'https://hkoxhourxwlddgsfdgws.supabase.co/storage/v1/object/public/products/marketing/seals/mega-liquidacao-oficial.png',
    },
    {
      id: '9d8bedae-b366-4f8c-ac49-74b85b882bde',
      name: 'Queima dos Salvados',
      slug: 'salvado',
      badge_color: 'bg-orange-600',
      image_url:
        'https://hkoxhourxwlddgsfdgws.supabase.co/storage/v1/object/public/products/marketing/seals/9d8bedae-b366-4f8c-ac49-74b85b882bde-1787790409290.png',
    },
    {
      id: '8c15c9fa-f98c-49f1-8116-220c1374c567',
      name: 'Última Unidade',
      slug: 'mostruario',
      badge_color: 'bg-purple-600',
      image_url: null,
    },
  ];

  const baseFormData: any = {
    name: 'Mesa Capri',
    slug: 'mesa-capri',
    description: '',
    price: '1200',
    promo_price: '',
    is_salvado: false,
    opportunity_id: null,
    category_ids: [],
    width: '',
    depth: '',
    height: '',
    depth_use_length: false,
    images: [],
  };

  it.each([
    ['344ad767-a385-4854-8042-52c2623f4aef', '/images/mega-liquidacao-badge.png'],
    ['9d8bedae-b366-4f8c-ac49-74b85b882bde', '/images/queima-salvados-badge.png'],
    ['8c15c9fa-f98c-49f1-8116-220c1374c567', '/images/ultima-unidade-badge.png'],
  ])('exibe o selo oficial do catálogo digital para %s no modal do catálogo', (opportunityId, expectedSrc) => {
    const { container } = render(
      <Step2Identification
        formData={{ ...baseFormData, opportunity_id: opportunityId }}
        setFormData={vi.fn()}
        autoSlug={true}
        setAutoSlug={vi.fn()}
        discountPercent=""
        setDiscountPercent={vi.fn()}
        discountFixed=""
        setDiscountFixed={vi.fn()}
        opportunities={opportunities}
        categories={[]}
        categoryRelationships={[]}
        onOpenCategoriesManager={vi.fn()}
      />
    );

    const preview = container.querySelector('[data-testid="catalog-admin-opportunity-seal-preview"]');
    expect(preview).toBeTruthy();
    expect(preview?.querySelector('img')?.getAttribute('src')).toBe(expectedSrc);
  });
});
