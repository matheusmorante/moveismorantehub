import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CircleHelp, Cloud, CloudOff, DraftingCompass, Loader2, X } from 'lucide-react';
import { getFloorMaterial, getWallMaterial } from './materials';
import {
  expandFlorencaComposition, isFlorencaCompositionModel, parseFlorencaModelId,
} from './florencaCatalog';
import { openingModel, type OpeningVariant } from './openingCatalog';
import {
  applySurfaceMaterial, area, bounds, createItem, duplicateShape, furniture,
  isItemSnapEnabled, isShapeLocked, isStructuralKind, kinds, meters, newId, removeShape, replaceShape,
  resolvePlanSettings,
  type Guide, type ItemPreset, type Kind, type Note, type Plan, type PlanSettings,
  type Shape, type SurfaceSelection, type Tool, type WallTarget,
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
  pan: 'Arraste o projeto para mover a vista.',
  measure: 'Arraste ou clique em dois pontos para medir a distância livremente (Esc limpa).',
  room: 'Arraste de um canto ao outro para criar um ambiente.',
  wall: 'Arraste ou clique nos dois pontos da parede.',
  note: 'Clique no projeto para inserir uma anotação de texto.',
  guide: 'Arraste ou clique em dois pontos para criar uma linha auxiliar com medida.',
};

