import {
  Box, Check, ChevronDown, Copy, DraftingCompass, Eye, EyeOff, FilePenLine, FolderOpen,
  Glasses, Grid2X2, Hand, LayoutTemplate, Magnet, Menu, MousePointer2, PenLine, Plus, Redo2,
  RotateCw, Ruler, Save, Scan, SquareDashed, Trash2, Undo2, User,
} from 'lucide-react';
import type { ReactNode, RefObject } from 'react';
import type { Layers } from './Drawing';
import {
  DEFAULT_ITEM_SNAP, meters, type ItemSnap, type Plan, type Shape, type Tool, type WallView,
} from './plan';

type ProjectItem = { id: string; plan: Plan };

type Props = {
  back?: ReactNode;
  plan: Plan;
  projects: ProjectItem[];
  menu: boolean;
  setMenu: (v: boolean) => void;
  projectMenuRef: RefObject<HTMLDivElement>;
  pickerRef: RefObject<HTMLInputElement>;
  openDrawer: () => void;
  onRename: () => void;
  onNew: () => void;
  onOpenExample: () => void;
  onOpenProject: (plan: Plan, id: string) => void;
  onImportFile: (file: File) => void;
  onDownload: () => void;
  three: boolean;
  switchView: (three: boolean) => void;
  vrMode: boolean;
  onSwitchVr: (vr: boolean) => void;
  eyeHeight: number;
  tool: Tool;
  choose: (tool: Tool) => void;
  canUndo: boolean;
  canRedo: boolean;
  onHistory: (redo: boolean) => void;
  selectedShape?: Shape;
  selectedLocked?: boolean;
  onDuplicate: () => void;
  onRotate: () => void;
  onDelete: () => void;
  onCycleSnap: () => void;
  layers: Layers;
  toggleLayer: (key: keyof Layers) => void;
  wallView: WallView;
  setWallView: (v: WallView) => void;
  fullHeight: boolean;
  setFullHeight: (v: boolean) => void;
};

const snapLabels: Record<ItemSnap, string> = {
  off: 'Imã: Desligado',
  walls: 'Imã: Paredes',
  all: 'Imã: Máximo',
};

