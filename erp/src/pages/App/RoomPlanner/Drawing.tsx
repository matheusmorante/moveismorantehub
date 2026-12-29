import { Fragment } from 'react';
import { FurnitureSymbol } from './FurnitureSymbol';
import {
  bounds, edges, locateOpenings, meters, WALL, type Cut, type Room, type Shape, type Item,
} from './plan';

export type Layers = { items: boolean; labels: boolean; dimensions: boolean; grid: boolean };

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

function OpeningSymbol({ cut, active }: { cut: Cut; active: boolean }) {
  const w = cut.w;
  const half = w / 2;
  return <g data-shape={cut.id} transform={`translate(${cut.x} ${cut.y}) rotate(${cut.angle * 180 / Math.PI + (cut.flip ? 180 : 0)})`}
    stroke={active ? '#1476ed' : '#35485d'} strokeWidth={active ? 0.042 : 0.021} fill="none">
    <rect x={-half} y={-WALL / 2 - 0.014} width={w} height={WALL + 0.028} stroke="none" fill="#f8fafc" />
    {cut.kind === 'window' ? <>
      <rect x={-half} y={-0.056} width={w} height={0.112} fill={active ? '#93c5fd' : '#d1eef9'} />
      <path d={`M${-half} 0h${w}M0 -.056v.112`} />
    </> : <>
      <path d={`M${half} 0A${w} ${w} 0 0 1 ${-half} ${w}`} />
      <rect x={-half} y={0} width={0.052} height={w} fill="#f5efe4" />
      <path d={`M${half} -.09v.18M${-half} -.09v.18`} />
    </>}
    <rect x={-half} y={-0.17} width={w} height={0.34} fill="transparent" stroke="none" />
  </g>;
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

export default function Drawing({ shapes, selected, scale, layers }: {
  shapes: Shape[]; selected?: string; scale: number; layers: Layers;
}) {
  const rooms = shapes.filter(s => s.type === 'room');
  const items = layers.items ? shapes.filter(s => s.type === 'item') : [];
  const lines = edges(shapes);
  const cuts = locateOpenings(shapes, lines);
  return <>
    <defs>
      <pattern id="rp-tiles" width=".55" height=".55" patternUnits="userSpaceOnUse">
        <rect width=".55" height=".55" fill="#f0f4f7" />
        <path d="M0 .55V0H.55" stroke="#dce4ea" strokeWidth=".018" fill="none" />
      </pattern>
      <pattern id="rp-wood" width="2.4" height=".54" patternUnits="userSpaceOnUse">
        <rect width="2.4" height=".54" fill="#faf9f6" />
        <path d="M0 0H2.4M0 .27H2.4M.1 0v.27M1.3 .27V.54" stroke="#e9e6e0" strokeWidth=".009" />
      </pattern>
    </defs>
    {rooms.map(r => <g key={r.id} data-shape={r.id}>
      <rect x={r.x} y={r.y} width={r.w} height={r.d}
        fill={/cozinha|banheiro|lavanderia/i.test(r.name) ? 'url(#rp-tiles)' : 'url(#rp-wood)'} />
      {selected === r.id && <rect x={r.x} y={r.y} width={r.w} height={r.d} fill="#2388ff" opacity=".12" />}
    </g>)}
    {items.map(item => <g key={item.id} data-shape={item.id}
      transform={`translate(${item.x} ${item.y}) rotate(${item.rotation}) translate(${-item.w / 2} ${-item.d / 2})`}>
      <rect x=".045" y=".055" width={item.w} height={item.d} rx=".05" fill="#233850" opacity={item.kind === 'plant' ? 0 : 0.12} />
      <svg width={item.w} height={item.d} overflow="visible"><FurnitureSymbol kind={item.kind} /></svg>
      <rect width={item.w} height={item.d} fill="transparent"
        stroke={selected === item.id ? '#1476ed' : 'none'} strokeWidth={2 / scale} />
    </g>)}
    {[...lines].sort((a, b) => Number(a.host === selected) - Number(b.host === selected)).map(l => (
      <g key={l.host + '-' + l.side} data-shape={l.host}
        transform={`translate(${l.x} ${l.y}) rotate(${l.angle * 180 / Math.PI})`}>
        <rect x={-WALL / 2} y={-WALL / 2} width={l.length + WALL} height={WALL}
          fill={l.host === selected ? '#1878ed' : '#2a384a'} />
        <rect x={0} y={-0.14} width={l.length} height={0.28} fill="transparent" />
      </g>
    ))}
    {cuts.map(cut => <OpeningSymbol key={cut.id} cut={cut} active={cut.id === selected} />)}
    {layers.labels && rooms.map(r => <RoomLabel key={r.id} room={r} items={items} scale={scale} />)}
    {layers.dimensions && shapes.some(s => s.type === 'wall' || s.type === 'room') &&
      <Dimensions rooms={rooms} shapes={shapes} scale={scale} />}
    {shapes.map(s => s.id === selected && (s.type === 'room' || s.type === 'wall') &&
      <Fragment key={s.id}>
        {(s.type === 'room' ? [{ x: s.x + s.w, y: s.y + s.d }] : [s, { x: s.x2, y: s.y2 }]).map((p, i) =>
          <circle key={i} data-handle={i} data-shape={s.id} cx={p.x} cy={p.y} r={6 / scale} fill="white"
            stroke="#1579f4" strokeWidth={2 / scale} style={{ cursor: 'nwse-resize' }} />)}
      </Fragment>)}
  </>;
}
