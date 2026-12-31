import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeft, Box, Columns3, DoorOpen, Eye, EyeOff, Glasses, Grid2X2, Hand, Layers, Lock, Mouse, MousePointer2,
  Move3D, Package, PaintRoller, PanelLeftClose, PanelsTopLeft, PencilRuler, Ruler, Scan, Search,
  Sofa, SquareDashed, StickyNote, Sun, TrendingUp, Type, Unlock, User, UtensilsCrossed, X,
} from 'lucide-react';
import { z } from 'zod';
import {
  buildFlorencaModelId, FLORENCA_CATEGORIES, FLORENCA_FINISH_LIST,
  FLORENCA_MODULES, getFlorencaFinishLabel, getFlorencaFinishNote, getFlorencaFinishSwatch,
  type FlorencaCategory, type FlorencaFinish,
} from './florencaCatalog';
import {
  LOCAL_FURNITURE_CATEGORIES, LOCAL_FURNITURE_MODELS,
  type LocalFurnitureCategory,
} from './localFurnitureCatalog';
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
import { FurnitureFrontPreview } from './FurnitureFrontPreview';
import { OpeningGallery } from './OpeningGallery';
import { openingModel, type OpeningKind, type OpeningVariant } from './openingCatalog';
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
type Rail3D = 'walls' | 'furniture' | 'materials' | 'rooms' | 'layers';

const rail2DItems: readonly [Rail2D, string, typeof PencilRuler][] = [
  ['build', 'Construir', PencilRuler],
  ['furniture', 'Móveis', Sofa],
  ['materials', 'Materiais', PaintRoller],
  ['annotations', 'Anotações', StickyNote],
  ['layers', 'Camadas', Layers],
];

const rail3DItems: readonly [Rail3D, string, typeof Box][] = [
  ['walls', 'Paredes', Box],
  ['furniture', 'Móveis', Sofa],
  ['materials', 'Materiais', PaintRoller],
  ['rooms', 'Ambientes', SquareDashed],
  ['layers', 'Camadas', Layers],
];

type ModelSource = 'local' | 'kenney' | 'quaternius' | 'polyhaven';

const localKenneyCount = LOCAL_FURNITURE_MODELS.filter(m => m.pack === 'kenney').length;
const localQuatCount = LOCAL_FURNITURE_MODELS.filter(m => m.pack === 'quaternius').length;

const modelSourceOptions: readonly [ModelSource, string][] = [
  ['local', `Locais (${LOCAL_FURNITURE_MODELS.length})`],
  ['kenney', `Kenney (${localKenneyCount})`],
  ['quaternius', `Quaternius (${localQuatCount})`],
  ['polyhaven', `Poly Haven (${EXTERNAL_FURNITURE_MODELS.length})`],
];

const filterSchema = z.object({ query: z.string().max(60) });