export default function Planner({
  owner, projectId, onNavigateProject, back,
}: {
  owner: string;
  projectId?: string;
  onNavigateProject?: (id: string, opts?: { replace?: boolean }) => void;
  back?: ReactNode;
}) {
  const [message, setMessage] = useState('');
  const timer = useRef<number>();
  const notify = useCallback((text: string) => {
    window.clearTimeout(timer.current);
    setMessage(text);
    timer.current = window.setTimeout(() => setMessage(''), 3800);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const {
    activeId, plan, projects, loading, saveStatus,
    selectProject, createProject, deleteProject, saveNow,
    commit, updateSettings, step, canUndo, canRedo, download, readFile,
  } = usePlans(owner, notify, { projectId, onNavigateProject });
  const settings = useMemo(() => resolvePlanSettings(plan.settings), [plan.settings]);
  const [selected, select] = useState<string>();
  const [selectedWallTarget, setSelectedWallTarget] = useState<WallTarget>();
  const [surface, setSurface] = useState<SurfaceSelection>();
  const [productPreset, setProductPreset] = useState<ItemPreset>();
  const [floorBrush, setFloorBrush] = useState<string>();
  const [wallBrush, setWallBrush] = useState<string>();
  const [three, setThree] = useState(false);
  const [vrMode, setVrMode] = useState(false);
  const [constrainedDoors, setConstrainedDoors] = useState<Record<string, boolean>>({});
  const [vrTeleport, setVrTeleport] = useState<{ roomId: string; seq: number }>();
  const [tool, setTool] = useState<Tool>('select');
  const [openingVariant, setOpeningVariant] = useState<OpeningVariant>();
  const [menu, setMenu] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [naming, setNaming] = useState<'new' | 'rename'>();
  const picker = useRef<HTMLInputElement>(null);
  const projectMenu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    select(undefined);
    setSelectedWallTarget(undefined);
    setSurface(undefined);
    setConstrainedDoors({});
    setVrTeleport(undefined);
  }, [activeId]);
  const rooms = plan.shapes.filter(s => s.type === 'room');
  const doorTargetIds = useMemo(
    () => plan.shapes
      .filter(s =>
        (s.type === 'item' && Boolean(parseFlorencaModelId(s.modelId)))
        || (s.type === 'opening' && s.kind === 'door'),
      )
      .map(s => s.id),
    [plan.shapes],
  );
  const openDoorIds = settings.openDoors;
  const hasFlorenca = doorTargetIds.length > 0;
  const openDoorsCount = doorTargetIds.reduce((count, id) => count + (openDoorIds[id] ? 1 : 0), 0);
  const allDoorsOpen = hasFlorenca && openDoorsCount === doorTargetIds.length;
  const annotations = plan.shapes.filter((s): s is Note | Guide => s.type === 'note' || s.type === 'guide');
  const toggleDoorsForItem = useCallback((targetId: string) => {
    const next: Record<string, boolean> = {};
    for (const id of doorTargetIds) {
      if (openDoorIds[id]) next[id] = true;
    }
    if (next[targetId]) delete next[targetId];
    else next[targetId] = true;
    updateSettings({ openDoors: next });
  }, [doorTargetIds, openDoorIds, updateSettings]);
  const toggleAllDoors = useCallback(() => {
    if (!doorTargetIds.length) return;
    const everyOpen = doorTargetIds.every(id => Boolean(openDoorIds[id]));
    if (everyOpen) {
      updateSettings({ openDoors: {} });
      return;
    }
    const next: Record<string, boolean> = {};
    for (const id of doorTargetIds) next[id] = true;
    updateSettings({ openDoors: next });
  }, [doorTargetIds, openDoorIds, updateSettings]);
  const shape = plan.shapes.find(s => s.id === selected);
  const selectedLocked = Boolean(shape && isShapeLocked(shape, settings.locks));
  const selectedLockedByLayer = Boolean(shape && !shape.locked && isShapeLocked(shape, settings.locks));
  const hint = tool === 'door' || tool === 'window'
    ? `${tool === 'door' ? 'Porta' : 'Janela'} · ${openingModel(tool, openingVariant).name}. Clique na parede para inserir.`
    : tool === 'floor' && floorBrush
    ? `Clique em um ambiente para aplicar o piso “${getFloorMaterial(floorBrush).name}”.`
    : tool === 'wall-paint' && wallBrush
      ? `Clique em uma parede ou ambiente para aplicar “${getWallMaterial(wallBrush).name}”.`
      : tool === 'product' && productPreset
        ? isFlorencaCompositionModel(productPreset.modelId)
          ? `Clique no projeto para posicionar “${productPreset.label || 'Composição'}” (cada móvel, pia e eletrodoméstico fica independente).`
          : `Clique no projeto para posicionar “${productPreset.label || furniture[productPreset.kind][0]}”.`
        : tool in instructions
          ? instructions[tool as keyof typeof instructions]
          : `Clique no projeto para posicionar o item “${furniture[tool as Kind][0]}”.`;

  function placeComposition(preset: ItemPreset, pos: { x: number; y: number }, rotation = 0) {
    if (!preset.modelId) return false;
    const expanded = expandFlorencaComposition(preset.modelId, pos, newId, rotation);
    if (!expanded?.length) return false;
    if (!settings.layers.items) updateSettings({ layers: { items: true } });
    if (!commit({ ...plan, shapes: [...plan.shapes, ...expanded] })) return false;
    setSurface(undefined);
    setSelectedWallTarget(undefined);
    select(expanded[0].id);
    setProductPreset(undefined);
    setTool('select');
    notify(`Composição inserida (${expanded.length} objetos independentes: móveis, pia inox e eletrodomésticos).`);
    return true;
  }

  function insertItemIn3D(kind: Kind, extra?: Partial<ItemPreset>) {
    const firstRoom = rooms[0];
    const pos = firstRoom
      ? { x: Math.round((firstRoom.x + firstRoom.w / 2) * 10) / 10, y: Math.round((firstRoom.y + firstRoom.d / 2) * 10) / 10 }
      : { x: Math.round(bounds(plan.shapes).cx * 10) / 10, y: Math.round(bounds(plan.shapes).cy * 10) / 10 };
    if (extra?.modelId && isFlorencaCompositionModel(extra.modelId)) {
      placeComposition({ kind, w: extra.w ?? 1, d: extra.d ?? 1, ...extra }, pos, 0);
      return;
    }
    const nextItem = createItem(kind, pos, newId(), 0, extra);
    if (!settings.layers.items && !isStructuralKind(kind)) updateSettings({ layers: { items: true } });
    if (commit({ ...plan, shapes: [...plan.shapes, nextItem] })) {
      setSurface(undefined);
      setSelectedWallTarget(undefined);
      select(nextItem.id);
      notify(`“${nextItem.label || furniture[kind][0]}” adicionado. Arraste na maquete 3D para posicionar.`);
    }
  }

  function choose(next: Tool, variant?: OpeningVariant) {
    if (three && kinds.includes(next as Kind)) {
      insertItemIn3D(next as Kind);
      setDrawer(false);
      setMenu(false);
      return;
    }
    setTool(next);
    setOpeningVariant(variant);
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
    setSelectedWallTarget(undefined);
    setSurface(undefined);
    // No celular, o primeiro toque abre a lista. A escolha do modelo libera a planta.
    if (variant || (next !== 'door' && next !== 'window')) setDrawer(false);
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
    setSelectedWallTarget(undefined);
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
      // No 3D, apenas anotações 2D ficam ocultas; paredes e pisos podem ser selecionados para editar medidas e acabamento no modal (sem mover).
      if (shape && (shape.type === 'note' || shape.type === 'guide')) {
        select(undefined);
        setSelectedWallTarget(undefined);
      }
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
    setSelectedWallTarget(undefined);
    setSurface(undefined);
    setDrawer(false);
    setMenu(false);
    setMessage('');
    setThree(true);
    setVrMode(true);
  }
  async function openExistingProject(id: string) {
    setMenu(false);
    if (id === activeId) return;
    await selectProject(id);
    switchView(false);
  }
  async function createAndOpenProject(next: Plan) {
    setMenu(false);
    const created = await createProject(next);
    if (!created) return;
    switchView(false);
    if (!created.plan.shapes.length) choose('room');
  }
  async function copyProjectLink() {
    setMenu(false);
    if (!activeId) return;
    const url = `${window.location.origin}/ambientes/${activeId}`;
    try {
      await navigator.clipboard.writeText(url);
      notify('Link do projeto copiado.');
    } catch {
      notify(`Link do projeto: ${url}`);
    }
  }
  function apply(next: Shape) {
    if (!commit({ ...plan, shapes: replaceShape(plan.shapes, next) })) return false;
    choose('select');
    select(next.id);
    if (next.type === 'wall') setSelectedWallTarget({ shapeId: next.id, side: 0 });
    return true;
  }
  function applyMaterial(materialId: string, scope: 'single' | 'room' | 'all') {
    if (!surface) return;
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
      setSelectedWallTarget(undefined);
      select(copy.id);
      notify('Elemento duplicado.');
    }
  }
  function rotateSelected() {
    if (shape?.type === 'item') apply({ ...shape, rotation: (shape.rotation + 90) % 360 });
  }
  function cycleSnap() {
    if (shape?.type !== 'item') return;
    const nextEnabled = !isItemSnapEnabled(shape.snap);
    if (apply({ ...shape, snap: nextEnabled ? 'all' : 'off' })) {
      notify(nextEnabled
        ? 'Encaixe magnético ligado (paredes e objetos).'
        : 'Encaixe magnético desligado (movimento livre).');
    }
  }
  function remove() {
    if (!selected || !shape) return;
    if (isShapeLocked(shape, settings.locks)) {
      notify('Elemento bloqueado. Destrave em Propriedades ou Camadas para excluir.');
      return;
    }
    const shapes = removeShape(plan.shapes, selected);
    // Ao excluir uma parede, também saem as portas hospedadas nela.
    const openDoors = Object.fromEntries(shapes.filter(s => openDoorIds[s.id]).map(s => [s.id, true]));
    if (commit({ ...plan, shapes, settings: { ...settings, openDoors } })) {
      select(undefined);
      setSelectedWallTarget(undefined);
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
      if (naming || (e.target as Element)?.matches?.('input, textarea, select, [contenteditable]')) return;
      const key = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey) {
        if (key === 's') { e.preventDefault(); void saveNow(); return; }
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
      activeProjectId={activeId}
      projects={projects}
      saveStatus={saveStatus}
      menu={menu}
      setMenu={setMenu}
      projectMenuRef={projectMenu}
      pickerRef={picker}
      openDrawer={() => setDrawer(true)}
      onRename={() => setNaming('rename')}
      onNew={() => setNaming('new')}
      onOpenExample={() => void createAndOpenProject({ ...example, name: 'Apartamento exemplo' })}
      onOpenProject={id => void openExistingProject(id)}
      onDeleteProject={id => void deleteProject(id)}
      onCopyLink={() => void copyProjectLink()}
      onImportFile={async file => {
        const parsed = await readFile(file);
        if (parsed) await createAndOpenProject(parsed);
      }}
      onSaveNow={() => void saveNow()}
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
      shadows={settings.shadows}
      onToggleShadows={() => updateSettings({ shadows: !settings.shadows })}
      allDoorsOpen={allDoorsOpen}
      openDoorsCount={openDoorsCount}
      florencaCount={doorTargetIds.length}
      hasFlorenca={hasFlorenca}
      onToggleAllDoors={toggleAllDoors}
    />

    <div className="rp-body">
      <Sidebar
        open={drawer}
        close={() => setDrawer(false)}
        tool={tool}
        openingVariant={openingVariant}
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
        shadows={settings.shadows}
        onToggleShadows={() => updateSettings({ shadows: !settings.shadows })}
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
          setSurface(undefined);
          setSelectedWallTarget(target?.type === 'wall' ? { shapeId: target.id, side: 0 } : undefined);
          select(shapeId);
        }}
        onSelectSurface={next => {
          setSurface(next);
        }}
      />
      <div className="rp-main">
        <div className="rp-board">
          {(!loading || activeId) && (
            <div className="rp-plan" hidden={three}>
              <Plan2D key={activeId ?? 'initial'} shapes={plan.shapes} layers={settings.layers} locks={settings.locks}
                tool={tool} selected={selected} productPreset={productPreset} openingVariant={openingVariant} floorBrush={floorBrush}
                wallBrush={wallBrush} select={id => { select(id); setSelectedWallTarget(undefined); setSurface(undefined); }} apply={apply}
                onPlaceComposition={(preset, pos) => placeComposition(preset, pos)}
                paintFloor={paintFloor} paintWall={paintWall} notify={notify} hint={hint} />
            </div>
          )}
          {three && (!loading || activeId) && !!plan.shapes.length && <Suspense fallback={<div className="rp-empty">Preparando a maquete…</div>}>
            <Plan3D key={activeId ?? 'initial'} shapes={plan.shapes} fullHeight={settings.fullHeight}
              showItems={settings.layers.items} wallView={settings.wallView}
              locks={settings.locks} selectedId={selected} selectedSurface={surface}
              selectedWallTarget={selectedWallTarget} shadows={settings.shadows}
              vrMode={vrMode} eyeHeight={settings.eyeHeight} vrTeleport={vrTeleport}
              openDoorIds={openDoorIds} allDoorsOpen={allDoorsOpen}
              openDoorsCount={openDoorsCount} florencaCount={doorTargetIds.length}
              onToggleDoors={toggleDoorsForItem} onToggleAllDoors={toggleAllDoors}
              onConstrainedDoorsChange={setConstrainedDoors}
              onChangeEyeHeight={eyeHeight => updateSettings({ eyeHeight })}
              onExitVr={() => setVrMode(false)}
              onSelectShape={id => { setSurface(undefined); setSelectedWallTarget(undefined); select(id); }}
              onSelectWall={target => { setSurface(undefined); setSelectedWallTarget(target); select(target.shapeId); }}
              onMoveShape={next => {
                const ok = commit({ ...plan, shapes: replaceShape(plan.shapes, next) });
                if (ok) select(next.id);
                return ok;
              }} />
          </Suspense>}
          {shape && !surface && !vrMode && (!three || (shape.type !== 'note' && shape.type !== 'guide')) && (
            <Properties key={`${JSON.stringify(shape)}:${selectedWallTarget?.side ?? ''}`} shape={shape} allowWallEdit={true}
              focusedWallSide={selectedWallTarget && selectedWallTarget.shapeId === shape.id && shape.type === 'room'
                ? selectedWallTarget.side
                : undefined}
              doorsOpen={Boolean(openDoorIds[shape.id])}
              doorConstrained={Boolean(constrainedDoors[shape.id])}
              onToggleDoors={three && (
                (shape.type === 'item' && Boolean(parseFlorencaModelId(shape.modelId)))
                || (shape.type === 'opening' && shape.kind === 'door')
              )
                ? () => toggleDoorsForItem(shape.id)
                : undefined}
              lockedByLayer={selectedLockedByLayer} close={() => { select(undefined); setSelectedWallTarget(undefined); }}
              apply={apply} remove={remove}
              pickSurface={next => {
                setSurface(next);
              }} />
          )}
          {surface && !vrMode && <MaterialPicker shapes={plan.shapes} selection={surface}
            onSelect={applyMaterial} onClose={() => setSurface(undefined)} />}
          {three && !loading && !plan.shapes.length && <div className="rp-empty">
            <DraftingCompass />
            <strong>O projeto está vazio</strong>
            <button type="button" className="rp-primary" onClick={() => { switchView(false); choose('room'); }}>Criar ambiente em 2D</button>
          </div>}
          {loading && <div className="rp-loading" role="status" aria-live="polite">
            <Loader2 className="rp-spin" />
            <span>Carregando projeto…</span>
          </div>}
          {message && <div className="rp-notice" role="status">{message}
            <button type="button" aria-label="Fechar aviso" onClick={() => setMessage('')}><X /></button>
          </div>}
          {saveStatus === 'error' && <div className="rp-warning" role="alert">
            <span>Não foi possível sincronizar este projeto com o banco de dados.</span>
            <button type="button" onClick={() => void saveNow()}>Tentar novamente</button>
          </div>}
          <div className="rp-metrics">
            <strong>{area(rooms)} m²</strong><span>{rooms.length} {rooms.length === 1 ? 'ambiente' : 'ambientes'}</span>
          </div>
        </div>
        <footer className="rp-footer">
          <span><CircleHelp /> {vrMode
            ? `Modo Realidade Virtual (olhos a ${meters(settings.eyeHeight)} m): WASD ou Setas caminham, mouse gira a câmera, Shift corre, Q/E ajusta altura, F abre/fecha porta próxima e Esc libera o mouse.`
            : three
              ? 'Clique em pisos ou paredes para editar medidas e acabamento no painel (sem mover). Arraste móveis, portas, janelas e estruturas.'
              : hint}</span>
          <span className={`rp-save-status rp-save-${saveStatus}`}>
            {saveStatus === 'loading'
              ? <><Loader2 className="rp-spin" /> Carregando projeto…</>
              : saveStatus === 'saving'
                ? <><Loader2 className="rp-spin" /> Salvando no banco…</>
                : saveStatus === 'error'
                  ? <><CloudOff /> Erro ao salvar no banco</>
                  : saveStatus === 'dirty'
                    ? <><Cloud /> Alterações pendentes…</>
                    : <><Cloud /> Salvo no banco</>}
          </span>
        </footer>
      </div>
    </div>
    {naming && <ProjectName name={naming === 'rename' ? plan.name : undefined} onClose={() => setNaming(undefined)}
      onSave={name => {
        const mode = naming;
        setNaming(undefined);
        if (mode === 'new') {
          void createAndOpenProject({ name, version: 1, shapes: [] });
        } else if (commit({ ...plan, name })) {
          void saveNow();
        }
      }} />}
  </div>;
}
