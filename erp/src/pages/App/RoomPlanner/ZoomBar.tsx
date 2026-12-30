import { Maximize, Minus, Plus } from 'lucide-react';

export default function ZoomBar({ zoom, onZoom, onFit }: {
  zoom: number; onZoom: (factor: number) => void; onFit: () => void;
}) {
  return <div className="rp-zoom">
    <button title="Diminuir zoom" aria-label="Diminuir zoom" onClick={() => onZoom(0.8)}><Minus /></button>
    <span>{Math.round(zoom * 100)}%</span>
    <button title="Aumentar zoom" aria-label="Aumentar zoom" onClick={() => onZoom(1.25)}><Plus /></button>
    <button title="Enquadrar projeto" aria-label="Enquadrar projeto" onClick={onFit}><Maximize /></button>
  </div>;
}
