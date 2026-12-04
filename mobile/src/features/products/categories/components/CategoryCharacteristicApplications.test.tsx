import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocked = vi.hoisted(() => ({
  controls: [] as Array<{ label: string; checked: boolean; disabled: boolean; onPress: () => void }>,
}));

vi.mock('react-native', () => ({
  View: ({ children }: any) => React.createElement('div', null, children),
  Text: ({ children }: any) => React.createElement('span', null, children),
  TextInput: () => React.createElement('input'),
  StyleSheet: { create: (styles: unknown) => styles },
  TouchableOpacity: ({ children, accessibilityLabel, accessibilityState, onPress }: any) => {
    mocked.controls.push({ label: accessibilityLabel, ...accessibilityState, onPress });
    return React.createElement('button', null, children);
  },
}));

import { CategoryCharacteristicApplications } from './CategoryCharacteristicApplications';
import { isOptionalCharacteristicAddedByDefault } from '../../../../../../shared-utils/products/categories/productCharacteristicApplications';

describe('aplicações das características no app', () => {
  beforeEach(() => { mocked.controls.length = 0; });

  it('permite escolher se a característica opcional já aparece no produto', () => {
    const applications: any[] = [{ attributeId: 'a', name: 'Acabamento', application: 'optional', showByDefault: false }];
    const onChange = vi.fn((update) => {
      const next = update(applications);
      applications.splice(0, applications.length, ...next);
    });
    renderToStaticMarkup(<CategoryCharacteristicApplications dark={false} disabled={false} categoryName="Sala" items={applications} onChange={onChange} />);

    const add = mocked.controls.find((control) => control.label === 'Acabamento: Opcional — já adicionada');
    expect(add).toMatchObject({ checked: false, disabled: false });
    add?.onPress();
    expect(applications[0]).toMatchObject({ application: 'optional', showByDefault: true });
    expect(isOptionalCharacteristicAddedByDefault({ categoryApplications: [{ categoryId: 'sala', ...applications[0] }] }, ['sala'])).toBe(true);
  });

  it('mantém Marca opcional e Quantidade de cadeiras indisponível fora da categoria própria', () => {
    const applications: any[] = [
      { attributeId: 'brand', name: 'Marca', application: 'optional', showByDefault: false },
      { attributeId: 'chairs', name: 'Quantidade de cadeiras', application: 'unavailable', showByDefault: false },
    ];
    renderToStaticMarkup(<CategoryCharacteristicApplications dark={false} disabled={false} categoryName="Sofás" items={applications} onChange={vi.fn()} />);
    expect(mocked.controls.filter((control) => control.label.startsWith('Marca:'))).toEqual([
      expect.objectContaining({ label: 'Marca: Opcional — já adicionada', checked: true, disabled: true }),
    ]);
    expect(mocked.controls.find((control) => control.label === 'Quantidade de cadeiras: N/A')).toMatchObject({ checked: true, disabled: true });
  });
});
