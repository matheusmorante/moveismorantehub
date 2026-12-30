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
      case 'sofaL':
        return <>
          <path d="M2 2H98V98H62V52H2Z" fill={inset} />
          <rect x="7" y="14" width="27" height="34" rx="4" fill={linen} />
          <rect x="35" y="14" width="27" height="34" rx="4" fill={linen} />
          <rect x="63" y="14" width="29" height="34" rx="4" fill={linen} />
          <rect x="63" y="49" width="29" height="44" rx="4" fill={linen} />
          <rect x="2" y="2" width="96" height="12" rx="3" fill="#cbd4dc" />
          <rect x="91" y="14" width="7" height="84" rx="3" fill="#cbd4dc" />
          <rect x="2" y="14" width="5" height="38" rx="3" fill="#cbd4dc" />
        </>;
      case 'puff':
        return <>
          <rect x="8" y="8" width="84" height="84" rx="22" fill={linen} />
          <rect x="16" y="16" width="68" height="68" rx="16" fill="none" stroke="#9aa8b5" strokeDasharray="4 3" />
          <circle cx="50" cy="50" r="4" fill={inset} />
        </>;
      case 'bed':
      case 'singleBed':
      case 'bunkBed': {
        const single = kind !== 'bed';
        return <>
          <rect x="1" y="1" width="98" height="98" rx="2" fill={wood} />
          <rect x="4" y="6" width="92" height="91" rx="3" fill={light} />
          {(single ? [24] : [8, 53]).map(x =>
            <rect key={x} x={x} y="9" width={single ? 52 : 39} height="17" rx="4" fill={linen} />)}
          <path d="M4 30H96V95Q96 98 92 98H8Q4 98 4 95Z" fill="#c4cfd9" />
          <path d="M4 36H96M4 87H96M4 90H96" stroke="#8495a7" />
          <path d="M96 31L77 50V31Z" fill={light} />
          {kind === 'bunkBed' && <g stroke="#5b6d80" strokeWidth="2">
            <path d="M88 52v32M95 52v32M88 60h7M88 68h7M88 76h7" />
          </g>}
        </>;
      }
      case 'crib':
        return <>
          <rect x="3" y="3" width="94" height="94" rx="4" fill={wood} />
          <rect x="10" y="10" width="80" height="80" rx="3" fill={light} />
          <rect x="20" y="14" width="60" height="16" rx="5" fill={linen} />
          <rect x="12" y="36" width="76" height="50" rx="3" fill="#d8e3ec" />
          <path d="M10 3v7M30 3v7M50 3v7M70 3v7M90 3v7M10 90v7M30 90v7M50 90v7M70 90v7M90 90v7" stroke="#8f7d68" />
        </>;
      case 'table':
      case 'coffee':
      case 'sideTable':
        return <>
          <rect x="1" y="2" width="98" height="96" rx={kind === 'sideTable' ? 20 : 6} fill={wood} />
          <rect x="6" y="8" width="88" height="84" rx={kind === 'sideTable' ? 16 : 4} fill="none" stroke="#ae9d88" />
          {kind === 'coffee' && <g transform="rotate(8 32 50)">
            <rect x="18" y="29" width="27" height="46" rx="1" fill={light} />
            <rect x="21" y="20" width="25" height="44" rx="1" fill={inset} />
            <path d="M25 28h14M25 33h8" />
          </g>}
        </>;
      case 'roundTable':
        return <>
          <circle cx="50" cy="50" r="47" fill={wood} />
          <circle cx="50" cy="50" r="40" fill="none" stroke="#ae9d88" />
        </>;
      case 'chair':
        return <>
          <rect x="9" y="15" width="82" height="80" rx="18" fill={linen} />
          <path d="M5 10Q50 -1 95 10V26Q50 15 5 26Z" fill={inset} />
        </>;
      case 'stool':
        return <>
          <circle cx="50" cy="50" r="40" fill={wood} />
          <circle cx="50" cy="50" r="30" fill={linen} />
        </>;
      case 'officeChair':
        return <>
          <path d="M50 8V92M12 30L88 70M12 70L88 30" stroke="#7d8c9c" strokeWidth="2.5" />
          <rect x="16" y="18" width="68" height="64" rx="16" fill={linen} />
          <rect x="14" y="10" width="72" height="18" rx="8" fill={inset} />
          <rect x="8" y="28" width="10" height="44" rx="4" fill="#8b99a8" />
          <rect x="82" y="28" width="10" height="44" rx="4" fill="#8b99a8" />
        </>;
      case 'desk':
        return <>
          <rect x="1" y="2" width="98" height="96" rx="2" fill={wood} />
          <rect x="39" y="21" width="22" height="44" rx="3" fill="#8292a2" />
          <path d="M10 32H90V49H10Z" fill="#415064" />
        </>;
      case 'workDesk':
        return <>
          <rect x="1" y="2" width="98" height="96" rx="3" fill={wood} />
          <rect x="26" y="12" width="48" height="26" rx="2" fill="#415064" />
          <rect x="30" y="45" width="40" height="16" rx="2" fill={light} />
          <rect x="75" y="47" width="10" height="14" rx="4" fill={inset} />
        </>;
      case 'vanity':
        return <>
          <rect x="1" y="2" width="98" height="96" rx="3" fill={wood} />
          <rect x="22" y="6" width="56" height="9" rx="2" fill="#b7d4e6" />
          <circle cx="82" cy="40" r="10" fill={light} />
          <path d="M1 86H99M34 86v12M66 86v12" stroke="#998e80" />
        </>;
      case 'sideboard':
      case 'dresser':
      case 'nightstand':
        return <>
          <rect x="1" y="1" width="98" height="98" rx="2" fill={wood} />
          <path d="M1 84H99M34 90h32" stroke="#8f7e6a" />
          {kind === 'sideboard' && <path d="M33 2v82M67 2v82" stroke="#a69888" />}
          {kind === 'dresser' && <path d="M50 2v82" stroke="#a69888" />}
        </>;
      case 'bookshelf':
        return <>
          <rect x="1" y="1" width="98" height="98" fill={wood} />
          <rect x="8" y="10" width="12" height="78" fill="#829cb0" />
          <rect x="22" y="14" width="9" height="74" fill="#c99563" />
          <rect x="33" y="8" width="14" height="80" fill="#a8b7a5" />
          <rect x="52" y="12" width="11" height="76" fill="#d4b483" />
          <rect x="66" y="10" width="13" height="78" fill="#9ea8b8" />
          <rect x="82" y="15" width="10" height="73" fill="#c69888" />
        </>;
      case 'wardrobe':
        return <>
          <rect x="1" y="1" width="98" height="98" fill={wood} />
          <path d="M33 2V98M67 2V98M1 88H99" stroke="#8f7e6a" />
          <path d="M4 12L30 82M36 12L64 82M70 12L96 82" stroke="#b3a492" strokeDasharray="5 4" />
        </>;
      case 'cabinet':
        return <>
          <rect x="1" y="1" width="98" height="98" fill={wood} />
          <path d="M50 2V98M1 89H99M2 2L49 88M98 2L51 88" fill="none" stroke="#998e80" />
        </>;
      case 'island':
        return <>
          <rect x="1" y="1" width="98" height="98" rx="3" fill="#e2e6e9" />
          <rect x="6" y="6" width="88" height="88" rx="2" fill="none" stroke="#aeb8c2" />
          <path d="M6 68H94" stroke="#9aa6b2" strokeDasharray="4 4" />
        </>;
      case 'fridge':
        return <>
          <rect x="2" y="2" width="96" height="96" rx="5" fill="#dce3e9" />
          <path d="M2 84H98M50 2V84" stroke="#8d9aa6" />
          <path d="M42 74v10M58 74v10" stroke="#425268" strokeWidth="2.5" />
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
      case 'washer':
        return <>
          <rect x="2" y="2" width="96" height="96" rx="4" fill={light} />
          <rect x="2" y="2" width="96" height="20" rx="4" fill={linen} />
          <circle cx="50" cy="58" r="24" fill="#d8e5ee" />
          <circle cx="50" cy="58" r="15" fill="none" stroke="#8fa3b4" />
          <circle cx="78" cy="12" r="4" fill={inset} />
        </>;
      case 'laundryTub':
        return <>
          <rect x="2" y="2" width="96" height="96" rx="4" fill="#dde3e8" />
          <rect x="12" y="14" width="76" height="72" rx="8" fill={light} />
          <path d="M16 42h68M16 54h68M16 66h68" stroke="#b6c1cc" />
          <circle cx="50" cy="28" r="5" fill={inset} />
        </>;
      case 'toilet':
        return <>
          <ellipse cx="50" cy="56" rx="42" ry="42" fill={light} />
          <ellipse cx="50" cy="60" rx="31" ry="30" fill={linen} />
          <rect x="4" y="1" width="92" height="26" rx="5" fill={light} />
        </>;
      case 'bathSink':
        return <>
          <rect x="2" y="2" width="96" height="96" rx="4" fill="#e5eaee" />
          <ellipse cx="50" cy="54" rx="34" ry="28" fill={light} />
          <circle cx="50" cy="48" r="5" fill={inset} />
          <path d="M50 8V30" stroke="#5b6d80" strokeWidth="2.4" />
        </>;
      case 'shower':
        return <>
          <rect x="2" y="2" width="96" height="96" rx="3" fill="#e7f1f6" />
          <path d="M2 2L98 98M98 2L2 98" stroke="#a6becd" />
          <circle cx="50" cy="50" r="7" fill={light} />
          <circle cx="24" cy="24" r="9" fill="#c6d9e6" />
        </>;
      case 'bathtub':
        return <>
          <rect x="2" y="2" width="96" height="96" rx="8" fill="#e5ebef" />
          <rect x="10" y="12" width="80" height="76" rx="26" fill={light} />
          <circle cx="24" cy="50" r="5" fill={inset} />
        </>;
      case 'rug':
        return <>
          <rect x="2" y="2" width="96" height="96" rx="2" fill="#e6dfd3" stroke="#9e9280" />
          <rect x="9" y="9" width="82" height="82" fill="none" stroke="#b8ab98" strokeDasharray="5 3" />
        </>;
      case 'plant':
        return <>
          <circle cx="50" cy="50" r="33" fill="#d5c5b6" />
          {Array.from({ length: 9 }, (_, i) => <g key={i} transform={`rotate(${i * 40} 50 50)`} stroke="#476953">
            <path d="M50 50Q23 24 49 2Q72 19 50 50Z" fill={i % 2 ? '#85a08b' : '#acc2a7'} />
            <path d="M50 50L49 16" />
          </g>)}
        </>;
      case 'pillar':
        return <>
          <rect x="2" y="2" width="96" height="96" fill="#3b495e" stroke="#1e293b" strokeWidth="3" />
          <path d="M4 4L96 96M96 4L4 96" stroke="#94a3b8" strokeWidth="2.5" />
        </>;
      case 'stairs':
        return <>
          <rect x="2" y="2" width="96" height="96" fill="#ece6db" stroke="#425268" strokeWidth="2" />
          {Array.from({ length: 9 }, (_, i) => (
            <path key={i} d={`M2 ${(i + 1) * 10}H98`} stroke="#7a8899" strokeWidth="1.4" />
          ))}
          <path d="M50 92V14M38 26L50 12L62 26" fill="none" stroke="#2469e6" strokeWidth="3" />
        </>;
    }
  }
  return <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible"
    stroke="#425268" strokeWidth="1.1" strokeLinejoin="round" aria-hidden="true">
    {symbol()}
  </svg>;
}
