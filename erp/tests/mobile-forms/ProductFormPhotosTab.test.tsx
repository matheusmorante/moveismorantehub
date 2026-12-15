// @vitest-environment happy-dom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getDocumentAsync: vi.fn(),
  uploadMobileProductPhoto: vi.fn(),
  alert: vi.fn(),
}));

vi.mock('react-native', () => {
  const AnimatedValue = class {
    setValue() {}
    interpolate() {
      return 0;
    }
  };
  const view = React.forwardRef(
    (
      { children, style, testID, accessibilityRole, accessibilityLabel }: any,
      ref: React.Ref<HTMLDivElement>
    ) =>
      React.createElement(
        'div',
        {
          ref,
          'data-testid': testID,
          role: accessibilityRole,
          'aria-label': accessibilityLabel,
          'data-style': JSON.stringify(style),
        },
        children
      )
  );
  const animatedView = React.forwardRef(
    ({ children, style, testID }: any, ref: React.Ref<HTMLDivElement>) =>
      React.createElement(
        'div',
        { ref, 'data-testid': testID, 'data-style': JSON.stringify(style) },
        children
      )
  );

  return {
    Alert: { alert: mocks.alert },
    Animated: {
      Value: AnimatedValue,
      View: animatedView,
      loop: () => ({ start: () => {}, stop: () => {} }),
      timing: () => ({ start: () => {}, stop: () => {} }),
    },
    Easing: {
      ease: (v: number) => v,
      inOut: () => (v: number) => v,
    },
    Image: ({ source }: any) => React.createElement('img', { src: source?.uri, alt: '' }),
    Modal: ({ children, visible }: any) =>
      visible ? React.createElement('div', { 'data-testid': 'rn-modal' }, children) : null,
    Platform: { OS: 'android', select: (options: any) => options.android ?? options.default },
    StyleSheet: {
      create: (styles: unknown) => styles,
    },
    Text: ({ children }: any) => React.createElement('span', null, children),
    TouchableOpacity: ({
      children,
      disabled,
      accessibilityRole,
      accessibilityLabel,
      onPress,
    }: any) =>
      React.createElement(
        'button',
        {
          type: 'button',
          role: accessibilityRole,
          'aria-label': accessibilityLabel,
          disabled,
          onClick: onPress,
        },
        children
      ),
    View: view,
  };
});

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

vi.mock('expo-document-picker', () => ({
  getDocumentAsync: mocks.getDocumentAsync,
}));

vi.mock('lucide-react-native', () => {
  const icon = () => null;
  return {
    ArrowDown: icon,
    ArrowUp: icon,
    Camera: icon,
    Crop: icon,
    Info: icon,
    Plus: icon,
    RefreshCw: icon,
    Star: icon,
    Trash2: icon,
    X: icon,
  };
});

vi.mock('../../../mobile/src/features/products/services/products/mobileProductPhotoService', () => ({
  uploadMobileProductPhoto: mocks.uploadMobileProductPhoto,
}));

vi.mock('../../../mobile/src/features/products/modals/components/ProductSquareImageCropModal', () => ({
  ProductSquareImageCropModal: () => null,
}));

import { ProductFormPhotosTab } from '../../../mobile/src/features/products/modals/tabs/general/ProductFormPhotosTab';

describe('ProductFormPhotosTab — carregamento de imagem e remoção de fundo', () => {
  beforeEach(() => {
    mocks.getDocumentAsync.mockReset();
    mocks.uploadMobileProductPhoto.mockReset();
    mocks.alert.mockReset();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        blob: vi.fn().mockResolvedValue(new Blob(['img'], { type: 'image/jpeg' })),
      })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
  });

  it('mostra apenas o feixe no card ao adicionar imagens e não exibe remover fundo', async () => {
    let resolveUpload!: (url: string) => void;
    mocks.uploadMobileProductPhoto.mockImplementation(
      () => new Promise<string>((resolve) => { resolveUpload = resolve; })
    );
    mocks.getDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [
        { uri: 'file:///foto-1.jpg', name: 'foto-1.jpg', mimeType: 'image/jpeg' },
        { uri: 'file:///foto-2.jpg', name: 'foto-2.jpg', mimeType: 'image/jpeg' },
      ],
    });

    render(<ProductFormPhotosTab formData={{ images: [] }} setFormData={vi.fn()} dark={false} />);

    fireEvent.click(screen.getByText('Adicionar Fotos').closest('button')!);

    const cards = await screen.findAllByRole('progressbar');
    expect(cards).toHaveLength(2);
    expect(screen.getAllByTestId('product-photo-upload-beam')).toHaveLength(2);
    expect(screen.queryByText(/Enviando/i)).toBeNull();
    expect(cards[0].textContent).toBe('');
    expect(screen.queryByText(/Remover fundo/i)).toBeNull();

    resolveUpload('https://cdn.example.com/foto-final.webp');
  });

  it('mostra apenas o feixe sobre o card existente ao substituir uma foto', async () => {
    let resolveUpload!: (url: string) => void;
    mocks.uploadMobileProductPhoto.mockImplementation(
      () => new Promise<string>((resolve) => { resolveUpload = resolve; })
    );
    mocks.getDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///nova.jpg', name: 'nova.jpg', mimeType: 'image/jpeg' }],
    });

    const { container } = render(
      <ProductFormPhotosTab
        formData={{ images: ['https://cdn.example.com/original.jpg'] }}
        setFormData={vi.fn()}
        dark={false}
      />
    );

    const cardImg = container.querySelector('img[src="https://cdn.example.com/original.jpg"]');
    fireEvent.click(cardImg!.closest('button')!);
    expect(screen.queryByText(/Remover fundo/i)).toBeNull();

    fireEvent.click(screen.getByText('Substituir Foto').closest('button')!);

    const overlay = await screen.findByRole('progressbar', { name: 'Enviando substituição da foto' });
    expect(overlay).toBeTruthy();
    expect(screen.getByTestId('product-photo-upload-beam')).toBeTruthy();
    expect(screen.queryByText(/Enviando/i)).toBeNull();
    expect(overlay.textContent).toBe('');

    resolveUpload('https://cdn.example.com/substituida.webp');
  });
});
