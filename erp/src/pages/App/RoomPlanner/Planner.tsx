import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { CircleHelp, DraftingCompass, HardDrive, X } from 'lucide-react';
import { getFloorMaterial, getWallMaterial } from './materials';
import {
  applySurfaceMaterial, area, bounds, createItem, DEFAULT_ITEM_SNAP, duplicateShape, furniture,
  isShapeLocked, isStructuralKind, kinds, meters, newId, removeShape, replaceShape,
  resolvePlanSettings,
  type Guide, type ItemPreset, type ItemSnap, type Kind, type Note, type Plan, type PlanSettings,
  type Shape, type SurfaceSelection, type Tool,
} from './plan';
import { example } from './example';
import { usePlans } from './usePlans';
import Plan2D from './Plan2D';
import Toolbar from './Toolbar';
import Sidebar from './Sidebar';
import Properties, { ProjectName } from './Properties';
import MaterialPicker from './MaterialPicker';
import './planner.css';

const Plan3D = lazy(() => import('./Plan3D'));
const shortcuts: Record<string, Tool> = {
  v: 'select', p: 'wall', a: 'room', m: 'pan', d: 'door', j: 'window', e: 'measure',
};
const instructions = {
  select: 'Clique para editar ou arraste para mover. Role para ampliar.',
  pan: 'Arraste a planta para mover a vista.',
  measure: 'Arraste ou clique em dois pontos para medir a distância livremente (Esc limpa).',
  room: 'Arraste de um canto ao outro para criar um ambiente.',
  wall: 'Arraste ou clique nos dois pontos da parede.',
  door: 'Clique sobre a parede para inserir uma porta.',
  window: 'Clique sobre a parede para inserir uma janela.',
  note: 'Clique na planta para inserir uma anotação de texto.',
  guide: 'Arraste ou clique em dois pontos para criar uma linha auxiliar com medida.',
};
const snapOrder: readonly ItemSnap[] = ['walls', 'all', 'off'];
const snapNotice: Record<ItemSnap, string> = {
  off: 'Encaixe magnético desligado (movimento livre).',
  walls: 'Encaixe magnético em Paredes (nível médio).',
  all: 'Encaixe magnético no Máximo (paredes e objetos).',
};

