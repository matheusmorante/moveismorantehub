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

    fireEvent.click(screen.getByRole('button', { name: /Abrir coleção Todos/ }));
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

    fireEvent.click(screen.getByRole('button', { name: /Abrir coleção Todos/ }));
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

    fireEvent.click(screen.getByRole('button', { name: /Abrir coleção Todos/ }));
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

  it('exibe coleções (Todos + variações) para produto com várias variações, mostra fotos compartilhadas e card Voltar', () => {
    render(
      <ProductEcommerceTab
        formData={{
          name: 'Guarda-Roupa',
          hasVariations: true,
          images: ['shared.jpg', 'branco.jpg', 'preto.jpg'],
          variations: [
            { id: 'v1', sku: 'SKU-1', name: 'Guarda-Roupa Branco 6 Portas', stock: 0, unitPrice: 0, active: true, attributes: [], images: ['shared.jpg', 'branco.jpg'] },
            { id: 'v2', sku: 'SKU-2', name: 'Guarda-Roupa', stock: 0, unitPrice: 0, active: true, attributes: [], images: ['shared.jpg', 'preto.jpg'] },
          ],
        } as any}
        setFormData={vi.fn()}
        handleFileChange={vi.fn()}
        removePhoto={vi.fn()}
      />
    );

    // Tela inicial: apenas coleções, sem fotos diretas
    expect(screen.queryByAltText('Foto 1')).toBeNull();
    const collectionButtons = screen.getAllByRole('button', { name: /^Abrir coleção / });
    expect(collectionButtons.map((btn) => btn.getAttribute('aria-label'))).toEqual([
      'Abrir coleção Todos (3 fotos)',
      'Abrir coleção Guarda-Roupa Branco 6 Portas (2 fotos)',
      'Abrir coleção Variação 2 (2 fotos)',
    ]);

    // Abre variação 1
    fireEvent.click(collectionButtons[1]);
    expect(screen.queryByRole('button', { name: /^Abrir coleção / })).toBeNull();
    const backBtn = screen.getByRole('button', { name: 'Voltar para coleções' });
    expect(backBtn.nextElementSibling?.querySelector('img')?.getAttribute('src')).toBe('shared.jpg');
    expect(screen.getAllByRole('img').map((img) => img.getAttribute('src'))).toEqual([
      'shared.jpg',
      'branco.jpg',
    ]);

    // Volta para coleções e abre variação 2 — foto compartilhada aparece nas duas
    fireEvent.click(backBtn);
    fireEvent.click(screen.getByRole('button', { name: /Abrir coleção Variação 2/ }));
    expect(screen.getAllByRole('img').map((img) => img.getAttribute('src'))).toEqual([
      'shared.jpg',
      'preto.jpg',
    ]);
  });

  it('reordena apenas a variação aberta e recorta pela URL correta dentro da coleção da variação', async () => {
    let state = {
      name: 'Sofá',
      hasVariations: true,
      images: ['p1.jpg', 'p2.jpg', 'p3.jpg'],
      variations: [
        { id: 'v1', sku: 'S-1', name: 'Sofá Azul', stock: 0, unitPrice: 0, active: true, attributes: [], images: ['p1.jpg', 'p2.jpg'] },
        { id: 'v2', sku: 'S-2', name: 'Sofá Cinza', stock: 0, unitPrice: 0, active: true, attributes: [], images: ['p3.jpg', 'p2.jpg'] },
      ],
    };
    const setFormData = vi.fn((updater) => {
      state = typeof updater === 'function' ? updater(state) : updater;
    });
    const onImagesSaved = vi.fn();

    const { rerender } = render(
      <ProductEcommerceTab
        formData={state as any}
        setFormData={setFormData}
        handleFileChange={vi.fn()}
        removePhoto={vi.fn()}
        onImagesSaved={onImagesSaved}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Abrir coleção Sofá Cinza/ }));

    const source = screen.getByAltText('Foto 1').closest('div[draggable="true"]');
    const target = screen.getByAltText('Foto 2').closest('div[draggable="true"]');
    fireEvent.dragStart(source!, { dataTransfer: { setData: vi.fn(), effectAllowed: '' } });
    fireEvent.dragOver(target!, { dataTransfer: { dropEffect: '' } });

    expect(state.images).toEqual(['p1.jpg', 'p2.jpg', 'p3.jpg']);
    expect(state.variations[0].images).toEqual(['p1.jpg', 'p2.jpg']);
    expect(state.variations[1].images).toEqual(['p2.jpg', 'p3.jpg']);

    rerender(
      <ProductEcommerceTab
        formData={state as any}
        setFormData={setFormData}
        handleFileChange={vi.fn()}
        removePhoto={vi.fn()}
        onImagesSaved={onImagesSaved}
      />
    );

    // Recorta a 2ª foto exibida da variação (p3.jpg, que está no índice 2 do pai)
    fireEvent.click(screen.getAllByTitle('Recortar foto em 1:1')[1]);
    expect(await screen.findByText('Cropping: p3.jpg')).toBeTruthy();
    fireEvent.click(screen.getByText('Salvar Recorte'));

    await vi.waitFor(() => {
      expect(state.images).toEqual(['p1.jpg', 'p2.jpg', 'photo-1-cropped.webp']);
      expect(state.variations[1].images).toEqual(['p2.jpg', 'photo-1-cropped.webp']);
    });
  });

  it('mantém grade direta sem coleções nem card Voltar para produto com uma variação', () => {
    renderTab(1, ['photo-1.jpg']);

    expect(screen.queryByRole('button', { name: /^Abrir coleção / })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Voltar para coleções' })).toBeNull();
    expect(screen.getByAltText('Foto 1')).toBeTruthy();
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
