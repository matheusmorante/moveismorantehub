import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { DraftingCompass } from 'lucide-react';
import {
  attach, bounds, clamp, createItem, edges, kinds, meters, newId, replaceShape, round, snap,
  type Kind, type Point, type Shape, type Tool,
} from './plan';
import Drawing, { type Layers } from './Drawing';
import ZoomBar from './ZoomBar';

type View = { cx: number; cy: number; zoom: number };
type Gesture = {
  pixel: Point; origin: Point; view: View; shape?: Shape; handle?: string;
  pan: boolean; pointer: number;
};
type Props = {
  shapes: Shape[]; layers: Layers; tool: Tool; selected?: string; hint: string;
  select: (id?: string) => void; apply: (s: Shape) => boolean; notify: (message: string) => void;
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

export default function Plan2D({ shapes, layers, tool, selected, select, apply, notify, hint }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [size, setSize] = useState({ width: 900, height: 600 });
  const [frame, setFrame] = useState(() => bounds(shapes));
  const [view, setView] = useState<View>({ cx: frame.cx, cy: frame.cy, zoom: 1 });
  const [preview, setPreview] = useState<Shape>();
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
    setAnchor(undefined);
  }
  useEffect(() => {
    resetGesture();
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') resetGesture();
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
  }, [tool, shapes]);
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
    const pan = space || e.button === 1 || tool === 'pan' || (tool === 'select' && !shape);
    const p = pixel(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = { pixel: p, origin: anchor ?? model(p), view, shape, handle: node?.dataset.handle, pan, pointer: e.pointerId };
    if (tool === 'select' && !space && !e.button) select(shape?.id);
    if (pan) setPreview(undefined);
  }

  function candidate(point: Point, g: Gesture | null): Shape | null {
    const p = quantize(point);
    const origin = g?.origin ?? anchor;
    const s = g?.shape;
    const id = s?.id ?? 'preview';
    if (tool === 'door' || tool === 'window' || s?.type === 'opening') {
      const opening = s?.type === 'opening' ? s : {
        type: 'opening' as const, kind: tool as 'door' | 'window', id, host: '', side: 0,
        offset: 0, w: tool === 'door' ? 0.9 : 1.4, flip: false,
      };
      return attach(edges(shapes), point, opening, Math.max(0.55, 24 / scale));
    }
    if (kinds.includes(tool as Kind)) return createItem(tool as Kind, p, id);
    if (!origin) return null;
    const a = quantize(origin);
    if (tool === 'room') {
      const n = shapes.filter(s => s.type === 'room').length + 1;
      return { id, type: 'room', name: 'Ambiente ' + n, x: Math.min(a.x, p.x), y: Math.min(a.y, p.y),
        w: snap(Math.abs(p.x - a.x)), d: snap(Math.abs(p.y - a.y)) };
    }
    if (tool === 'wall') return { id, type: 'wall', ...a, x2: p.x, y2: p.y };
    if (!s) return null;
    if (g?.handle && s.type === 'room') {
      return { ...s, w: Math.max(0.5, round(p.x - s.x)), d: Math.max(0.5, round(p.y - s.y)) };
    }
    if (g?.handle && s.type === 'wall') return g.handle === '0' ? { ...s, ...p } : { ...s, x2: p.x, y2: p.y };
    const dx = snap(point.x - origin.x);
    const dy = snap(point.y - origin.y);
    const to = { x: round(s.x + dx), y: round(s.y + dy) };
    if (s.type === 'wall') return { ...s, ...to, x2: round(s.x2 + dx), y2: round(s.y2 + dy) };
    return { ...s, ...to };
  }

  function move(e: PointerEvent<SVGSVGElement>) {
    const g = gesture.current;
    if (g && e.pointerId !== g.pointer) return;
    const p = pixel(e);
    if (g?.pan) {
      setView({ ...g.view, cx: g.view.cx - (p.x - g.pixel.x) / scale, cy: g.view.cy - (p.y - g.pixel.y) / scale });
      return;
    }
    if (!g && tool === 'select') return;
    setPreview(candidate(model(p), g) ?? undefined);
  }

  function finish(e: PointerEvent<SVGSVGElement>) {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    const p = pixel(e);
    const click = Math.hypot(p.x - g.pixel.x, p.y - g.pixel.y) < 4;
    resetGesture();
    if (g.pan || (click && g.shape)) return;
    if (click && !anchor && (tool === 'wall' || tool === 'room')) {
      setAnchor(g.origin);
      return;
    }
    const s = candidate(model(p), g);
    if (!s) {
      if (tool === 'door' || tool === 'window' || g.shape?.type === 'opening') notify('Escolha um trecho de parede onde caiba a abertura.');
      return;
    }
    if (s.type === 'room' && Math.min(s.w, s.d) < 0.5) {
      notify('Cada lado do ambiente precisa ter pelo menos 50 cm.');
      return;
    }
    apply(g.shape ? s : { ...s, id: newId() });
  }

  const display = preview ? replaceShape(shapes, preview) : shapes;
  const step = scale < 10 ? 10 : scale < 28 ? 5 : 1;
  return <>
    <svg ref={svg} className="rp-viewport" aria-label="Planta baixa em 2D" role="application"
      data-tool={space ? 'pan' : tool} onPointerDown={start} onPointerMove={move} onPointerUp={finish}
      onPointerCancel={resetGesture} onPointerLeave={() => { if (!gesture.current) setPreview(undefined); }}>
      <defs>
        <pattern id="rp-grid" patternUnits="userSpaceOnUse" x={x} y={y} width={step * scale} height={step * scale}>
          {scale >= 50 && <path d={`M0 ${scale / 2}h${scale}M${scale / 2} 0v${scale}`} stroke="#e4eaf1" fill="none" />}
          <path d={`M0 ${step * scale}V0H${step * scale}`} fill="none" stroke="#d1dbe6" strokeWidth="1.4" />
        </pattern>
      </defs>
      {layers.grid && <rect width="100%" height="100%" fill="url(#rp-grid)" />}
      <g transform={`translate(${x} ${y}) scale(${scale})`}>
        <Drawing shapes={display} selected={preview?.id ?? selected} scale={scale} layers={layers} />
        {anchor && <circle cx={snap(anchor.x)} cy={snap(anchor.y)} r={5 / scale} fill="#2563eb" />}
      </g>
      <Rulers x={x} y={y} scale={scale} width={width} height={height} />
    </svg>
    {!shapes.length && !preview && !anchor && <div className="rp-empty">
      <DraftingCompass /><strong>Comece sua planta</strong>{hint}
    </div>}
    {preview?.type === 'room' && <div className="rp-hint">{meters(preview.w)} × {meters(preview.d)} m</div>}
    {anchor && !preview && <div className="rp-hint">Clique no ponto final</div>}
    <ZoomBar zoom={view.zoom} onZoom={factor => setView({ ...view, zoom: clamp(view.zoom * factor, 0.2, 8) })}
      onFit={() => {
        const b = bounds(shapes);
        setFrame(b);
        setView({ cx: b.cx, cy: b.cy, zoom: 1 });
      }} />
  </>;
}
