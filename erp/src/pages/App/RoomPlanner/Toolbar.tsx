import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import {
  Box, Check, ChevronDown, Copy, DoorClosed, DoorOpen, Download, DraftingCompass, Eye, EyeOff, FilePenLine,
  FolderOpen, Glasses, Grid2X2, Hand, LayoutTemplate, Link2, Loader2, Magnet, Menu, MousePointer2, PenLine, Plus,
  Redo2, RotateCw, Ruler, Save, Scan, SquareDashed, Sun, Trash2, Undo2, User, X,
} from 'lucide-react';
import type { Layers } from './Drawing';
import {
  isItemSnapEnabled, meters, type Plan, type Shape, type Tool, type WallView,
} from './plan';
import type { RoomPlannerProjectSummary } from './roomPlannerService';
import type { SaveStatus } from './usePlans';

type Props = {
  back?: ReactNode;
  plan: Plan;
  activeProjectId: string | null;
  projects: RoomPlannerProjectSummary[];
  saveStatus: SaveStatus;
  menu: boolean;
  setMenu: (v: boolean) => void;
  projectMenuRef: RefObject<HTMLDivElement>;
  pickerRef: RefObject<HTMLInputElement>;
  openDrawer: () => void;
  onRename: () => void;
  onNew: () => void;
  onOpenExample: () => void;
  onOpenProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onCopyLink: () => void;
  onImportFile: (file: File) => void;
  onSaveNow: () => void;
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
  shadows?: boolean;
  onToggleShadows?: () => void;
  allDoorsOpen?: boolean;
  openDoorsCount?: number;
  florencaCount?: number;
  hasFlorenca?: boolean;
  onToggleAllDoors?: () => void;
};