export default function Planner({ owner, back }: { owner: string; back?: ReactNode }) {
  const [message, setMessage] = useState('');
  const timer = useRef<number>();
  const notify = useCallback((text: string) => {
    window.clearTimeout(timer.current);
    setMessage(text);
    timer.current = window.setTimeout(() => setMessage(''), 3800);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const { plan, projects, activate, saved, commit, updateSettings, step, canUndo, canRedo, download, readFile } = usePlans(owner, notify);
  const settings = resolvePlanSettings(plan.settings);
  const [selected, select] = useState<string>();
  const [surface, setSurface] = useState<SurfaceSelection>();
  const [productPreset, setProductPreset] = useState<ItemPreset>();
  const [floorBrush, setFloorBrush] = useState<string>();
  const [wallBrush, setWallBrush] = useState<string>();
  const [three, setThree] = useState(false);
  const [vrMode, setVrMode] = useState(false);
  const [vrTeleport, setVrTeleport] = useState<{ roomId: string; seq: number }>();
  const [tool, setTool] = useState<Tool>('select');
  const [menu, setMenu] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [naming, setNaming] = useState<'new' | 'rename'>();
  const picker = useRef<HTMLInputElement>(null);
  const projectMenu = useRef<HTMLDivElement>(null);
  const rooms = plan.shapes.filter(s => s.type === 'room');
  const annotations = plan.shapes.filter((s): s is Note | Guide => s.type === 'note' || s.type === 'guide');
  const shape = plan.shapes.find(s => s.id === selected);
  const selectedLocked = Boolean(shape && isShapeLocked(shape, settings.locks));
  const selectedLockedByLayer = Boolean(shape && !shape.locked && isShapeLocked(shape, settings.locks));
  const hint = tool === 'floor' && floorBrush
    ? `Clique em um ambiente para aplicar o piso “${getFloorMaterial(floorBrush).name}”.`
    : tool === 'wall-paint' && wallBrush
      ? `Clique em uma parede ou ambiente para aplicar “${getWallMaterial(wallBrush).name}”.`
      : tool === 'product' && productPreset
        ? `Clique na planta para posicionar “${productPreset.label || furniture[productPreset.kind][0]}”.`
        : tool in instructions
          ? instructions[tool as keyof typeof instructions]
          : `Clique na planta para posicionar o item “${furniture[tool as Kind][0]}”.`;

  function insertItemIn3D(kind: Kind, extra?: Partial<ItemPreset>) {
    const firstRoom = rooms[0];
    const pos = firstRoom
      ? { x: Math.round((firstRoom.x + firstRoom.w / 2) * 10) / 10, y: Math.round((firstRoom.y + firstRoom.d / 2) * 10) / 10 }
      : { x: Math.round(bounds(plan.shapes).cx * 10) / 10, y: Math.round(bounds(plan.shapes).cy * 10) / 10 };
    const nextItem = createItem(kind, pos, newId(), 0, extra);
    if (!settings.layers.items && !isStructuralKind(kind)) updateSettings({ layers: { items: true } });
    if (commit({ ...plan, shapes: [...plan.shapes, nextItem] })) {
      setSurface(undefined);
      select(nextItem.id);
      notify(`“${nextItem.label || furniture[kind][0]}” adicionado. Arraste na maquete 3D para posicionar.`);
    }
  }

  function choose(next: Tool) {
    if (three && kinds.includes(next as Kind)) {
      insertItemIn3D(next as Kind);
      setDrawer(false);
      setMenu(false);
      return;
    }
    setTool(next);
    if (next !== 'product') setProductPreset(undefined);
    if (next !== 'floor') setFloorBrush(undefined);
    if (next !== 'wall-paint') setWallBrush(undefined);
    if (kinds.includes(next as Kind) && !isStructuralKind(next as Kind) && !settings.layers.items) {
      updateSettings({ layers: { items: true } });
    }
    if ((next === 'note' || next === 'guide') && !settings.layers.annotations) {
      updateSettings({ layers: { annotations: true } });
    }
    select(undefined);
    setSurface(undefined);
    setDrawer(false);
    setMenu(false);
    setMessage('');
  }
  function pickProduct(preset: ItemPreset) {
    if (three) {
      insertItemIn3D(preset.kind, preset);
      setDrawer(false);
      setMenu(false);
      return;
    }
    setProductPreset(preset);
    setFloorBrush(undefined);
    setWallBrush(undefined);
    setTool('product');
    if (!settings.layers.items) updateSettings({ layers: { items: true } });
    select(undefined);
    setSurface(undefined);
    setMessage('');
  }
  function pickFloorBrush(materialId: string) {
    setFloorBrush(materialId);
    setWallBrush(undefined);
    setProductPreset(undefined);
    setTool('floor');
    setSurface(undefined);
    if (shape?.type === 'room') {
      commit({ ...plan, shapes: applySurfaceMaterial(plan.shapes, { kind: 'floor', roomId: shape.id }, materialId, 'single') });
      notify(`Piso “${getFloorMaterial(materialId).name}” aplicado em ${shape.name}. Clique em outros ambientes para continuar.`);
    } else {
      setMessage('');
    }
  }
  function pickWallBrush(materialId: string) {
    setWallBrush(materialId);
    setFloorBrush(undefined);
    setProductPreset(undefined);
    setTool('wall-paint');
    setSurface(undefined);
    if (shape?.type === 'room' || shape?.type === 'wall') {
      const target: SurfaceSelection = shape.type === 'room'
        ? { kind: 'room-walls', roomId: shape.id }
        : { kind: 'wall', shapeId: shape.id, side: 0 };
      commit({ ...plan, shapes: applySurfaceMaterial(plan.shapes, target, materialId, shape.type === 'room' ? 'room' : 'single') });
      notify(`Revestimento “${getWallMaterial(materialId).name}” aplicado. Clique em outras paredes ou ambientes para continuar.`);
    } else {
      setMessage('');
    }
  }
  function paintFloor(roomId: string, materialId: string) {
    const room = plan.shapes.find(s => s.type === 'room' && s.id === roomId);
    if (commit({ ...plan, shapes: applySurfaceMaterial(plan.shapes, { kind: 'floor', roomId }, materialId, 'single') })) {
      notify(`Piso “${getFloorMaterial(materialId).name}” aplicado${room?.type === 'room' ? ` em ${room.name}` : ''}.`);
    }
  }
  function paintWall(shapeId: string, materialId: string) {
    const targetShape = plan.shapes.find(s => s.id === shapeId);
    if (!targetShape || (targetShape.type !== 'room' && targetShape.type !== 'wall')) return;
    const selection: SurfaceSelection = targetShape.type === 'room'
      ? { kind: 'room-walls', roomId: targetShape.id }
      : { kind: 'wall', shapeId: targetShape.id, side: 0 };
    const scope = targetShape.type === 'room' ? 'room' : 'single';
    if (commit({ ...plan, shapes: applySurfaceMaterial(plan.shapes, selection, materialId, scope) })) {
      notify(`Revestimento “${getWallMaterial(materialId).name}” aplicado${targetShape.type === 'room' ? ` nas paredes de ${targetShape.name}` : ''}.`);
    }
  }
  function switchView(next: boolean) {
    setTool('select');
    setProductPreset(undefined);
    setFloorBrush(undefined);
    setWallBrush(undefined);
    setDrawer(false);
    setMenu(false);
    setMessage('');
    if (!next) setVrMode(false);
    if (next) {
      // No 3D, paredes/aberturas não podem ser selecionadas nem editadas.
      if (shape && (shape.type === 'wall' || shape.type === 'opening' || shape.type === 'note' || shape.type === 'guide')) {
        select(undefined);
      }
      if (surface && surface.kind !== 'floor') setSurface(undefined);
    }
    setThree(next);
  }
  function switchVr(next: boolean) {
    if (!next) {
      setVrMode(false);
      return;
    }
    if (!plan.shapes.length) {
      switchView(true);
      setVrMode(false);
      notify('Crie pelo menos um ambiente no 2D para iniciar o passeio em Realidade Virtual.');
      return;
    }
    setTool('select');
    setProductPreset(undefined);
    setFloorBrush(undefined);
    setWallBrush(undefined);
    select(undefined);
    setSurface(undefined);
    setDrawer(false);
    setMenu(false);
    setMessage('');
    setThree(true);
    setVrMode(true);
  }
  function open(next: Plan, id = newId()) {
    if (id === projects[0].id) {
      setMenu(false);
      return;
    }
    activate({ id, plan: next });
    switchView(false);
    if (!next.shapes.length) choose('room');
  }
  function apply(next: Shape) {
    if (three && (next.type === 'wall' || next.type === 'opening')) {
      notify('Paredes e aberturas podem ser editadas apenas no 2D.');
      return false;
    }
    if (!commit({ ...plan, shapes: replaceShape(plan.shapes, next) })) return false;
    choose('select');
    select(next.id);
    return true;
  }
  function applyMaterial(materialId: string, scope: 'single' | 'room' | 'all') {
    if (!surface) return;
    if (three && surface.kind !== 'floor') {
      notify('Materiais de parede podem ser alterados apenas no 2D.');
      return;
    }
    commit({ ...plan, shapes: applySurfaceMaterial(plan.shapes, surface, materialId, scope) });
  }
  function duplicate() {
    if (!selected || !shape) return;
    if (three && (shape.type === 'wall' || shape.type === 'opening')) return;
    const copy = duplicateShape(plan.shapes, selected);
    if (!copy) {
      notify('Não foi possível duplicar este item sem sobrepor ambientes.');
      return;
    }
    if (commit({ ...plan, shapes: [...plan.shapes, copy] })) {
      choose('select');
      select(copy.id);
      notify('Elemento duplicado.');
    }
  }
  function rotateSelected() {
    if (shape?.type === 'item') apply({ ...shape, rotation: (shape.rotation + 90) % 360 });
  }
  function cycleSnap() {
    if (shape?.type !== 'item') return;
    const current = shape.snap ?? DEFAULT_ITEM_SNAP;
    const next = snapOrder[(snapOrder.indexOf(current) + 1) % snapOrder.length];
    if (apply({ ...shape, snap: next })) notify(snapNotice[next]);
  }
  function remove() {
    if (!selected || !shape) return;
    if (isShapeLocked(shape, settings.locks)) {
      notify('Elemento bloqueado. Destrave em Propriedades ou Camadas para excluir.');
      return;
    }
    if (commit({ ...plan, shapes: removeShape(plan.shapes, selected) })) {
      select(undefined);
      setSurface(undefined);
    }
  }
  function history(redo: boolean) {
    choose('select');
    step(redo);
  }
  function toggleLayer(key: keyof typeof settings.layers) {
    const next = !settings.layers[key];
    updateSettings({ layers: { [key]: next } });
    if (key === 'items' && !next) choose('select');
  }
  function toggleLock(key: keyof PlanSettings['locks']) {
    updateSettings({ locks: { [key]: !settings.locks[key] } });
  }

  useEffect(() => {
    function outside(e: PointerEvent) {
      if (!projectMenu.current?.contains(e.target as Node)) setMenu(false);
    }
    function keydown(e: KeyboardEvent) {
      if (naming || (e.target as Element)?.matches?.('input, textarea, [contenteditable]')) return;
      const key = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey) {
        if (key === 's') { e.preventDefault(); void download(); return; }
        if (vrMode) return;
        if (key === 'z' || key === 'y') { e.preventDefault(); history(key === 'y' || e.shiftKey); }
        if (key === 'd') { e.preventDefault(); duplicate(); }
        return;
      }
      if (vrMode) return;
      if (key === 'escape') {
        setSurface(undefined);
        choose('select');
      }
      if (e.altKey) return;
      if (key === 'delete' || key === 'backspace') remove();
      if (key === 'r' && shape?.type === 'item') rotateSelected();
      if (three) return;
      if (shortcuts[key]) choose(shortcuts[key]);
    }
    window.addEventListener('keydown', keydown);
    window.addEventListener('pointerdown', outside);
    return () => {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('pointerdown', outside);
    };
  });

  return <div className="rp">
    <Toolbar
      back={back}
      plan={plan}
      projects={projects}
      menu={menu}
      setMenu={setMenu}
      projectMenuRef={projectMenu}
      pickerRef={picker}
      openDrawer={() => setDrawer(true)}
      onRename={() => setNaming('rename')}
      onNew={() => setNaming('new')}
      onOpenExample={() => open(example)}
      onOpenProject={(nextPlan, id) => open(nextPlan, id)}
      onImportFile={async file => {
        const parsed = await readFile(file);
        if (parsed) open(parsed);
      }}
      onDownload={() => void download()}
      three={three}
      switchView={switchView}
      vrMode={vrMode}
      onSwitchVr={switchVr}
      eyeHeight={settings.eyeHeight}
      tool={tool}
      choose={choose}
      canUndo={canUndo}
      canRedo={canRedo}
      onHistory={history}
      selectedShape={shape}
      selectedLocked={selectedLocked}
      onDuplicate={duplicate}
      onRotate={rotateSelected}
      onDelete={remove}
      onCycleSnap={cycleSnap}
      layers={settings.layers}
      toggleLayer={toggleLayer}
      wallView={settings.wallView}
      setWallView={wallView => updateSettings({ wallView })}
      fullHeight={settings.fullHeight}
      setFullHeight={fullHeight => updateSettings({ fullHeight })}
    />

    <div className="rp-body">
      <Sidebar
        open={drawer}
        close={() => setDrawer(false)}
        tool={tool}
        choose={choose}
        layers={settings.layers}
        toggle={toggleLayer}
        locks={settings.locks}
        toggleLock={toggleLock}
        rooms={rooms}
        annotations={annotations}
        three={three}
        vrMode={vrMode}
        onToggleVr={switchVr}
        eyeHeight={settings.eyeHeight}
        fullHeight={settings.fullHeight}
        setFullHeight={fullHeight => updateSettings({ fullHeight })}
        wallView={settings.wallView}
        setWallView={wallView => updateSettings({ wallView })}
        floorBrush={floorBrush}
        onPickFloor={pickFloorBrush}
        wallBrush={wallBrush}
        onPickWallMaterial={pickWallBrush}
        activeProductId={productPreset?.modelId ?? productPreset?.productId}
        onPickProduct={pickProduct}
        onSelectShape={shapeId => {
          const target = plan.shapes.find(s => s.id === shapeId);
          if (vrMode && target?.type === 'room') {
            setVrTeleport(prev => ({ roomId: target.id, seq: (prev?.seq ?? 0) + 1 }));
            notify(`Posicionado em “${target.name}”.`);
            return;
          }
          if (three && target && (target.type === 'wall' || target.type === 'opening')) return;
          setSurface(undefined);
          select(shapeId);
        }}
        onSelectSurface={next => {
          if (three && next.kind !== 'floor') return;
          setSurface(next);
        }}
      />
      <div className="rp-main">
        <div className="rp-board">
          <div className="rp-plan" hidden={three}>
            <Plan2D key={projects[0].id} shapes={plan.shapes} layers={settings.layers} locks={settings.locks}
              tool={tool} selected={selected} productPreset={productPreset} floorBrush={floorBrush}
              wallBrush={wallBrush} select={id => { select(id); setSurface(undefined); }} apply={apply}
              paintFloor={paintFloor} paintWall={paintWall} notify={notify} hint={hint} />
          </div>
          {three && !!plan.shapes.length && <Suspense fallback={<div className="rp-empty">Preparando a maquete…</div>}>
            <Plan3D key={projects[0].id} shapes={plan.shapes} fullHeight={settings.fullHeight}
              showItems={settings.layers.items} wallView={settings.wallView}
              locks={settings.locks} selectedId={selected} selectedSurface={surface}
              vrMode={vrMode} eyeHeight={settings.eyeHeight} vrTeleport={vrTeleport}
              onChangeEyeHeight={eyeHeight => updateSettings({ eyeHeight })}
              onExitVr={() => setVrMode(false)}
              onSelectShape={id => { setSurface(undefined); select(id); }}
              onMoveShape={next => {
                if (!commit({ ...plan, shapes: replaceShape(plan.shapes, next) })) return;
                select(next.id);
              }} />
          </Suspense>}
          {shape && !surface && !vrMode && (!three || (shape.type !== 'wall' && shape.type !== 'opening' && shape.type !== 'note' && shape.type !== 'guide')) && (
            <Properties key={JSON.stringify(shape)} shape={shape} allowWallEdit={!three}
              lockedByLayer={selectedLockedByLayer} close={() => select(undefined)}
              apply={apply} remove={remove}
              pickSurface={next => {
                if (three && next.kind !== 'floor') return;
                setSurface(next);
              }} />
          )}
          {surface && !vrMode && (!three || surface.kind === 'floor') && <MaterialPicker shapes={plan.shapes} selection={surface}
            onSelect={applyMaterial} onClose={() => setSurface(undefined)} />}
          {three && !plan.shapes.length && <div className="rp-empty">
            <DraftingCompass />
            <strong>A planta está vazia</strong>
            <button type="button" className="rp-primary" onClick={() => { switchView(false); choose('room'); }}>Criar ambiente em 2D</button>
          </div>}
          {message && <div className="rp-notice" role="status">{message}
            <button type="button" aria-label="Fechar aviso" onClick={() => setMessage('')}><X /></button>
          </div>}
          {!saved && <div className="rp-warning" role="alert">Não foi possível salvar neste navegador. Use Salvar para baixar o arquivo.</div>}
          <div className="rp-metrics">
            <strong>{area(rooms)} m²</strong><span>{rooms.length} {rooms.length === 1 ? 'ambiente' : 'ambientes'}</span>
          </div>
        </div>
        <footer className="rp-footer">
          <span><CircleHelp /> {vrMode
            ? `Modo Realidade Virtual (olhos a ${meters(settings.eyeHeight)} m): WASD ou Setas caminham, mouse gira a câmera, Shift corre, Q/E ajusta altura e Esc libera o mouse.`
            : three
              ? 'Clique em pisos e móveis para editar e arrastar. Paredes são editadas apenas no 2D.'
              : hint}</span>
          {saved && <span><HardDrive /> Salvo neste navegador</span>}
        </footer>
      </div>
    </div>
    {naming && <ProjectName name={naming === 'rename' ? plan.name : undefined} onClose={() => setNaming(undefined)}
      onSave={name => {
        if (naming === 'new') open({ name, version: 1, shapes: [] });
        else commit({ ...plan, name });
        setNaming(undefined);
      }} />}
  </div>;
}
