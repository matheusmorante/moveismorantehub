import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Box, Columns3, DoorOpen, Eye, EyeOff, Grid2X2, Hand, Layers, Lock, Mouse, MousePointer2,
  Move3D, Package, PaintRoller, PanelLeftClose, PanelsTopLeft, PencilRuler, Ruler, Scan, Search,
  Sofa, SquareDashed, StickyNote, TrendingUp, Type, Unlock, X,
} from 'lucide-react';
import { z } from 'zod';
import {
  EXTERNAL_FURNITURE_MODELS, EXTERNAL_MODEL_CATEGORIES,
  type ExternalModelCategory,
} from './polyHavenCatalog';
import {
  FLOOR_MATERIALS, FLOOR_TOPICS, WALL_MATERIALS, WALL_TOPICS,
  getFloorMaterial, getWallMaterial, materialSwatchStyle,
} from './materials';
import {
  furniture, furnitureCategories, furnitureKinds, meters,
  type FurnitureCategory, type Guide, type ItemPreset, type Note, type PlanSettings,
  type Room, type SurfaceSelection, type Tool, type WallView,
} from './plan';
import { FurnitureSymbol } from './FurnitureSymbol';
import ErpProductCatalog from './ErpProductCatalog';
import type { Layers as Visibility } from './Drawing';

const structureTools = [
  ['wall', 'Parede', PencilRuler, 'P'],
  ['room', 'Ambiente', SquareDashed, 'A'],
  ['pillar', 'Pilar', Columns3, ''],
  ['stairs', 'Escada', TrendingUp, ''],
] as const;

const openingTools = [
  ['door', 'Porta', DoorOpen, 'D'],
  ['window', 'Janela', PanelsTopLeft, 'J'],
] as const;

const annotationTools = [
  ['note', 'Texto / Nota', Type, ''],
  ['guide', 'Linha auxiliar', PencilRuler, ''],
  ['measure', 'Régua livre', Ruler, 'E'],
] as const;

const layerOptions = [
  ['items', 'Móveis', Sofa],
  ['dimensions', 'Cotas', Ruler],
  ['labels', 'Nomes', Type],
  ['annotations', 'Anotações', StickyNote],
  ['grid', 'Grade', Grid2X2],
] as const;

const lockOptions: readonly [keyof PlanSettings['locks'], string][] = [
  ['structure', 'Estrutura e paredes'],
  ['items', 'Móveis'],
  ['annotations', 'Anotações'],
];

const wallViewOptions = [
  ['none', 'Nenhuma', EyeOff],
  ['facing', 'Frente à câmera', SquareDashed],
  ['all', 'Todas', Eye],
] as const;

type Rail2D = 'build' | 'furniture' | 'materials' | 'annotations' | 'layers';
type Rail3D = 'walls' | 'materials' | 'rooms' | 'layers';

const rail2DItems: readonly [Rail2D, string, typeof PencilRuler][] = [
  ['build', 'Construir', PencilRuler],
  ['furniture', 'Móveis', Sofa],
  ['materials', 'Materiais', PaintRoller],
  ['annotations', 'Anotações', StickyNote],
  ['layers', 'Camadas', Layers],
];

const rail3DItems: readonly [Rail3D, string, typeof Box][] = [
  ['walls', 'Paredes', Box],
  ['materials', 'Materiais', PaintRoller],
  ['rooms', 'Ambientes', SquareDashed],
  ['layers', 'Camadas', Layers],
];

const filterSchema = z.object({ query: z.string().max(60) });

