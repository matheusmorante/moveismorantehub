import type { Kind } from './plan';

// Os símbolos usam o mesmo retângulo e o mesmo eixo de rotação da maquete.
export function FurnitureSymbol({ kind }: { kind: Kind }) {
  const linen = '#e1e6eb';
  const inset = '#b8c4ce';
  const wood = '#dfd5c7';
  const light = '#f7f9fa';
  function symbol() {
    switch (kind) {
      case 'sofa':
      case 'armchair': {
        const n = kind === 'sofa' ? 3 : 1;
        const arm = n === 3 ? 7 : 15;
        const cushion = (100 - 2 * arm) / n;
        return <>
          <rect x="1" y="1" width="98" height="95" rx="5" fill={inset} />
          {Array.from({ length: n }, (_, i) => (
            <g key={i} transform={`translate(${arm + i * cushion} 0)`}>
              <rect y="26" width={cushion} height="72" rx="4" fill={linen} />
              <rect y="8" width={cushion} height="26" rx="4" fill={inset} />
              <path d={`M3 27h${cushion - 6}`} stroke="#8c9aa6" />
            </g>
          ))}
          {[1, 100 - arm].map(x => <rect key={x} x={x} y="9" width={arm - 1} height="90" rx="4" fill="#cbd4dc" />)}
        </>;
      }
      case 'bed':
        return <>
          <rect x="1" y="1" width="98" height="98" rx="2" fill={wood} />
          <rect x="4" y="6" width="92" height="91" rx="3" fill={light} />
          {[8, 53].map(x => <rect key={x} x={x} y="9" width="39" height="17" rx="4" fill={linen} />)}
          <path d="M4 30H96V95Q96 98 92 98H8Q4 98 4 95Z" fill="#c4cfd9" />
          <path d="M4 36H96M4 87H96M4 90H96" stroke="#8495a7" />
          <path d="M96 31L77 50V31Z" fill={light} />
        </>;
      case 'table':
      case 'coffee':
        return <>
          <rect x="1" y="2" width="98" height="96" rx="6" fill={wood} />
          <rect x="4" y="7" width="92" height="86" rx="4" fill="none" stroke="#ae9d88" />
          {kind === 'coffee' && <g transform="rotate(8 32 50)">
            <rect x="18" y="29" width="27" height="46" rx="1" fill={light} />
            <rect x="21" y="20" width="25" height="44" rx="1" fill={inset} />
            <path d="M25 28h14M25 33h8" />
          </g>}
        </>;
      case 'chair':
        return <>
          <rect x="9" y="15" width="82" height="80" rx="18" fill={linen} />
          <path d="M5 10Q50 -1 95 10V26Q50 15 5 26Z" fill={inset} />
        </>;
      case 'desk':
        return <>
          <rect x="1" y="2" width="98" height="96" rx="2" fill={wood} />
          <rect x="39" y="21" width="22" height="44" rx="3" fill="#8292a2" />
          <path d="M10 32H90V49H10Z" fill="#415064" />
        </>;
      case 'cabinet':
        return <>
          <rect x="1" y="1" width="98" height="98" fill={wood} />
          <path d="M50 2V98M1 89H99M2 2L49 88M98 2L51 88" fill="none" stroke="#998e80" />
        </>;
      case 'sink':
        return <>
          <rect x="1" y="1" width="98" height="98" fill="#d8dfe5" />
          <rect x="11" y="10" width="58" height="75" rx="9" fill={light} />
          <ellipse cx="39" cy="43" rx="4" ry="7" fill={inset} />
          <path d="M39 92V60M76 15v64M82 15v64M88 15v64" fill="none" />
        </>;
      case 'stove':
        return <>
          <rect x="1" y="1" width="98" height="98" rx="4" fill="#c6cfd7" />
          {[25, 74].map(x => [24, 65].map(y => <g key={x + '-' + y}>
            <circle cx={x} cy={y} r="16" fill={linen} />
            <circle cx={x} cy={y} r="10" fill={inset} />
          </g>))}
          <path d="M1 86H99M29 90v6M43 90v6M57 90v6M71 90v6" />
        </>;
      case 'toilet':
        return <>
          <ellipse cx="50" cy="56" rx="42" ry="42" fill={light} />
          <ellipse cx="50" cy="60" rx="31" ry="30" fill={linen} />
          <rect x="4" y="1" width="92" height="26" rx="5" fill={light} />
        </>;
      case 'plant':
        return <>
          <circle cx="50" cy="50" r="33" fill="#d5c5b6" />
          {Array.from({ length: 9 }, (_, i) => <g key={i} transform={`rotate(${i * 40} 50 50)`} stroke="#476953">
            <path d="M50 50Q23 24 49 2Q72 19 50 50Z" fill={i % 2 ? '#85a08b' : '#acc2a7'} />
            <path d="M50 50L49 16" />
          </g>)}
        </>;
    }
  }
  return <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible"
    stroke="#425268" strokeWidth="1.1" strokeLinejoin="round" aria-hidden="true">
    {symbol()}
  </svg>;
}
