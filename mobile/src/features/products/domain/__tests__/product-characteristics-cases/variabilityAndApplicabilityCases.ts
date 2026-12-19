import { expect, it } from 'vitest';
import { SINK_CATEGORY_ID } from '../../../../../../../shared-utils/productSinkCategoryRules';
import { getDefaultShowNameForVariationOverride } from '../../../../../../../shared-utils/productVariationAttributeDefaults';
import {
  isChairWeightCapacityCharacteristic,
  isShelfWeightCapacityCharacteristic,
  isWeightCapacityCharacteristic,
} from '../../../../../../../shared-utils/productTechnicalFieldRules';
import {
  MATTRESS_CATEGORY_ID,
  getApplicableProductTechnicalFields,
  getProductTechnicalFieldDisplayName,
  getEffectiveProductTechnicalValues,
  getEffectiveVariationTechnicalValues,
  getMissingRequiredCharacteristics,
  getMissingRequiredDimensions,
  getDisplayedOptionalProductTechnicalFields,
  getMobileProductTechnicalSearchMatches,
  isDependentProductTechnicalFieldActive,
  getPersistableProductTechnicalValues,
  getProductCharacteristicAttributes,
  getMobileVariationColorSummary,
  groupProductTechnicalFields,
  hasTechnicalValue,
  getTechnicalValue,
  isMobileVariableTechnicalField,
  isMobileProductFormTechnicalFieldVariable,
  isExcludedProductTechnicalField,
  isProductTechnicalFieldRequired,
  isProductTechnicalFieldRequiredForCatalog,
  isRequiredCharacteristicName,
  isWeightCharacteristicName,
  isProductTechnicalFieldApplicableByCategory,
  upsertProductCharacteristicAttribute,
  isDepthCharacteristic,
  isLengthCharacteristic,
  isHeightCharacteristic,
  isWidthCharacteristic,
  isThicknessCharacteristic,
  getDimensionSortRank,
} from '../../productCharacteristics';

