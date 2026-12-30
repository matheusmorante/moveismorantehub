import { Check, DoorOpen, PanelsTopLeft } from 'lucide-react';
import { openingModels, type OpeningKind, type OpeningModel, type OpeningVariant } from './openingCatalog';
import { meters } from './plan';

function Glazing({ w, h, grid = false }: { w: number; h: number; grid?: boolean }) {
  return <>
    <rect width={w} height={h} fill="#abd8ee" stroke="#405363" strokeWidth="1.8" />
    <path d={`M1 1H${w * 0.82}L1 ${h * 0.86}Z`} fill="#e1f5ff" />
    <path d={`M2 ${h - 1}H${w - 1}V${h * 0.58}Z`} fill="#94c6dd" />
    {grid && <path d={`M${w / 2} 0V${h}M0 ${h / 3}H${w}M0 ${h * 2 / 3}H${w}`} stroke="#405363" />}
  </>;
}

function Slats({ w, h }: { w: number; h: number }) {
  return <>
    <rect width={w} height={h} fill="#b68056" stroke="#855432" strokeWidth="1.4" />
    {Array.from({ length: Math.floor(h / 4) - 1 }, (_, i) =>
      <path key={i} d={`M1 ${4 + i * 4}h${w - 2}`} stroke="#744c31" strokeWidth="1.5" />)}
  </>;
}

// Elevação de cada modelo, com as proporções das medidas iniciais.
export function OpeningThumbnail({ model }: { model: OpeningModel }) {
  const { id, panels } = model;
  const scale = Math.min(92 / model.w, 62 / model.h);
  const w = model.w * scale;
  const h = model.h * scale;
  const door = !('sill' in model);
  const glass = !door || id === 'french' || id === 'patio';
  const horizontal = id === 'tilt';
  const pw = horizontal ? w : w / panels;
  const ph = horizontal ? h / panels : h;
  return <svg className="rp-opening-thumb" viewBox="0 0 112 78" aria-hidden="true">
    <g transform={`translate(${(112 - w) / 2},${(78 - h) / 2})`}>
      <rect x="1" y="2" width={w + 3} height={h + 3} rx="1" fill="#364e6925" />
      <rect x="-2" y="-2" width={w + 4} height={h + 4} rx="1" fill={glass ? '#344352' : '#724b33'} />
      {Array.from({ length: panels }, (_, i) => {
        const louver = id === 'vented' || (id === 'shutter' && (i === 0 || i === panels - 1));
        const gripX = i === 0 ? pw - 3 : 3;
        return <g key={i} transform={`translate(${horizontal ? 0 : pw * i} ${horizontal ? ph * i : 0})`}>
          {louver ? <Slats w={pw} h={ph} /> : glass ? <Glazing w={pw} h={ph} grid={id === 'french'} /> : <>
            <rect width={pw} height={ph} fill="#c89160" stroke="#875c3b" strokeWidth="1.2" />
            <path d={`M${pw * 0.2} 1v${ph - 2}M${pw * 0.32} 1v${ph - 2}M${pw * 0.72} 1v${ph - 2}`}
              stroke="#a6724d" opacity=".45" />
            {id === 'double' && <rect x="3" y="4" width={pw - 6} height={ph - 8} fill="none" stroke="#83593a" />}
            {id === 'pivot' && Array.from({ length: 6 }, (_, n) =>
              <path key={n} d={`M${3 + n * 3} 0v${ph}`} stroke="#7c5133" />)}
            {id === 'fold' && <path d={`M0 0L${pw} ${ph / 2}L0 ${ph}`} stroke="#895737" fill="none" />}
          </>}
          {id === 'awning' && <path d={`M1 1L${pw / 2} ${ph - 2}L${pw - 1} 1`}
            stroke="#416680" strokeDasharray="3 2" fill="none" />}
          {id === 'casement' && <path d={`M${i ? pw : 0} 0L${gripX} ${ph / 2}L${i ? pw : 0} ${ph}`}
            stroke="#52728a" strokeDasharray="3 2" fill="none" />}
          {door && (id !== 'fold' || i === 1) &&
            <path d={id === 'pivot' ? `M${pw - 5} 14v32` : id === 'barn' || id === 'patio'
              ? `M${gripX} 26v12` : `M${gripX} 33h${i ? 4 : -4}`}
              stroke="#303d46" strokeWidth="2" strokeLinecap="round" />}
        </g>;
      })}
      {id === 'barn' && <path d={`M${-w * 0.7} -3H${w + 4}M4 -3v6M${w - 4} -3v6`} stroke="#243443" strokeWidth="2.5" />}
      {!door && <path d={`M-5 ${h + 2}h${w + 10}`} stroke="#7b8fa1" strokeWidth="2.5" />}
    </g>
  </svg>;
}

export function OpeningGallery({ kind, active, onSwitch, onPick }: {
  kind: OpeningKind;
  active?: OpeningVariant;
  onSwitch: (next: OpeningKind) => void;
  onPick: (variant: OpeningVariant) => void;
}) {
  return <section className="rp-opening-gallery">
    <div className="rp-sidebar-tabs rp-sidebar-tabs-2" role="group" aria-label="Tipo de abertura">
      <button type="button" aria-pressed={kind === 'door'} onClick={() => onSwitch('door')}><DoorOpen /> Porta</button>
      <button type="button" aria-pressed={kind === 'window'} onClick={() => onSwitch('window')}><PanelsTopLeft /> Janela</button>
    </div>
    <p>Escolha o modelo e clique na parede.</p>
    <div className="rp-model-grid">
      {openingModels[kind].map(model => (
        <button key={model.id} type="button" className="rp-model-card rp-opening-card"
          aria-pressed={active === model.id} onClick={() => onPick(model.id)}>
          <OpeningThumbnail model={model} />
          {active === model.id && <Check aria-hidden="true" />}
          <strong>{model.name}</strong>
          <small>{meters(model.w)} × {meters(model.h)} m</small>
        </button>
      ))}
    </div>
  </section>;
}