function normalizeText(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

type Props = {
  open: boolean;
  close: () => void;
  tool: Tool;
  choose: (tool: Tool, variant?: OpeningVariant) => void;
  openingVariant?: OpeningVariant;
  layers: Visibility;
  toggle: (layer: keyof Visibility) => void;
  locks: PlanSettings['locks'];
  toggleLock: (key: keyof PlanSettings['locks']) => void;
  rooms: Room[];
  annotations?: (Note | Guide)[];
  three: boolean;
  vrMode?: boolean;
  onToggleVr?: (vr: boolean) => void;
  eyeHeight?: number;
  shadows?: boolean;
  onToggleShadows?: () => void;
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
  open, close, tool, choose, openingVariant, layers, toggle, locks, toggleLock, rooms, annotations = [], three,
  vrMode = false, onToggleVr, eyeHeight = 1.65, shadows = false, onToggleShadows,
  fullHeight, setFullHeight, wallView, setWallView, floorBrush, onPickFloor, wallBrush,
  onPickWallMaterial, activeProductId, onPickProduct, onSelectShape, onSelectSurface,
}: Props) {
  const [rail2D, setRail2D] = useState<Rail2D | OpeningKind>('build');
  const [rail3D, setRail3D] = useState<Rail3D>('walls');
  const [collapsed, setCollapsed] = useState(false);
  const openingMenu = !three && (rail2D === 'door' || rail2D === 'window') ? rail2D : undefined;
  useEffect(() => {
    // Os atalhos D e J também mostram o catálogo correspondente.
    if (tool === 'door' || tool === 'window') {
      setRail2D(tool);
      setCollapsed(false);
    }
  }, [tool]);
  const [furnitureTab, setFurnitureTab] = useState<'library' | 'florenca' | 'free3d' | 'erp'>('library');
  const [category, setCategory] = useState<'all' | FurnitureCategory>('all');
  const [florencaFinish, setFlorencaFinish] = useState<FlorencaFinish>('canary');
  const [florencaCategory, setFlorencaCategory] = useState<'all' | FlorencaCategory>('all');
  const [modelSource, setModelSource] = useState<ModelSource>('local');
  const [localCategory, setLocalCategory] = useState<'all' | LocalFurnitureCategory>('all');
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

  const visibleFlorencaModels = FLORENCA_MODULES.filter(m => {
    if (florencaCategory !== 'all' && m.category !== florencaCategory) return false;
    if (!searchQuery) return true;
    return normalizeText(`${m.name} ${m.shortName} ${m.category} ${m.erpCodes.join(' ')}`).includes(searchQuery);
  });

  const visibleLocalModels = LOCAL_FURNITURE_MODELS.filter(m => {
    if (modelSource === 'kenney' && m.pack !== 'kenney') return false;
    if (modelSource === 'quaternius' && m.pack !== 'quaternius') return false;
    if (localCategory !== 'all' && m.category !== localCategory) return false;
    if (!searchQuery) return true;
    return normalizeText(`${m.name} ${m.category} ${m.source}`).includes(searchQuery);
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
    : openingMenu ? (openingMenu === 'window' ? 'Janela' : 'Porta')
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
              aria-pressed={!collapsed && (openingMenu ? key === 'build' : rail2D === key)}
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
            <div className="rp-row rp-drawer-title">
              {openingMenu && <button type="button" aria-label="Voltar para Construir"
                onClick={() => selectRail2D('build')}><ArrowLeft /></button>}
              <h2>{panelTitle}</h2>
            </div>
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
                      onClick={() => { setRail2D(key); choose(key); }}
                    >
                      <Icon />
                      <span>{title}</span>
                      <kbd aria-hidden="true">{shortcut}</kbd>
                    </button>
                  ))}
                </div>
              </section>
            </>}

            {openingMenu && <OpeningGallery kind={openingMenu}
              active={tool === openingMenu ? openingModel(openingMenu, openingVariant).id : undefined}
              onSwitch={kind => { setRail2D(kind); choose(kind); }}
              onPick={variant => choose(openingMenu, variant)} />}

            {((!three && rail2D === 'furniture') || (three && rail3D === 'furniture')) && (
              <section className="rp-catalog">
                <div className="rp-sidebar-tabs rp-sidebar-tabs-4" role="tablist" aria-label="Origem dos móveis">
                  <button type="button" role="tab" aria-selected={furnitureTab === 'library'}
                    onClick={() => setFurnitureTab('library')}>
                    <Sofa /> Básicos
                  </button>
                  <button type="button" role="tab" aria-selected={furnitureTab === 'florenca'}
                    onClick={() => setFurnitureTab('florenca')}>
                    <UtensilsCrossed /> Florença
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
                        return (
                          <button
                            key={kind}
                            type="button"
                            className="rp-model-card rp-basic-card"
                            title={kind === 'person' ? `${name} · 1,80 m sem chapéu` : `${name} (${meters(w)} × ${meters(d)} m)`}
                            aria-label={name}
                            aria-pressed={tool === kind}
                            onClick={() => choose(kind)}
                          >
                            <span className="rp-model-thumb rp-model-thumb-front">
                              <FurnitureFrontPreview kind={kind} />
                            </span>
                            <strong>{name}</strong>
                            <small>{kind === 'person' ? 'Estatura de 1,80 m' : `${meters(w)} × ${meters(d)} m`}</small>
                          </button>
                        );
                      })}
                    </div>
                  ) : <p className="rp-erp-status">Nenhum móvel encontrado para esta busca.</p>}
                </>}

                {furnitureTab === 'florenca' && (() => {
                  const aerialOnly = florencaCategory === 'Aéreos';
                  const filterTarget = { aerial: aerialOnly };
                  return <>
                    <div
                      className={`rp-florenca-finishes${aerialOnly ? '' : ' rp-florenca-finishes-stack'}`}
                      role="group"
                      aria-label="Acabamento Cozinha Florença"
                    >
                      {FLORENCA_FINISH_LIST.map(opt => {
                        const finishLabel = getFlorencaFinishLabel(filterTarget, opt.id);
                        const finishNote = getFlorencaFinishNote(filterTarget, opt.id);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            className="rp-florenca-finish-btn"
                            title={finishNote}
                            aria-pressed={florencaFinish === opt.id}
                            onClick={() => setFlorencaFinish(opt.id)}
                          >
                            <span
                              className="rp-florenca-dot"
                              style={{ background: getFlorencaFinishSwatch(filterTarget, opt.id) }}
                            />
                            <span>{finishLabel}</span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="rp-credit">{getFlorencaFinishNote(filterTarget, florencaFinish)}.</p>
                    <div className="rp-sidebar-pills" role="group" aria-label="Categorias Cozinha Florença">
                      <button type="button" aria-pressed={florencaCategory === 'all'}
                        onClick={() => setFlorencaCategory('all')}>
                        Todos ({FLORENCA_MODULES.length})
                      </button>
                      {FLORENCA_CATEGORIES.map(cat => (
                        <button key={cat} type="button" aria-pressed={florencaCategory === cat}
                          onClick={() => setFlorencaCategory(cat)}>
                          {cat}
                        </button>
                      ))}
                    </div>
                    {visibleFlorencaModels.length ? (
                      <div className="rp-model-grid">
                        {visibleFlorencaModels.map(mod => {
                          const modelId = buildFlorencaModelId(mod.moduleId, florencaFinish);
                          const finishLabel = getFlorencaFinishLabel(mod, florencaFinish);
                          return (
                            <button
                              key={modelId}
                              type="button"
                              className="rp-model-card"
                              aria-pressed={tool === 'product' && activeProductId === modelId}
                              title={`${mod.name} — ${finishLabel} (${meters(mod.w)} × ${meters(mod.d)} × ${meters(mod.h)} m)`}
                              onClick={() => {
                                onPickProduct({
                                  kind: mod.kind,
                                  w: mod.w,
                                  d: mod.d,
                                  h: mod.h,
                                  label: `${mod.name} (${finishLabel})`,
                                  modelId,
                                });
                                close();
                              }}
                            >
                              <span className="rp-model-thumb rp-model-thumb-front">
                                <FurnitureFrontPreview kind={mod.kind} modelId={modelId} />
                                <span className="rp-model-badge">{mod.badge}</span>
                              </span>
                              <strong>{mod.shortName}</strong>
                              <small>{meters(mod.w)} × {meters(mod.d)} × {meters(mod.h)} m</small>
                            </button>
                          );
                        })}
                      </div>
                    ) : <p className="rp-erp-status">Nenhum módulo Florença encontrado.</p>}
                    <p className="rp-credit">Cozinha Modulada Florença — Móveis Sul (3D procedural).</p>
                  </>;
                })()}

                {furnitureTab === 'free3d' && <>
                  <div className="rp-sidebar-pills rp-source-pills" role="group" aria-label="Origem dos modelos 3D">
                    {modelSourceOptions.map(([key, label]) => (
                      <button key={key} type="button" aria-pressed={modelSource === key}
                        onClick={() => { setModelSource(key); setLocalCategory('all'); setFree3dCategory('all'); }}>
                        {label}
                      </button>
                    ))}
                  </div>

                  {modelSource !== 'polyhaven' ? <>
                    <div className="rp-sidebar-pills" role="group" aria-label="Categorias de móveis 3D locais">
                      <button type="button" aria-pressed={localCategory === 'all'} onClick={() => setLocalCategory('all')}>
                        Todos ({modelSource === 'kenney' ? localKenneyCount : modelSource === 'quaternius' ? localQuatCount : LOCAL_FURNITURE_MODELS.length})
                      </button>
                      {LOCAL_FURNITURE_CATEGORIES.map(cat => (
                        <button key={cat} type="button" aria-pressed={localCategory === cat}
                          onClick={() => setLocalCategory(cat)}>
                          {cat}
                        </button>
                      ))}
                    </div>
                    {visibleLocalModels.length ? (
                      <div className="rp-model-grid">
                        {visibleLocalModels.map(model => (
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
                            <span className="rp-model-thumb rp-model-thumb-front">
                              <FurnitureFrontPreview kind={model.kind} />
                              <span className="rp-model-badge">{model.pack === 'kenney' ? 'Kenney' : 'Quat.'}</span>
                            </span>
                            <strong>{model.name}</strong>
                            <small>{meters(model.w)} × {meters(model.d)} m</small>
                          </button>
                        ))}
                      </div>
                    ) : <p className="rp-erp-status">Nenhum móvel 3D local encontrado.</p>}
                    <p className="rp-credit">Modelos GLB instalados localmente (CC0) — Kenney &amp; Quaternius.</p>
                  </> : <>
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
                    <p className="rp-credit">Modelos 3D PBR via CDN (CC0) por Poly Haven.</p>
                  </>}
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
                <h3>No projeto ({annotations.length})</h3>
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
                {!annotations.length && <p>Adicione notas ou linhas auxiliares clicando no projeto.</p>}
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
              {onToggleVr && (
                <section>
                  <h3>Modo de câmera</h3>
                  <button type="button" className="rp-tool" aria-pressed={!vrMode}
                    onClick={() => { onToggleVr(false); close(); }}>
                    <Box /> Maquete 3D orbital
                  </button>
                  <button type="button" className="rp-tool" aria-pressed={vrMode}
                    onClick={() => { onToggleVr(true); close(); }}>
                    <Glasses /> Realidade Virtual (FPS)
                  </button>
                  {vrMode && <p><User /> Câmera na cabeça a {meters(eyeHeight)} m. Ajuste no painel da cena.</p>}
                </section>
              )}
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
                <h3>Pisos e paredes por ambiente</h3>
                <p><MousePointer2 /> Clique direto em um piso ou parede no 3D para alterar medidas e acabamento no painel (sem mover). Arraste móveis, portas, janelas e estruturas.</p>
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
                            <span>Piso — {floorMat.name}</span>
                          </button>
                          <button
                            type="button"
                            className="rp-3d-mat-btn"
                            onClick={() => { onSelectSurface?.({ kind: 'room-walls', roomId: room.id }); close(); }}
                          >
                            <span className="rp-swatch rp-swatch-xs" style={materialSwatchStyle(wallMat)} />
                            <span>Paredes — {wallMat.name}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {!rooms.length && <p>Crie ambientes no 2D para aplicar pisos e paredes.</p>}
                </div>
              </section>
            )}

            {three && rail3D === 'rooms' && <>
              <section>
                <h3>Ambientes ({rooms.length})</h3>
                {rooms.map(room => (
                  <button
                    type="button"
                    className="rp-room-btn"
                    key={room.id}
                    onClick={() => { onSelectShape?.(room.id); close(); }}
                  >
                    <span>{room.name}</span><span>{meters(room.w * room.d)} m²</span>
                  </button>
                ))}
                {!rooms.length && <p>Crie ambientes no projeto 2D.</p>}
              </section>
              <section>
                <h3>Navegação</h3>
                {vrMode ? <>
                  <p><Glasses /> Clique na cena e mova o mouse para girar a câmera (estilo FPS).</p>
                  <p><Move3D /> Use W A S D ou Setas para caminhar e Shift para andar mais rápido.</p>
                  <p><User /> Use Q / E ou o painel flutuante para ajustar a altura dos olhos ({meters(eyeHeight)} m).</p>
                  <p><MousePointer2 /> Clique em um ambiente acima para ir direto até ele.</p>
                </> : <>
                  <p><Move3D /> Arraste para girar.</p>
                  <p><Mouse /> Role para ampliar.</p>
                  <p><Hand /> Arraste com o botão direito para mover.</p>
                  <p><MousePointer2 /> Clique em pisos para trocar nome/material e arraste móveis, portas, janelas, pilares e escadas. Paredes são editadas apenas no 2D.</p>
                </>}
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
                {onToggleShadows && (
                  <button
                    type="button"
                    className="rp-layer"
                    onClick={onToggleShadows}
                    aria-pressed={shadows}
                    aria-label="Sombras realistas"
                    title="Ativa sombras projetadas em alta resolução e oclusão de ambiente em tempo real (GTAO)"
                  >
                    <Sun />Sombras realistas{shadows ? <Eye /> : <EyeOff />}
                  </button>
                )}
              </section>
            )}
          </div>
        </div>
      )}
    </aside>
  </>;
}
