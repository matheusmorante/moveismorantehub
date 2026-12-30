import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { DraftingCompass } from 'lucide-react';
import { isFlorencaCompositionModel } from './florencaCatalog';
import {
  attach, bounds, clamp, createItem, createOpening, DEFAULT_ITEM_SNAP, edges, isShapeLocked, kinds, meters,
  newId, replaceShape, round, snap, snapItemPosition,
  type ItemPreset, type Kind, type PlanSettings, type Point, type Shape, type SnapGuides, type Tool,
} from './plan';
import Drawing, { type Layers } from './Drawing';
import type { OpeningVariant } from './openingCatalog';
import ZoomBar from './ZoomBar';

type View = { cx: number; cy: number; zoom: number };
type Gesture = {
  pixel: Point; origin: Point; view: View; shape?: Shape; handle?: string;
  pan: boolean; pointer: number;
};
type Props = {
  shapes: Shape[]; layers: Layers; locks: PlanSettings['locks']; tool: Tool; selected?: string; hint: string;
  productPreset?: ItemPreset; openingVariant?: OpeningVariant; floorBrush?: string; wallBrush?: string;
  select: (id?: string) => void; apply: (s: Shape) => boolean;
  onPlaceComposition?: (preset: ItemPreset, pos: Point) => boolean;
  paintFloor: (roomId: string, materialId: string) => void;
  paintWall: (shapeId: string, materialId: string) => void;
  notify: (message: string) => void;
};
const quantize = (p: Point) => ({ x: snap(p.x), y: snap(p.y) });

function Rulers({ x, y, scale, width, height }: Point & { scale: number; width: number; height: number }) {
  function ticks(origin: number, length: number, vertical: boolean) {
    const step = scale < 10 ? 10 : scale < 25 ? 5 : scale < 42 ? 2 : 1;
    const start = Math.ceil((20 - origin) / (step * scale));
    return Array.from({ length: Math.ceil(length / (step * scale)) }, (_, i) => {
      const n = (start + i) * step;
      const at = origin + n * scale;
      return <g key={n} transform={vertical ? `translate(0 ${at})` : `translate(${at} 0)`}>
        <path d={vertical ? 'M15 0h6' : 'M0 15v6'} stroke="#92a3b5" />
        <text x={vertical ? 8 : 0} y={vertical ? 3 : 11} fontSize="10" textAnchor="middle" fill="#607287">{n}</text>
      </g>;
    });
  }
  return <g pointerEvents="none">
    <path fill="#e3eaf2" stroke="#c9d4e0" d={`M0 0H${width}V21H21V${height}H0Z`} />
    {ticks(x, width, false)}{ticks(y, height, true)}
    <text x="10" y="14" fontSize="10" textAnchor="middle" fill="#607287">m</text>
  </g>;
}