export default function Toolbar({
  back, plan, activeProjectId, projects, saveStatus, menu, setMenu, projectMenuRef, pickerRef, openDrawer, onRename, onNew,
  onOpenExample, onOpenProject, onDeleteProject, onCopyLink, onImportFile, onSaveNow, onDownload, three, switchView, vrMode, onSwitchVr,
  eyeHeight, tool, choose,
  canUndo, canRedo, onHistory, selectedShape, selectedLocked, onDuplicate, onRotate, onDelete, onCycleSnap,
  layers, toggleLayer, wallView, setWallView, fullHeight, setFullHeight,
  shadows = false, onToggleShadows,
  allDoorsOpen = false, openDoorsCount = 0, florencaCount = 0, hasFlorenca = false, onToggleAllDoors,
}: Props) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  useEffect(() => {
    if (!menu) setConfirmDeleteId(null);
  }, [menu]);
  const partialDoorsLabel = !allDoorsOpen && openDoorsCount > 0 && florencaCount > 1
    ? ` (${openDoorsCount}/${florencaCount})`
    : '';
  const canDuplicate = Boolean(selectedShape && selectedShape.type !== 'opening');
  const canRotate = selectedShape?.type === 'item';
  const snapEnabled = selectedShape?.type === 'item'
    ? isItemSnapEnabled(selectedShape.snap)
    : true;
  const snapLabel = snapEnabled ? 'Imã: Ligado' : 'Imã: Desligado';
  const saveBusy = saveStatus === 'loading' || saveStatus === 'saving';
  const saveLabel = saveStatus === 'saving'
    ? 'Salvando…'
    : saveStatus === 'saved'
      ? 'Salvo'
      : saveStatus === 'error'
        ? 'Tentar salvar'
        : 'Salvar';

  return (
    <div className="rp-topbar">
      <header className="rp-header">
        <div className="rp-brand">
          {back}
          <button type="button" className="rp-mobile" aria-label="Abrir painel" onClick={openDrawer}><Menu /></button>
          <div className="rp-mark"><DraftingCompass /></div>
          <h1>Projetos</h1>
        </div>
        <div className="rp-project" ref={projectMenuRef}>
          <button type="button" aria-expanded={menu} onClick={() => setMenu(!menu)} title="Opções do projeto">
            <span>{plan.name}</span><ChevronDown />
          </button>
          {menu && <div className="rp-menu">
            <button type="button" onClick={() => { setMenu(false); onRename(); }}><FilePenLine /> Renomear projeto</button>
            <button type="button" disabled={!activeProjectId} onClick={onCopyLink}><Link2 /> Copiar link do projeto</button>
            <button type="button" onClick={() => { setMenu(false); pickerRef.current?.click(); }}><FolderOpen /> Importar JSON</button>
            <button type="button" onClick={() => { setMenu(false); onDownload(); }}><Download /> Exportar JSON</button>
            <button type="button" onClick={onOpenExample}><LayoutTemplate /> Novo a partir do exemplo</button>
            <h2>Projetos salvos ({projects.length})</h2>
            {projects.map(p => (
              <div key={p.id} className="rp-menu-project-row">
                <button
                  type="button"
                  className="rp-menu-project-open"
                  onClick={() => onOpenProject(p.id)}
                  aria-current={p.id === activeProjectId ? 'page' : undefined}
                >
                  {p.id === activeProjectId ? <Check /> : <PenLine />}
                  <span>{p.name}</span>
                </button>
                {confirmDeleteId === p.id ? (
                  <div className="rp-menu-confirm-group">
                    <button
                      type="button"
                      className="rp-menu-confirm-del"
                      onClick={() => {
                        setConfirmDeleteId(null);
                        setMenu(false);
                        onDeleteProject(p.id);
                      }}
                    >
                      Excluir
                    </button>
                    <button
                      type="button"
                      className="rp-menu-cancel-del"
                      aria-label="Cancelar exclusão"
                      onClick={() => setConfirmDeleteId(null)}
                    >
                      <X />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="rp-menu-del"
                    aria-label={`Excluir projeto ${p.name}`}
                    title="Excluir projeto"
                    onClick={() => setConfirmDeleteId(p.id)}
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
            ))}
          </div>}
          <input ref={pickerRef} type="file" aria-label="Importar projeto" accept=".json,application/json" hidden
            onChange={e => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) onImportFile(file);
            }} />
        </div>
        <div role="group" aria-label="Vista do projeto" className="rp-modes">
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
          <button type="button" className="rp-new" onClick={onNew} aria-label="Novo projeto" title="Novo projeto">
            <Plus /><span>Novo projeto</span>
          </button>
          <button
            type="button"
            className="rp-primary"
            disabled={saveBusy}
            onClick={onSaveNow}
            aria-label="Salvar projeto"
            title="Salvar projeto no banco de dados (Ctrl+S)"
          >
            {saveStatus === 'saving' ? <Loader2 className="rp-spin" /> : saveStatus === 'saved' ? <Check /> : <Save />}
            <span>{saveLabel}</span>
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
              title={canRotate ? 'Ligar ou desligar encaixe magnético' : 'Selecione um móvel para alterar o encaixe magnético'}
              aria-label="Encaixe magnético"
              disabled={!canRotate}
              aria-pressed={canRotate && snapEnabled}
              onClick={onCycleSnap}
            >
              <Magnet /><span>{snapLabel}</span>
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
            {hasFlorenca && onToggleAllDoors && (
              <button type="button" aria-pressed={allDoorsOpen} onClick={onToggleAllDoors}
                title="Abrir ou fechar portas do ambiente e da Cozinha Florença (O)">
                {allDoorsOpen ? <DoorClosed /> : <DoorOpen />}
                <span>{allDoorsOpen ? 'Fechar portas' : `Abrir portas${partialDoorsLabel}`}</span>
              </button>
            )}
            {onToggleShadows && (
              <button type="button" aria-pressed={shadows} onClick={onToggleShadows}
                title="Ligar ou desligar sombras realistas e oclusão de ambiente no 3D">
                <Sun />
                <span>Sombras</span>
              </button>
            )}
          </div>
          <span className="rp-sep" aria-hidden="true" />
          <div className="rp-edit-group rp-vr-bar-tip">
            <User />
            <span>Olhos: <strong>{meters(eyeHeight)} m</strong></span>
            <span className="rp-sep" aria-hidden="true" />
            <span>WASD / Setas caminham · Mouse gira câmera · Shift corre · Q/E altura · F porta próxima · O portas · Esc solta mouse</span>
          </div>
        </> : <>
          <div className="rp-edit-group">
            <button type="button" title="Entrar no modo Realidade Virtual (WASD + Mouse)"
              onClick={() => onSwitchVr(true)}>
              <Glasses /><span>Passeio RV</span>
            </button>
            {hasFlorenca && onToggleAllDoors && (
              <button type="button" aria-pressed={allDoorsOpen} onClick={onToggleAllDoors}
                title="Abrir ou fechar portas do ambiente e da Cozinha Florença">
                {allDoorsOpen ? <DoorClosed /> : <DoorOpen />}
                <span>{allDoorsOpen ? 'Fechar portas' : `Abrir portas${partialDoorsLabel}`}</span>
              </button>
            )}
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
              title={canRotate ? 'Ligar ou desligar encaixe magnético' : 'Selecione um móvel para alterar o encaixe magnético'}
              aria-label="Encaixe magnético"
              disabled={!canRotate}
              aria-pressed={canRotate && snapEnabled}
              onClick={onCycleSnap}
            >
              <Magnet /><span>{snapLabel}</span>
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
          {onToggleShadows && <>
            <span className="rp-sep" aria-hidden="true" />
            <div className="rp-edit-group">
              <button type="button" aria-pressed={shadows} onClick={onToggleShadows}
                title="Ligar ou desligar sombras realistas e oclusão de ambiente no 3D">
                <Sun /><span>Sombras</span>
              </button>
            </div>
          </>}
        </>}
      </div>
    </div>
  );
}
