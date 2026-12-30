import { FOLD_ANGLE, openingModel, PIVOT_OFFSET, type OpeningModel } from './openingCatalog';
import type { Cut } from './plan';

const wood = '#eddbc3';
const glass = '#bce4f5';

function Swing({ x, length, right = false, glazed = false, vented = false }: {
  x: number; length: number; right?: boolean; glazed?: boolean; vented?: boolean;
}) {
  return <g transform={`translate(${x} 0) scale(${right ? -1 : 1} 1)`}>
    <path d={`M${length} 0A${length} ${length} 0 0 1 0 ${length}`} />
    <rect width={0.052} height={length} fill={glazed ? glass : wood} />
    {glazed && <path d={`M.026 0v${length}`} strokeWidth={0.01} />}
    {vented && Array.from({ length: 6 }, (_, i) =>
      <path key={i} d={`M0 ${length * (i + 1) / 7}h.052`} strokeWidth={0.012} />)}
  </g>;
}

function SymbolLeaves({ model, w, thickness }: { model: OpeningModel; w: number; thickness: number }) {
  const half = w / 2;
  const { id, panels } = model;
  const part = w / panels;
  switch (id) {
    case 'single':
    case 'vented':
      return <Swing x={-half} length={w} vented={id === 'vented'} />;
    case 'double':
    case 'french':
    case 'casement':
      return <g transform={id === 'casement' ? 'scale(1 -1)' : undefined}>
        <Swing x={-half} length={half} glazed={id !== 'double'} />
        <Swing x={half} length={half} right glazed={id !== 'double'} />
      </g>;
    case 'pivot': {
      const short = w * PIVOT_OFFSET;
      const long = w - short;
      const x = -half + short;
      return <>
        <rect x={x - 0.026} y={-short} width={0.052} height={w} fill={wood} />
        <path d={`M${half} 0A${long} ${long} 0 0 1 ${x} ${long}M${-half} 0A${short} ${short} 0 0 1 ${x} ${-short}`} />
        <circle cx={x} cy={0} r={0.038} fill="#fff" />
      </>;
    }
    case 'fold': {
      const dx = Math.cos(FOLD_ANGLE) * half;
      const dy = Math.sin(FOLD_ANGLE) * half;
      return <g transform={`translate(${-half} 0)`}>
        <path d={`M0 0l${dx} ${dy}l${dx} ${-dy}`} strokeWidth={0.052} strokeLinejoin="round" />
        <path d={`M${w} 0H${dx * 2}`} strokeDasharray=".06 .04" />
      </g>;
    }
    case 'barn':
    case 'patio': {
      const start = id === 'barn' ? -half - w : -half;
      return <>
        <path d={`M${start} ${thickness / 2 + 0.018}H${half}`} strokeDasharray=".05 .025" />
        {id === 'patio' && <rect x={start} y={-0.054} width={part} height={0.047} fill={glass} />}
        <rect x={start} y={id === 'barn' ? thickness / 2 + 0.034 : 0.009} width={part} height={0.05} fill={id === 'barn' ? wood : glass} />
        <path d={`M${half - part * 0.16} 0h${-part * 0.67}l.055 -.04m-.055 .04l.055 .04`} />
      </>;
    }
    case 'awning':
    case 'tilt':
      return <>
        <rect x={-half} y={-0.055} width={w} height={0.11} fill={glass} />
        {id === 'tilt'
          ? <path d={`M${-half} -.02h${w}M${-half} .02h${w}`} strokeWidth={0.012} />
          : <path d={`M${-half} -.055L0 -.23L${half} -.055`} strokeDasharray=".05 .025" />}
      </>;
    default:
      return Array.from({ length: panels }, (_, i) => {
        const x = -half + part * i;
        const slats = id === 'shutter' && (i === 0 || i === panels - 1);
        return <g key={i}>
          <rect x={x} y={-0.055} width={part} height={0.11} fill={slats ? wood : glass} />
          {slats ? Array.from({ length: 4 }, (_, j) =>
            <path key={j} d={`M${x + (j + 0.5) * part / 5} .05l${part / 5} -.1`} strokeWidth={0.012} />)
            : <path d={`M${x} ${id === 'fixed' ? 0 : i % 2 === 0 ? -0.02 : 0.02}h${part}`} strokeWidth={0.015} />}
        </g>;
      });
  }
}

export function OpeningSymbol({ cut, active, thickness }: { cut: Cut; active: boolean; thickness: number }) {
  const model = openingModel(cut.kind, cut.variant);
  const half = cut.w / 2;
  return <g data-shape={cut.id} data-opening={model.id}
    transform={`translate(${cut.x} ${cut.y}) rotate(${cut.angle * 180 / Math.PI + (cut.flip ? 180 : 0)})`}
    stroke={active ? '#1476ed' : '#35485d'} strokeWidth={active ? 0.032 : 0.019} fill="none">
    <title>{cut.kind === 'window' ? 'Janela' : 'Porta'} · {model.name}</title>
    <rect x={-half} y={-thickness / 2 - 0.014} width={cut.w} height={thickness + 0.028} stroke="none" fill="#f8fafc" />
    <SymbolLeaves model={model} w={cut.w} thickness={thickness} />
    <path d={`M${half} ${-thickness / 2}v${thickness}M${-half} ${-thickness / 2}v${thickness}`} />
    <rect x={-half} y={-0.17} width={cut.w} height={0.34} fill="transparent" stroke="none" />
  </g>;
}