export default function Toolbar({
  back, plan, projects, menu, setMenu, projectMenuRef, pickerRef, openDrawer, onRename, onNew,
  onOpenExample, onOpenProject, onImportFile, onDownload, three, switchView, vrMode, onSwitchVr,
  eyeHeight, tool, choose,
  canUndo, canRedo, onHistory, selectedShape, selectedLocked, onDuplicate, onRotate, onDelete, onCycleSnap,
  layers, toggleLayer, wallView, setWallView, fullHeight, setFullHeight,
}: Props) {
  const canDuplicate = Boolean(selectedShape && selectedShape.type !== 'opening');
  const canRotate = selectedShape?.type === 'item';
  const currentSnap: ItemSnap = selectedShape?.type === 'item'
    ? (selectedShape.snap ?? DEFAULT_ITEM_SNAP)
    : DEFAULT_ITEM_SNAP;

  return (
    <div className="rp-topbar">
      <header className="rp-header">
        <div className="rp-brand">
          {back}
          <button type="button" className="rp-mobile" aria-label="Abrir painel" onClick={openDrawer}><Menu /></button>
          <div className="rp-mark"><DraftingCompass /></div>
          <h1>Ambientes</h1>
        </div>
        <div className="rp-project" ref={projectMenuRef}>
          <button type="button" aria-expanded={menu} onClick={() => setMenu(!menu)} title="Opções da planta">
            <span>{plan.name}</span><ChevronDown />
          </button>
          {menu && <div className="rp-menu">
            <button type="button" onClick={() => { setMenu(false); onRename(); }}><FilePenLine /> Renomear planta</button>
            <button type="button" onClick={() => { setMenu(false); pickerRef.current?.click(); }}><FolderOpen /> Abrir arquivo</button>
            <button type="button" onClick={onOpenExample}><LayoutTemplate /> Abrir exemplo</button>
            <h2>Neste navegador</h2>
            {projects.map((p, i) => <button type="button" key={p.id} onClick={() => onOpenProject(p.plan, p.id)}>
              {i ? <PenLine /> : <Check />}<span>{p.plan.name}</span>
            </button>)}
          </div>}
          <input ref={pickerRef} type="file" aria-label="Importar planta" accept=".json,application/json" hidden
            onChange={e => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) onImportFile(file);
            }} />
        </div>
        <div role="group" aria-label="Vista da planta" className="rp-modes">
          <button type="button" aria-pressed={!three} onClick={() => switchView(false)}><Grid2X2 /> 2D</button>
          <button type="button" aria-pressed={three && !vrMode} onClick={() => { switchView(true); onSwitchVr(false); }}>
            <Box /> 3D
          </button>
          <button type="button" aria-pressed={three && vrMode}
            title="Modo Realidade Virtual (caminhar com WASD e girar câmera com o mouse)"
            onClick={() => onSwitchVr(true)}>
            <Glasses /> RV
          </button>
        </div>
        <div className="rp-actions">
          <button type="button" className="rp-new" onClick={onNew} aria-label="Nova planta" title="Nova planta">
            <Plus /><span>Nova planta</span>
          </button>
          <button type="button" className="rp-primary" onClick={onDownload} aria-label="Salvar" title="Salvar arquivo JSON (Ctrl+S)">
            <Save /><span>Salvar</span>
          </button>
        </div>
      </header>

      <div className="rp-editbar" role="toolbar" aria-label="Barra de edição rápida">
        {!three ? <>
          <div className="rp-edit-group">
            <button type="button" title="Selecionar (V)" aria-label="Selecionar"
              aria-pressed={tool === 'select'} onClick={() => choose('select')}>
              <MousePointer2 /><span>Selecionar</span>
            </button>
            <button type="button" title="Mover vista (M)" aria-label="Mover vista"
              aria-pressed={tool === 'pan'} onClick={() => choose('pan')}>
              <Hand /><span>Mover</span>
            </button>
            <button type="button" title="Medir distância livre (E)" aria-label="Medir"
              aria-pressed={tool === 'measure'} onClick={() => choose('measure')}>
              <Ruler /><span>Medir</span>
            </button>
          </div>
          <span className="rp-sep" aria-hidden="true" />
          <div className="rp-edit-group">
            <button type="button" title="Desfazer (Ctrl+Z)" aria-label="Desfazer" disabled={!canUndo}
              onClick={() => onHistory(false)}>
              <Undo2 />
            </button>
            <button type="button" title="Refazer (Ctrl+Y)" aria-label="Refazer" disabled={!canRedo}
              onClick={() => onHistory(true)}>
              <Redo2 />
            </button>
          </div>
          <span className="rp-sep" aria-hidden="true" />
          <div className="rp-edit-group">
            <button type="button" title="Duplicar selecionado (Ctrl+D)" aria-label="Duplicar"
              disabled={!canDuplicate} onClick={onDuplicate}>
              <Copy /><span>Duplicar</span>
            </button>
            <button type="button" title="Rotacionar 90° (R)" aria-label="Rotacionar"
              disabled={!canRotate} onClick={onRotate}>
              <RotateCw /><span>Girar</span>
            </button>
            <button type="button" className="rp-danger-btn" title={selectedLocked ? 'Elemento bloqueado' : 'Excluir selecionado (Del)'}
              aria-label="Excluir" disabled={!selectedShape || selectedLocked} onClick={onDelete}>
              <Trash2 />
            </button>
          </div>
          <span className="rp-sep" aria-hidden="true" />
          <div className="rp-edit-group">
            <button
              type="button"
              title={canRotate ? 'Alternar nível de encaixe magnético (Desligado / Paredes / Máximo)' : 'Selecione um móvel para alterar o encaixe magnético'}
              aria-label="Encaixe magnético"
              disabled={!canRotate}
              aria-pressed={canRotate && currentSnap !== 'off'}
              onClick={onCycleSnap}
            >
              <Magnet /><span>{snapLabels[currentSnap]}</span>
            </button>
            <button type="button" title="Exibir ou ocultar grade" aria-label="Grade"
              aria-pressed={layers.grid} onClick={() => toggleLayer('grid')}>
              <Grid2X2 /><span>Grade</span>
            </button>
            <button type="button" title="Exibir ou ocultar cotas" aria-label="Cotas"
              aria-pressed={layers.dimensions} onClick={() => toggleLayer('dimensions')}>
              <Ruler /><span>Cotas</span>
            </button>
          </div>
        </> : vrMode ? <>
          <div className="rp-edit-group">
            <button type="button" onClick={() => onSwitchVr(false)}>
              <Box /><span>Voltar ao 3D</span>
            </button>
          </div>
          <span className="rp-sep" aria-hidden="true" />
          <div className="rp-edit-group rp-vr-bar-tip">
            <User />
            <span>Olhos: <strong>{meters(eyeHeight)} m</strong></span>
            <span className="rp-sep" aria-hidden="true" />
            <span>WASD / Setas caminham · Mouse gira câmera · Shift corre · Q/E altura · Esc solta mouse</span>
          </div>
        </> : <>
          <div className="rp-edit-group">
            <button type="button" title="Entrar no modo Realidade Virtual (WASD + Mouse)"
              onClick={() => onSwitchVr(true)}>
              <Glasses /><span>Passeio RV</span>
            </button>
          </div>
          <span className="rp-sep" aria-hidden="true" />
          <div className="rp-edit-group">
            <button type="button" title="Desfazer (Ctrl+Z)" aria-label="Desfazer" disabled={!canUndo}
              onClick={() => onHistory(false)}>
              <Undo2 />
            </button>
            <button type="button" title="Refazer (Ctrl+Y)" aria-label="Refazer" disabled={!canRedo}
              onClick={() => onHistory(true)}>
              <Redo2 />
            </button>
          </div>
          <span className="rp-sep" aria-hidden="true" />
          <div className="rp-edit-group">
            <button type="button" title="Duplicar selecionado (Ctrl+D)" aria-label="Duplicar"
              disabled={!canDuplicate} onClick={onDuplicate}>
              <Copy /><span>Duplicar</span>
            </button>
            <button type="button" title="Rotacionar 90° (R)" aria-label="Rotacionar"
              disabled={!canRotate} onClick={onRotate}>
              <RotateCw /><span>Girar</span>
            </button>
            <button type="button" className="rp-danger-btn" title={selectedLocked ? 'Elemento bloqueado' : 'Excluir selecionado (Del)'}
              aria-label="Excluir" disabled={!selectedShape || selectedLocked} onClick={onDelete}>
              <Trash2 />
            </button>
            <button
              type="button"
              title={canRotate ? 'Alternar nível de encaixe magnético (Desligado / Paredes / Máximo)' : 'Selecione um móvel para alterar o encaixe magnético'}
              aria-label="Encaixe magnético"
              disabled={!canRotate}
              aria-pressed={canRotate && currentSnap !== 'off'}
              onClick={onCycleSnap}
            >
              <Magnet /><span>{snapLabels[currentSnap]}</span>
            </button>
          </div>
          <span className="rp-sep" aria-hidden="true" />
          <div className="rp-edit-group" role="group" aria-label="Visualização das paredes">
            <button type="button" aria-pressed={wallView === 'none'} onClick={() => setWallView('none')}>
              <EyeOff /><span>Sem paredes</span>
            </button>
            <button type="button" aria-pressed={wallView === 'facing'} onClick={() => setWallView('facing')}>
              <SquareDashed /><span>Frente à câmera</span>
            </button>
            <button type="button" aria-pressed={wallView === 'all'} onClick={() => setWallView('all')}>
              <Eye /><span>Todas</span>
            </button>
          </div>
          <span className="rp-sep" aria-hidden="true" />
          <div className="rp-edit-group" role="group" aria-label="Altura das paredes">
            <button type="button" aria-pressed={!fullHeight} onClick={() => setFullHeight(false)}>
              <Scan /><span>Em corte</span>
            </button>
            <button type="button" aria-pressed={fullHeight} onClick={() => setFullHeight(true)}>
              <Box /><span>Altura total</span>
            </button>
          </div>
        </>}
      </div>
    </div>
  );
}
