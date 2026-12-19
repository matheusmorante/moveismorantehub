import { expect, it, vi } from 'vitest';
import type { fetchMobileProductTechnicalFields } from '../../categories/mobileProductTechnicalService';
import { missingCategoryApplicationsQuery } from '../mobileProductTechnicalService.testUtils';

export function registerTechnicalWeightMeasureAndOptionsCases(ctx: {
  supabaseMock: any;
  fetchMobileProductTechnicalFields: typeof fetchMobileProductTechnicalFields;
}): void {
  const { supabaseMock, fetchMobileProductTechnicalFields } = ctx;
  it('projeta capacidades de peso como medidas opcionais com unidade kg', async () => {
    const attributesQuery = {
      select: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({
        data: ['Peso', 'Peso suportado', 'Peso suportado por prateleiras', 'Peso suportado por cadeiras'].map(
          (name, index) => ({
            id: `weight-${index}`,
            name,
            active: true,
            data_type: 'list',
            unit: null,
            is_custom: true,
            decimal_places: 3,
          })
        ),
        error: null,
      }),
    };
    const valuesQuery = {
      select: vi.fn().mockReturnValue({
        or: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({ data: [], error: null }),
      }),
    };
    const categoryLinksQuery = {
      select: vi.fn().mockReturnValue({
        or: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({
          data: [0, 1, 2, 3].map((index) => ({
            attribute_id: `weight-${index}`,
            category_id: 'cat-weight',
            is_required: true,
          })),
          error: null,
        }),
      }),
    };
    supabaseMock.from.mockImplementation((table: string) => {
      if (table === 'attributes') return attributesQuery;
      if (table === 'attribute_values') return valuesQuery;
      if (table === 'category_attributes') return categoryLinksQuery;
      if (table === 'attribute_category_applications') return missingCategoryApplicationsQuery();
      throw new Error(`Unexpected table ${table}`);
    });

    const fields = await fetchMobileProductTechnicalFields();

    expect(fields).toMatchObject([
      { name: 'Peso', unit: 'kg', decimal_places: 1, requiredCategoryIds: [] },
      { name: 'Peso suportado', data_type: 'weight', unit: 'kg', decimal_places: 1, requiredCategoryIds: [] },
      { name: 'Peso suportado por prateleiras', data_type: 'weight', unit: 'kg', decimal_places: 1, requiredCategoryIds: [] },
      { name: 'Peso suportado por cadeiras', data_type: 'weight', unit: 'kg', decimal_places: 1, requiredCategoryIds: [] },
    ]);
  });

  it('projeta dimensões legadas como medidas numéricas com unidade cm', async () => {
    const names = ['Altura', 'Largura', 'Profundidade aberto', 'Espessura do colchão'];
    const attributesQuery = {
      select: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({
        data: names.map((name, index) => ({
          id: `measure-${index}`,
          name,
          active: true,
          data_type: 'list',
          unit: null,
          is_custom: false,
          decimal_places: null,
        })),
        error: null,
      }),
    };
    const valuesQuery = {
      select: vi.fn().mockReturnValue({
        or: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({ data: [], error: null }),
      }),
    };
    const categoryLinksQuery = {
      select: vi.fn().mockReturnValue({
        or: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({ data: [], error: null }),
      }),
    };
    supabaseMock.from.mockImplementation((table: string) => {
      if (table === 'attributes') return attributesQuery;
      if (table === 'attribute_values') return valuesQuery;
      if (table === 'category_attributes') return categoryLinksQuery;
      if (table === 'attribute_category_applications') return missingCategoryApplicationsQuery();
      throw new Error(`Unexpected table ${table}`);
    });

    const fields = await fetchMobileProductTechnicalFields();

    expect(fields).toMatchObject(
      names.map((name) => ({ name, data_type: 'measure', unit: 'cm' }))
    );
  });

  it('filtra características reclinável e ordena opções de firmeza por macio, médio, firme', async () => {
    const attributesQuery = {
      select: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({
        data: [
          {
            id: 'attr-1',
            name: 'Nível de firmeza do estofamento',
            active: true,
            data_type: 'list',
            unit: null,
            is_custom: false,
            decimal_places: null,
          },
          {
            id: 'attr-2',
            name: 'Reclinável',
            active: true,
            data_type: 'boolean',
            unit: null,
            is_custom: false,
            decimal_places: null,
          },
          {
            id: 'attr-3',
            name: 'reclinavel',
            active: true,
            data_type: 'boolean',
            unit: null,
            is_custom: false,
            decimal_places: null,
          },
        ],
        error: null,
      }),
    };

    const valuesQuery = {
      select: vi.fn().mockReturnValue({
        or: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({
          data: [
            { id: 'opt-firme', attribute_id: 'attr-1', value: 'Firme', sort_order: null },
            { id: 'opt-macio', attribute_id: 'attr-1', value: 'Macio', sort_order: null },
            { id: 'opt-medio', attribute_id: 'attr-1', value: 'Médio', sort_order: null },
          ],
          error: null,
        }),
      }),
    };

    const categoryLinksQuery = {
      select: vi.fn().mockReturnValue({
        or: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({
          data: [{ attribute_id: 'attr-1', category_id: 'cat-sofas', is_required: true }],
          error: null,
        }),
      }),
    };

    supabaseMock.from.mockImplementation((table: string) => {
      if (table === 'attributes') return attributesQuery;
      if (table === 'attribute_values') return valuesQuery;
      if (table === 'category_attributes') return categoryLinksQuery;
      if (table === 'attribute_category_applications') return missingCategoryApplicationsQuery();
      throw new Error(`Unexpected table ${table}`);
    });

    const fields = await fetchMobileProductTechnicalFields();

    // Reclinável deve ser completamente removido
    expect(fields.map((f) => f.name)).toEqual(['Nível de firmeza do estofamento']);
    expect(fields[0]).toMatchObject({
      isRequired: false,
      isRequiredForProduct: false,
      requiredCategoryIds: ['cat-sofas'],
    });

    // Nível de firmeza deve ser ordenado por macio, médio, firme
    expect(fields[0].options.map((o) => o.value)).toEqual(['Macio', 'Médio', 'Firme']);
  });

  it('respeita sort_order explícito das opções quando configurado', async () => {
    const attributesQuery = {
      select: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({
        data: [
          {
            id: 'attr-cor',
            name: 'Cor',
            active: true,
            data_type: 'list',
            unit: null,
            is_custom: true,
            decimal_places: null,
          },
        ],
        error: null,
      }),
    };

    const valuesQuery = {
      select: vi.fn().mockReturnValue({
        or: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({
          data: [
            { id: 'opt-2', attribute_id: 'attr-cor', value: 'Branco', sort_order: 2 },
            { id: 'opt-1', attribute_id: 'attr-cor', value: 'Azul', sort_order: 1 },
            { id: 'opt-0', attribute_id: 'attr-cor', value: 'Preto', sort_order: 0 },
          ],
          error: null,
        }),
      }),
    };

    const categoryLinksQuery = {
      select: vi.fn().mockReturnValue({
        or: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue({ data: [], error: null }),
      }),
    };

    supabaseMock.from.mockImplementation((table: string) => {
      if (table === 'attributes') return attributesQuery;
      if (table === 'attribute_values') return valuesQuery;
      if (table === 'category_attributes') return categoryLinksQuery;
      if (table === 'attribute_category_applications') return missingCategoryApplicationsQuery();
      throw new Error(`Unexpected table ${table}`);
    });

    const fields = await fetchMobileProductTechnicalFields();

    expect(fields[0].options.map((o) => o.value)).toEqual(['Preto', 'Azul', 'Branco']);
  });
}
