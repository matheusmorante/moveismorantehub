import { describe, expect, it } from 'vitest';
import {
  getDisplayedOptionalProductTechnicalFields,
  getMobileProductTechnicalSearchMatches,
} from '../productCharacteristics';

describe('características opcionais por categoria no aplicativo', () => {
  const fields = [
    { id: 'added', name: 'Acabamento fosco', categoryApplications: [{ categoryId: 'cat-a', application: 'optional' as const, showByDefault: true }] },
    { id: 'available', name: 'Acabamento brilhante', categoryApplications: [{ categoryId: 'cat-a', application: 'optional' as const, showByDefault: false }] },
    { id: 'other', name: 'Acabamento acetinado', categoryApplications: [{ categoryId: 'cat-b', application: 'optional' as const, showByDefault: true }] },
  ];

  it('mostra automaticamente somente as opcionais adicionadas da categoria escolhida', () => {
    const displayed = getDisplayedOptionalProductTechnicalFields(fields, fields, {}, {}, [], [], ['cat-a']);
    expect(displayed.map((field) => field.id)).toEqual(['added']);
    const otherCategory = getDisplayedOptionalProductTechnicalFields(fields, fields, {}, {}, [], [], ['cat-b']);
    expect(otherCategory.map((field) => field.id)).toEqual(['other']);
  });

  it('limita a cinco sugestões quando o nome do grupo coincide', () => {
    const candidates = Array.from({ length: 8 }, (_, index) => ({
      id: String(index), name: `Opção ${index}`, groupId: 'g', groupName: 'Acabamentos',
    }));
    expect(getMobileProductTechnicalSearchMatches(candidates, 'acabamento')).toHaveLength(5);
  });
});
