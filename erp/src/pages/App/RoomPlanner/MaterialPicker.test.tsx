// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MaterialPicker from './MaterialPicker';
import Properties from './Properties';
import Sidebar from './Sidebar';
import VrControlsHud from './VrControlsHud';
import { FurnitureFrontPreview } from './FurnitureFrontPreview';
import { FurnitureSymbol } from './FurnitureSymbol';
import { example } from './example';
import { buildFlorencaModelId, FLORENCA_MODULES } from './florencaCatalog';
import { FLOOR_MATERIALS, WALL_MATERIALS } from './materials';
import { createItem, furnitureKinds, kinds } from './plan';

afterEach(cleanup);

it('ajusta a estatura de Rodrigo sem deformar a figura e preserva sua posição e rotação', async () => {
  const figure = createItem('person', { x: 1, y: 2 }, 'pessoa', 90);
  const apply = vi.fn(() => true);
  render(<Properties shape={figure} apply={apply} close={vi.fn()} remove={vi.fn()} pickSurface={vi.fn()} />);
  const input = screen.getByLabelText('Estatura sem chapéu (m)') as HTMLInputElement;
  expect(input.value).toBe('1,8');
  fireEvent.input(input, { target: { value: '1,71' } });
  fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
  await waitFor(() => expect(apply).toHaveBeenCalledWith(expect.objectContaining({
    id: figure.id, modelId: figure.modelId, x: 1, y: 2, rotation: 90, h: 1.71,
    w: expect.closeTo(figure.w * 0.95, 5), d: expect.closeTo(figure.d * 0.95, 5),
  })));
});

