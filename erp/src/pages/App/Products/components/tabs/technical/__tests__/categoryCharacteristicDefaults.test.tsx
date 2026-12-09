// @vitest-environment happy-dom
import { useState } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type Product from '@/pages/types/product.type';
import * as technicalFieldService from '../../../../services/technicalFieldService';
import * as characteristicGroupService from '@/pages/utils/characteristicGroupService';
import { isOptionalCharacteristicAddedByDefault } from '../../../../../../../../../shared-utils/products/categories/productCharacteristicApplications';
import { useProductTechnicalTab } from '../hooks/useProductTechnicalTab';

vi.mock('../../../../services/technicalFieldService', () => ({ fetchTechnicalFieldDefinitions: vi.fn() }));
vi.mock('@/pages/utils/characteristicGroupService', () => ({ fetchCharacteristicGroups: vi.fn() }));

const fields = [
  { id: 'added', name: 'Acabamento fosco', groupId: 'finish', dataType: 'text', active: true, options: [], categoryApplications: [{ categoryId: 'cat-a', application: 'optional', showByDefault: true }] },
  { id: 'available', name: 'Acabamento brilhante', groupId: 'finish', dataType: 'text', active: true, options: [], categoryApplications: [{ categoryId: 'cat-a', application: 'optional', showByDefault: false }] },
  { id: 'required', name: 'Acabamento obrigatório', groupId: 'finish', dataType: 'text', active: true, options: [], categoryApplications: [{ categoryId: 'cat-a', application: 'required', showByDefault: false }] },
  { id: 'plain', name: 'Material especial', dataType: 'text', active: true, options: [], categoryApplications: [{ categoryId: 'cat-a', application: 'optional', showByDefault: true }] },
  { id: 'other', name: 'Material de exemplo', dataType: 'text', active: true, options: [], categoryApplications: [{ categoryId: 'cat-b', application: 'optional', showByDefault: true }] },
];

describe('opcionais adicionadas por categoria', () => {
  beforeEach(() => {
    vi.mocked(technicalFieldService.fetchTechnicalFieldDefinitions).mockResolvedValue(fields as any);
    vi.mocked(characteristicGroupService.fetchCharacteristicGroups).mockResolvedValue({
      groups: [{ id: 'finish', name: 'Acabamentos' }], categories: [],
    } as any);
  });

  it('só considera uma configuração opcional adicionada para as categorias selecionadas', () => {
    expect(isOptionalCharacteristicAddedByDefault(fields[0] as any, ['cat-a'])).toBe(true);
    expect(isOptionalCharacteristicAddedByDefault(fields[0] as any, ['cat-b'])).toBe(false);
    expect(isOptionalCharacteristicAddedByDefault(fields[1] as any, ['cat-a'])).toBe(false);
    expect(isOptionalCharacteristicAddedByDefault(fields[2] as any, ['cat-a'])).toBe(false);
  });

  it('adiciona a característica configurada e busca somente opcionais ainda não adicionadas', async () => {
    const { result } = renderHook(() => {
      const [product, setProduct] = useState<Partial<Product>>({ categoryIds: ['cat-a'], technicalValues: {} });
      return { product, tab: useProductTechnicalTab({ formData: product, setFormData: setProduct }) };
    });

    await waitFor(() => expect(result.current.product.activeCharacteristicIds).toContain('added'));
    expect(result.current.product.activeCharacteristicIds).not.toContain('available');
    expect(result.current.tab.displayedOptionalFields.map((field) => field.id)).toContain('plain');
    expect(result.current.tab.productGroupSections.flatMap((group) => group.fields.map((field) => field.id))).toContain('added');

    act(() => result.current.tab.setCharacteristicSearchTerm('acabamento'));
    await waitFor(() => expect(result.current.tab.matchingProductGroupFields.map(({ field }) => field.id)).toEqual(['available']));
    expect(result.current.tab.matchingProductGroupFields.map(({ field }) => field.id)).not.toContain('required');

    const added = result.current.tab.productGroupSections.flatMap((group) => group.fields).find((field) => field.id === 'added');
    expect(added).toBeDefined();
    act(() => result.current.tab.handleToggleCharacteristic(added!));
    expect(result.current.tab.productGroupSections.flatMap((group) => group.fields.map((field) => field.id))).not.toContain('added');
    expect(result.current.tab.matchingProductGroupFields.map(({ field }) => field.id)).toContain('added');
  });
});
