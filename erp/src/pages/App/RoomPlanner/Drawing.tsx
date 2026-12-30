import { Fragment } from 'react';
import { isAerialFlorencaModel, parseFlorencaModelId } from './florencaCatalog';
import { FurnitureSymbol } from './FurnitureSymbol';
import { OpeningSymbol } from './OpeningSymbol';
import { getFloorMaterial, type MaterialOption } from './materials';
import { getMaterialDataUrl } from './materialCanvas';
import { getTopDownCacheKey, useTopDownSnapshots } from './topDownSnapshot';
import {
  bounds, defaultItemElevation, edges, isStructuralKind, locateOpenings, meters, WALL,
  type Guide, type Item, type Note, type Room, type Shape,
} from './plan';

export type Layers = { items: boolean; labels: boolean; dimensions: boolean; grid: boolean; annotations: boolean };

function Dimension({ x, y, length, vertical = false, scale }: {
  x: number; y: number; length: number; vertical?: boolean; scale: number;
}) {
  const px = length * scale;
  if (px < 32) return null;
  return (
    <g transform={`translate(${x} ${y}) rotate(${vertical ? -90 : 0}) scale(${1 / scale})`} pointerEvents="none">
      <path d={`M0 -6v12M0 0H${px}M${px} -6v12M-3 3l6 -6M${px - 3} 3l6 -6`} stroke="#58697d" strokeWidth="1.1" />
      <text x={px / 2} y={-6} fontSize={px > 62 ? 12 : 10} fontWeight="600" textAnchor="middle"
        fill="#3d5066" stroke="#f1f5f9" strokeWidth="4" paintOrder="stroke">{meters(length)} m</text>
    </g>
  );
}

function Dimensions({ shapes, rooms, scale }: { shapes: Shape[]; rooms: Room[]; scale: number }) {
  const { x, y, w, d } = bounds(rooms.length ? rooms : shapes);
  const horizontal = [...new Set(rooms.filter(r => r.y === y).flatMap(r => [r.x, r.x + r.w]))].sort((a, b) => a - b);
  const vertical = [...new Set(rooms.filter(r => r.x === x).flatMap(r => [r.y, r.y + r.d]))].sort((a, b) => a - b);
  const gap = 22 / scale + WALL / 2;
  return <>
    {horizontal.slice(1).map((end, i) =>
      <Dimension key={i} x={horizontal[i]} y={y - gap} length={end - horizontal[i]} scale={scale} />)}
    {vertical.slice(1).map((end, i) =>
      <Dimension key={i} x={x - gap} y={end} vertical length={end - vertical[i]} scale={scale} />)}
    <Dimension x={x} y={y + d + gap + 8 / scale} length={w} scale={scale} />
    <Dimension x={x + w + gap + 8 / scale} y={y + d} vertical length={d} scale={scale} />
    {shapes.filter(s => s.type === 'wall').map(s => {
      const length = Math.hypot(s.x2 - s.x, s.y2 - s.y);
      let angle = Math.atan2(s.y2 - s.y, s.x2 - s.x) * 180 / Math.PI;
      if (angle > 90 || angle < -90) angle += 180;
      return <g key={s.id} transform={`translate(${(s.x + s.x2) / 2} ${(s.y + s.y2) / 2}) rotate(${angle})`}>
        <Dimension x={-length / 2} y={-gap * 0.7} length={length} scale={scale} />
      </g>;
    })}
  </>;
}

