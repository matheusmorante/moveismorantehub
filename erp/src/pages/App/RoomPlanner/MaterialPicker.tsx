import { useEffect, useState } from 'react';
import { Check, PaintRoller, X } from 'lucide-react';
import {
  FLOOR_MATERIALS, FLOOR_TOPICS, WALL_MATERIALS, WALL_TOPICS,
  getFloorMaterial, getWallMaterial, materialSwatchStyle,
  type MaterialOption,
} from './materials';
import { wallSideLabel, wallTargetMaterialId, type Shape, type SurfaceSelection } from './plan';

type Scope = 'single' | 'room' | 'all';

function describeSelection(shapes: Shape[], selection: SurfaceSelection) {
  if (selection.kind === 'floor') {
    const room = shapes.find(s => s.type === 'room' && s.id === selection.roomId);
    const roomName = room?.type === 'room' ? room.name : 'Ambiente';
    const current = getFloorMaterial(room?.type === 'room' ? room.floorMaterial : undefined, roomName);
    return { title: `Piso — ${roomName}`, isFloor: true, isRoomWall: false, current };
  }
  if (selection.kind === 'room-walls') {
    const room = shapes.find(s => s.type === 'room' && s.id === selection.roomId);
    const roomName = room?.type === 'room' ? room.name : 'Ambiente';
    const current = getWallMaterial(room?.type === 'room' ? room.wallMaterials?.['0'] : undefined);
    return { title: `Paredes — ${roomName}`, isFloor: false, isRoomWall: false, current };
  }
  const shape = shapes.find(s => s.id === selection.shapeId);
  const current = getWallMaterial(wallTargetMaterialId(shapes, { shapeId: selection.shapeId, side: selection.side }));
  if (shape?.type === 'room') {
    return {
      title: `Parede ${wallSideLabel(selection.side)} — ${shape.name}`,
      isFloor: false,
      isRoomWall: true,
      current,
    };
  }
  return { title: 'Parede', isFloor: false, isRoomWall: false, current };
}

export default function MaterialPicker({
  shapes,
  selection,
  onSelect,
  onClose,
}: {
  shapes: Shape[];
  selection: SurfaceSelection;
  onSelect: (materialId: string, scope: Scope) => void;
  onClose: () => void;
}) {
  const { title, isFloor, isRoomWall, current } = describeSelection(shapes, selection);
  const topics = isFloor ? FLOOR_TOPICS : WALL_TOPICS;
  const totalCount = isFloor ? FLOOR_MATERIALS.length : WALL_MATERIALS.length;
  const [activeTopic, setActiveTopic] = useState<string>('all');
  const [scope, setScope] = useState<Scope>(selection.kind === 'room-walls' ? 'room' : 'single');

  const selectionKey = selection.kind === 'wall'
    ? `${selection.kind}:${selection.shapeId}:${selection.side}`
    : `${selection.kind}:${selection.roomId}`;

  useEffect(() => {
    setActiveTopic('all');
    setScope(selection.kind === 'room-walls' ? 'room' : 'single');
  }, [selectionKey, selection.kind]);

  const visibleTopics = activeTopic === 'all' ? topics : topics.filter(t => t.topic === activeTopic);

  const scopeOptions: readonly [Scope, string][] = isFloor
    ? [['single', 'Este ambiente'], ['all', 'Todos os ambientes']]
    : selection.kind === 'room-walls'
      ? [['room', 'Todo o ambiente'], ['all', 'Todas as paredes']]
      : isRoomWall
        ? [['single', 'Esta parede'], ['room', 'Todo o ambiente'], ['all', 'Todas as paredes']]
        : [['single', 'Esta parede'], ['all', 'Todas as paredes']];

  function renderOption(item: MaterialOption) {
    const active = item.id === current.id;
    return (
      <button
        key={item.id}
        type="button"
        className="rp-swatch-btn"
        aria-pressed={active}
        title={`${item.name} (${item.topic})`}
        onClick={() => onSelect(item.id, scope)}
      >
        <span className="rp-swatch" style={materialSwatchStyle(item)}>
          {active && <Check />}
        </span>
        <span className="rp-swatch-name">{item.name}</span>
      </button>
    );
  }

  return (
    <aside className="rp-materials" aria-label={isFloor ? 'Materiais de piso' : 'Materiais de parede'}>
      <div className="rp-materials-head">
        <div className="rp-row">
          <h2><PaintRoller /> {title}</h2>
          <button type="button" onClick={onClose} aria-label="Fechar materiais"><X /></button>
        </div>
        <div className="rp-materials-current">
          <span className="rp-swatch rp-swatch-sm" style={materialSwatchStyle(current)} />
          <div>
            <strong>{current.name}</strong>
            <small>{current.topic} · {totalCount} opções</small>
          </div>
        </div>
        <div className="rp-scope" role="group" aria-label="Aplicar material em">
          {scopeOptions.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={scope === key}
              onClick={() => setScope(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="rp-topics" role="tablist" aria-label="Tópicos de material">
          <button
            type="button"
            role="tab"
            aria-selected={activeTopic === 'all'}
            onClick={() => setActiveTopic('all')}
          >
            Todos ({totalCount})
          </button>
          {topics.map(group => (
            <button
              key={group.topic}
              type="button"
              role="tab"
              aria-selected={activeTopic === group.topic}
              onClick={() => setActiveTopic(group.topic)}
            >
              {group.topic} ({group.items.length})
            </button>
          ))}
        </div>
      </div>
      <div className="rp-materials-body">
        {visibleTopics.map(group => (
          <section key={group.topic} className="rp-topic-group">
            <h3>{group.topic}<span>{group.items.length}</span></h3>
            <div className="rp-swatch-grid">
              {group.items.map(renderOption)}
            </div>
          </section>
        ))}
      </div>
    </aside>
  );
}
