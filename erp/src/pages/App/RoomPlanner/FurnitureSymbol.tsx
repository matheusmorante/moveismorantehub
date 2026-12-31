import type { Kind } from './plan';
import { parseFlorencaModelId, type ParsedFlorencaModel } from './florencaCatalog';

function renderFlorencaSymbol(parsed: ParsedFlorencaModel) {
  const { module: spec, palette } = parsed;
  const wood = palette.woodHex;
  const woodDark = palette.woodDarkHex;
  const woodLight = palette.woodLightHex;
  const door = palette.doorHex;
  const glass = palette.glassHex;

  switch (spec.moduleId) {
    case 'aereo-40':
    case 'aereo-80':
    case 'aereo-120':
    case 'aereo-basculante-80': {
      const doors = spec.moduleId === 'aereo-120' ? 3 : spec.moduleId === 'aereo-80' ? 2 : 1;
      return <>
        <rect x="1.5" y="1.5" width="97" height="97" rx="2" fill={wood} fillOpacity="0.58"
          stroke={woodDark} strokeWidth="2" strokeDasharray="7 4" />
        <path d="M5 24H95M5 54H95" stroke={woodDark} strokeWidth="0.7" opacity="0.22" />
        {/* Faixa frontal passante */}
        <rect x="2" y="86" width="96" height="11.5" fill={wood} fillOpacity="0.92" stroke={woodDark} strokeWidth="1.2" />
        <path d="M3 87.5H97" stroke={woodLight} strokeWidth="1" opacity="0.65" />
        {doors > 1 && Array.from({ length: doors - 1 }, (_, i) => {
          const x = ((i + 1) * 100) / doors;
          return <path key={i} d={`M${x} 3V97`} stroke={woodDark} strokeWidth="1.5" strokeDasharray="5 3" />;
        })}
        {spec.moduleId === 'aereo-basculante-80' && (
          <path d="M18 28L50 62L82 28" fill="none" stroke={woodDark} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        )}
      </>;
    }
    case 'aereo-canto':
      return <>
        <path d="M2 2H98V40L40 98H2Z" fill={wood} fillOpacity="0.58"
          stroke={woodDark} strokeWidth="2" strokeDasharray="7 4" />
        <path d="M36 90L90 36" stroke={woodDark} strokeWidth="2.4" strokeLinecap="round" />
        <path d="M58 58L68 68" stroke="#32271d" strokeWidth="2.4" strokeLinecap="round" />
      </>;
    case 'balcao-canto':
      return <>
        <path d="M1.5 1.5H98.5V66L66 98.5H1.5Z" fill={wood} stroke={woodDark} strokeWidth="1.5" />
        <path d="M6 16H94M6 42H94M6 68H62" stroke={woodDark} strokeWidth="0.7" opacity="0.22" />
        <path d="M62 92L92 62" stroke={door} strokeWidth="7" strokeLinecap="round" />
        <path d="M62 92L92 62" stroke="#3e4d60" strokeWidth="1.4" />
      </>;
    case 'balcao-40':
      return <>
        <rect x="1" y="1" width="98" height="98" rx="2" fill={wood} stroke={woodDark} strokeWidth="1.4" />
        <path d="M5 20H95M5 45H95M5 68H95" stroke={woodDark} strokeWidth="0.7" opacity="0.24" />
        <path d="M3 4H97" stroke={woodLight} strokeWidth="1.8" opacity="0.5" />
        <rect x="2" y="83" width="96" height="15" rx="1" fill={door} stroke={woodDark} strokeWidth="1.1" />
        <path d="M2 83H98" stroke="#2c3746" strokeWidth="1.8" opacity="0.65" />
      </>;
    case 'balcao-cooktop-80':
      return <>
        <rect x="1" y="1" width="98" height="98" rx="2" fill={wood} stroke={woodDark} strokeWidth="1.4" />
        <path d="M5 22H95M5 48H95M5 72H95" stroke={woodDark} strokeWidth="0.7" opacity="0.24" />
        <path d="M3 4H97" stroke={woodLight} strokeWidth="1.8" opacity="0.5" />
        <rect x="2" y="84" width="96" height="14" rx="1" fill={door} stroke={woodDark} strokeWidth="1.1" />
        <path d="M50 84V98M2 84H98" stroke="#2c3746" strokeWidth="1.6" opacity="0.7" />
      </>;
    case 'balcao-pia-120':
      return <>
        <rect x="1" y="1" width="98" height="98" rx="2" fill="#d5dde4" stroke="#52657a" strokeWidth="1.4" />
        <polygon points="3,10 68,10 22,82 3,82" fill="#ffffff" opacity="0.18" />
        {/* Frontão traseiro */}
        <rect x="1.5" y="1.5" width="97" height="8.5" fill="#9fb0bd" stroke="#64748b" strokeWidth="0.9" />
        {/* Escorredores simétricos */}
        <rect x="5.5" y="17" width="21.5" height="60" rx="3" fill="#c7d1da" stroke="#7f91a1" strokeWidth="1" />
        <rect x="73" y="17" width="21.5" height="60" rx="3" fill="#c7d1da" stroke="#7f91a1" strokeWidth="1" />
        {[25, 34, 43, 52, 61, 70].map(y => (
          <g key={y}>
            <path d={`M8.5 ${y}h15.5`} stroke="#5a6c7e" strokeWidth="1.3" strokeLinecap="round" />
            <path d={`M76 ${y}h15.5`} stroke="#5a6c7e" strokeWidth="1.3" strokeLinecap="round" />
          </g>
        ))}
        {/* Cuba centralizada com borda dupla e válvula */}
        <rect x="30.5" y="16" width="39" height="62" rx="6" fill="#eef3f7" stroke="#475569" strokeWidth="1.6" />
        <rect x="34.5" y="20" width="31" height="54" rx="4" fill="#dce5ed" stroke="#7c8f9f" strokeWidth="1" />
        <circle cx="50" cy="46" r="4.8" fill="#94a3b8" stroke="#334155" strokeWidth="1.2" />
        <circle cx="50" cy="46" r="1.8" fill="#334155" />
        {/* Torneira monocomando cromada */}
        <circle cx="50" cy="11" r="3.4" fill="#475569" />
        <path d="M43 11h7V34" fill="none" stroke="#1e293b" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M43.5 11h6.5V33" fill="none" stroke="#cbd5e1" strokeWidth="0.9" strokeLinecap="round" />
        {/* Faixa frontal 2 portas esquerda + 3 gavetas direita */}
        <rect x="2" y="86" width="63.5" height="12" fill={door} stroke={woodDark} strokeWidth="1" />
        <rect x="66.5" y="86" width="31.5" height="12" fill={door} stroke={woodDark} strokeWidth="1" />
        <path d="M33.8 86V98M66 86V98M2 86H98" stroke="#2c3746" strokeWidth="1.5" opacity="0.7" />
      </>;
    case 'paneleiro-vidro-50':
      return <>
        <rect x="1" y="1" width="98" height="98" rx="2" fill={wood} stroke={woodDark} strokeWidth="1.4" />
        <rect x="10" y="10" width="80" height="70" rx="2" fill={glass} fillOpacity="0.48" stroke={woodDark} strokeWidth="1.4" />
        <polygon points="12,12 58,12 12,56" fill="#ffffff" opacity="0.22" />
        <rect x="2" y="84" width="96" height="14" fill={door} stroke={woodDark} strokeWidth="1" />
        <path d="M2 84H98" stroke="#2c3746" strokeWidth="1.6" opacity="0.7" />
      </>;
    case 'cristaleira-65':
      return <>
        <rect x="1" y="1" width="98" height="98" rx="2" fill={wood} stroke={woodDark} strokeWidth="1.4" />
        <rect x="4" y="6" width="92" height="76" rx="2" fill={glass} fillOpacity="0.52" stroke="#8e8669" strokeWidth="2.4" />
        <polygon points="6,8 50,8 6,46" fill="#ffffff" opacity="0.18" />
        <path d="M50 6V82" stroke="#8e8669" strokeWidth="2" />
        <path d="M10 16h80M10 35h80M10 54h80M10 72h80" stroke="#fde68a" strokeWidth="1.5" strokeDasharray="3.5 2" />
        <rect x="2" y="85" width="96" height="13" fill={door} stroke={woodDark} strokeWidth="1" />
        <path d="M50 85V98M2 85H98" stroke="#2c3746" strokeWidth="1.5" opacity="0.7" />
      </>;
    case 'torre-quente-70':
      return <>
        <rect x="1" y="1" width="98" height="98" rx="2" fill={wood} stroke={woodDark} strokeWidth="1.4" />
        <rect x="10" y="11" width="80" height="67" rx="3" fill="#1e2530" stroke="#0f172a" strokeWidth="1.4" />
        <rect x="15" y="17" width="54" height="55" rx="2" fill="#6b4b26" stroke="#cbd5e1" strokeWidth="1.4" />
        <polygon points="16,18 46,18 16,48" fill="#fde68a" opacity="0.18" />
        <rect x="72" y="17" width="13" height="55" rx="1.5" fill="#111827" />
        <rect x="75" y="23" width="7" height="8" rx="1" fill="#34d399" />
        <rect x="2" y="85" width="96" height="13" fill={door} stroke={woodDark} strokeWidth="1" />
        <path d="M50 85V98M50 2V11M2 85H98" stroke="#2c3746" strokeWidth="1.5" opacity="0.7" />
      </>;
    case 'cozinha-6p-320':
      return <>
        {/* Paneleiro 50cm (0..15.6) */}
        <rect x="0.5" y="1" width="15.2" height="98" fill={wood} stroke={woodDark} strokeWidth="1" />
        <rect x="2" y="12" width="12" height="68" fill={glass} fillOpacity="0.45" />
        <rect x="1" y="86" width="14.2" height="12" fill={door} />
        {/* Balcão Pia 1,20m (15.7..53.2) — cuba centralizada em x=34.5 */}
        <rect x="15.8" y="1" width="37.4" height="98" fill="#d5dde4" stroke="#52657a" strokeWidth="1" />
        <rect x="27" y="14" width="15" height="62" rx="4" fill="#f3f6f8" stroke="#52657a" strokeWidth="1" />
        <path d="M34.5 6V30" stroke="#334155" strokeWidth="1.8" />
        <rect x="16" y="87" width="37" height="11" fill={door} />
        {/* Aéreo 1,20m sobreposto tracejado */}
        <rect x="16.2" y="2" width="36.6" height="58" fill={wood} fillOpacity="0.42"
          stroke={woodDark} strokeWidth="1.4" strokeDasharray="4 3" />
        {/* Balcão Cooktop 80cm (53.2..78.2) */}
        <rect x="53.3" y="1" width="24.8" height="98" fill={wood} stroke={woodDark} strokeWidth="1" />
        <rect x="56" y="12" width="19.5" height="66" rx="2.5" fill="#181e26" stroke="#0f172a" strokeWidth="1" />
        {[[61, 28, 3], [70.5, 28, 3], [61, 60, 3], [70.5, 60, 3], [65.7, 44, 3.6]].map(([cx, cy, r], i) => (
          <circle key={i} cx={cx} cy={cy} r={r} fill="#374151" stroke="#cbd5e1" strokeWidth="0.7" />
        ))}
        <rect x="53.5" y="87" width="24.4" height="11" fill={door} />
        {/* Torre Quente 70cm (78.2..100) */}
        <rect x="78.2" y="1" width="21.3" height="98" fill={wood} stroke={woodDark} strokeWidth="1" />
        <rect x="81" y="14" width="15.8" height="64" rx="2" fill="#232a33" />
        <rect x="83.5" y="28" width="10.8" height="36" fill="#5c4223" stroke="#d97706" strokeWidth="1" />
        <rect x="78.5" y="87" width="20.8" height="11" fill={door} />
      </>;
    case 'cozinha-12p-l':
      // Planta em L (3,55 × 3,10 m): fundo em y=0, ala direita em x=100 (espaço frontal-esquerdo vazio).
      return <>
        {/* Cristaleira 65cm c/ LED (x: 0..18.3, y: 0..17.1) */}
        <rect x="0.5" y="0.5" width="17.8" height="16.6" fill={wood} stroke={woodDark} strokeWidth="0.8" />
        <rect x="1.8" y="2.4" width="15.2" height="10.8" fill={glass} fillOpacity="0.48" stroke="#8e8669" strokeWidth="1.1" />
        <path d="M3.2 6h12.4M3.2 10h12.4" stroke="#fde68a" strokeWidth="0.7" strokeDasharray="2 1.2" />
        <rect x="1" y="14.2" width="16.8" height="2.6" fill={door} />
        {/* Paneleiro Vidro 50cm (x: 18.3..32.4, y: 0..16.8) */}
        <rect x="18.3" y="0.5" width="14.1" height="16.3" fill={wood} stroke={woodDark} strokeWidth="0.8" />
        <rect x="20" y="2.5" width="10.7" height="10.2" fill={glass} fillOpacity="0.45" />
        <rect x="18.8" y="13.9" width="13.1" height="2.6" fill={door} />
        {/* Balcão Pia 1,20m c/ cuba central + Aéreo 1,20m tracejado (x: 32.4..66.2, y: 0..17.1) */}
        <rect x="32.4" y="0.5" width="33.8" height="16.6" fill="#d5dde4" stroke="#52657a" strokeWidth="0.8" />
        <rect x="43" y="3.5" width="12.6" height="9.4" rx="2" fill="#f3f6f8" stroke="#52657a" strokeWidth="0.9" />
        <circle cx="49.3" cy="8.2" r="1.2" fill="#64748b" />
        <rect x="32.7" y="14.2" width="33.2" height="2.6" fill={door} />
        <rect x="32.8" y="0.8" width="33" height="9.8" fill={wood} fillOpacity="0.42"
          stroke={woodDark} strokeWidth="1" strokeDasharray="3.5 2.5" />
        {/* Balcão 40cm + Aéreo 40cm tracejado (x: 66.2..77.5, y: 0..17.1) */}
        <rect x="66.2" y="0.5" width="11.3" height="16.6" fill={wood} stroke={woodDark} strokeWidth="0.8" />
        <rect x="66.7" y="14.2" width="10.3" height="2.6" fill={door} />
        <rect x="66.5" y="0.8" width="10.7" height="9.9" fill={wood} fillOpacity="0.42"
          stroke={woodDark} strokeWidth="1" strokeDasharray="3.5 2.5" />
        {/* Canto Oblíquo 80×80cm (x: 77.5..99.5, y: 0..25.8) — chanfro 45° real e 2 portas no aéreo */}
        <path d="M77.5 0.5H99.5V25.8H84.6L77.5 17.1Z" fill={wood} stroke={woodDark} strokeWidth="1.1" />
        <path d="M77.5 0.5H99.5V25.8H90.5L77.5 10.6Z" fill={wood} fillOpacity="0.48"
          stroke={woodDark} strokeWidth="1" strokeDasharray="3.5 2.5" />
        <path d="M84 18.2L81.2 20.1" stroke="#32271d" strokeWidth="1.1" strokeLinecap="round" />
        <path d="M78.2 17L84.8 25" stroke={door} strokeWidth="2.2" strokeLinecap="round" />
        {/* 1) Balcão 2P 80cm SEM cooktop + Aéreo 2P 80cm tracejado (x: 84.6..99.5, y: 25.8..51.6) */}
        <rect x="84.6" y="25.8" width="14.9" height="25.8" fill={wood} stroke={woodDark} strokeWidth="0.8" />
        <rect x="84.9" y="26.2" width="2.4" height="25" fill={door} />
        <path d="M84.9 38.7H87.3" stroke={woodDark} strokeWidth="1" />
        <rect x="90.5" y="26.1" width="8.7" height="25.2" fill={wood} fillOpacity="0.46"
          stroke={woodDark} strokeWidth="1" strokeDasharray="3.5 2.5" />
        <path d="M90.5 38.7H99.2" stroke={woodDark} strokeWidth="0.9" strokeDasharray="3 2" />
        {/* 2) Balcão 2P 80cm COM cooktop + Aéreo Suggar/Geladeira c/ Depurador (x: 84.6..99.5, y: 51.6..77.4) */}
        <rect x="84.6" y="51.6" width="14.9" height="25.8" fill={wood} stroke={woodDark} strokeWidth="0.8" />
        <rect x="87.6" y="55.6" width="10.2" height="17.8" rx="1.4" fill="#181e26" />
        <circle cx="90.4" cy="60" r="1.6" fill="#4b5563" stroke="#cbd5e1" strokeWidth="0.4" />
        <circle cx="95" cy="60" r="1.6" fill="#4b5563" stroke="#cbd5e1" strokeWidth="0.4" />
        <circle cx="90.4" cy="69" r="1.6" fill="#4b5563" stroke="#cbd5e1" strokeWidth="0.4" />
        <circle cx="95" cy="69" r="1.6" fill="#4b5563" stroke="#cbd5e1" strokeWidth="0.4" />
        <circle cx="92.7" cy="64.5" r="1.9" fill="#4b5563" stroke="#cbd5e1" strokeWidth="0.4" />
        <rect x="84.9" y="52" width="2.4" height="25" fill={door} />
        <rect x="90.5" y="51.9" width="8.7" height="25.2" fill={wood} fillOpacity="0.42"
          stroke={woodDark} strokeWidth="1" strokeDasharray="3.5 2.5" />
        {/* 3) Torre Quente 70cm (x: 84.6..99.5, y: 77.4..99.5) */}
        <rect x="84.6" y="77.4" width="14.9" height="22.1" fill={wood} stroke={woodDark} strokeWidth="0.8" />
        <rect x="87.8" y="80.8" width="9.8" height="15.2" rx="1.2" fill="#232a33" />
        <rect x="89.4" y="83.4" width="6.6" height="10" fill="#5c4223" stroke="#d97706" strokeWidth="0.8" />
        <rect x="84.9" y="77.8" width="2.4" height="21.3" fill={door} />
      </>;
  }
}