describe('Seletor de materiais de piso e parede', () => {
  it('exibe mais de 50 opções de piso separadas por tópicos, filtra por tópico e aplica no escopo escolhido', () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    render(
      <MaterialPicker
        shapes={example.shapes}
        selection={{ kind: 'floor', roomId: 'living' }}
        onSelect={onSelect}
        onClose={onClose}
      />,
    );

    expect(screen.getByText(/Piso — Sala de estar/i)).toBeTruthy();
    expect(screen.getByRole('tab', { name: `Todos (${FLOOR_MATERIALS.length})` })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /Mármore e Pedras/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Todos os ambientes' }));
    fireEvent.click(screen.getByRole('button', { name: /Mármore Carrara/i }));
    expect(onSelect).toHaveBeenCalledWith('piso-marmore-carrara', 'all');
  });

  it('exibe mais de 50 opções de parede separadas por tópicos e permite aplicar só na parede clicada', () => {
    const onSelect = vi.fn();
    render(
      <MaterialPicker
        shapes={example.shapes}
        selection={{ kind: 'wall', shapeId: 'living', side: 0 }}
        onSelect={onSelect}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText(/Parede Norte — Sala de estar/i)).toBeTruthy();
    expect(screen.getByRole('tab', { name: `Todos (${WALL_MATERIALS.length})` })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /Tijolos e Pedras/i }));
    fireEvent.click(screen.getByRole('button', { name: /Tijolinho Inglês/i }));
    expect(onSelect).toHaveBeenCalledWith('parede-tijolinho-ingles', 'single');
  });

  it('organiza a barra lateral 2D em 5 categorias (Construir com Pilar/Escada, Móveis com busca, Materiais, Anotações e Camadas com bloqueio)', () => {
    const onPickFloor = vi.fn();
    const onPickWallMaterial = vi.fn();
    const onPickProduct = vi.fn();
    const toggleLock = vi.fn();
    const choose = vi.fn();
    render(
      <Sidebar
        open={false}
        close={vi.fn()}
        tool="select"
        choose={choose}
        layers={{ items: true, labels: true, dimensions: true, grid: true, annotations: true }}
        toggle={vi.fn()}
        locks={{ structure: false, items: false, annotations: false }}
        toggleLock={toggleLock}
        rooms={[]}
        three={false}
        fullHeight={true}
        setFullHeight={vi.fn()}
        wallView="none"
        setWallView={vi.fn()}
        onPickFloor={onPickFloor}
        onPickWallMaterial={onPickWallMaterial}
        onPickProduct={onPickProduct}
      />,
    );

    // Começa em Construir (Parede, Ambiente, Pilar, Escada, Porta, Janela)
    fireEvent.click(screen.getByRole('button', { name: 'Parede' }));
    expect(choose).toHaveBeenCalledWith('wall');
    fireEvent.click(screen.getByRole('button', { name: 'Pilar' }));
    expect(choose).toHaveBeenCalledWith('pillar');
    fireEvent.click(screen.getByRole('button', { name: 'Escada' }));
    expect(choose).toHaveBeenCalledWith('stairs');

    // Abre Móveis com busca e 3D Grátis
    fireEvent.click(screen.getByRole('button', { name: 'Móveis' }));
    expect(screen.getByRole('button', { name: `Todos (${furnitureKinds.length})` })).toBeTruthy();
    fireEvent.input(screen.getByLabelText('Pesquisar móveis'), { target: { value: 'Guarda' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guarda-roupa' }));
    expect(choose).toHaveBeenCalledWith('wardrobe');

    fireEvent.input(screen.getByLabelText('Pesquisar móveis'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pessoas' }));
    const rodrigo = screen.getByRole('button', { name: 'Rodrigo Morante' });
    expect(rodrigo.textContent).toContain('1,80 m');
    expect(rodrigo.querySelector('image')?.getAttribute('href')).toContain('rodrigo-morante.png');
    fireEvent.click(rodrigo);
    expect(choose).toHaveBeenCalledWith('person');

    fireEvent.click(screen.getByRole('tab', { name: /3D Grátis/i }));
    // Inicia nos modelos locais (Kenney + Quaternius)
    expect(screen.getByRole('button', { name: 'Locais (135)' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Sofás' }));
    fireEvent.click(screen.getByRole('button', { name: /Sofá Lounge 3 Lugares/i }));
    expect(onPickProduct).toHaveBeenCalledWith(expect.objectContaining({
      kind: 'sofa',
      modelId: 'local:kenney/loungeSofa',
      w: 2.2,
      d: 0.9,
    }));

    // Alterna para Poly Haven (CDN)
    fireEvent.click(screen.getByRole('button', { name: 'Poly Haven (84)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sofás' }));
    fireEvent.click(screen.getByRole('button', { name: /Sofá Moderno 2 Lugares/i }));
    expect(onPickProduct).toHaveBeenCalledWith(expect.objectContaining({
      kind: 'sofa',
      modelId: 'polyhaven:sofa_02',
      w: 1.81,
      d: 0.82,
    }));

    // Abre Materiais (60 pisos + 60 paredes)
    fireEvent.click(screen.getByRole('button', { name: 'Materiais' }));
    expect(screen.getByRole('button', { name: `Todos (${FLOOR_MATERIALS.length})` })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mármore e Pedras' }));
    fireEvent.click(screen.getByRole('button', { name: /Mármore Calacatta Ouro/i }));
    expect(onPickFloor).toHaveBeenCalledWith('piso-marmore-calacatta');

    fireEvent.click(screen.getByRole('tab', { name: `Paredes (${WALL_MATERIALS.length})` }));
    fireEvent.click(screen.getByRole('button', { name: /Tijolos e Pedras/i }));
    fireEvent.click(screen.getByRole('button', { name: /Tijolinho Inglês/i }));
    expect(onPickWallMaterial).toHaveBeenCalledWith('parede-tijolinho-ingles');

    // Abre Anotações
    fireEvent.click(screen.getByRole('button', { name: 'Anotações' }));
    fireEvent.click(screen.getByRole('button', { name: 'Texto / Nota' }));
    expect(choose).toHaveBeenCalledWith('note');
    fireEvent.click(screen.getByRole('button', { name: 'Linha auxiliar' }));
    expect(choose).toHaveBeenCalledWith('guide');

    // Abre Camadas e trava Estrutura
    fireEvent.click(screen.getByRole('button', { name: 'Camadas' }));
    fireEvent.click(screen.getByRole('button', { name: /Travar estrutura e paredes/i }));
    expect(toggleLock).toHaveBeenCalledWith('structure');

    // Recolhe o painel contextual
    fireEvent.click(screen.getByRole('button', { name: 'Recolher painel' }));
    expect(screen.queryByRole('button', { name: 'Recolher painel' })).toBeNull();

    // Renderiza todos os símbolos 2D (planta) e prévias frontais (seleção) sem erros
    for (const kind of kinds) {
      const { unmount } = render(<FurnitureSymbol kind={kind} />);
      unmount();
      const { container, unmount: unmountFront } = render(<FurnitureFrontPreview kind={kind} />);
      expect(container.querySelector('[data-preview="front"]')).toBeTruthy();
      unmountFront();
    }
  });

  it('mostra o controle de encaixe magnético com opções Ligado (padrão) e Desligado ao selecionar um móvel', () => {
    const apply = vi.fn(() => true);
    const sofa = createItem('sofa', { x: 2, y: 2 }, 'sofa-1');
    render(
      <Properties
        shape={sofa}
        close={vi.fn()}
        apply={apply}
        remove={vi.fn()}
        pickSurface={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Ligado' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Desligado' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByRole('button', { name: 'Paredes' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Máximo' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Desligado' }));
    expect(apply).toHaveBeenCalledWith(expect.objectContaining({ id: 'sofa-1', snap: 'off' }));

    fireEvent.click(screen.getByRole('button', { name: 'Ligado' }));
    expect(apply).toHaveBeenCalledWith(expect.objectContaining({ id: 'sofa-1', snap: 'all' }));

    fireEvent.click(screen.getByRole('button', { name: 'Travar elemento' }));
    expect(apply).toHaveBeenCalledWith(expect.objectContaining({ id: 'sofa-1', locked: true }));
  });

  it('no 3D permite editar medidas e acabamentos de paredes e pisos pelo modal sem mover o piso', async () => {
    const room = example.shapes[0];
    if (room.type !== 'room') throw new Error('Esperava ambiente');

    const apply = vi.fn(() => true);
    const pickSurface = vi.fn();
    render(
      <Properties
        shape={room}
        allowWallEdit={true}
        focusedWallSide={0}
        close={vi.fn()}
        apply={apply}
        remove={vi.fn()}
        pickSurface={pickSurface}
      />,
    );
    expect(screen.getByRole('button', { name: /Piso/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Parede Norte/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Todas as paredes/i })).toBeTruthy();
    expect(screen.getByText(/Posição do piso fixa/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Parede Norte/i }));
    expect(pickSurface).toHaveBeenCalledWith({ kind: 'wall', shapeId: room.id, side: 0 });

    fireEvent.input(screen.getByLabelText(/Nome do ambiente/i), { target: { value: 'Sala Nova' } });
    fireEvent.input(screen.getByLabelText(/Largura/i), { target: { value: '6,5' } });
    fireEvent.input(screen.getByLabelText(/Profundidade/i), { target: { value: '4,2' } });
    fireEvent.input(screen.getByLabelText(/Altura das paredes/i), { target: { value: '2,8' } });
    fireEvent.click(screen.getByRole('button', { name: /Aplicar/i }));
    await waitFor(() => expect(apply).toHaveBeenCalledWith(expect.objectContaining({
      id: room.id,
      name: 'Sala Nova',
      x: room.x,
      y: room.y,
      w: 6.5,
      d: 4.2,
      ceilingHeight: 2.8,
    })));

    cleanup();
    const onSelectSurface = vi.fn();
    render(
      <Sidebar
        open={false}
        close={vi.fn()}
        tool="select"
        choose={vi.fn()}
        layers={{ items: true, labels: true, dimensions: true, grid: true, annotations: true }}
        toggle={vi.fn()}
        locks={{ structure: false, items: false, annotations: false }}
        toggleLock={vi.fn()}
        rooms={[room]}
        three={true}
        fullHeight={true}
        setFullHeight={vi.fn()}
        wallView="facing"
        setWallView={vi.fn()}
        onPickFloor={vi.fn()}
        onPickWallMaterial={vi.fn()}
        onPickProduct={vi.fn()}
        onSelectSurface={onSelectSurface}
      />,
    );

    expect(screen.getByRole('button', { name: 'Móveis' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Materiais' }));
    const drawer = document.querySelector('.rp-drawer')!;
    expect(drawer.querySelectorAll('.rp-3d-mat-btn')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: /Piso —/i }));
    expect(onSelectSurface).toHaveBeenCalledWith({ kind: 'floor', roomId: room.id });
    fireEvent.click(screen.getByRole('button', { name: /Paredes —/i }));
    expect(onSelectSurface).toHaveBeenCalledWith({ kind: 'room-walls', roomId: room.id });
  });

  it('oferece os módulos procedurais da Cozinha Florença na barra lateral e permite trocar o acabamento nas propriedades', () => {
    const onPickProduct = vi.fn();
    render(
      <Sidebar
        open={false}
        close={vi.fn()}
        tool="select"
        choose={vi.fn()}
        layers={{ items: true, labels: true, dimensions: true, grid: true, annotations: true }}
        toggle={vi.fn()}
        locks={{ structure: false, items: false, annotations: false }}
        toggleLock={vi.fn()}
        rooms={[]}
        three={false}
        fullHeight={true}
        setFullHeight={vi.fn()}
        wallView="none"
        setWallView={vi.fn()}
        onPickFloor={vi.fn()}
        onPickWallMaterial={vi.fn()}
        onPickProduct={onPickProduct}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Móveis' }));
    expect(document.querySelectorAll('.rp-library [data-preview="front"]').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('tab', { name: /Florença/i }));
    expect(screen.getByRole('button', { name: `Todos (${FLORENCA_MODULES.length})` })).toBeTruthy();
    expect(document.querySelectorAll('.rp-model-grid [data-preview="front"]').length).toBe(FLORENCA_MODULES.length);

    // Em "Aéreos", os botões mostram apenas Canary e Angelin; nos demais, mostram Canary / Off-White e Angelin / Cinza.
    fireEvent.click(screen.getByRole('button', { name: 'Aéreos' }));
    expect(screen.getByRole('button', { name: 'Canary' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Angelin' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Canary / Off-White' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Angelin / Cinza' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Balcões' }));
    fireEvent.click(screen.getByRole('button', { name: /Angelin \/ Cinza/i }));
    fireEvent.click(screen.getByRole('button', { name: /Balcão Pia 1,20m/i }));
    expect(onPickProduct).toHaveBeenCalledWith(expect.objectContaining({
      kind: 'cabinet',
      w: 1.2,
      d: 0.53,
      h: 0.874,
      label: expect.stringContaining('(Angelin / Cinza)'),
      modelId: 'florenca:balcao-pia-120:angelin',
    }));
    // Categoria de composições chama-se exatamente "Composição".
    expect(screen.getByRole('button', { name: 'Composição' })).toBeTruthy();

    // Renderiza todos os símbolos 2D (planta) e prévias frontais (seleção) da linha Florença sem erros
    for (const mod of FLORENCA_MODULES) {
      for (const finish of ['canary', 'angelin'] as const) {
        const modelId = buildFlorencaModelId(mod.moduleId, finish);
        const { unmount } = render(<FurnitureSymbol kind={mod.kind} modelId={modelId} />);
        unmount();
        const { container, unmount: unmountFront } = render(<FurnitureFrontPreview kind={mod.kind} modelId={modelId} />);
        expect(container.querySelector('[data-preview="front"]')).toBeTruthy();
        unmountFront();
      }
    }

    cleanup();
    const apply = vi.fn(() => true);
    const torre = createItem('cabinet', { x: 2, y: 2 }, 'fl-torre', 0, {
      w: 0.7,
      d: 0.53,
      h: 2.2,
      label: 'Torre Quente 70cm Forno/Micro Florença (Canary / Off-White)',
      modelId: 'florenca:torre-quente-70:canary',
    });
    const { rerender: rerenderProp } = render(
      <Properties
        shape={torre}
        close={vi.fn()}
        apply={apply}
        remove={vi.fn()}
        pickSurface={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Canary / Off-White' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('button', { name: /LEDs/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Angelin / Cinza' }));
    expect(apply).toHaveBeenCalledWith(expect.objectContaining({
      id: 'fl-torre',
      modelId: 'florenca:torre-quente-70:angelin',
      label: 'Torre Quente 70cm Forno/Micro Florença (Angelin / Cinza)',
    }));

    // Aéreo individual no modal exibe apenas Canary e Angelin (sem Off-White / Cinza).
    const aereo = createItem('cabinet', { x: 1, y: 1 }, 'fl-aereo', 0, {
      w: 0.8,
      d: 0.32,
      h: 0.61,
      label: 'Aéreo 2 Portas 80cm Florença (Canary)',
      modelId: 'florenca:aereo-80:canary',
    });
    const applyAereo = vi.fn(() => true);
    rerenderProp(
      <Properties
        shape={aereo}
        close={vi.fn()}
        apply={applyAereo}
        remove={vi.fn()}
        pickSurface={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Canary' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('button', { name: 'Canary / Off-White' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Angelin' }));
    expect(applyAereo).toHaveBeenCalledWith(expect.objectContaining({
      id: 'fl-aereo',
      modelId: 'florenca:aereo-80:angelin',
      label: 'Aéreo 2 Portas 80cm Florença (Angelin)',
    }));

    // Composição exibe Canary / Off-White e Angelin / Cinza.
    const composicao = createItem('cabinet', { x: 0, y: 0 }, 'fl-comp', 0, {
      w: 3.55,
      d: 3.1,
      h: 2.2,
      label: 'Composição Florença L 3,55×3,10m (Canary)',
      modelId: 'florenca:cozinha-12p-l:canary',
    });
    const applyComp = vi.fn(() => true);
    rerenderProp(
      <Properties
        shape={composicao}
        close={vi.fn()}
        apply={applyComp}
        remove={vi.fn()}
        pickSurface={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Angelin / Cinza' }));
    expect(applyComp).toHaveBeenCalledWith(expect.objectContaining({
      id: 'fl-comp',
      modelId: 'florenca:cozinha-12p-l:angelin',
      label: 'Composição Florença L 3,55×3,10m (Angelin / Cinza)',
    }));

    // Modal da Cristaleira 65cm exibe o botão de ligar/desligar LEDs e salva o estado no item.
    cleanup();
    const applyLed = vi.fn(() => true);
    const cristaleira = createItem('sideboard', { x: 2, y: 2 }, 'fl-crist', 0, {
      w: 0.65,
      d: 0.53,
      h: 2.2,
      label: 'Cristaleira Dupla 65cm c/ LED Florença (Canary)',
      modelId: 'florenca:cristaleira-65:canary',
    });
    const { rerender } = render(
      <Properties
        shape={cristaleira}
        close={vi.fn()}
        apply={applyLed}
        remove={vi.fn()}
        pickSurface={vi.fn()}
      />,
    );
    const ledBtn = screen.getByRole('button', { name: 'Desligar LEDs' });
    expect(ledBtn.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(ledBtn);
    expect(applyLed).toHaveBeenCalledWith(expect.objectContaining({
      id: 'fl-crist',
      ledOn: false,
    }));

    rerender(
      <Properties
        shape={{ ...cristaleira, ledOn: false }}
        close={vi.fn()}
        apply={applyLed}
        remove={vi.fn()}
        pickSurface={vi.fn()}
      />,
    );
    const ledBtnOff = screen.getByRole('button', { name: 'Ligar LEDs' });
    expect(ledBtnOff.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(ledBtnOff);
    expect(applyLed).toHaveBeenCalledWith(expect.objectContaining({
      id: 'fl-crist',
      ledOn: true,
    }));
  });

  it('permite configurar a altura da câmera na cabeça e controles do modo Realidade Virtual (FPS)', async () => {
    const onChangeEyeHeight = vi.fn();
    const onToggleWallCollision = vi.fn();
    const onRequestLock = vi.fn();
    const onResetPosition = vi.fn();
    const onExit = vi.fn();

    render(
      <VrControlsHud
        eyeHeight={1.65}
        onChangeEyeHeight={onChangeEyeHeight}
        pointerLocked={false}
        wallCollision={true}
        onToggleWallCollision={onToggleWallCollision}
        onRequestLock={onRequestLock}
        onResetPosition={onResetPosition}
        onExit={onExit}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Controlar câmera com o mouse/i }));
    expect(onRequestLock).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole('button', { name: '1,80 m' }));
    expect(onChangeEyeHeight).toHaveBeenCalledWith(1.8);

    fireEvent.change(screen.getByLabelText(/Altura da câmera na cabeça/i), { target: { value: '1.55' } });
    expect(onChangeEyeHeight).toHaveBeenCalledWith(1.55);

    // Validação Zod no formulário de altura exata: rejeita fora da faixa e aplica valor válido
    const heightInput = screen.getByLabelText(/Altura exata em metros/i);
    fireEvent.input(heightInput, { target: { value: '3,50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/máximo/i));

    fireEvent.input(heightInput, { target: { value: '1,72' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    await waitFor(() => expect(onChangeEyeHeight).toHaveBeenCalledWith(1.72));

    fireEvent.click(screen.getByRole('button', { name: /Colisão ativa/i }));
    expect(onToggleWallCollision).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: /Centralizar/i }));
    expect(onResetPosition).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: /Sair RV/i }));
    expect(onExit).toHaveBeenCalledOnce();
  });
});
