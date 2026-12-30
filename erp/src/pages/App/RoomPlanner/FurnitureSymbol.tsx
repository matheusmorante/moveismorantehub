import type { Kind } from './plan';
import { parseFlorencaModelId, type ParsedFlorencaModel } from './florencaCatalog';

function renderFlorencaSymbol(parsed: ParsedFlorencaModel) {
  const { module: spec, palette } = parsed;
  const wood = palette.woodHex;
  const woodDark = palette.woodDarkHex;
  const door = palette.doorHex;
  const glass = palette.glassHex;

  switch (spec.moduleId) {
    case 'aereo-40':
    case 'aereo-80':
    case 'aereo-120':
    case 'aereo-basculante-80': {
      const doors = spec.moduleId === 'aereo-120' ? 3 : spec.moduleId === 'aereo-80' ? 2 : 1;
      return <>
        <rect x="2" y="2" width="96" height="96" rx="2" fill={wood} fillOpacity="0.68"
          stroke={woodDark} strokeWidth="2.2" strokeDasharray="7 4" />
        <rect x="3" y="88" width="94" height="8" fill={wood} fillOpacity="0.88" stroke={woodDark} strokeWidth="1.2" />
        {doors > 1 && Array.from({ length: doors - 1 }, (_, i) => {
          const x = ((i + 1) * 100) / doors;
          return <path key={i} d={`M${x} 4V96`} stroke={woodDark} strokeWidth="1.6" strokeDasharray="5 3" />;
        })}
        {spec.moduleId === 'aereo-basculante-80' && (
          <path d="M16 28L50 64L84 28" fill="none" stroke={woodDark} strokeWidth="1.8" />
        )}
      </>;
    }
    case 'aereo-canto':
      return <>
        <path d="M2 2H98V40L40 98H2Z" fill={wood} fillOpacity="0.68"
          stroke={woodDark} strokeWidth="2.2" strokeDasharray="7 4" />
        <path d="M36 90L90 36" stroke={woodDark} strokeWidth="2.2" />
      </>;
    case 'balcao-canto':
      return <>
        <path d="M2 2H98V66L66 98H2Z" fill={wood} stroke={woodDark} strokeWidth="1.6" />
        <path d="M62 92L92 62" stroke={door} strokeWidth="6" strokeLinecap="round" />
        <path d="M62 92L92 62" stroke="#425268" strokeWidth="1.4" />
      </>;
    case 'balcao-40':
      return <>
        <rect x="1" y="1" width="98" height="98" rx="2" fill={wood} />
        <rect x="2" y="84" width="96" height="14" fill={door} />
        <path d="M2 84H98" stroke={woodDark} strokeWidth="1.8" />
      </>;
    case 'balcao-cooktop-80':
      return <>
        <rect x="1" y="1" width="98" height="98" rx="2" fill={wood} />
        <rect x="2" y="88" width="96" height="10" fill={door} />
        <path d="M50 88V98M2 88H98" stroke={woodDark} strokeWidth="1.5" />
        <rect x="10" y="10" width="80" height="72" rx="4" fill="#1e242c" stroke="#0f172a" />
        {[[28, 28, 9], [72, 28, 8], [28, 62, 8], [72, 62, 7], [50, 45, 11]].map(([cx, cy, r], i) => (
          <circle key={i} cx={cx} cy={cy} r={r} fill="#374151" stroke="#cbd5e1" strokeWidth="1.2" />
        ))}
      </>;
    case 'balcao-pia-120':
      return <>
        <rect x="1" y="1" width="98" height="98" rx="2" fill="#d3dbe2" />
        <rect x="1" y="1" width="98" height="9" fill="#9fb0bd" />
        <rect x="6" y="18" width="21" height="58" rx="3" fill="#c6d0d9" stroke="#8595a4" strokeWidth="1" />
        <rect x="73" y="18" width="21" height="58" rx="3" fill="#c6d0d9" stroke="#8595a4" strokeWidth="1" />
        {[26, 35, 44, 53, 62, 70].map(y => (
          <g key={y}>
            <path d={`M9 ${y}h15`} stroke="#64748b" strokeWidth="1.2" />
            <path d={`M76 ${y}h15`} stroke="#64748b" strokeWidth="1.2" />
          </g>
        ))}
        <rect x="31" y="17" width="38" height="60" rx="6" fill="#eef3f7" stroke="#52657a" strokeWidth="1.6" />
        <rect x="35" y="21" width="30" height="52" rx="4" fill="#dde6ee" stroke="#7c8f9f" strokeWidth="1" />
        <circle cx="50" cy="45" r="4.5" fill="#94a3b8" stroke="#334155" strokeWidth="1.1" />
        <circle cx="50" cy="11" r="3" fill="#475569" />
        <path d="M44 11h6V34" fill="none" stroke="#1e293b" strokeWidth="2.4" strokeLinecap="round" />
        <rect x="2" y="88" width="64" height="10" fill={door} />
        <rect x="66" y="88" width="32" height="10" fill={door} />
        <path d="M34 88V98M66 88V98M2 88H98" stroke={woodDark} strokeWidth="1.5" />
      </>;
    case 'paneleiro-vidro-50':
      return <>
        <rect x="1" y="1" width="98" height="98" rx="2" fill={wood} />
        <rect x="12" y="12" width="76" height="68" rx="2" fill={glass} fillOpacity="0.45" stroke={woodDark} />
        <rect x="2" y="85" width="96" height="13" fill={door} />
        <path d="M12 12L88 80M88 12L12 80" stroke="#ffffff55" />
      </>;
    case 'cristaleira-65':
      return <>
        <rect x="1" y="1" width="98" height="98" rx="2" fill={wood} />
        <rect x="8" y="10" width="84" height="72" rx="2" fill={glass} fillOpacity="0.42" stroke="#f59e0b" strokeWidth="1.6" />
        <path d="M50 8V98" stroke={woodDark} strokeWidth="1.8" />
        <rect x="2" y="86" width="96" height="12" fill={door} />
      </>;
    case 'torre-quente-70':
      return <>
        <rect x="1" y="1" width="98" height="98" rx="2" fill={wood} />
        <rect x="10" y="12" width="80" height="66" rx="3" fill="#202630" stroke="#0f172a" />
        <rect x="15" y="18" width="54" height="54" rx="2" fill="#5c4223" stroke="#cbd5e1" strokeWidth="1.4" />
        <rect x="72" y="18" width="13" height="54" rx="1.5" fill="#111827" />
        <rect x="75" y="24" width="7" height="8" fill="#34d399" />
        <rect x="2" y="86" width="96" height="12" fill={door} />
        <path d="M50 86V98M50 2V12" stroke={woodDark} strokeWidth="1.5" />
      </>;
    case 'cozinha-6p-320':
      return <>
        {/* Paneleiro 50cm (0..15.6) */}
        <rect x="0.5" y="1" width="15.2" height="98" fill={wood} />
        <rect x="2" y="12" width="12" height="68" fill={glass} fillOpacity="0.45" />
        <rect x="1" y="86" width="14.2" height="12" fill={door} />
        {/* Balcão Pia 1,20m (15.7..53.2) — cuba centralizada em x=34.5 */}
        <rect x="15.8" y="1" width="37.4" height="98" fill="#d3dbe2" />
        <rect x="27" y="14" width="15" height="62" rx="4" fill="#f3f6f8" />
        <path d="M34.5 6V30" stroke="#334155" strokeWidth="1.6" />
        <rect x="16" y="87" width="37" height="11" fill={door} />
        {/* Aéreo 1,20m sobreposto tracejado */}
        <rect x="16.2" y="2" width="36.6" height="58" fill={wood} fillOpacity="0.45"
          stroke={woodDark} strokeWidth="1.4" strokeDasharray="4 3" />
        {/* Balcão Cooktop 80cm (53.2..78.2) */}
        <rect x="53.3" y="1" width="24.8" height="98" fill={wood} />
        <rect x="56" y="12" width="19.5" height="66" rx="2" fill="#1e242c" />
        <circle cx="61.5" cy="30" r="3.2" fill="#4b5563" />
        <circle cx="70" cy="30" r="3.2" fill="#4b5563" />
        <circle cx="61.5" cy="60" r="3.2" fill="#4b5563" />
        <circle cx="70" cy="60" r="3.2" fill="#4b5563" />
        <rect x="53.5" y="87" width="24.4" height="11" fill={door} />
        {/* Torre Quente 70cm (78.2..100) */}
        <rect x="78.2" y="1" width="21.3" height="98" fill={wood} />
        <rect x="81" y="14" width="15.8" height="64" rx="2" fill="#232a33" />
        <rect x="83.5" y="28" width="10.8" height="36" fill="#473322" stroke="#d97706" />
        <rect x="78.5" y="87" width="20.8" height="11" fill={door} />
      </>;
  }
}

// Os símbolos usam o mesmo retângulo e o mesmo eixo de rotação da maquete.
export function FurnitureSymbol({ kind, modelId }: { kind: Kind; modelId?: string }) {
  const florenca = parseFlorencaModelId(modelId);
  if (florenca) {
    return (
      <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible"
        stroke="#425268" strokeWidth="1.1" strokeLinejoin="round" aria-hidden="true">
        {renderFlorencaSymbol(florenca)}
      </svg>
    );
  }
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
