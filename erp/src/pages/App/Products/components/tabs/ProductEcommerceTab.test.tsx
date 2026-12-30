// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProductEcommerceTab from './ProductEcommerceTab';
import { uploadOptimizedProductImage } from './images/productImageUpload';
import { createBackgroundRemovedPngFile } from '@/pages/utils/images/backgroundRemoval';

vi.mock('./images/SquareImageCropper', () => ({
  SquareImageCropper: ({ imageUrl, onConfirm }: any) => (
    <div role="dialog" data-testid="mock-cropper">
      <span>Cropping: {imageUrl}</span>
      <button
        onClick={() =>
          onConfirm(new File(['dummy'], 'cropped.webp', { type: 'image/webp' }))
        }
      >
        Salvar Recorte
      </button>
    </div>
  ),
}));

vi.mock('./images/productImageUpload', () => ({
  uploadOptimizedProductImage: vi.fn(),
}));

vi.mock('@/pages/utils/images/backgroundRemoval', () => ({
  createBackgroundRemovedPngFile: vi.fn(),
}));

describe('ProductEcommerceTab image limits', () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    vi.mocked(uploadOptimizedProductImage).mockResolvedValue('photo-1-cropped.webp');
    vi.mocked(createBackgroundRemovedPngFile).mockResolvedValue(
      new File(['png'], 'produto-1-sem-fundo.png', { type: 'image/png' })
    );
  });

  const renderTab = (variationCount: number, images: string[] = []) =>
    render(
      <ProductEcommerceTab
        formData={{
          images,
          variations: Array.from({ length: variationCount }, (_, index) => ({
            id: `variation-${index}`,
            sku: `SKU-${index}`,
            name: `Variação ${index + 1}`,
            stock: 0,
            unitPrice: 0,
            active: false,
            attributes: [],
            images: [],
          })),
        }}
        setFormData={vi.fn()}
        handleFileChange={vi.fn()}
        removePhoto={vi.fn()}
      />
    );

  it('shows the fixed 75 photo gallery limit regardless of variation count', () => {
    renderTab(2);

    const notice = screen.getByRole('note', { name: 'Limite de fotos do produto' });
    expect(notice.textContent).toContain('Limite da galeria: 75 fotos');
    expect(notice.textContent).toContain('Produtos com várias variações podem vincular até 15 fotos por variação');
  });

  it('keeps the 75 photo limit when the product has no variations or single variation', () => {
    renderTab(0);

    const notice = screen.getByRole('note', { name: 'Limite de fotos do produto' });
    expect(notice.textContent).toContain('Limite da galeria: 75 fotos');
    expect(notice.textContent).toContain('Produtos com várias variações podem vincular até 15 fotos por variação');
  });

  it('warns when existing photos exceed the 75 cap without hiding them', () => {
    renderTab(
      1,
      Array.from({ length: 76 }, (_, index) => `photo-${index}`)
    );

    const notice = screen.getByRole('note', { name: 'Limite de fotos do produto' });
    expect(notice.textContent).toContain('possui 76 fotos, acima do limite de 75');
    expect(screen.getByText('Galeria (76/75)')).toBeTruthy();
    expect(screen.queryByText('Adicionar')).toBeNull();
  });

  it('does not render cover badge or define cover button on gallery photos', () => {
    renderTab(2, ['photo-1.jpg', 'photo-2.jpg']);

    expect(screen.queryByText('Capa')).toBeNull();
    expect(screen.queryByText('Definir Capa')).toBeNull();
  });

  it('schedules draft autosave when a parent gallery photo is reordered', () => {
    let state = {
      hasVariations: false,
      images: ['photo-1.jpg', 'photo-2.jpg'],
      variations: [{ id: 'v1', images: ['photo-1.jpg', 'photo-2.jpg'] }],
    };
    const setFormData = vi.fn((updater) => {
      state = typeof updater === 'function' ? updater(state) : updater;
    });
    const onImagesSaved = vi.fn();

    render(
      <ProductEcommerceTab
        formData={state as any}
        setFormData={setFormData}
        handleFileChange={vi.fn()}
        removePhoto={vi.fn()}
        onImagesSaved={onImagesSaved}
      />
    );

    const source = screen.getByAltText('Foto 1').closest('div[draggable="true"]');
    const target = screen.getByAltText('Foto 2').closest('div[draggable="true"]');
    expect(source).toBeTruthy();
    expect(target).toBeTruthy();

    fireEvent.dragStart(source!, {
      dataTransfer: { setData: vi.fn(), effectAllowed: '' },
    });
    fireEvent.dragOver(target!, { dataTransfer: { dropEffect: '' } });

    expect(state.images).toEqual(['photo-2.jpg', 'photo-1.jpg']);
    expect(state.variations[0].images).toEqual(['photo-2.jpg', 'photo-1.jpg']);
    expect(onImagesSaved).toHaveBeenCalledOnce();
  });

  it('hides photo actions with pointer-events-none by default and reveals them on click', () => {
    renderTab(1, ['photo-1.jpg']);

    const deleteBtn = screen.getByTitle('Apagar foto');
    const overlay = deleteBtn.closest('div.absolute.inset-0');
    expect(overlay).toBeTruthy();
    expect(overlay?.className).toContain('pointer-events-none');
    expect(overlay?.className).toContain('opacity-0');

    // Ao clicar no card da foto, o overlay se torna visível e clicável
    const photoImg = screen.getByAltText('Foto 1');
    const card = photoImg.closest('div.group');
    expect(card).toBeTruthy();
    if (card) fireEvent.click(card);

    expect(overlay?.className).toContain('pointer-events-auto');
    expect(overlay?.className).toContain('opacity-100');
  });

  it('substitui foto no produto pai e em todas as variações ao recortar', async () => {
    let state = {
      images: ['photo-1.jpg', 'photo-2.jpg'],
      variations: [
        { id: 'v1', name: 'Var 1', images: ['photo-1.jpg', 'other.jpg'] },
        { id: 'v2', name: 'Var 2', images: ['photo-2.jpg'] },
      ],
    };
    const setFormData = vi.fn((updater) => {
      state = typeof updater === 'function' ? updater(state) : updater;
    });
    const onImagesSaved = vi.fn();

    render(
      <ProductEcommerceTab
        formData={state as any}
        setFormData={setFormData}
        handleFileChange={vi.fn()}
        removePhoto={vi.fn()}
        onImagesSaved={onImagesSaved}
      />
    );

    const cropBtn = screen.getAllByTitle('Recortar foto em 1:1')[0];
    fireEvent.click(cropBtn);

    const confirmBtn = await screen.findByText('Salvar Recorte');
    fireEvent.click(confirmBtn);

    await vi.waitFor(() => {
      expect(state.images).toEqual(['photo-1-cropped.webp', 'photo-2.jpg']);
      expect(state.variations[0].images).toEqual(['photo-1-cropped.webp', 'other.jpg']);
      expect(state.variations[1].images).toEqual(['photo-2.jpg']);
      expect(onImagesSaved).toHaveBeenCalledOnce();
    });
  });

  it('exibe botão de remover fundo no card e substitui a foto usando BiRefNet', async () => {
    let resolveRemoval!: (file: File) => void;
    vi.mocked(createBackgroundRemovedPngFile).mockImplementation(
      () => new Promise<File>((resolve) => { resolveRemoval = resolve; })
    );
    vi.mocked(uploadOptimizedProductImage).mockResolvedValue('photo-1-sem-fundo.png');

    let state = {
      images: ['photo-1.jpg', 'photo-2.jpg'],
      variations: [
        { id: 'v1', name: 'Var 1', images: ['photo-1.jpg', 'other.jpg'] },
        { id: 'v2', name: 'Var 2', images: ['photo-2.jpg'] },
      ],
    };
    const setFormData = vi.fn((updater) => {
      state = typeof updater === 'function' ? updater(state) : updater;
    });
    const onImagesSaved = vi.fn();

    render(
      <ProductEcommerceTab
        formData={state as any}
        setFormData={setFormData}
        handleFileChange={vi.fn()}
        removePhoto={vi.fn()}
        onImagesSaved={onImagesSaved}
      />
    );

    const removeBgBtn = screen.getByLabelText('Remover fundo da foto 1');
    expect(removeBgBtn.getAttribute('title')).toBe('Remover fundo da foto (BiRefNet)');
    fireEvent.click(removeBgBtn);

    expect(await screen.findByRole('status', { name: 'Removendo fundo da foto 1' })).toBeTruthy();
    expect(createBackgroundRemovedPngFile).toHaveBeenCalledWith('photo-1.jpg', 'produto-1');

    resolveRemoval(new File(['png'], 'produto-1-sem-fundo.png', { type: 'image/png' }));

    await vi.waitFor(() => {
      expect(state.images).toEqual(['photo-1-sem-fundo.png', 'photo-2.jpg']);
      expect(state.variations[0].images).toEqual(['photo-1-sem-fundo.png', 'other.jpg']);
      expect(state.variations[1].images).toEqual(['photo-2.jpg']);
      expect(onImagesSaved).toHaveBeenCalledOnce();
      expect(screen.queryByRole('status', { name: 'Removendo fundo da foto 1' })).toBeNull();
    });
  });

  it('exibe apenas o feixe de luz nos cards ao adicionar imagens, sem letras e sem barra', () => {
    const { container } = render(
      <ProductEcommerceTab
        formData={{ images: [], variations: [] }}
        setFormData={vi.fn()}
        handleFileChange={vi.fn()}
        removePhoto={vi.fn()}
        isDraggingPhoto={2}
      />
    );

    const placeholders = screen.getAllByRole('status');
    expect(placeholders).toHaveLength(2);
    expect(placeholders[0].getAttribute('aria-label')).toBe('Enviando foto 1');
    expect(placeholders[1].getAttribute('aria-label')).toBe('Enviando foto 2');
    expect(container.querySelectorAll('.product-photo-upload-beam')).toHaveLength(2);
    expect(container.querySelector('.product-photo-upload-track')).toBeNull();
    expect(screen.queryByText(/Enviando/i)).toBeNull();
    expect(placeholders[0].textContent).toBe('');
  });

  it('exibe apenas o feixe sobre o card durante substituição da foto, sem letras e sem barra', async () => {
    let resolveUpload!: (url: string) => void;
    vi.mocked(uploadOptimizedProductImage).mockImplementation(
      () => new Promise<string>((resolve) => { resolveUpload = resolve; })
    );

    const { container } = renderTab(1, ['photo-1.jpg']);
    const replaceInput = container.querySelector('label[title="Substituir foto"] input[type="file"]');
    expect(replaceInput).toBeTruthy();

    fireEvent.change(replaceInput!, {
      target: { files: [new File(['img'], 'nova.webp', { type: 'image/webp' })] },
    });

    const overlay = await screen.findByRole('status', { name: 'Substituindo foto 1' });
    expect(overlay.querySelector('.product-photo-upload-beam--on-image')).toBeTruthy();
    expect(container.querySelector('.product-photo-upload-track')).toBeNull();
    expect(screen.queryByText(/Substituindo|Enviando/i)).toBeNull();
    expect(overlay.textContent).toBe('');

    resolveUpload('photo-1-replaced.webp');
    await vi.waitFor(() => {
      expect(screen.queryByRole('status', { name: 'Substituindo foto 1' })).toBeNull();
    });
  });
});