// Desenho arquitetônico visto de cima (planta 2D), alinhado ao eixo de rotação da maquete 3D.
export function FurnitureSymbol({ kind, modelId }: { kind: Kind; modelId?: string }) {
  const florenca = parseFlorencaModelId(modelId);
  if (florenca) {
    return (
      <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible"
        stroke="#39495c" strokeWidth="1.05" strokeLinejoin="round" aria-hidden="true">
        {renderFlorencaSymbol(florenca)}
      </svg>
    );
  }
  const fabric = '#cfdbe6';
  const fabricMid = '#b3c4d4';
  const wood = '#d8be9e';
  const woodLight = '#ead6bc';
  const woodDark = '#997a58';
  const light = '#f8fafc';
  const ceramic = '#f4f7fa';
  const steel = '#cfd8e0';

  function symbol() {
    switch (kind) {
      case 'sofa':
      case 'armchair': {
        const n = kind === 'sofa' ? 3 : 1;
        const arm = n === 3 ? 8 : 15;
        const cushion = (100 - 2 * arm) / n;
        const seatFill = n === 3 ? fabric : '#dfc5a8';
        const backFill = n === 3 ? fabricMid : '#c9a682';
        const armFill = n === 3 ? '#c0cfdd' : '#d2b392';
        return <>
          <rect x="1.5" y="1.5" width="97" height="95" rx="6" fill={backFill} stroke="#4b5e73" strokeWidth="1.3" />
          {/* Assentos com sombra interna do encosto */}
          {Array.from({ length: n }, (_, i) => (
            <g key={i} transform={`translate(${arm + i * cushion} 0)`}>
              <rect x="0.8" y="28" width={cushion - 1.6} height="68" rx="5" fill={seatFill} stroke="#52657a" strokeWidth="1.1" />
              <rect x="2.2" y="30" width={cushion - 4.4} height="8" rx="2" fill="#1e293b" opacity="0.08" stroke="none" />
              <path d={`M4 90h${cushion - 8}`} stroke="#ffffff" strokeWidth="1.5" opacity="0.45" strokeLinecap="round" />
              {/* Almofada do encosto */}
              <rect x="0.8" y="7" width={cushion - 1.6} height="23" rx="6" fill={backFill} stroke="#4b5e73" strokeWidth="1.1" />
              <path d={`M5 13h${cushion - 10}`} stroke="#ffffff" strokeWidth="1.2" opacity="0.32" strokeLinecap="round" />
            </g>
          ))}
          {/* Braços estofados */}
          {[1.5, 98.5 - arm].map(x => (
            <g key={x}>
              <rect x={x} y="8" width={arm} height="89" rx="5" fill={armFill} stroke="#4b5e73" strokeWidth="1.2" />
              <path d={`M${x + arm / 2} 16V88`} stroke="#ffffff" strokeWidth="1.2" opacity="0.28" strokeLinecap="round" />
            </g>
          ))}
          {/* Almofadinhas decorativas em ângulo no sofá */}
          {n === 3 && <>
            <rect x="11" y="26" width="12" height="17" rx="3.5" fill="#ebc598" stroke="#9d7348" strokeWidth="1" transform="rotate(-18 17 34)" />
            <rect x="77" y="26" width="12" height="17" rx="3.5" fill="#f3efe6" stroke="#8d9aa8" strokeWidth="1" transform="rotate(18 83 34)" />
          </>}
        </>;
      }
      case 'sofaL':
        return <>
          <path d="M2 2H98V98H60V54H2Z" fill={fabricMid} stroke="#4b5e73" strokeWidth="1.3" />
          {/* Assentos horizontais */}
          <rect x="8" y="16" width="25.5" height="36" rx="4.5" fill={fabric} />
          <rect x="34.5" y="16" width="25.5" height="36" rx="4.5" fill={fabric} />
          <rect x="61" y="16" width="29" height="36" rx="4.5" fill={fabric} />
          {/* Chaise */}
          <rect x="61" y="53" width="29" height="43" rx="4.5" fill="#d9e4ee" />
          <path d="M65 89H86" stroke="#ffffff" strokeWidth="1.4" opacity="0.45" />
          {/* Encosto e braços */}
          <rect x="2" y="2" width="96" height="13" rx="4" fill="#bac9d7" />
          <rect x="90" y="15" width="8" height="83" rx="3.5" fill="#bac9d7" />
          <rect x="2" y="15" width="6" height="39" rx="3" fill="#bac9d7" />
          {/* Almofada no canto */}
          <rect x="76" y="17" width="12" height="12" rx="3" fill="#ebc598" stroke="#9d7348" strokeWidth="0.9" transform="rotate(15 82 23)" />
        </>;
      case 'puff':
        return <>
          <rect x="6" y="6" width="88" height="88" rx="24" fill="#dec4a8" stroke="#7d5b3b" strokeWidth="1.3" />
          <rect x="14" y="14" width="72" height="72" rx="18" fill="#ead4bc" stroke="#a6835f" strokeWidth="1" strokeDasharray="4 2.5" />
          <path d="M26 26L74 74M74 26L26 74" stroke="#b99772" strokeWidth="0.8" opacity="0.55" />
          <circle cx="50" cy="50" r="4.5" fill="#b48a60" stroke="#7d5b3b" strokeWidth="1" />
        </>;
      case 'bed':
      case 'singleBed':
      case 'bunkBed': {
        const single = kind !== 'bed';
        return <>
          {/* Base + Cabeceira de madeira */}
          <rect x="1" y="1" width="98" height="98" rx="3" fill="#9a7254" stroke="#5e412d" strokeWidth="1.3" />
          <rect x="2.5" y="2" width="95" height="6.5" rx="1.5" fill="#7a563d" stroke="none" />
          {/* Colchão */}
          <rect x="4" y="9" width="92" height="88" rx="3.5" fill={light} stroke="#8c9aa6" strokeWidth="1.1" />
          {/* Travesseiros volumétricos */}
          {(single ? [20] : [8, 53]).map(x => (
            <g key={x}>
              <rect x={x} y="12" width={single ? 60 : 39} height="17" rx="5" fill="#ffffff" stroke="#9aa8b8" strokeWidth="1.1" />
              <path d={`M${x + 6} 20.5h${(single ? 60 : 39) - 12}`} stroke="#cbd5e1" strokeWidth="1.1" strokeLinecap="round" />
            </g>
          ))}
          {/* Edredom + dobra superior com matelassê */}
          <path d="M4.5 34H95.5V93.5Q95.5 96.5 92 96.5H8Q4.5 96.5 4.5 93.5Z" fill="#9cb5ad" stroke="#5d7972" strokeWidth="1.1" />
          <rect x="4.5" y="34" width="91" height="9" fill="#dce7e3" stroke="#7b968e" strokeWidth="0.9" />
          <path d="M6 54H94M6 68H94M6 82H94" stroke="#7b968e" strokeWidth="0.8" opacity="0.55" />
          {/* Peseira / dobra diagonal charmosa */}
          <path d="M95.5 34L76 52V34Z" fill="#f2f6f4" stroke="#7b968e" strokeWidth="0.9" />
          {kind === 'bunkBed' && (
            <g stroke="#4b3626" strokeWidth="2.2">
              <path d="M87 52v36M95 52v36M87 60h8M87 70h8M87 80h8" />
            </g>
          )}
        </>;
      }
      case 'crib':
        return <>
          <rect x="2" y="2" width="96" height="96" rx="4" fill={wood} stroke={woodDark} strokeWidth="1.4" />
          <rect x="9" y="9" width="82" height="82" rx="3" fill={light} stroke="#9aa8b8" strokeWidth="1" />
          <rect x="20" y="13" width="60" height="16" rx="5" fill="#ffffff" stroke="#b0becb" strokeWidth="1" />
          <rect x="11" y="34" width="78" height="53" rx="3" fill="#c9dce9" stroke="#85a2b8" strokeWidth="1" />
          <path d="M12 46H88M12 60H88M12 74H88" stroke="#9db7ca" strokeWidth="0.8" />
          {[12, 27, 42, 57, 72, 87].map(x => (
            <g key={x} stroke={woodDark} strokeWidth="1.6">
              <path d={`M${x} 2v7M${x} 91v7`} />
            </g>
          ))}
        </>;
      case 'table':
      case 'coffee':
      case 'sideTable':
        return <>
          <rect x="1.5" y="2" width="97" height="96" rx={kind === 'sideTable' ? 18 : 5} fill={wood} stroke={woodDark} strokeWidth="1.4" />
          <rect x="6" y="7" width="88" height="86" rx={kind === 'sideTable' ? 14 : 3} fill={woodLight} fillOpacity="0.4" stroke="#b39472" strokeWidth="0.9" />
          <path d="M10 26H90M10 50H90M10 74H90" stroke={woodDark} strokeWidth="0.7" opacity="0.22" />
          {kind === 'coffee' && (
            <g>
              <rect x="16" y="22" width="32" height="54" rx="2.5" fill="#e9e2d6" stroke="#9d8d79" strokeWidth="0.9" transform="rotate(6 32 49)" />
              <rect x="20" y="27" width="24" height="36" rx="1.5" fill="#3a4c63" stroke="#1e293b" strokeWidth="0.9" transform="rotate(6 32 45)" />
              <path d="M24 36h14M24 42h9" stroke="#cbd5e1" strokeWidth="1.2" transform="rotate(6 32 45)" />
              <circle cx="71" cy="52" r="11" fill="#f7f9fa" stroke="#8e9dad" strokeWidth="1" />
              <circle cx="71" cy="52" r="6" fill="#d9e2ea" stroke="none" />
            </g>
          )}
        </>;
      case 'roundTable':
        return <>
          <circle cx="50" cy="50" r="47.5" fill={wood} stroke={woodDark} strokeWidth="1.4" />
          <circle cx="50" cy="50" r="41" fill={woodLight} fillOpacity="0.38" stroke="#b39472" strokeWidth="0.9" />
          <path d="M14 36H86M10 50H90M14 64H86" stroke={woodDark} strokeWidth="0.7" opacity="0.22" />
          <circle cx="50" cy="50" r="9" fill="none" stroke={woodDark} strokeWidth="0.8" strokeDasharray="3 3" opacity="0.45" />
        </>;
      case 'chair':
        return <>
          <rect x="10" y="16" width="80" height="78" rx="16" fill={fabric} stroke="#4b5e73" strokeWidth="1.3" />
          <rect x="16" y="24" width="68" height="62" rx="12" fill="#dfe8f0" stroke="#9aaab8" strokeWidth="0.8" />
          <path d="M6 12Q50 0 94 12V28Q50 18 6 28Z" fill={fabricMid} stroke="#4b5e73" strokeWidth="1.3" />
          <path d="M16 14Q50 7 84 14" fill="none" stroke="#ffffff" strokeWidth="1.2" opacity="0.38" />
        </>;
      case 'stool':
        return <>
          <circle cx="50" cy="50" r="42" fill={wood} stroke={woodDark} strokeWidth="1.4" />
          <circle cx="50" cy="50" r="32" fill={woodLight} stroke="#b39472" strokeWidth="1" />
          <circle cx="50" cy="50" r="10" fill="none" stroke={woodDark} strokeWidth="0.8" opacity="0.35" />
        </>;
      case 'officeChair':
        return <>
          {/* Base estrelada 5 pontas */}
          <path d="M50 6V94M10 34L90 66M10 66L90 34" stroke="#526273" strokeWidth="3.2" strokeLinecap="round" />
          <rect x="16" y="20" width="68" height="62" rx="15" fill="#4f6178" stroke="#1e293b" strokeWidth="1.3" />
          <rect x="22" y="28" width="56" height="48" rx="10" fill="#64778f" stroke="none" />
          <rect x="14" y="8" width="72" height="19" rx="8" fill="#334155" stroke="#1e293b" strokeWidth="1.3" />
          <rect x="7" y="28" width="10" height="44" rx="4.5" fill="#334155" stroke="#1e293b" strokeWidth="1.1" />
          <rect x="83" y="28" width="10" height="44" rx="4.5" fill="#334155" stroke="#1e293b" strokeWidth="1.1" />
        </>;
      case 'desk':
        return <>
          <rect x="1" y="2" width="98" height="96" rx="2.5" fill={wood} stroke={woodDark} strokeWidth="1.4" />
          <path d="M4 18H96M4 76H96" stroke={woodDark} strokeWidth="0.7" opacity="0.24" />
          <rect x="34" y="22" width="32" height="42" rx="3" fill="#64748b" stroke="#334155" strokeWidth="1" />
          {/* TV vista de cima */}
          <rect x="9" y="34" width="82" height="14" rx="2" fill="#1e293b" stroke="#0f172a" strokeWidth="1.2" />
          <path d="M13 38H87" stroke="#64748b" strokeWidth="1.4" opacity="0.6" />
          {/* Frentes do rack */}
          <rect x="2" y="87" width="96" height="10" fill="#f0ece3" stroke={woodDark} strokeWidth="0.9" />
          <path d="M33 87v10M67 87v10" stroke={woodDark} strokeWidth="1.1" />
        </>;
      case 'workDesk':
        return <>
          <rect x="1" y="2" width="98" height="96" rx="3" fill={wood} stroke={woodDark} strokeWidth="1.4" />
          <path d="M5 24H95M5 54H95M5 82H95" stroke={woodDark} strokeWidth="0.7" opacity="0.22" />
          {/* Monitor + base */}
          <rect x="42" y="18" width="16" height="16" rx="2" fill="#64748b" />
          <rect x="22" y="10" width="56" height="12" rx="2.5" fill="#1e293b" stroke="#0f172a" strokeWidth="1.1" />
          {/* Teclado + Mousepad + Mouse */}
          <rect x="28" y="46" width="40" height="18" rx="2.5" fill="#f1f5f9" stroke="#64748b" strokeWidth="1" />
          <path d="M32 52h32M32 57h28M36 61h20" stroke="#94a3b8" strokeWidth="1.3" />
          <rect x="72" y="43" width="18" height="24" rx="3" fill="#475569" opacity="0.28" stroke="none" />
          <rect x="76" y="48" width="10" height="14" rx="4.5" fill="#e2e8f0" stroke="#475569" strokeWidth="1" />
          {/* Caderno à esquerda */}
          <rect x="8" y="42" width="15" height="24" rx="1.5" fill="#ffffff" stroke="#94a3b8" strokeWidth="0.9" transform="rotate(-6 15 54)" />
        </>;
      case 'vanity':
        return <>
          <rect x="1" y="2" width="98" height="96" rx="3" fill="#f2ede4" stroke="#8f7e6a" strokeWidth="1.4" />
          <rect x="20" y="5" width="60" height="10" rx="2" fill="#b7d8eb" stroke="#52657a" strokeWidth="1.1" />
          <circle cx="82" cy="40" r="10" fill="#ffffff" stroke="#8f7e6a" strokeWidth="1" />
          <rect x="10" y="26" width="22" height="30" rx="2" fill="#e7dfd3" stroke="#a69580" strokeWidth="0.9" />
          <rect x="2" y="85" width="96" height="12" fill="#e5ddd0" stroke="#8f7e6a" strokeWidth="1" />
          <path d="M34 85v12M66 85v12" stroke="#8f7e6a" strokeWidth="1.2" />
        </>;
      case 'sideboard':
      case 'dresser':
      case 'nightstand':
        return <>
          <rect x="1" y="1" width="98" height="98" rx="2.5" fill={wood} stroke={woodDark} strokeWidth="1.4" />
          <path d="M5 24H95M5 54H95" stroke={woodDark} strokeWidth="0.7" opacity="0.22" />
          <rect x="2" y="83" width="96" height="15" fill="#f0ece3" stroke={woodDark} strokeWidth="1" />
          <path d="M2 83H98" stroke="#425268" strokeWidth="1.4" />
          {kind === 'sideboard' && <>
            <path d="M33 83v15M67 83v15" stroke={woodDark} strokeWidth="1.2" />
            <path d="M12 91h10M45 91h10M78 91h10" stroke="#5e412d" strokeWidth="1.8" strokeLinecap="round" />
          </>}
          {kind === 'dresser' && <>
            <path d="M50 83v15" stroke={woodDark} strokeWidth="1.2" />
            <path d="M20 91h12M68 91h12" stroke="#5e412d" strokeWidth="1.8" strokeLinecap="round" />
          </>}
          {kind === 'nightstand' && <path d="M36 91h28" stroke="#5e412d" strokeWidth="1.8" strokeLinecap="round" />}
        </>;
      case 'bookshelf':
        return <>
          <rect x="1" y="1" width="98" height="98" rx="2" fill={wood} stroke={woodDark} strokeWidth="1.4" />
          <rect x="5" y="7" width="90" height="86" fill="#ebe3d5" stroke="#a69076" strokeWidth="0.9" />
          <rect x="8" y="12" width="12" height="76" rx="1" fill="#6d8ea8" />
          <rect x="22" y="16" width="9" height="72" rx="1" fill="#c98e59" />
          <rect x="33" y="10" width="13" height="78" rx="1" fill="#8ca389" />
          <rect x="49" y="15" width="11" height="73" rx="1" fill="#d4b072" />
          <rect x="63" y="12" width="13" height="76" rx="1" fill="#7c8da6" />
          <rect x="79" y="17" width="11" height="71" rx="1" fill="#be8474" />
        </>;
      case 'wardrobe':
        return <>
          <rect x="1" y="1" width="98" height="98" rx="2" fill="#d9cebf" stroke="#6f6253" strokeWidth="1.4" />
          <path d="M5 14L31 80M36 14L64 80M69 14L95 80" stroke="#afa190" strokeWidth="1" strokeDasharray="5 4" />
          <rect x="2" y="85" width="96" height="13" fill="#f4f0e8" stroke="#7d6e5d" strokeWidth="1" />
          <path d="M33 2V98M67 2V98M2 85H98" stroke="#6f6253" strokeWidth="1.3" />
          <path d="M26 91h14M60 91h14" stroke="#475569" strokeWidth="1.8" strokeLinecap="round" />
        </>;
      case 'cabinet':
        return <>
          <rect x="1" y="1" width="98" height="98" rx="2" fill={wood} stroke={woodDark} strokeWidth="1.4" />
          <path d="M4 22H96M4 54H96" stroke={woodDark} strokeWidth="0.7" opacity="0.24" />
          <rect x="2" y="84" width="96" height="14" fill="#f3efe7" stroke={woodDark} strokeWidth="1" />
          <path d="M50 84V98M2 84H98" stroke="#475569" strokeWidth="1.4" />
          <path d="M42 91h4M54 91h4" stroke="#334155" strokeWidth="1.8" strokeLinecap="round" />
        </>;
      case 'island':
        return <>
          <rect x="1" y="1" width="98" height="98" rx="3" fill="#eceff2" stroke="#5b6d80" strokeWidth="1.4" />
          <path d="M12 18L44 42M54 24L88 58M18 68L58 84" stroke="#cbd5e1" strokeWidth="1.1" opacity="0.7" />
          <rect x="6" y="6" width="88" height="88" rx="2" fill="none" stroke="#94a3b8" strokeWidth="1" />
          <path d="M6 70H94" stroke="#64748b" strokeWidth="1.2" strokeDasharray="5 3" />
        </>;
      case 'fridge':
        return <>
          <rect x="2" y="2" width="96" height="96" rx="5" fill={steel} stroke="#52657a" strokeWidth="1.4" />
          <polygon points="4,4 66,4 4,62" fill="#ffffff" opacity="0.26" />
          <rect x="3" y="82" width="94" height="15" rx="2" fill="#b8c4cf" stroke="#52657a" strokeWidth="1" />
          <path d="M50 2V97M2 82H98" stroke="#64748b" strokeWidth="1.2" />
          <path d="M38 89v9M62 89v9" stroke="#334155" strokeWidth="3" strokeLinecap="round" />
        </>;
      case 'sink':
        return <>
          <rect x="1" y="1" width="98" height="98" rx="2" fill="#d8dfe5" stroke="#52657a" strokeWidth="1.4" />
          <rect x="1.5" y="1.5" width="97" height="8" fill="#a7b7c4" />
          <rect x="10" y="14" width="56" height="72" rx="8" fill={light} stroke="#475569" strokeWidth="1.5" />
          <rect x="14" y="18" width="48" height="64" rx="5" fill="#e4ecf2" stroke="#94a3b8" strokeWidth="0.9" />
          <circle cx="38" cy="48" r="5" fill="#94a3b8" stroke="#334155" strokeWidth="1.1" />
          <circle cx="38" cy="11" r="3.4" fill="#475569" />
          <path d="M38 11V34" stroke="#1e293b" strokeWidth="2.6" strokeLinecap="round" />
          {[73, 79, 85, 91].map(x => (
            <path key={x} d={`M${x} 18v64`} stroke="#64748b" strokeWidth="1.3" strokeLinecap="round" />
          ))}
        </>;
      case 'stove':
        return <>
          <rect x="1" y="1" width="98" height="98" rx="4" fill={steel} stroke="#475569" strokeWidth="1.4" />
          <rect x="6" y="7" width="88" height="73" rx="3" fill="#e2e8f0" stroke="#64748b" strokeWidth="1" />
          {[26, 74].map(x => [25, 62].map(y => (
            <g key={x + '-' + y}>
              <circle cx={x} cy={y} r="15" fill="#334155" stroke="#1e293b" strokeWidth="1.2" />
              <circle cx={x} cy={y} r="8" fill="#64748b" stroke="#cbd5e1" strokeWidth="0.9" />
              <path d={`M${x - 17} ${y}H${x + 17}M${x} ${y - 17}V${y + 17}`} stroke="#0f172a" strokeWidth="1.6" />
            </g>
          )))}
          <rect x="2" y="83" width="96" height="15" rx="2" fill="#334155" stroke="#1e293b" strokeWidth="1" />
          {[20, 35, 50, 65, 80].map(x => <circle key={x} cx={x} cy="90.5" r="3" fill="#e2e8f0" />)}
        </>;
      case 'cooktop':
        return <>
          <rect x="1.5" y="1.5" width="97" height="97" rx="5" fill="#171d26" stroke="#0b0f16" strokeWidth="1.8" />
          <polygon points="4,4 58,4 4,56" fill="#ffffff" opacity="0.09" />
          {[[22, 26, 11.5], [78, 26, 10.5], [22, 67, 10.5], [78, 67, 9.5], [50, 46, 13.5]].map(([cx, cy, r], i) => (
            <g key={i}>
              <circle cx={cx} cy={cy} r={r} fill="#2d3748" stroke="#94a3b8" strokeWidth="1.3" />
              <circle cx={cx} cy={cy} r={r * 0.45} fill="#0f172a" stroke="#e2e8f0" strokeWidth="0.9" />
              <path d={`M${cx - r - 2.5} ${cy}H${cx + r + 2.5}M${cx} ${cy - r - 2.5}V${cy + r + 2.5}`}
                stroke="#0b0f16" strokeWidth="1.8" />
            </g>
          ))}
          {[24, 37, 50, 63, 76].map(x => (
            <g key={x}>
              <circle cx={x} cy="90" r="3.6" fill="#cbd5e1" stroke="#334155" strokeWidth="1" />
              <circle cx={x} cy="90" r="1.8" fill="#1e293b" />
            </g>
          ))}
        </>;
      case 'rangeHood':
        return <>
          <rect x="2" y="2" width="96" height="82" rx="3" fill="#f8fafc" fillOpacity="0.82"
            stroke="#475569" strokeWidth="2" strokeDasharray="6 3" />
          {/* Duas grades metálicas perfuradas */}
          <rect x="8" y="12" width="38" height="60" rx="2" fill="#cbd5e1" fillOpacity="0.62" stroke="#64748b" strokeWidth="1" />
          <rect x="54" y="12" width="38" height="60" rx="2" fill="#cbd5e1" fillOpacity="0.62" stroke="#64748b" strokeWidth="1" />
          <path d="M12 24h30M12 38h30M12 52h30M58 24h30M58 38h30M58 52h30" stroke="#94a3b8" strokeWidth="0.9" />
          {/* Aba defletora de vidro fumê frontal + botões */}
          <rect x="5" y="84" width="90" height="13" rx="2" fill="#94b0c2" fillOpacity="0.45" stroke="#475569" strokeWidth="1.4" />
          <path d="M34 90h32" stroke="#1e293b" strokeWidth="2.2" strokeLinecap="round" />
        </>;
      case 'electricOven':
        return <>
          <rect x="2" y="2" width="96" height="90" rx="4" fill="#334155" stroke="#0f172a" strokeWidth="1.6" />
          <rect x="6" y="8" width="88" height="72" rx="2" fill="#cbd5e1" fillOpacity="0.22" stroke="#94a3b8" strokeWidth="0.9" />
          {/* Frente inox escovado + puxador frontal + painel direito */}
          <rect x="3" y="84" width="73" height="12" rx="2" fill="#cbd5e1" stroke="#475569" strokeWidth="1.1" />
          <rect x="10" y="92" width="58" height="5" rx="1.5" fill="#f8fafc" stroke="#475569" strokeWidth="0.9" />
          <rect x="78" y="84" width="19" height="12" rx="2" fill="#1e293b" />
          <rect x="82" y="87.5" width="11" height="4.5" rx="1" fill="#34d399" />
        </>;
      case 'microwave':
        return <>
          <rect x="2" y="4" width="96" height="86" rx="4" fill="#1e293b" stroke="#0b0f16" strokeWidth="1.6" />
          <rect x="7" y="10" width="86" height="70" rx="2" fill="#334155" fillOpacity="0.65" stroke="#64748b" strokeWidth="0.9" />
          {/* Frente vidro preto espelhado + painel direito com LED */}
          <rect x="3" y="84" width="72" height="12" rx="2" fill="#0f172a" stroke="#94a3b8" strokeWidth="1" />
          <rect x="77" y="84" width="20" height="12" rx="2" fill="#111827" stroke="#94a3b8" strokeWidth="0.8" />
          <rect x="81" y="87.5" width="11" height="4.5" rx="1" fill="#34d399" />
        </>;
      case 'inoxSink':
        return <>
          {/* Tampo de aço inox com frontão traseiro */}
          <rect x="1.5" y="1.5" width="97" height="97" rx="3" fill="#dce3ea" stroke="#52657a" strokeWidth="1.6" />
          <rect x="2" y="2" width="96" height="8" rx="1" fill="#9fb0bd" stroke="#52657a" strokeWidth="0.9" />
          {/* Escorredores laterais frisos simétricos */}
          {[22, 32, 42, 52, 62, 72].map(y => (
            <path key={y} d={`M7 ${y}H27M73 ${y}H93`} stroke="#7c8f9f" strokeWidth="1.4" strokeLinecap="round" />
          ))}
          {/* Cuba centralizada + ralo + torneira monocomando */}
          <rect x="31" y="18" width="38" height="66" rx="5" fill="#9fb2c2" stroke="#475569" strokeWidth="1.5" />
          <circle cx="50" cy="51" r="4.8" fill="#475569" stroke="#e2e8f0" strokeWidth="1.2" />
          <circle cx="50" cy="11" r="3.6" fill="#f8fafc" stroke="#334155" strokeWidth="1.2" />
          <path d="M50 11V29" stroke="#475569" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M50 11V29" stroke="#e2e8f0" strokeWidth="1.2" strokeLinecap="round" />
        </>;
      case 'washer':
        return <>
          <rect x="2" y="2" width="96" height="94" rx="4" fill={ceramic} stroke="#52657a" strokeWidth="1.4" />
          <rect x="3" y="3" width="94" height="19" rx="3" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="0.9" />
          <rect x="10" y="7" width="24" height="11" rx="2" fill="#ffffff" stroke="#94a3b8" strokeWidth="0.8" />
          <circle cx="50" cy="12.5" r="5" fill="#cbd5e1" stroke="#475569" strokeWidth="1" />
          <circle cx="76" cy="12.5" r="3.5" fill="#334155" />
          <circle cx="50" cy="56" r="24" fill="#d3e3ee" stroke="#64748b" strokeWidth="1.2" />
          <circle cx="50" cy="56" r="15" fill="none" stroke="#859eb2" strokeWidth="1.1" strokeDasharray="4 3" />
          {/* Borda saliente da porta frontal */}
          <rect x="24" y="92" width="52" height="6" rx="2.5" fill="#94a3b8" stroke="#475569" strokeWidth="1" />
        </>;
      case 'laundryTub':
        return <>
          <rect x="2" y="2" width="96" height="96" rx="5" fill="#e2e8f0" stroke="#52657a" strokeWidth="1.4" />
          <rect x="11" y="13" width="78" height="74" rx="9" fill={ceramic} stroke="#64748b" strokeWidth="1.2" />
          <path d="M16 44h68M16 55h68M16 66h68M16 76h68" stroke="#9fb0bd" strokeWidth="1.4" />
          <circle cx="50" cy="27" r="5.5" fill="#94a3b8" stroke="#334155" strokeWidth="1.1" />
          <path d="M50 4V19" stroke="#334155" strokeWidth="2.4" strokeLinecap="round" />
        </>;
      case 'toilet':
        return <>
          <rect x="6" y="2" width="88" height="27" rx="5" fill={ceramic} stroke="#52657a" strokeWidth="1.4" />
          <circle cx="50" cy="15.5" r="4.5" fill="#cbd5e1" stroke="#475569" strokeWidth="1" />
          <ellipse cx="50" cy="60" rx="40" ry="38" fill={ceramic} stroke="#52657a" strokeWidth="1.4" />
          <ellipse cx="50" cy="62" rx="29" ry="27" fill="#e6edf3" stroke="#7c8f9f" strokeWidth="1.1" />
          <ellipse cx="50" cy="64" rx="18" ry="17" fill="#d3e3ee" stroke="#94a3b8" strokeWidth="0.9" />
        </>;
      case 'bathSink':
        return <>
          <rect x="2" y="2" width="96" height="96" rx="4" fill={wood} stroke={woodDark} strokeWidth="1.4" />
          <ellipse cx="50" cy="54" rx="35" ry="29" fill={ceramic} stroke="#475569" strokeWidth="1.5" />
          <ellipse cx="50" cy="55" rx="26" ry="20" fill="#e6eef5" stroke="#94a3b8" strokeWidth="0.9" />
          <circle cx="50" cy="50" r="4.8" fill="#94a3b8" stroke="#334155" strokeWidth="1" />
          <circle cx="50" cy="12" r="3.5" fill="#475569" />
          <path d="M50 12V32" stroke="#1e293b" strokeWidth="2.6" strokeLinecap="round" />
        </>;
      case 'shower':
        return <>
          <rect x="2" y="2" width="96" height="96" rx="3" fill="#e6f2f8" stroke="#475569" strokeWidth="1.5" />
          <path d="M4 4L96 96M96 4L4 96" stroke="#a6c3d4" strokeWidth="1" />
          <circle cx="50" cy="50" r="7" fill="#f8fafc" stroke="#475569" strokeWidth="1.3" />
          <circle cx="50" cy="50" r="3" fill="#64748b" />
          <circle cx="22" cy="22" r="9.5" fill="#b7d7ea" stroke="#475569" strokeWidth="1.2" />
          <path d="M4 96H96" stroke="#0284c7" strokeWidth="2.4" opacity="0.55" />
        </>;
      case 'bathtub':
        return <>
          <rect x="2" y="2" width="96" height="96" rx="10" fill={ceramic} stroke="#52657a" strokeWidth="1.5" />
          <rect x="10" y="12" width="80" height="76" rx="26" fill="#d3e9f6" stroke="#64748b" strokeWidth="1.3" />
          <rect x="16" y="18" width="68" height="64" rx="21" fill="#e6f4fc" stroke="#9ac3da" strokeWidth="0.9" />
          <circle cx="25" cy="50" r="5" fill="#94a3b8" stroke="#334155" strokeWidth="1.1" />
          <path d="M8 50h12" stroke="#334155" strokeWidth="2.4" strokeLinecap="round" />
        </>;
      case 'rug':
        return <>
          <rect x="4" y="2" width="92" height="96" rx="2" fill="#e7dfd2" stroke="#9e8f7b" strokeWidth="1.3" />
          <rect x="11" y="9" width="78" height="82" fill="none" stroke="#b5a692" strokeWidth="1.1" strokeDasharray="5 3" />
          <rect x="20" y="18" width="60" height="64" fill="#dfd5c5" fillOpacity="0.6" stroke="#c3b49e" strokeWidth="0.8" />
          {/* Franjas laterais delicadas */}
          {[10, 20, 30, 40, 50, 60, 70, 80, 90].map(y => (
            <path key={y} d={`M1 ${y}h3M96 ${y}h3`} stroke="#8e7f6b" strokeWidth="1.2" />
          ))}
        </>;
      case 'person':
        return <g strokeWidth="1.4">
          <path d="M23 54L28 91M75 54L71 80" stroke="#513728" strokeWidth="16" strokeLinecap="round" />
          <path d="M11 54L17 75M89 54L83 75" stroke="#ba805a" strokeWidth="11" strokeLinecap="round" />
          <rect x="2" y="17" width="96" height="47" rx="22" fill="#24232a" />
          <ellipse cx="50" cy="42" rx="29" ry="39" fill="#6d5140" stroke="#36291e" />
          <ellipse cx="50" cy="41" rx="15" ry="25" fill="#4b3323" stroke="#36291e" />
        </g>;
      case 'plant':
        return <>
          <circle cx="50" cy="50" r="35" fill="#d4bfac" stroke="#8a725c" strokeWidth="1.3" />
          <circle cx="50" cy="50" r="27" fill="#5b4636" stroke="none" />
          {Array.from({ length: 10 }, (_, i) => (
            <g key={i} transform={`rotate(${i * 36} 50 50)`} stroke="#2f523a" strokeWidth="0.9">
              <path d="M50 50Q24 26 48 3Q72 20 50 50Z" fill={i % 2 ? '#4d7c58' : '#7ea87b'} />
              <path d="M50 50L48 16" stroke="#2f523a" strokeWidth="0.8" opacity="0.7" />
            </g>
          ))}
          <circle cx="50" cy="50" r="6" fill="#3a6345" stroke="none" />
        </>;
      case 'pillar':
        return <>
          <rect x="2" y="2" width="96" height="96" fill="#3b495e" stroke="#1e293b" strokeWidth="3" />
          <path d="M4 4L96 96M96 4L4 96" stroke="#94a3b8" strokeWidth="2.4" />
        </>;
      case 'stairs':
        return <>
          <rect x="2" y="2" width="96" height="96" fill="#ece6db" stroke="#425268" strokeWidth="2" />
          {Array.from({ length: 9 }, (_, i) => (
            <path key={i} d={`M2 ${(i + 1) * 10}H98`} stroke="#7a8899" strokeWidth="1.4" />
          ))}
          <path d="M4 2V98M96 2V98" stroke="#7a563d" strokeWidth="3" />
          <path d="M50 92V14M38 26L50 12L62 26" fill="none" stroke="#2469e6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </>;
    }
  }
  return <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible"
    stroke="#39495c" strokeWidth="1.05" strokeLinejoin="round" aria-hidden="true">
    {symbol()}
  </svg>;
}