function normalizeText(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

type Props = {
  open: boolean;
  close: () => void;
  tool: Tool;
  choose: (tool: Tool) => void;
  layers: Visibility;
  toggle: (layer: keyof Visibility) => void;
  locks: PlanSettings['locks'];
  toggleLock: (key: keyof PlanSettings['locks']) => void;
  rooms: Room[];
  annotations?: (Note | Guide)[];
  three: boolean;
  fullHeight: boolean;
  setFullHeight: (v: boolean) => void;
  wallView: WallView;
  setWallView: (v: WallView) => void;
  floorBrush?: string;
  onPickFloor: (materialId: string) => void;
  wallBrush?: string;
  onPickWallMaterial: (materialId: string) => void;
  activeProductId?: string;
  onPickProduct: (preset: ItemPreset) => void;
  onSelectShape?: (shapeId: string) => void;
  onSelectSurface?: (surface: SurfaceSelection) => void;
};

export default function Sidebar({
  open, close, tool, choose, layers, toggle, locks, toggleLock, rooms, annotations = [], three,
  fullHeight, setFullHeight, wallView, setWallView, floorBrush, onPickFloor, wallBrush,
  onPickWallMaterial, activeProductId, onPickProduct, onSelectShape, onSelectSurface,
}: Props) {
  const [rail2D, setRail2D] = useState<Rail2D>('build');
  const [rail3D, setRail3D] = useState<Rail3D>('walls');
  const [collapsed, setCollapsed] = useState(false);
  const [furnitureTab, setFurnitureTab] = useState<'library' | 'free3d' | 'erp'>('library');
  const [category, setCategory] = useState<'all' | FurnitureCategory>('all');
  const [free3dCategory, setFree3dCategory] = useState<'all' | ExternalModelCategory>('all');
  const [materialTab, setMaterialTab] = useState<'floors' | 'walls'>('floors');
  const [materialTopic, setMaterialTopic] = useState<string>('all');

  const { register: registerFilter, watch: watchFilter, handleSubmit: handleFilterSubmit } = useForm({
    resolver: zodResolver(filterSchema),
    defaultValues: { query: '' },
  });
  const searchQuery = normalizeText((watchFilter('query') || '').trim());

  const visibleKinds = furnitureKinds.filter(k => {
    if (category !== 'all' && furniture[k][3] !== category) return false;
    if (!searchQuery) return true;
    return normalizeText(`${furniture[k][0]} ${furniture[k][3]}`).includes(searchQuery);
  });

  const visibleExternalModels = EXTERNAL_FURNITURE_MODELS.filter(m => {
    if (free3dCategory !== 'all' && m.category !== free3dCategory) return false;
    if (!searchQuery) return true;
    return normalizeText(`${m.name} ${m.category}`).includes(searchQuery);
  });

  const activeMaterialList = materialTab === 'floors' ? FLOOR_MATERIALS : WALL_MATERIALS;
  const activeMaterialTopics = materialTab === 'floors' ? FLOOR_TOPICS : WALL_TOPICS;
  const visibleMaterialTopics = materialTopic === 'all'
    ? activeMaterialTopics
    : activeMaterialTopics.filter(t => t.topic === materialTopic);

  function selectRail2D(next: Rail2D) {
    if (rail2D === next && !collapsed) {
      setCollapsed(true);
    } else {
      setRail2D(next);
      setCollapsed(false);
    }
  }

  function selectRail3D(next: Rail3D) {
    if (rail3D === next && !collapsed) {
      setCollapsed(true);
    } else {
      setRail3D(next);
      setCollapsed(false);
    }
  }

  const panelTitle = three
    ? rail3DItems.find(([id]) => id === rail3D)?.[1] ?? 'Paredes'
    : rail2DItems.find(([id]) => id === rail2D)?.[1] ?? 'Construir';

  return <>
    {open && <button type="button" className="rp-shade" aria-label="Fechar painel" onClick={close} />}
    <aside
      className={'rp-dock' + (open ? ' rp-visible' : '') + (collapsed ? ' rp-collapsed' : '')}
      aria-label={three ? 'Painel 3D' : 'Painel de ferramentas'}
    >
      <nav className="rp-rail" aria-label="Categorias do editor">
        {three
          ? rail3DItems.map(([key, title, Icon]) => (
            <button
              key={key}
              type="button"
              className="rp-rail-btn"
              aria-pressed={!collapsed && rail3D === key}
              onClick={() => selectRail3D(key)}
            >
              <Icon />
              <span>{title}</span>
            </button>
          ))
          : rail2DItems.map(([key, title, Icon]) => (
            <button
              key={key}
              type="button"
              className="rp-rail-btn"
              aria-pressed={!collapsed && rail2D === key}
              onClick={() => selectRail2D(key)}
            >
              <Icon />
              <span>{title}</span>
            </button>
          ))}
      </nav>

      {!collapsed && (
        <div className="rp-drawer">
          <div className="rp-drawer-head">
            <h2>{panelTitle}</h2>
            <div className="rp-drawer-controls">
              <button
                type="button"
                className="rp-collapse-btn"
                title="Recolher painel"
                aria-label="Recolher painel"
                onClick={() => setCollapsed(true)}
              >
                <PanelLeftClose />
              </button>
              <button type="button" className="rp-mobile" aria-label="Fechar ferramentas" onClick={close}>
                <X />
              </button>
            </div>
          </div>

          <div className="rp-drawer-body">
            {!three && rail2D === 'build' && <>
              <section>
                <h3>Estrutura</h3>
                <div className="rp-build-grid">
                  {structureTools.map(([key, title, Icon, shortcut]) => (
                    <button
                      key={key}
                      type="button"
                      className="rp-build-card"
                      aria-pressed={tool === key}
                      onClick={() => choose(key)}
                    >
                      <Icon />
                      <span>{title}</span>
                      {shortcut && <kbd aria-hidden="true">{shortcut}</kbd>}
                    </button>
                  ))}
                </div>
              </section>
              <section>
                <h3>Aberturas</h3>
                <div className="rp-build-grid">
                  {openingTools.map(([key, title, Icon, shortcut]) => (
                    <button
                      key={key}
                      type="button"
                      className="rp-build-card"
                      aria-pressed={tool === key}
                      onClick={() => choose(key)}
                    >
                      <Icon />
                      <span>{title}</span>
                      <kbd aria-hidden="true">{shortcut}</kbd>
                    </button>
                  ))}
                </div>
              </section>
            </>}

            {!three && rail2D === 'furniture' && (
              <section className="rp-catalog">
                <div className="rp-sidebar-tabs" role="tablist" aria-label="Origem dos móveis">
                  <button type="button" role="tab" aria-selected={furnitureTab === 'library'}
                    onClick={() => setFurnitureTab('library')}>
                    <Sofa /> Básicos
                  </button>
                  <button type="button" role="tab" aria-selected={furnitureTab === 'free3d'}
                    onClick={() => setFurnitureTab('free3d')}>
                    <Box /> 3D Grátis
                  </button>
                  <button type="button" role="tab" aria-selected={furnitureTab === 'erp'}
                    onClick={() => setFurnitureTab('erp')}>
                    <Package /> ERP
                  </button>
                </div>

                {furnitureTab !== 'erp' && (
                  <form className="rp-lib-search" onSubmit={handleFilterSubmit(() => {})} noValidate>
                    <Search aria-hidden="true" />
                    <input
                      type="search"
                      placeholder="Pesquisar móveis…"
                      aria-label="Pesquisar móveis"
                      maxLength={60}
                      {...registerFilter('query')}
                    />
                  </form>
                )}

                {furnitureTab === 'library' && <>
                  <div className="rp-sidebar-pills" role="group" aria-label="Categorias de móveis">
                    <button type="button" aria-pressed={category === 'all'} onClick={() => setCategory('all')}>
                      Todos ({furnitureKinds.length})
                    </button>
                    {furnitureCategories.map(cat => (
                      <button key={cat} type="button" aria-pressed={category === cat} onClick={() => setCategory(cat)}>
                        {cat}
                      </button>
                    ))}
                  </div>
                  {visibleKinds.length ? (
                    <div className="rp-library">
                      {visibleKinds.map(kind => {
                        const [name, w, d] = furniture[kind];
                        const ratio = Math.min(40 / w, 26 / d);
                        return (
                          <button
                            key={kind}
                            type="button"
                            title={`${name} (${meters(w)} × ${meters(d)} m)`}
                            aria-label={name}
                            aria-pressed={tool === kind}
                            onClick={() => choose(kind)}
                          >
                            <span style={{ width: Math.max(12, w * ratio), height: Math.max(12, d * ratio) }}>
                              <FurnitureSymbol kind={kind} />
                            </span>
                            <span>{name}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : <p className="rp-erp-status">Nenhum móvel encontrado para esta busca.</p>}
                </>}

                {furnitureTab === 'free3d' && <>
                  <div className="rp-sidebar-pills" role="group" aria-label="Categorias de modelos 3D gratuitos">
                    <button type="button" aria-pressed={free3dCategory === 'all'} onClick={() => setFree3dCategory('all')}>
                      Todos ({EXTERNAL_FURNITURE_MODELS.length})
                    </button>
                    {EXTERNAL_MODEL_CATEGORIES.map(cat => (
                      <button key={cat} type="button" aria-pressed={free3dCategory === cat}
                        onClick={() => setFree3dCategory(cat)}>
                        {cat}
                      </button>
                    ))}
                  </div>
                  {visibleExternalModels.length ? (
                    <div className="rp-model-grid">
                      {visibleExternalModels.map(model => (
                        <button
                          key={model.modelId}
                          type="button"
                          className="rp-model-card"
                          aria-pressed={tool === 'product' && activeProductId === model.modelId}
                          title={`${model.name} (${meters(model.w)} × ${meters(model.d)} m) · ${model.source}`}
                          onClick={() => {
                            onPickProduct({
                              kind: model.kind,
                              w: model.w,
                              d: model.d,
                              h: model.h,
                              label: model.name,
                              modelId: model.modelId,
                            });
                            close();
                          }}
                        >
                          <span className="rp-model-thumb">
                            <img src={model.thumbUrl} alt={model.name} loading="lazy" />
                          </span>
                          <strong>{model.name}</strong>
                          <small>{meters(model.w)} × {meters(model.d)} m</small>
                        </button>
                      ))}
                    </div>
                  ) : <p className="rp-erp-status">Nenhum modelo 3D encontrado.</p>}
                  <p className="rp-credit">Modelos 3D PBR gratuitos (CC0) por Poly Haven.</p>
                </>}

                {furnitureTab === 'erp' && (
                  <ErpProductCatalog
                    activeProductId={tool === 'product' ? activeProductId : undefined}
                    onSelect={preset => { onPickProduct(preset); close(); }}
                  />
                )}
              </section>
            )}

            {!three && rail2D === 'materials' && (
              <section className="rp-catalog">
                <div className="rp-sidebar-tabs rp-sidebar-tabs-2" role="tablist" aria-label="Tipo de material">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={materialTab === 'floors'}
                    onClick={() => { setMaterialTab('floors'); setMaterialTopic('all'); }}
                  >
                    Pisos ({FLOOR_MATERIALS.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={materialTab === 'walls'}
                    onClick={() => { setMaterialTab('walls'); setMaterialTopic('all'); }}
                  >
                    Paredes ({WALL_MATERIALS.length})
                  </button>
                </div>

                <div className="rp-sidebar-pills" role="group" aria-label="Tópicos de material">
                  <button type="button" aria-pressed={materialTopic === 'all'} onClick={() => setMaterialTopic('all')}>
                    Todos ({activeMaterialList.length})
                  </button>
                  {activeMaterialTopics.map(group => (
                    <button
                      key={group.topic}
                      type="button"
                      aria-pressed={materialTopic === group.topic}
                      onClick={() => setMaterialTopic(group.topic)}
                    >
                      {group.topic}
                    </button>
                  ))}
                </div>

                <div className="rp-floor-topics">
                  {visibleMaterialTopics.map(group => (
                    <div key={group.topic} className="rp-floor-group">
                      <h3>{group.topic}</h3>
                      <div className="rp-floor-grid">
                        {group.items.map(mat => {
                          const pressed = materialTab === 'floors'
                            ? tool === 'floor' && floorBrush === mat.id
                            : tool === 'wall-paint' && wallBrush === mat.id;
                          return (
                            <button
                              key={mat.id}
                              type="button"
                              className="rp-floor-btn"
                              title={`${mat.name} (${mat.topic})`}
                              aria-pressed={pressed}
                              onClick={() => {
                                if (materialTab === 'floors') onPickFloor(mat.id);
                                else onPickWallMaterial(mat.id);
                                close();
                              }}
                            >
                              <span className="rp-swatch rp-swatch-floor" style={materialSwatchStyle(mat)} />
                              <span>{mat.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {!three && rail2D === 'annotations' && <>
              <section>
                <h3>Ferramentas</h3>
                <div className="rp-build-grid">
                  {annotationTools.map(([key, title, Icon, shortcut]) => (
                    <button
                      key={key}
                      type="button"
                      className="rp-build-card"
                      aria-pressed={tool === key}
                      onClick={() => choose(key)}
                    >
                      <Icon />
                      <span>{title}</span>
                      {shortcut && <kbd aria-hidden="true">{shortcut}</kbd>}
                    </button>
                  ))}
                </div>
              </section>
              <section>
                <h3>Na planta ({annotations.length})</h3>
                {annotations.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    className="rp-room-btn"
                    onClick={() => { onSelectShape?.(item.id); close(); }}
                  >
                    <span>
                      {item.type === 'note'
                        ? item.text
                        : (item.label || `Linha (${meters(Math.hypot(item.x2 - item.x, item.y2 - item.y))} m)`)}
                    </span>
                    <span>{item.type === 'note' ? 'Nota' : 'Linha'}</span>
                  </button>
                ))}
                {!annotations.length && <p>Adicione notas ou linhas auxiliares clicando na planta.</p>}
              </section>
            </>}

            {!three && rail2D === 'layers' && <>
              <section className="rp-layers">
                <h3>Visibilidade</h3>
                {layerOptions.map(([key, title, Icon]) => (
                  <button
                    type="button"
                    className="rp-layer"
                    key={key}
                    onClick={() => toggle(key)}
                    aria-pressed={layers[key]}
                    aria-label={'Exibir ' + title.toLowerCase()}
                  >
                    <Icon />{title}{layers[key] ? <Eye /> : <EyeOff />}
                  </button>
                ))}
              </section>
              <section className="rp-layers">
                <h3>Bloqueio de edição</h3>
                {lockOptions.map(([key, title]) => (
                  <button
                    type="button"
                    className="rp-layer"
                    key={key}
                    onClick={() => toggleLock(key)}
                    aria-pressed={locks[key]}
                    aria-label={`${locks[key] ? 'Destravar' : 'Travar'} ${title.toLowerCase()}`}
                  >
                    {locks[key] ? <Lock /> : <Unlock />}
                    {title}
                    <span className="rp-lock-tag">{locks[key] ? 'Travado' : 'Livre'}</span>
                  </button>
                ))}
              </section>
              <section>
                <h3>Ambientes ({rooms.length})</h3>
                {rooms.map(room => (
                  <button
                    key={room.id}
                    type="button"
                    className="rp-room-btn"
                    onClick={() => { onSelectShape?.(room.id); close(); }}
                  >
                    <span>{room.name}</span>
                    <span>{meters(room.w * room.d)} m²</span>
                  </button>
                ))}
                {!rooms.length && <p>Desenhe ambientes na categoria Construir.</p>}
              </section>
            </>}

            {three && rail3D === 'walls' && <>
              <section>
                <h3>Visualização</h3>
                {wallViewOptions.map(([key, title, Icon]) => (
                  <button
                    key={key}
                    type="button"
                    className="rp-tool"
                    aria-pressed={wallView === key}
                    onClick={() => { setWallView(key); close(); }}
                  >
                    <Icon /> {title}
                  </button>
                ))}
              </section>
              <section>
                <h3>Altura das paredes</h3>
                <button type="button" className="rp-tool" aria-pressed={!fullHeight}
                  onClick={() => { setFullHeight(false); close(); }}>
                  <Scan /> Em corte
                </button>
                <button type="button" className="rp-tool" aria-pressed={fullHeight}
                  onClick={() => { setFullHeight(true); close(); }}>
                  <Box /> Altura total
                </button>
              </section>
            </>}

            {three && rail3D === 'materials' && (
              <section>
                <h3>Acabamentos por ambiente</h3>
                <p><MousePointer2 /> Clique direto no piso ou em uma parede da maquete 3D, ou escolha abaixo:</p>
                <div className="rp-3d-mat-list">
                  {rooms.map(room => {
                    const floorMat = getFloorMaterial(room.floorMaterial, room.name);
                    const wallMat = getWallMaterial(room.wallMaterials?.['0']);
                    return (
                      <div key={room.id} className="rp-3d-mat-room">
                        <strong>{room.name}</strong>
                        <div className="rp-3d-mat-actions">
                          <button
                            type="button"
                            className="rp-3d-mat-btn"
                            onClick={() => { onSelectSurface?.({ kind: 'floor', roomId: room.id }); close(); }}
                          >
                            <span className="rp-swatch rp-swatch-xs" style={materialSwatchStyle(floorMat)} />
                            <span>Piso</span>
                          </button>
                          <button
                            type="button"
                            className="rp-3d-mat-btn"
                            onClick={() => { onSelectSurface?.({ kind: 'room-walls', roomId: room.id }); close(); }}
                          >
                            <span className="rp-swatch rp-swatch-xs" style={materialSwatchStyle(wallMat)} />
                            <span>Paredes</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {!rooms.length && <p>Crie ambientes no 2D para aplicar materiais.</p>}
                </div>
              </section>
            )}

            {three && rail3D === 'rooms' && <>
              <section>
                <h3>Ambientes ({rooms.length})</h3>
                {rooms.map(room => (
                  <div className="rp-room" key={room.id}>
                    <span>{room.name}</span><span>{meters(room.w * room.d)} m²</span>
                  </div>
                ))}
                {!rooms.length && <p>Crie ambientes na planta 2D.</p>}
              </section>
              <section>
                <h3>Navegação</h3>
                <p><Move3D /> Arraste para girar.</p>
                <p><Mouse /> Role para ampliar.</p>
                <p><Hand /> Arraste com o botão direito para mover.</p>
                <p><MousePointer2 /> Clique no piso ou parede para mudar cor e material.</p>
              </section>
            </>}

            {three && rail3D === 'layers' && (
              <section className="rp-layers">
                <h3>Visibilidade 3D</h3>
                <button
                  type="button"
                  className="rp-layer"
                  onClick={() => toggle('items')}
                  aria-pressed={layers.items}
                  aria-label="Exibir móveis"
                >
                  <Sofa />Móveis{layers.items ? <Eye /> : <EyeOff />}
                </button>
              </section>
            )}
          </div>
        </div>
      )}
    </aside>
  </>;
}