function RoomLabel({ room, items, scale }: { room: Room; items: Item[]; scale: number }) {
  const font = Math.min(15, Math.max(10, scale * 0.32), scale * room.w / 4, scale * room.d / 2);
  if (font < 8) return null;
  const compact = font < 12;
  // Escolhe a faixa mais próxima do centro que não cobre os móveis.
  const cx = room.x + room.w / 2;
  const cy = room.y + room.d / 2;
  const halfWidth = (compact ? room.name.length * font * 0.27 : 48) / scale;
  const padding = (compact ? 7 : 19) / scale;
  const occupied = items.map(item => bounds([item])).filter(box =>
    box.x < cx + halfWidth && box.x + box.w > cx - halfWidth &&
    box.y < room.y + room.d && box.y + box.d > room.y);
  const positions = [cy, ...occupied.flatMap(box => [box.y - padding, box.y + box.d + padding])];
  const y = positions.sort((a, b) => Math.abs(a - cy) - Math.abs(b - cy)).find(v =>
    v - padding > room.y + WALL && v + padding < room.y + room.d - WALL &&
    occupied.every(box => v <= box.y - padding || v >= box.y + box.d + padding)) ?? cy;
  const max = Math.max(5, Math.floor((room.w * scale - 10) / (font * 0.59)));
  return <g pointerEvents="none" transform={`translate(${cx} ${y}) scale(${1 / scale})`}
    textAnchor="middle" stroke="#f9fafb" strokeWidth="4" strokeLinejoin="round">
    <text y={compact ? 3 : -2} fill="#24354a" fontWeight="700" fontSize={font} paintOrder="stroke">
      {room.name.length > max ? room.name.slice(0, max - 1) + '…' : room.name}
    </text>
    {!compact && <text y={font} fill="#516175" fontWeight="500" fontSize={font * 0.8} paintOrder="stroke">
      {meters(room.w)} × {meters(room.d)} m
    </text>}
  </g>;
}

function itemTopY(item: Item) {
  const elev = item.elevation ?? defaultItemElevation(item.kind);
  const h = item.h ?? parseFlorencaModelId(item.modelId)?.module.h ?? 0;
  return elev + h;
}

function itemRenderOrder(item: Item) {
  if (item.kind === 'rug') return 0;
  if (isAerialFlorencaModel(item.modelId) || item.kind === 'rangeHood') return 3;
  const elev = item.elevation ?? defaultItemElevation(item.kind);
  if (elev >= 1.3) return 3;
  if (item.kind === 'cooktop' || item.kind === 'inoxSink' || item.kind === 'electricOven' || elev > 0.05) return 2;
  return 1;
}

