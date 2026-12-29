import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Box, Check, ChevronDown, CircleHelp, DraftingCompass, FilePenLine, FolderOpen, Grid2X2,
  HardDrive, LayoutTemplate, Menu, PenLine, Plus, Redo2, Save, Undo2, X,
} from 'lucide-react';
import { area, furniture, kinds, newId, removeShape, replaceShape, type Kind, type Plan, type Shape, type Tool } from './plan';
import type { Layers } from './Drawing';
import { example } from './example';
import { usePlans } from './usePlans';
import Plan2D from './Plan2D';
import Sidebar from './Sidebar';
import Properties, { ProjectName } from './Properties';
import './planner.css';

const Plan3D = lazy(() => import('./Plan3D'));
const shortcuts: Record<string, Tool> = { v: 'select', p: 'wall', a: 'room', m: 'pan', d: 'door', j: 'window' };
const instructions = {
  select: 'Clique para editar ou arraste para mover. Role para ampliar.',
  pan: 'Arraste a planta para mover a vista.',
  room: 'Arraste de um canto ao outro para criar um ambiente.',
  wall: 'Arraste ou clique nos dois pontos da parede.',
  door: 'Clique sobre a parede para inserir uma porta.',
  window: 'Clique sobre a parede para inserir uma janela.',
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
  const { plan, projects, activate, saved, commit, step, canUndo, canRedo, download, readFile } = usePlans(owner, notify);
  const [selected, select] = useState<string>();
  const [three, setThree] = useState(false);
  const [fullHeight, setFullHeight] = useState(false);
  const [tool, setTool] = useState<Tool>('select');
  const [menu, setMenu] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [naming, setNaming] = useState<'new' | 'rename'>();
  const [layers, setLayers] = useState<Layers>({ grid: true, labels: true, items: true, dimensions: true });
  const picker = useRef<HTMLInputElement>(null);
  const projectMenu = useRef<HTMLDivElement>(null);
  const rooms = plan.shapes.filter(s => s.type === 'room');
  const shape = plan.shapes.find(s => s.id === selected);
  const hint = tool in instructions ? instructions[tool as keyof typeof instructions] :
    `Clique na planta para posicionar o item “${furniture[tool as Kind][0]}”.`;

  function choose(next: Tool) {
    setTool(next);
    if (kinds.includes(next as Kind)) setLayers(current => ({ ...current, items: true }));
    select(undefined);
    setDrawer(false);
    setMenu(false);
    setMessage('');
  }
  function switchView(next: boolean) {
    choose('select');
    setThree(next);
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
    if (!commit({ ...plan, shapes: replaceShape(plan.shapes, next) })) return false;
    choose('select');
    select(next.id);
    return true;
  }
  function remove() {
    if (selected && commit({ ...plan, shapes: removeShape(plan.shapes, selected) })) select(undefined);
  }
  function history(redo: boolean) {
    choose('select');
    step(redo);
  }
  useEffect(() => {
    function outside(e: PointerEvent) {
      if (!projectMenu.current?.contains(e.target as Node)) setMenu(false);
    }
    function keydown(e: KeyboardEvent) {
      if (naming || (e.target as Element)?.matches?.('input, textarea, [contenteditable]')) return;
      const key = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey) {
        if (key === 'z' || key === 'y') { e.preventDefault(); history(key === 'y' || e.shiftKey); }
        if (key === 's') { e.preventDefault(); void download(); }
        return;
      }
      if (key === 'escape') choose('select');
      if (three || e.altKey) return;
      if (shortcuts[key]) choose(shortcuts[key]);
      if (key === 'delete' || key === 'backspace') remove();
      if (key === 'r' && shape?.type === 'item') apply({ ...shape, rotation: (shape.rotation + 90) % 360 });
    }
    window.addEventListener('keydown', keydown);
    window.addEventListener('pointerdown', outside);
    return () => {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('pointerdown', outside);
    };
  });

  return <div className="rp">
    <header className="rp-header">
      <div className="rp-brand">
        {back}
        <button className="rp-mobile" aria-label="Abrir ferramentas" onClick={() => setDrawer(true)}><Menu /></button>
        <div className="rp-mark"><DraftingCompass /></div>
        <h1>Ambientes</h1>
      </div>
      <div className="rp-project" ref={projectMenu}>
        <button aria-expanded={menu} onClick={() => setMenu(!menu)} title="Opções da planta">
          <span>{plan.name}</span><ChevronDown />
        </button>
        {menu && <div className="rp-menu">
          <button onClick={() => { setMenu(false); setNaming('rename'); }}><FilePenLine /> Renomear planta</button>
          <button onClick={() => { setMenu(false); picker.current?.click(); }}><FolderOpen /> Abrir arquivo</button>
          <button onClick={() => open(example)}><LayoutTemplate /> Abrir exemplo</button>
          <h2>Neste navegador</h2>
          {projects.map((p, i) => <button key={p.id} onClick={() => open(p.plan, p.id)}>
            {i ? <PenLine /> : <Check />}<span>{p.plan.name}</span>
          </button>)}
        </div>}
        <input ref={picker} type="file" aria-label="Importar planta" accept=".json,application/json" hidden
          onChange={async e => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            const parsed = await readFile(file);
            if (parsed) open(parsed);
          }} />
      </div>
      <div role="group" aria-label="Vista da planta" className="rp-modes">
        <button aria-pressed={!three} onClick={() => switchView(false)}><Grid2X2 /> 2D</button>
        <button aria-pressed={three} onClick={() => switchView(true)}><Box /> 3D</button>
      </div>
      <div className="rp-actions">
        <button title="Desfazer (Ctrl+Z)" aria-label="Desfazer" disabled={!canUndo} onClick={() => history(false)}><Undo2 /></button>
        <button title="Refazer (Ctrl+Y)" aria-label="Refazer" disabled={!canRedo} onClick={() => history(true)}><Redo2 /></button>
        <button className="rp-new" onClick={() => setNaming('new')} aria-label="Nova planta" title="Nova planta">
          <Plus /><span>Nova planta</span>
        </button>
        <button className="rp-primary" onClick={() => void download()} aria-label="Salvar" title="Salvar arquivo JSON (Ctrl+S)">
          <Save /><span>Salvar</span>
        </button>
      </div>
    </header>
    <div className="rp-body">
      <Sidebar open={drawer} close={() => setDrawer(false)} tool={tool} choose={choose}
        layers={layers} toggle={key => {
          setLayers({ ...layers, [key]: !layers[key] });
          if (key === 'items' && layers.items) choose('select');
        }} rooms={rooms} three={three} fullHeight={fullHeight} setFullHeight={setFullHeight} />
      <div className="rp-main">
        <div className="rp-board">
          <div className="rp-plan" hidden={three}>
            <Plan2D key={projects[0].id} shapes={plan.shapes} layers={layers} tool={tool} selected={selected}
              select={select} apply={apply} notify={notify} hint={hint} />
            {shape && <Properties key={JSON.stringify(shape)} shape={shape} close={() => select(undefined)} apply={apply} remove={remove} />}
          </div>
          {three && !!plan.shapes.length && <Suspense fallback={<div className="rp-empty">Preparando a maquete…</div>}>
            <Plan3D shapes={plan.shapes} fullHeight={fullHeight} showItems={layers.items} />
          </Suspense>}
          {three && !plan.shapes.length && <div className="rp-empty">
            <DraftingCompass />
            <strong>A planta está vazia</strong>
            <button className="rp-primary" onClick={() => { switchView(false); choose('room'); }}>Criar ambiente em 2D</button>
          </div>}
          {message && <div className="rp-notice" role="status">{message}
            <button aria-label="Fechar aviso" onClick={() => setMessage('')}><X /></button>
          </div>}
          {!saved && <div className="rp-warning" role="alert">Não foi possível salvar neste navegador. Use Salvar para baixar o arquivo.</div>}
          <div className="rp-metrics">
            <strong>{area(rooms)} m²</strong><span>{rooms.length} {rooms.length === 1 ? 'ambiente' : 'ambientes'}</span>
          </div>
        </div>
        <footer className="rp-footer">
          <span><CircleHelp /> {three ? 'Arraste para girar. Role para aproximar ou afastar.' : hint}</span>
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