export function registerVariabilityAndApplicabilityCases() {
  it('não infere variabilidade por nomes legados de dependência', () => {
    expect(
      isMobileProductFormTechnicalFieldVariable('Material das portas', ['Material das portas'])
    ).toBe(true);
    expect(
      isMobileProductFormTechnicalFieldVariable('Material das portas', ['Quantidade de portas'])
    ).toBe(false);
    expect(isMobileProductFormTechnicalFieldVariable('Cor', ['Cor'])).toBe(true);
  });

  it('preserva opcionais salvos sem inferir dependências pelo nome legado', () => {
    const fields = [
      { name: 'Quantidade de portas' },
      { name: 'Tipo de portas' },
      { name: 'Marca' },
    ];
    const optionalFields = [fields[1], fields[2]];
    const staleValues = {
      'Quantidade de portas': 0,
      'Tipo de portas': 'De correr',
      Marca: 'Morante',
    };

    expect(
      getDisplayedOptionalProductTechnicalFields(optionalFields, fields, staleValues).map(
        ({ name }) => name
      )
    ).toEqual(['Tipo de portas', 'Marca']);
    expect(
      getDisplayedOptionalProductTechnicalFields(optionalFields, fields, {
        'Quantidade de portas': 2,
      }).map(({ name }) => name)
    ).toEqual([]);
    expect(
      getDisplayedOptionalProductTechnicalFields(
        optionalFields,
        fields,
        {},
        {},
        ['Quantidade de portas']
      ).map(({ name }) => name)
    ).toEqual([]);
    expect(
      getDisplayedOptionalProductTechnicalFields(
        optionalFields,
        fields,
        staleValues,
        staleValues,
        [],
        ['Tipo de portas']
      ).map(({ name }) => name)
    ).toEqual(['Tipo de portas', 'Marca']);
  });

  it('não calcula estado de dependência a partir de nomes legados', () => {
    const fields = [
      { name: 'Quantidade de portas' },
      { name: 'Tipo de portas' },
    ];

    expect(
      isDependentProductTechnicalFieldActive('Tipo de portas', fields, {
        'Quantidade de portas': 0,
        'Tipo de portas': 'De correr',
      })
    ).toBe(false);
    expect(
      isDependentProductTechnicalFieldActive('Tipo de portas', fields, {
        'Quantidade de portas': 2,
      })
    ).toBe(false);
    expect(
      isDependentProductTechnicalFieldActive(
        'Tipo de portas',
        fields,
        {},
        ['Quantidade de portas']
      )
    ).toBe(false);
    expect(
      isDependentProductTechnicalFieldActive('Tipo de portas', [{ name: 'Tipo de portas' }], {
        'Quantidade de portas': 2,
      })
    ).toBe(false);
  });

  it('define o mesmo default showName de overrides de variação do ERP', () => {
    expect(getDefaultShowNameForVariationOverride('Cor')).toBe(false);
    expect(getDefaultShowNameForVariationOverride(' cor ')).toBe(false);
    expect(getDefaultShowNameForVariationOverride('Material da estrutura')).toBe(true);
  });

  it('atualiza o resumo de cores do produto pai a partir das variações, como no ERP', () => {
    expect(
      getMobileVariationColorSummary([
        { attributes: [{ name: 'Cor', value: 'azul' }, { name: 'Tamanho', value: 'M' }] },
        { attributes: { cor: 'Verde' } },
        { attributes: [{ name: 'Cor', value: 'AZUL' }] },
      ])
    ).toBe('AZUL / VERDE');
    expect(getMobileVariationColorSummary([{ attributes: [{ name: 'Tamanho', value: 'M' }] }])).toBe('');
  });

  it('separa requisitos de cadastro dos pré-requisitos de descrição assistida', () => {
    expect(isRequiredCharacteristicName('cor')).toBe(true);
    expect(isRequiredCharacteristicName('modelo')).toBe(false);
    expect(isRequiredCharacteristicName('modelo/linha')).toBe(false);
    expect(isRequiredCharacteristicName('marca')).toBe(false);
    expect(isRequiredCharacteristicName('altura')).toBe(true);
    expect(isRequiredCharacteristicName('largura')).toBe(true);
    expect(isRequiredCharacteristicName('profundidade')).toBe(true);
    expect(isRequiredCharacteristicName('comprimento')).toBe(true);
    expect(isRequiredCharacteristicName('Material da Estrutura')).toBe(false);
    expect(
      getMissingRequiredCharacteristics({ Cor: 'Azul', Modelo: 'Capri', Marca: 'Morante' })
    ).toEqual([]);
    expect(getMissingRequiredCharacteristics({ Cor: 'Azul' })).toEqual([]);
    expect(
      getMissingRequiredDimensions({ Altura: '180', Largura: '80', Profundidade: '50', Peso: '20' })
    ).toEqual([]);
    expect(
      getMissingRequiredDimensions({ Altura: '180', Largura: '80', Comprimento: '50', Peso: '20' })
    ).toEqual([]);
    expect(getMissingRequiredDimensions({ Altura: '180' })).toEqual([
      'Largura total',
      'Profundidade total',
    ]);
  });

  it('mantém Peso opcional independentemente das configurações legadas da categoria', () => {
    const weightField = {
      name: 'Peso',
      isRequired: true,
      requiredCategoryIds: ['cat-chair'],
      categoryIds: ['cat-chair'],
    };

    expect(isWeightCharacteristicName(' peso ')).toBe(true);
    expect(isProductTechnicalFieldRequired(weightField, ['cat-chair'])).toBe(false);
    expect(isProductTechnicalFieldRequiredForCatalog(weightField, ['cat-chair'])).toBe(false);
    expect(
      getApplicableProductTechnicalFields([weightField]).map((field) => ({
        name: field.name,
        isRequired: field.isRequired,
        decimal_places: field.decimal_places,
      }))
    ).toEqual([{ name: 'Peso', isRequired: false, decimal_places: 1 }]);
  });

  it.each(['Peso', 'Quantidade de portas', 'Tipo de portas', 'Material das portas'])(
    'mantém %s opcional no app quando configurações legadas de categoria a marcam como obrigatória',
    (name) => {
      const field = {
        id: `legacy-${name}`,
        name,
        active: true,
        isRequired: true,
        isRequiredForProduct: true,
        isRequiredForCatalog: true,
        requiredForCategory: true,
        requiredCategoryIds: ['cat-chair'],
        categoryIds: ['cat-chair'],
        categoryApplications: [{ categoryId: 'cat-chair', application: 'required' as const }],
      };

      expect(isProductTechnicalFieldRequired(field, ['cat-chair'])).toBe(false);
      expect(isProductTechnicalFieldRequiredForCatalog(field, ['cat-chair'])).toBe(false);
      expect(getApplicableProductTechnicalFields([field], ['cat-chair'])[0]).toMatchObject({
        name,
        isRequired: false,
        isRequiredForProduct: false,
        isRequiredForCatalog: false,
      });
    }
  );

  it('marca uma característica da categoria só como requisito do catálogo, sem torná-la obrigatória para salvar', () => {
    const field = {
      name: 'Acabamento',
      isRequired: false,
      requiredCategoryIds: ['cat-chair'],
      categoryIds: ['cat-chair'],
    };

    expect(isProductTechnicalFieldRequired(field, ['cat-chair'])).toBe(false);
    expect(isProductTechnicalFieldRequiredForCatalog(field, ['cat-chair'])).toBe(true);
    expect(getApplicableProductTechnicalFields([field], ['cat-chair'])[0]).toMatchObject({
      isRequired: false,
      isRequiredForProduct: false,
      isRequiredForCatalog: true,
    });
  });

  it('segue a aplicação por categoria, mas inclui atributos exigidos pelo Catálogo mesmo se indisponíveis no formulário', () => {
    const fields = [
      {
        name: 'Acabamento opcional',
        categoryIds: ['cat-optional'],
        categoryApplications: [{ categoryId: 'cat-optional', application: 'optional' as const }],
      },
      {
        name: 'Acabamento obrigatório',
        categoryIds: ['cat-required'],
        categoryApplications: [{ categoryId: 'cat-required', application: 'required' as const }],
      },
      {
        name: 'Acabamento indisponível',
        requiredCategoryIds: ['cat-unavailable'],
        active: false,
        categoryApplications: [{ categoryId: 'cat-unavailable', application: 'unavailable' as const }],
      },
    ];

    expect(getApplicableProductTechnicalFields(fields, ['cat-optional']).map(({ name }) => name)).toEqual([
      'Acabamento opcional',
    ]);
    expect(isProductTechnicalFieldRequired(fields[0], ['cat-optional'])).toBe(false);
    expect(getApplicableProductTechnicalFields(fields, ['cat-required']).map(({ name }) => name)).toEqual([
      'Acabamento obrigatório',
    ]);
    expect(isProductTechnicalFieldRequired(fields[1], ['cat-required'])).toBe(true);
    expect(isProductTechnicalFieldRequiredForCatalog(fields[2], ['cat-unavailable'])).toBe(true);
    expect(getApplicableProductTechnicalFields(fields, ['cat-unavailable'])).toMatchObject([
      { name: 'Acabamento indisponível', isRequired: false, isRequiredForCatalog: true },
    ]);
  });

  it.each(['Marca', 'Modelo/Linha'])('%s permanece disponível em todas as categorias sem ser obrigatório', (name) => {
    const field = {
      id: `catalog-${name}`,
      name,
      active: false,
      categoryApplications: [{ categoryId: 'cat-unavailable', application: 'unavailable' as const }],
    };

    expect(getApplicableProductTechnicalFields([field], ['cat-unavailable'])).toMatchObject([
      { name, isRequired: false, isRequiredForProduct: false, isRequiredForCatalog: false },
    ]);
  });

  it.each(['Marca', 'Modelo/Linha'])('%s continua disponível e opcional no fallback sem aplicações por categoria', (name) => {
    const [field] = getApplicableProductTechnicalFields([{
      id: `legacy-${name}`,
      name,
      active: false,
    }], ['cat-any']);

    expect(field).toMatchObject({
      name,
      isRequired: false,
      isRequiredForProduct: false,
      isRequiredForCatalog: false,
    });
  });

  it('mantém uma característica exigida pelo Catálogo apesar das exclusões específicas da categoria', () => {
    const [field] = getApplicableProductTechnicalFields([{
      id: 'retractable',
      name: 'Reclinável',
      active: false,
      requiredCategoryIds: ['cat-any'],
    }], ['cat-any']);

    expect(field).toMatchObject({
      name: 'Reclinável',
      isRequired: false,
      isRequiredForProduct: false,
      isRequiredForCatalog: true,
    });
  });

  it('mantém capacidade por prateleira visível, opcional e no grupo Prateleiras', () => {
    const field = {
      name: 'Peso suportado',
      isCustom: true,
      isRequired: true,
      requiredCategoryIds: ['cat-shelves'],
    };

    expect(isShelfWeightCapacityCharacteristic('Peso suportado por prateleiras')).toBe(true);
    expect(isWeightCapacityCharacteristic('Peso suportado')).toBe(true);
    expect(isProductTechnicalFieldRequired(field, ['cat-shelves'])).toBe(false);
    expect(isProductTechnicalFieldRequiredForCatalog(field, ['cat-shelves'])).toBe(false);
    expect(getApplicableProductTechnicalFields([field]).map(({ name, decimal_places }) => ({
      name,
      decimal_places,
    }))).toEqual([{ name: 'Peso suportado', decimal_places: 1 }]);
    expect(getProductTechnicalFieldDisplayName(field.name)).toBe('Peso suportado por prateleira');
    expect(groupProductTechnicalFields([field])).toEqual([
      { title: 'Prateleiras', fields: [expect.objectContaining({ name: field.name })] },
    ]);
  });

  it('só mostra capacidade de cadeiras na categoria Cadeiras ou por vínculo da categoria', () => {
    const field = {
      name: 'Peso suportado por cadeiras',
      isCustom: true,
      isRequired: true,
      categoryIds: ['cat-chair'],
      requiredCategoryIds: ['cat-chair'],
    };

    expect(isChairWeightCapacityCharacteristic('Peso suportado por cadeira')).toBe(true);
    expect(isProductTechnicalFieldApplicableByCategory(field, [], 'Cadeiras')).toBe(true);
    expect(isProductTechnicalFieldApplicableByCategory(field, ['cat-chair'], 'Móveis')).toBe(true);
    expect(isProductTechnicalFieldApplicableByCategory(field, ['cat-other'], 'Móveis')).toBe(false);
    expect(
      getApplicableProductTechnicalFields([field], ['cat-other'], {
        'Peso suportado por cadeiras': 120,
      })
    ).toEqual([]);
    expect(groupProductTechnicalFields([field])).toEqual([
      { title: 'Estrutura', fields: [expect.objectContaining({ name: field.name })] },
    ]);
  });

  it('considera variação própria e herança do produto pai com precedência da variação', () => {
    const effectiveValues = getEffectiveVariationTechnicalValues(
      { Cor: 'Azul', 'Material da estrutura': 'Madeira', Modelo: 'Capri', Marca: 'Morante' },
      { technicalValues: { Cor: 'Verde' } }
    );
    expect(effectiveValues).toEqual({
      cor: 'Verde',
      'material da estrutura': 'Madeira',
      modelo: 'Capri',
      marca: 'Morante',
    });
    expect(getMissingRequiredCharacteristics(effectiveValues)).toEqual([]);
  });

  it('mantém uma característica variável explicitamente vazia em vez de herdar o pai', () => {
    const effectiveValues = getEffectiveVariationTechnicalValues(
      { Cor: 'Azul' },
      { technicalValues: { Cor: '' } },
      ['Cor']
    );

    expect(effectiveValues).toEqual({ cor: '' });
    expect(hasTechnicalValue(effectiveValues, 'Cor')).toBe(true);
  });

  it('aproveita dados antigos em formato de atributos e rejeita valores não aplicáveis', () => {
    const effectiveValues = getEffectiveVariationTechnicalValues(
      {},
      {
        attributes: [
          { name: 'Cor', value: 'Azul' },
          { name: 'Modelo', value: 'Capri' },
          { name: 'Marca', value: 'Morante' },
          { name: 'Material da estrutura', value: 'N/A' },
        ],
      }
    );
    expect(getMissingRequiredCharacteristics(effectiveValues)).toEqual([]);
  });

  it('combina características legadas do produto pai com os valores técnicos atuais', () => {
    expect(
      getEffectiveProductTechnicalValues({
        attributes: [{ name: 'Cor', value: 'Azul' }],
        technicalValues: { Cor: 'Vermelho', 'Material da Estrutura': 'Madeira' },
      })
    ).toEqual({ cor: 'Vermelho', 'material da estrutura': 'Madeira' });
  });

  it('prepara valores técnicos para salvar sem perder atributos legados nem os nomes originais', () => {
    expect(
      getPersistableProductTechnicalValues({
        attributes: [
          { name: 'Cor', value: 'Azul' },
          { name: 'Altura', value: 120 },
        ],
        technical_specs: { technicalValues: { cor: 'Verde', Largura: '80' } },
        technicalValues: { Cor: 'Preto', Profundidade: '50' },
      })
    ).toEqual({
      Altura: 120,
      Largura: '80',
      Cor: 'Preto',
      Profundidade: '50',
    });
  });

  it('preserva showName ao editar uma característica já oculta do nome', () => {
    const updated = upsertProductCharacteristicAttribute(
      [{ name: 'Cor', value: 'Azul', showName: false }],
      'Cor',
      'Verde'
    );

    expect(updated).toEqual([{ name: 'Cor', value: 'Verde', showName: false }]);
    expect(
      getProductCharacteristicAttributes(JSON.stringify(updated)).map(({ name, showName }) => ({
        name,
        showName,
      }))
    ).toEqual([{ name: 'Cor', showName: false }]);
  });

}