export default function Drawing({ shapes, selected, scale, layers }: {
  shapes: Shape[]; selected?: string; scale: number; layers: Layers;
}) {
  const rooms = shapes.filter((s): s is Room => s.type === 'room');
  const allItems = shapes
    .filter((s): s is Item => s.type === 'item' && (layers.items || isStructuralKind(s.kind)))
    .sort((a, b) => itemRenderOrder(a) - itemRenderOrder(b) || itemTopY(a) - itemTopY(b));
  const items = allItems.filter(item => !isStructuralKind(item.kind));
  const structuralItems = allItems.filter(item => isStructuralKind(item.kind));
  const snapshots = useTopDownSnapshots(allItems);
  const notes = layers.annotations ? shapes.filter((s): s is Note => s.type === 'note') : [];
  const guides = layers.annotations ? shapes.filter((s): s is Guide => s.type === 'guide') : [];
  const wallThicknessById = new Map(
    shapes.filter(s => s.type === 'wall').map(s => [s.id, s.thickness ?? WALL]),
  );
  const lines = edges(shapes);
  const cuts = locateOpenings(shapes, lines);
  const floorPatterns = new Map<string, { mat: MaterialOption; url: string | null }>();
  for (const r of rooms) {
    const mat = getFloorMaterial(r.floorMaterial, r.name);
    if (!floorPatterns.has(mat.id)) {
      floorPatterns.set(mat.id, { mat, url: getMaterialDataUrl(mat) });
    }
  }
  function renderItemNode(item: Item) {
    const florenca = parseFlorencaModelId(item.modelId);
    const snap = snapshots.get(getTopDownCacheKey(item));
    const hasRendered3D = Boolean(snap?.baseUrl || snap?.overlayUrl);
    const isOverlay = itemRenderOrder(item) === 3;
    const hideShadow = isOverlay || item.kind === 'plant' || item.kind === 'rug'
      || item.kind === 'cooktop' || item.kind === 'rangeHood' || item.kind === 'inoxSink'
      || item.kind === 'electricOven' || item.kind === 'microwave' || Boolean(
      florenca?.module.aerial || florenca?.module.corner || florenca?.moduleId === 'cozinha-12p-l',
    );
    const isSelected = selected === item.id;
    const frontIndicatorSize = Math.min(0.11, item.w * 0.22, 10 / scale);
    return <g key={item.id} data-shape={item.id}
      transform={`translate(${item.x} ${item.y}) rotate(${item.rotation}) translate(${-item.w / 2} ${-item.d / 2})`}>
      {item.label && <title>{item.label}</title>}
      {!hideShadow && (
        <rect x=".035" y=".045" width={item.w} height={item.d} rx=".04" fill="#18273a" opacity="0.14" />
      )}
      {hasRendered3D && snap ? (
        <>
          {snap.baseUrl && (
            <image
              href={snap.baseUrl}
              x={snap.minX + item.w / 2}
              y={snap.minZ + item.d / 2}
              width={snap.width}
              height={snap.depth}
              preserveAspectRatio="none"
              pointerEvents="none"
            />
          )}
          {snap.overlayUrl && (
            <image
              href={snap.overlayUrl}
              x={snap.minX + item.w / 2}
              y={snap.minZ + item.d / 2}
              width={snap.width}
              height={snap.depth}
              opacity="0.62"
              preserveAspectRatio="none"
              pointerEvents="none"
            />
          )}
          {isOverlay && !isSelected && (
            <rect width={item.w} height={item.d} fill="none"
              stroke="#334155" strokeOpacity="0.55" strokeWidth={1.1 / scale}
              strokeDasharray={`${5 / scale} ${3.5 / scale}`} pointerEvents="none" />
          )}
        </>
      ) : (
        <svg width={item.w} height={item.d} overflow="visible">
          <FurnitureSymbol kind={item.kind} modelId={item.modelId} />
        </svg>
      )}
      <rect width={item.w} height={item.d} fill="transparent"
        stroke={isSelected ? '#1476ed' : 'none'} strokeWidth={2 / scale} />
      {isSelected && (
        <polygon
          points={`${item.w / 2 - frontIndicatorSize},${item.d + 2 / scale} ${item.w / 2 + frontIndicatorSize},${item.d + 2 / scale} ${item.w / 2},${item.d + 2 / scale + frontIndicatorSize * 1.15}`}
          fill="#1476ed"
          pointerEvents="none"
        />
      )}
    </g>;
  }

  return <>
    <defs>
      {Array.from(floorPatterns.values()).map(({ mat, url }) => {
        if (!url) return null;
        const [tileW, tileH] = mat.tileSize ?? [1.5, 1.5];
        return (
          <pattern key={mat.id} id={`rp-floor-${mat.id}`} width={tileW} height={tileH} patternUnits="userSpaceOnUse">
            <image href={url} width={tileW} height={tileH} preserveAspectRatio="none" />
          </pattern>
        );
      })}
    </defs>
    {rooms.map(r => {
      const mat = getFloorMaterial(r.floorMaterial, r.name);
      const entry = floorPatterns.get(mat.id);
      return <g key={r.id} data-shape={r.id}>
        <rect x={r.x} y={r.y} width={r.w} height={r.d}
          fill={entry?.url ? `url(#rp-floor-${mat.id})` : mat.color} />
        {selected === r.id && <rect x={r.x} y={r.y} width={r.w} height={r.d} fill="#2388ff" opacity=".16" />}
      </g>;
    })}
    {items.map(renderItemNode)}
    {[...lines].sort((a, b) => Number(a.host === selected) - Number(b.host === selected)).map(l => {
      const thickness = wallThicknessById.get(l.host) ?? WALL;
      return (
        <g key={l.host + '-' + l.side} data-shape={l.host}
          transform={`translate(${l.x} ${l.y}) rotate(${l.angle * 180 / Math.PI})`}>
          <rect x={-thickness / 2} y={-thickness / 2} width={l.length + thickness} height={thickness}
            fill={l.host === selected ? '#1878ed' : '#2a384a'} />
          <rect x={0} y={-Math.max(0.14, thickness)} width={l.length} height={Math.max(0.28, thickness * 2)} fill="transparent" />
        </g>
      );
    })}
    {structuralItems.map(renderItemNode)}
    {cuts.map(cut => <OpeningSymbol key={cut.id} cut={cut} active={cut.id === selected}
      thickness={wallThicknessById.get(cut.host) ?? WALL} />)}
    {guides.map(g => {
      const length = Math.hypot(g.x2 - g.x, g.y2 - g.y);
      const midX = (g.x + g.x2) / 2;
      const midY = (g.y + g.y2) / 2;
      const stroke = selected === g.id ? '#1476ed' : (g.color || '#2563eb');
      const text = g.label ? `${g.label} (${meters(length)} m)` : `${meters(length)} m`;
      return (
        <g key={g.id} data-shape={g.id}>
          <line x1={g.x} y1={g.y} x2={g.x2} y2={g.y2} stroke="transparent" strokeWidth={14 / scale} />
          <line x1={g.x} y1={g.y} x2={g.x2} y2={g.y2} stroke={stroke}
            strokeWidth={(selected === g.id ? 2.2 : 1.6) / scale}
            strokeDasharray={`${6 / scale} ${4 / scale}`} />
          <circle cx={g.x} cy={g.y} r={3 / scale} fill={stroke} />
          <circle cx={g.x2} cy={g.y2} r={3 / scale} fill={stroke} />
          <g transform={`translate(${midX} ${midY}) scale(${1 / scale})`} pointerEvents="none">
            <text y={-7} fontSize="11" fontWeight="650" textAnchor="middle" fill={stroke}
              stroke="#ffffff" strokeWidth="4" paintOrder="stroke">{text}</text>
          </g>
        </g>
      );
    })}
    {notes.map(note => {
      const accent = selected === note.id ? '#1476ed' : (note.color || '#1e2f46');
      const widthPx = Math.min(220, Math.max(64, note.text.length * 7.2 + 20));
      return (
        <g key={note.id} data-shape={note.id} transform={`translate(${note.x} ${note.y}) scale(${1 / scale})`}>
          <rect x={-widthPx / 2} y={-14} width={widthPx} height={28} rx={6}
            fill="#ffffffeb" stroke={accent} strokeWidth={selected === note.id ? 2 : 1.2} />
          <text y={4} fontSize="12" fontWeight="600" textAnchor="middle" fill={accent}>
            {note.text.length > 30 ? note.text.slice(0, 29) + '…' : note.text}
          </text>
        </g>
      );
    })}
    {layers.labels && rooms.map(r => <RoomLabel key={r.id} room={r} items={allItems} scale={scale} />)}
    {layers.dimensions && shapes.some(s => s.type === 'wall' || s.type === 'room') &&
      <Dimensions rooms={rooms} shapes={shapes} scale={scale} />}
    {shapes.map(s => s.id === selected && (s.type === 'wall' || s.type === 'guide') &&
      <Fragment key={s.id}>
        {[s, { x: s.x2, y: s.y2 }].map((p, i) =>
          <circle key={i} data-handle={i} data-shape={s.id} cx={p.x} cy={p.y} r={6 / scale} fill="white"
            stroke="#1579f4" strokeWidth={2 / scale} style={{ cursor: 'nwse-resize' }} />)}
      </Fragment>)}
  </>;
}