export default function Plan2D({
  shapes, layers, locks, tool, selected, select, apply, onPlaceComposition, paintFloor, paintWall, notify, hint,
  productPreset, openingVariant, floorBrush, wallBrush,
}: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [size, setSize] = useState({ width: 900, height: 600 });
  const [frame, setFrame] = useState(() => bounds(shapes));
  const [view, setView] = useState<View>({ cx: frame.cx, cy: frame.cy, zoom: 1 });
  const [preview, setPreview] = useState<Shape>();
  const [guides, setGuides] = useState<SnapGuides>({});
  const [ruler, setRuler] = useState<{ a: Point; b: Point }>();
  const [anchor, setAnchor] = useState<Point>();
  const [space, setSpace] = useState(false);
  const { width, height } = size;
  const marginY = Math.min(184, height * 0.35);
  const scale = Math.max(0.1, Math.min((width - 112) / Math.max(2, frame.w),
    (height - marginY) / Math.max(2, frame.d), 155)) * view.zoom;
  const center = { x: width / 2 + 12, y: height / 2 - marginY * 0.065 };
  const x = center.x - view.cx * scale;
  const y = center.y - view.cy * scale;

  function resetGesture() {
    gesture.current = null;
    setPreview(undefined);
    setGuides({});
    setAnchor(undefined);
  }
  useEffect(() => {
    resetGesture();
    if (tool !== 'measure') setRuler(undefined);
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        resetGesture();
        setRuler(undefined);
      }
      if (event.code === 'Space' && event.target === document.body) {
        event.preventDefault();
        setSpace(event.type === 'keydown');
      }
    }
    const blur = () => { setSpace(false); resetGesture(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', blur);
    };
  }, [tool, openingVariant, shapes]);
  useLayoutEffect(() => {
    const el = svg.current!;
    function measure() {
      if (el.clientWidth && el.clientHeight) setSize({ width: el.clientWidth, height: el.clientHeight });
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const el = svg.current!;
    function wheel(e: WheelEvent) {
      e.preventDefault();
      if (gesture.current) return;
      const rect = el.getBoundingClientRect();
      const zoom = clamp(view.zoom * Math.exp(-e.deltaY * 0.0015), 0.2, 8);
      const delta = (1 - view.zoom / zoom) / scale;
      setView({ zoom, cx: view.cx + (e.clientX - rect.left - center.x) * delta,
        cy: view.cy + (e.clientY - rect.top - center.y) * delta });
    }
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [view, center.x, center.y, scale]);

  function pixel(event: PointerEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  const model = (p: Point) => ({ x: (p.x - x) / scale, y: (p.y - y) / scale });

  function start(e: PointerEvent<SVGSVGElement>) {
    if (e.button > 1 || gesture.current) return;
    const node = (e.target as Element).closest<SVGElement>('[data-shape]');
    const shape = tool === 'select' ? shapes.find(s => s.id === node?.dataset.shape) : undefined;
    const lockedShape = Boolean(shape && isShapeLocked(shape, locks));
    const pan = space || e.button === 1 || tool === 'pan' || (tool === 'select' && !shape);
    const p = pixel(e);
    if (tool === 'floor' && floorBrush && !space && e.button === 0) {
      const m = model(p);
      const room = shapes.find(s =>
        s.type === 'room' && m.x >= s.x && m.x <= s.x + s.w && m.y >= s.y && m.y <= s.y + s.d);
      if (room) {
        paintFloor(room.id, floorBrush);
      } else {
        notify('Clique dentro de um ambiente para aplicar o piso escolhido.');
      }
      return;
    }
    if (tool === 'wall-paint' && wallBrush && !space && e.button === 0) {
      const hitShape = shapes.find(s => s.id === node?.dataset.shape && (s.type === 'room' || s.type === 'wall'));
      const m = model(p);
      const target = hitShape ?? shapes.find(s =>
        s.type === 'room' && m.x >= s.x && m.x <= s.x + s.w && m.y >= s.y && m.y <= s.y + s.d);
      if (target) {
        paintWall(target.id, wallBrush);
      } else {
        notify('Clique em uma parede ou ambiente para aplicar o revestimento escolhido.');
      }
      return;
    }
    if (tool === 'select' && !space && !e.button) {
      select(shape?.id);
      if (lockedShape) return;
    }
    const isFixedRoom = tool === 'select' && shape?.type === 'room';
    const nextPan = pan || isFixedRoom;
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = {
      pixel: p,
      origin: anchor ?? model(p),
      view,
      shape: isFixedRoom ? undefined : shape,
      handle: isFixedRoom ? undefined : node?.dataset.handle,
      pan: nextPan,
      pointer: e.pointerId,
    };
    if (tool === 'measure' && !nextPan) {
      const a = quantize(anchor ?? model(p));
      setRuler({ a, b: a });
    }
    if (nextPan) setPreview(undefined);
  }

  function candidateWithGuides(point: Point, g: Gesture | null): { shape: Shape | null; guides: SnapGuides } {
    const p = quantize(point);
    const origin = g?.origin ?? anchor;
    const s = g?.shape;
    const id = s?.id ?? 'preview';
    if (tool === 'floor' || tool === 'wall-paint' || tool === 'measure') return { shape: null, guides: {} };
    if (tool === 'note') {
      return { shape: { id, type: 'note', x: round(point.x), y: round(point.y), text: 'Nova anotação', color: '#1e2f46' }, guides: {} };
    }
    if (tool === 'product' && productPreset) {
      const raw = createItem(productPreset.kind, point, id, 0, productPreset);
      const snapped = snapItemPosition(shapes, raw, DEFAULT_ITEM_SNAP);
      return { shape: { ...raw, x: snapped.x, y: snapped.y }, guides: snapped.guides };
    }
    if (s?.type === 'opening' || tool === 'door' || tool === 'window') {
      const opening = s?.type === 'opening' ? s : createOpening(tool === 'door' ? 'door' : 'window', id, openingVariant);
      return { shape: attach(edges(shapes), point, opening, Math.max(0.55, 24 / scale)), guides: {} };
    }
    if (kinds.includes(tool as Kind)) {
      const raw = createItem(tool as Kind, point, id);
      const snapped = snapItemPosition(shapes, raw, DEFAULT_ITEM_SNAP);
      return { shape: { ...raw, x: snapped.x, y: snapped.y }, guides: snapped.guides };
    }
    if (!origin) return { shape: null, guides: {} };
    const a = quantize(origin);
    if (tool === 'room') {
      const n = shapes.filter(s => s.type === 'room').length + 1;
      return {
        shape: { id, type: 'room', name: 'Ambiente ' + n, x: Math.min(a.x, p.x), y: Math.min(a.y, p.y),
          w: snap(Math.abs(p.x - a.x)), d: snap(Math.abs(p.y - a.y)) },
        guides: {},
      };
    }
    if (tool === 'wall') return { shape: { id, type: 'wall', ...a, x2: p.x, y2: p.y }, guides: {} };
    if (tool === 'guide') return { shape: { id, type: 'guide', ...a, x2: p.x, y2: p.y, color: '#2563eb' }, guides: {} };
    if (!s || s.type === 'room') return { shape: null, guides: {} };
    if (g?.handle && (s.type === 'wall' || s.type === 'guide')) {
      return { shape: g.handle === '0' ? { ...s, ...p } : { ...s, x2: p.x, y2: p.y }, guides: {} };
    }
    if (s.type === 'item') {
      const raw = { ...s, x: s.x + (point.x - origin.x), y: s.y + (point.y - origin.y) };
      const snapped = snapItemPosition(shapes, raw, s.snap ?? DEFAULT_ITEM_SNAP);
      return { shape: { ...s, x: snapped.x, y: snapped.y }, guides: snapped.guides };
    }
    if (s.type === 'note') {
      return { shape: { ...s, x: round(s.x + (point.x - origin.x)), y: round(s.y + (point.y - origin.y)) }, guides: {} };
    }
    const dx = snap(point.x - origin.x);
    const dy = snap(point.y - origin.y);
    const to = { x: round(s.x + dx), y: round(s.y + dy) };
    return { shape: { ...s, ...to, x2: round(s.x2 + dx), y2: round(s.y2 + dy) }, guides: {} };
  }

  function move(e: PointerEvent<SVGSVGElement>) {
    const g = gesture.current;
    if (g && e.pointerId !== g.pointer) return;
    const p = pixel(e);
    if (g?.pan) {
      setView({ ...g.view, cx: g.view.cx - (p.x - g.pixel.x) / scale, cy: g.view.cy - (p.y - g.pixel.y) / scale });
      return;
    }
    if (tool === 'measure') {
      const m = quantize(model(p));
      if (g) setRuler({ a: quantize(g.origin), b: m });
      else if (anchor) setRuler({ a: quantize(anchor), b: m });
      return;
    }
    if (!g && tool === 'select') return;
    const next = candidateWithGuides(model(p), g);
    setPreview(next.shape ?? undefined);
    setGuides(next.guides);
  }

  function finish(e: PointerEvent<SVGSVGElement>) {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    const p = pixel(e);
    const click = Math.hypot(p.x - g.pixel.x, p.y - g.pixel.y) < 4;
    resetGesture();
    if (g.pan || (click && g.shape)) return;
    if (tool === 'measure') {
      if (click && !anchor) {
        const a = quantize(g.origin);
        setAnchor(a);
        setRuler({ a, b: a });
      } else {
        setRuler({ a: quantize(g.origin), b: quantize(model(p)) });
      }
      return;
    }
    if (click && !anchor && (tool === 'wall' || tool === 'room' || tool === 'guide')) {
      setAnchor(g.origin);
      return;
    }
    const s = candidateWithGuides(model(p), g).shape;
    if (!s) {
      if (tool === 'door' || tool === 'window' || g.shape?.type === 'opening') notify('Escolha um trecho de parede onde caiba a abertura.');
      return;
    }
    if (s.type === 'room' && Math.min(s.w, s.d) < 0.5) {
      notify('Cada lado do ambiente precisa ter pelo menos 50 cm.');
      return;
    }
    if (s.type === 'guide' && Math.hypot(s.x2 - s.x, s.y2 - s.y) < 0.1) {
      notify('Desenhe uma linha auxiliar de pelo menos 10 cm.');
      return;
    }
    if (!g.shape && tool === 'product' && productPreset?.modelId && isFlorencaCompositionModel(productPreset.modelId) && s.type === 'item') {
      onPlaceComposition?.(productPreset, { x: s.x, y: s.y });
      return;
    }
    apply(g.shape ? s : { ...s, id: newId() });
  }

  const display = preview ? replaceShape(shapes, preview) : shapes;
  const step = scale < 10 ? 10 : scale < 28 ? 5 : 1;
  return <>
    <svg ref={svg} className="rp-viewport" aria-label="Projeto em 2D" role="application"
      data-tool={space ? 'pan' : tool} onPointerDown={start} onPointerMove={move} onPointerUp={finish}
      onPointerCancel={resetGesture} onPointerLeave={() => { if (!gesture.current) { setPreview(undefined); setGuides({}); } }}>
      <defs>
        <pattern id="rp-grid" patternUnits="userSpaceOnUse" x={x} y={y} width={step * scale} height={step * scale}>
          {scale >= 50 && <path d={`M0 ${scale / 2}h${scale}M${scale / 2} 0v${scale}`} stroke="#e4eaf1" fill="none" />}
          <path d={`M0 ${step * scale}V0H${step * scale}`} fill="none" stroke="#d1dbe6" strokeWidth="1.4" />
        </pattern>
      </defs>
      {layers.grid && <rect width="100%" height="100%" fill="url(#rp-grid)" />}
      <g transform={`translate(${x} ${y}) scale(${scale})`}>
        <Drawing shapes={display} selected={preview?.id ?? selected} scale={scale} layers={layers} />
        {guides.x !== undefined && (
          <line x1={guides.x} y1={-500} x2={guides.x} y2={500} stroke="#2469e6"
            strokeWidth={1.25 / scale} strokeDasharray={`${5 / scale} ${4 / scale}`} pointerEvents="none" />
        )}
        {guides.y !== undefined && (
          <line x1={-500} y1={guides.y} x2={500} y2={guides.y} stroke="#2469e6"
            strokeWidth={1.25 / scale} strokeDasharray={`${5 / scale} ${4 / scale}`} pointerEvents="none" />
        )}
        {ruler && (() => {
          const dist = Math.hypot(ruler.b.x - ruler.a.x, ruler.b.y - ruler.a.y);
          const midX = (ruler.a.x + ruler.b.x) / 2;
          const midY = (ruler.a.y + ruler.b.y) / 2;
          return <g pointerEvents="none">
            <line x1={ruler.a.x} y1={ruler.a.y} x2={ruler.b.x} y2={ruler.b.y}
              stroke="#ea580c" strokeWidth={2.2 / scale} strokeDasharray={`${6 / scale} ${3 / scale}`} />
            <circle cx={ruler.a.x} cy={ruler.a.y} r={4 / scale} fill="#ea580c" />
            <circle cx={ruler.b.x} cy={ruler.b.y} r={4 / scale} fill="#ea580c" />
            {dist > 0.01 && (
              <g transform={`translate(${midX} ${midY}) scale(${1 / scale})`}>
                <rect x={-42} y={-24} width={84} height={20} rx={5} fill="#19293d" />
                <text y={-10} fontSize="12" fontWeight="700" textAnchor="middle" fill="#fff">
                  {meters(dist)} m
                </text>
              </g>
            )}
          </g>;
        })()}
        {anchor && <circle cx={snap(anchor.x)} cy={snap(anchor.y)} r={5 / scale} fill="#2563eb" />}
      </g>
      <Rulers x={x} y={y} scale={scale} width={width} height={height} />
    </svg>
    {!shapes.length && !preview && !anchor && <div className="rp-empty">
      <DraftingCompass /><strong>Comece seu projeto</strong>{hint}
    </div>}
    {preview?.type === 'room' && <div className="rp-hint">{meters(preview.w)} × {meters(preview.d)} m</div>}
    {ruler && Math.hypot(ruler.b.x - ruler.a.x, ruler.b.y - ruler.a.y) > 0.01 && (
      <div className="rp-hint">
        Distância: {meters(Math.hypot(ruler.b.x - ruler.a.x, ruler.b.y - ruler.a.y))} m
        {' '}(ΔX {meters(Math.abs(ruler.b.x - ruler.a.x))} m · ΔY {meters(Math.abs(ruler.b.y - ruler.a.y))} m)
      </div>
    )}
    {anchor && !preview && tool !== 'measure' && <div className="rp-hint">Clique no ponto final</div>}
    <ZoomBar zoom={view.zoom} onZoom={factor => setView({ ...view, zoom: clamp(view.zoom * factor, 0.2, 8) })}
      onFit={() => {
        const b = bounds(shapes);
        setFrame(b);
        setView({ cx: b.cx, cy: b.cy, zoom: 1 });
      }} />
  </>;
}
