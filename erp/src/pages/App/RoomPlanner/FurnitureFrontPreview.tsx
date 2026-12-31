import type { Kind } from './plan';
import { RODRIGO } from './personModel';
import { parseFlorencaModelId, type ParsedFlorencaModel } from './florencaCatalog';

function FlorencaFront({ parsed }: { parsed: ParsedFlorencaModel }) {
  const { module: spec, palette } = parsed;
  const wood = palette.woodHex;
  const woodDark = palette.woodDarkHex;
  const woodLight = palette.woodLightHex;
  const door = palette.doorHex;
  const foot = palette.footHex;
  const glass = palette.glassHex;
  const isGloss = palette.id === 'canary';

  function lowerDoorRect(x: number, y: number, w: number, h: number, key?: string | number) {
    return (
      <g key={key}>
        <rect x={x} y={y} width={w} height={h} rx="0.8" fill={door} stroke="#5a6573" strokeWidth="0.7" />
        {/* Cava chanfrada escura no topo da porta */}
        <path d={`M${x + 0.6} ${y + 0.7}H${x + w - 0.6}`} stroke="#3d4652" strokeWidth="1.2" opacity="0.55" />
        {isGloss && (
          <path
            d={`M${x + 1} ${y + 1}H${x + w * 0.65}L${x + 1} ${y + h * 0.65}Z`}
            fill="#ffffff"
            opacity="0.32"
          />
        )}
      </g>
    );
  }

  function upperWoodDoor(x: number, y: number, w: number, h: number, horiz = false, key?: string | number) {
    return (
      <g key={key}>
        <rect x={x} y={y} width={w} height={h} rx="0.8" fill={wood} stroke={woodDark} strokeWidth="0.85" />
        {horiz ? (
          <>
            <path d={`M${x + 2} ${y + h * 0.34}h${w - 4}M${x + 2} ${y + h * 0.68}h${w - 4}`} stroke={woodDark} strokeWidth="0.55" opacity="0.38" />
          </>
        ) : (
          <path d={`M${x + w * 0.3} ${y + 1.5}v${h - 3}M${x + w * 0.68} ${y + 1.5}v${h - 3}`} stroke={woodDark} strokeWidth="0.55" opacity="0.35" />
        )}
        {/* Borda passante inferior */}
        <path d={`M${x + 0.6} ${y + h - 0.9}h${w - 1.2}`} stroke={woodLight} strokeWidth="0.9" opacity="0.75" />
      </g>
    );
  }

  function feet(x0: number, x1: number, yTop: number, footH: number, center = false) {
    const xs = center ? [x0 + 3, (x0 + x1) / 2, x1 - 3] : [x0 + 3, x1 - 3];
    return (
      <>
        {xs.map((fx, i) => (
          <g key={i}>
            <rect x={fx - 1.4} y={yTop} width="2.8" height={footH} rx="0.6" fill={foot} stroke="#5d5438" strokeWidth="0.5" />
            <rect x={fx - 1.9} y={yTop + footH - 1.1} width="3.8" height="1.1" rx="0.4" fill="#5d5438" />
          </g>
        ))}
      </>
    );
  }

  switch (spec.moduleId) {
    case 'aereo-40':
    case 'aereo-80':
    case 'aereo-120': {
      const doors = spec.moduleId === 'aereo-120' ? 3 : spec.moduleId === 'aereo-80' ? 2 : 1;
      const bw = doors === 3 ? 78 : doors === 2 ? 60 : 34;
      const bh = 38;
      const x0 = (112 - bw) / 2;
      const y0 = 18;
      const dw = (bw - 2 - (doors - 1) * 1.4) / doors;
      return (
        <g>
          {/* Sombra na parede */}
          <rect x={x0 + 2} y={y0 + 3} width={bw} height={bh} rx="1.5" fill="#2c3e55" opacity="0.16" />
          <rect x={x0 - 1} y={y0} width={bw + 2} height="3" rx="0.6" fill={woodDark} />
          <rect x={x0} y={y0 + 3} width={bw} height={bh - 5} fill={woodDark} />
          {Array.from({ length: doors }, (_, i) =>
            upperWoodDoor(x0 + 1 + i * (dw + 1.4), y0 + 3.2, dw, bh - 3.2, false, i),
          )}
          {/* Linha de piso sutil abaixo indicando ser módulo aéreo */}
          <path d="M18 76H94" stroke="#9aaabf" strokeWidth="1" strokeDasharray="3 3" />
        </g>
      );
    }
    case 'aereo-basculante-80':
      return (
        <g>
          <rect x="24" y="25" width="66" height="26" rx="1.5" fill="#2c3e55" opacity="0.16" />
          <rect x="21" y="22" width="70" height="3" rx="0.6" fill={woodDark} />
          {upperWoodDoor(22, 25.2, 68, 22.8, true)}
          {/* Indicação sutil de porta basculante para cima */}
          <path d="M46 39L56 32L66 39" fill="none" stroke="#ffffff" strokeWidth="1.2" opacity="0.55" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M18 76H94" stroke="#9aaabf" strokeWidth="1" strokeDasharray="3 3" />
        </g>
      );
    case 'aereo-canto':
      return (
        <g>
          <path d="M22 22L36 18H76L90 22V58L76 62H36L22 58Z" fill="#2c3e55" opacity="0.14" transform="translate(2 2)" />
          <polygon points="22,22 36,18 36,56 22,52" fill={woodDark} stroke={woodDark} strokeWidth="0.8" />
          <polygon points="76,18 90,22 90,52 76,56" fill={woodDark} stroke={woodDark} strokeWidth="0.8" />
          <rect x="35" y="16" width="42" height="3" fill={woodDark} />
          {upperWoodDoor(36, 19.2, 19.3, 39, false, 'l')}
          {upperWoodDoor(56.7, 19.2, 19.3, 39, false, 'r')}
          <path d="M18 76H94" stroke="#9aaabf" strokeWidth="1" strokeDasharray="3 3" />
        </g>
      );
    case 'balcao-40':
    case 'balcao-cooktop-80': {
      const doors = spec.moduleId === 'balcao-cooktop-80' ? 2 : 1;
      const bw = doors === 2 ? 60 : 34;
      const x0 = (112 - bw) / 2;
      const dw = (bw - 2 - (doors - 1) * 1.4) / doors;
      return (
        <g>
          <ellipse cx="56" cy="76" rx={bw * 0.56} ry="3" fill="#2c3e55" opacity="0.15" />
          {feet(x0 + 1, x0 + bw - 1, 66, 9)}
          <rect x={x0} y="23" width={bw} height="43" fill={woodDark} />
          {/* Travessa amadeirada sob o tampo */}
          <rect x={x0 + 1} y="23.5" width={bw - 2} height="2.6" fill={wood} />
          {Array.from({ length: doors }, (_, i) =>
            lowerDoorRect(x0 + 1 + i * (dw + 1.4), 26.5, dw, 38.5, i),
          )}
          {/* Tampo amadeirado saliente */}
          <rect x={x0 - 2} y="19.5" width={bw + 4} height="4" rx="0.8" fill={wood} stroke={woodDark} strokeWidth="0.9" />
          <path d={`M${x0 - 1} 20.5H${x0 + bw + 1}`} stroke={woodLight} strokeWidth="0.9" opacity="0.7" />
        </g>
      );
    }
    case 'balcao-canto':
      return (
        <g>
          <ellipse cx="56" cy="76" rx="36" ry="3.2" fill="#2c3e55" opacity="0.15" />
          {feet(25, 87, 66, 9, true)}
          <polygon points="22,26 36,23 36,66 22,63" fill={woodDark} />
          <polygon points="76,23 90,26 90,63 76,66" fill={woodDark} />
          <rect x="36" y="23" width="40" height="43" fill={woodDark} />
          <rect x="36.8" y="23.5" width="38.4" height="2.5" fill={wood} />
          {lowerDoorRect(37, 26.5, 38, 38.5)}
          <polygon points="20,23 35,19.5 77,19.5 92,23 92,26.5 77,23.5 35,23.5 20,26.5" fill={wood} stroke={woodDark} strokeWidth="0.9" />
        </g>
      );
    case 'balcao-pia-120':
      // Somente o móvel de madeira Florença (a Pia inox fica no catálogo geral como objeto separado).
      return (
        <g>
          <ellipse cx="56" cy="76" rx="44" ry="3" fill="#2c3e55" opacity="0.15" />
          {feet(15, 97, 66, 9, true)}
          {/* Corpo oco aberto em cima para encaixar a Pia inox */}
          <rect x="14" y="25.3" width="84" height="40.7" fill={woodDark} />
          <rect x="16" y="22.8" width="80" height="2.6" fill="#4f3d30" opacity="0.55" />
          <rect x="15" y="25.6" width="82" height="2.4" fill={wood} />
          {/* 2 portas esquerda */}
          {lowerDoorRect(15, 28.4, 26.2, 36.6, 'p1')}
          {lowerDoorRect(42.4, 28.4, 26.2, 36.6, 'p2')}
          {/* 3 gavetas direita com cavas */}
          {lowerDoorRect(70, 28.4, 27, 10.6, 'g1')}
          {lowerDoorRect(70, 41.3, 27, 10.6, 'g2')}
          {lowerDoorRect(70, 54.4, 27, 10.6, 'g3')}
        </g>
      );
    case 'paneleiro-vidro-50':
      return (
        <g>
          <ellipse cx="56" cy="78" rx="20" ry="2.6" fill="#2c3e55" opacity="0.16" />
          {feet(41, 71, 72.5, 4.5)}
          <rect x="39" y="6" width="34" height="2.4" rx="0.5" fill={woodDark} />
          <rect x="40" y="8.4" width="32" height="64.1" fill={woodDark} />
          {/* Tampo intermediário alinhado (0,90 m) + base inferior 1 porta alinhada com os demais módulos */}
          <rect x="38.5" y="47.5" width="35" height="2.6" rx="0.6" fill={wood} stroke={woodDark} strokeWidth="0.8" />
          {lowerDoorRect(41, 51.2, 30, 20.4)}
          {/* Porta superior com moldura de madeira 45° + vidro reflecta mostrando 2 prateleiras */}
          <rect x="41" y="9.2" width="30" height="38" rx="0.6" fill={wood} stroke={woodDark} strokeWidth="0.9" />
          <rect x="44.8" y="13" width="22.4" height="30.4" fill={glass} opacity="0.72" stroke={woodDark} strokeWidth="0.7" />
          <path d="M45 23.5h22M45 34h22" stroke={woodLight} strokeWidth="1.2" opacity="0.65" />
          <path d="M45 13h14L45 31Z" fill="#ffffff" opacity="0.22" />
        </g>
      );
    case 'cristaleira-65':
      return (
        <g>
          <ellipse cx="56" cy="78" rx="25" ry="2.6" fill="#2c3e55" opacity="0.16" />
          {feet(36, 76, 72.5, 4.5)}
          <rect x="34" y="6" width="44" height="2.4" rx="0.5" fill={woodDark} />
          <rect x="35" y="8.4" width="42" height="64.1" fill={woodDark} />
          {/* Tampo intermediário saliente (0,90 m) */}
          <rect x="33.5" y="47.5" width="45" height="2.6" rx="0.6" fill={wood} stroke={woodDark} strokeWidth="0.8" />
          {/* 2 portas inferiores */}
          {lowerDoorRect(36, 51.2, 19.4, 20.4, 'l')}
          {lowerDoorRect(56.6, 51.2, 19.4, 20.4, 'r')}
          {/* 2 portas superiores de vidro reflecta com perfil fino metálico champagne + 3 prateleiras + 4 fitas LED */}
          <rect x="36" y="9.2" width="19.5" height="38" fill="#545547" stroke="#9d936f" strokeWidth="1.2" />
          <rect x="56.5" y="9.2" width="19.5" height="38" fill="#545547" stroke="#9d936f" strokeWidth="1.2" />
          <rect x="37.4" y="10.6" width="16.7" height="35.2" fill={glass} opacity="0.72" />
          <rect x="57.9" y="10.6" width="16.7" height="35.2" fill={glass} opacity="0.72" />
          {/* 3 prateleiras horizontais e 4 fitas LED quentes */}
          {[18.8, 28.2, 37.6].map((sy, idx) => (
            <path key={idx} d={`M37.4 ${sy}H54.1M57.9 ${sy}H74.6`} stroke={woodLight} strokeWidth="1.2" opacity="0.75" />
          ))}
          {[11.6, 20.2, 29.6, 39].map((ly, idx) => (
            <path key={idx} d={`M38.2 ${ly}H53.3M58.7 ${ly}H73.8`} stroke="#fde68a" strokeWidth="1.1" strokeDasharray="2 1.2" />
          ))}
          <path d="M37.4 10.6H48L37.4 26Z" fill="#ffffff" opacity="0.22" />
          <path d="M57.9 10.6H68.5L57.9 26Z" fill="#ffffff" opacity="0.22" />
        </g>
      );
    case 'torre-quente-70':
      return (
        <g>
          <ellipse cx="56" cy="78" rx="26" ry="2.6" fill="#2c3e55" opacity="0.16" />
          {feet(35, 77, 72.5, 4.5)}
          <rect x="33" y="6" width="46" height="2.4" rx="0.5" fill={woodDark} />
          <rect x="34" y="8.4" width="44" height="64.1" fill={wood} stroke={woodDark} strokeWidth="0.9" />
          {/* Armário superior (50 cm) 2 portas passantes */}
          {upperWoodDoor(35, 8.8, 20.4, 15.8, false, 'ul')}
          {upperWoodDoor(56.6, 8.8, 20.4, 15.8, false, 'ur')}
          {/* Nichos vazios de madeira (forno elétrico e micro-ondas são objetos separados no catálogo) */}
          <rect x="36.2" y="25.6" width="39.6" height="10.4" fill="#4f3d30" />
          <rect x="36.2" y="25.6" width="39.6" height="1.2" fill="#2e2119" opacity="0.45" />
          {/* Prateleira divisória */}
          <rect x="35.5" y="36" width="41" height="1.6" fill={wood} />
          {/* Nicho inferior vazio */}
          <rect x="36.2" y="37.6" width="39.6" height="10.4" fill="#4f3d30" />
          <rect x="36.2" y="37.6" width="39.6" height="1.2" fill="#2e2119" opacity="0.45" />
          {/* Tampo intermediário + 2 portas inferiores */}
          <rect x="32.8" y="47.8" width="46.4" height="2.4" rx="0.5" fill={wood} stroke={woodDark} strokeWidth="0.8" />
          {lowerDoorRect(35, 51.2, 20.4, 20.4, 'll')}
          {lowerDoorRect(56.6, 51.2, 20.4, 20.4, 'lr')}
        </g>
      );
    case 'cozinha-6p-320':
      return (
        <g>
          <ellipse cx="56" cy="77" rx="50" ry="2.4" fill="#2c3e55" opacity="0.14" />
          {/* Paneleiro 50 (x: 8..23) */}
          {feet(9, 22, 72.5, 4)}
          <rect x="8" y="12" width="15" height="60.5" fill={wood} stroke={woodDark} strokeWidth="0.7" />
          <rect x="10" y="15" width="11" height="32" fill={glass} opacity="0.7" stroke={woodDark} strokeWidth="0.6" />
          {lowerDoorRect(8.8, 52, 13.4, 19.6, 'pan')}
          {/* Balcão Pia 1,20 + Aéreo 3P (x: 23.4..58.4) */}
          {feet(24.5, 57, 72.5, 4, true)}
          <rect x="23.4" y="12" width="35" height="17.5" fill={wood} stroke={woodDark} strokeWidth="0.7" />
          <path d="M35 12.4V29M46.7 12.4V29" stroke={woodDark} strokeWidth="0.7" />
          <path d="M40.9 49V43.5Q40.9 42 43 42" fill="none" stroke="#64748b" strokeWidth="1.2" />
          <rect x="23.4" y="49" width="35" height="2.4" fill="#d8e1e8" stroke="#64748b" strokeWidth="0.6" />
          {lowerDoorRect(24, 52, 11, 19.6, 'p1')}
          {lowerDoorRect(35.6, 52, 11, 19.6, 'p2')}
          {lowerDoorRect(47.2, 52, 10.6, 6, 'g1')}
          {lowerDoorRect(47.2, 58.8, 10.6, 6, 'g2')}
          {lowerDoorRect(47.2, 65.6, 10.6, 6, 'g3')}
          {/* Balcão 80 c/ cooktop + Suggar + Aéreo Basculante (x: 58.8..82) */}
          {feet(60, 80.5, 72.5, 4)}
          <rect x="58.8" y="12" width="23.2" height="10.2" fill={wood} stroke={woodDark} strokeWidth="0.7" />
          <rect x="59.4" y="22.4" width="22" height="2.6" fill="#f1f5f9" stroke="#64748b" strokeWidth="0.6" />
          <rect x="61.5" y="47.2" width="17.8" height="2" rx="0.5" fill="#181e27" />
          <rect x="58.8" y="49.2" width="23.2" height="2.2" fill={wood} stroke={woodDark} strokeWidth="0.6" />
          {lowerDoorRect(59.4, 52, 10.7, 19.6, 'c1')}
          {lowerDoorRect(70.7, 52, 10.7, 19.6, 'c2')}
          {/* Torre Quente 70 (x: 82.4..104) */}
          {feet(83.5, 102.5, 72.5, 4)}
          <rect x="82.4" y="12" width="21.6" height="60.5" fill={wood} stroke={woodDark} strokeWidth="0.7" />
          {upperWoodDoor(83.2, 12.6, 9.6, 14, false, 'tl')}
          {upperWoodDoor(93.4, 12.6, 9.6, 14, false, 'tr')}
          <rect x="84.5" y="28.2" width="17.4" height="8" rx="0.6" fill="#181e27" />
          <rect x="84.5" y="38.2" width="17.4" height="9" rx="0.6" fill="#cbd5e1" />
          <rect x="86" y="39.8" width="11.5" height="5.8" fill="#d99a42" stroke="#1e293b" strokeWidth="0.6" />
          {lowerDoorRect(83.2, 52, 9.6, 19.6, 'tbl')}
          {lowerDoorRect(93.4, 52, 9.6, 19.6, 'tbr')}
        </g>
      );
    case 'cozinha-12p-l':
      // Fachada completa em L das 14 peças: ala fundo à esquerda + ala direita dobrando em perspectiva limpa.
      return (
        <g>
          <ellipse cx="56" cy="77" rx="51" ry="2.4" fill="#2c3e55" opacity="0.14" />
          {/* Cristaleira 65 c/ LED (x: 5..16) */}
          <rect x="5" y="13" width="11" height="59" fill={wood} stroke={woodDark} strokeWidth="0.6" />
          <rect x="6" y="15" width="9" height="33" fill={glass} stroke="#9d936f" strokeWidth="0.8" />
          <path d="M6.8 22h7.4M6.8 31h7.4M6.8 40h7.4" stroke="#fde68a" strokeWidth="0.8" />
          {lowerDoorRect(5.6, 51, 9.8, 20, 'cr')}
          {/* Paneleiro 50 (x: 16.4..25) */}
          <rect x="16.4" y="13" width="8.6" height="59" fill={wood} stroke={woodDark} strokeWidth="0.6" />
          <rect x="17.8" y="16" width="5.8" height="31" fill={glass} opacity="0.7" />
          {lowerDoorRect(17, 51, 7.4, 20, 'pa')}
          {/* Balcão Pia 1,20 + Aéreo 3P (x: 25.4..47) */}
          <rect x="25.4" y="13" width="21.6" height="17" fill={wood} stroke={woodDark} strokeWidth="0.6" />
          <path d="M32.6 13.4V29.6M39.8 13.4V29.6" stroke={woodDark} strokeWidth="0.6" />
          <path d="M36 48.5V43.8Q36 42.5 37.8 42.5" fill="none" stroke="#64748b" strokeWidth="1" />
          <rect x="25.4" y="48.5" width="21.6" height="2" fill="#d8e1e8" stroke="#64748b" strokeWidth="0.5" />
          {lowerDoorRect(25.8, 51, 13.4, 20, 'pp')}
          {lowerDoorRect(39.8, 51, 6.8, 6.2, 'pg1')}
          {lowerDoorRect(39.8, 57.9, 6.8, 6.2, 'pg2')}
          {lowerDoorRect(39.8, 64.8, 6.8, 6.2, 'pg3')}
          {/* Balcão 40 + Aéreo 40 + Canto (x: 47.4..62) */}
          <rect x="47.4" y="13" width="14.6" height="17" fill={wood} stroke={woodDark} strokeWidth="0.6" />
          <path d="M54 13.4V29.6" stroke={woodDark} strokeWidth="0.6" />
          <rect x="47.4" y="48.8" width="14.6" height="2" fill={wood} stroke={woodDark} strokeWidth="0.5" />
          {lowerDoorRect(47.8, 51, 6.4, 20, 'b40')}
          {lowerDoorRect(54.8, 51, 6.8, 20, 'bc')}
          {/* Ala Direita (divisória sutil de canto em L) */}
          <path d="M62.3 12V73" stroke="#1e293b" strokeWidth="0.9" strokeDasharray="2 1.5" opacity="0.5" />
          {/* Balcão 2P 80 SEM cooktop + Aéreo 2P 80 (x: 63..76.5) */}
          <rect x="63" y="13" width="13.5" height="17" fill={wood} stroke={woodDark} strokeWidth="0.6" />
          <path d="M69.75 13.4V29.6" stroke={woodDark} strokeWidth="0.6" />
          <rect x="63" y="48.8" width="13.5" height="2" fill={wood} stroke={woodDark} strokeWidth="0.5" />
          {lowerDoorRect(63.4, 51, 6.1, 20, 'b80l')}
          {lowerDoorRect(70, 51, 6.1, 20, 'b80r')}
          {/* Balcão 2P 80 COM cooktop + Suggar + Aéreo Basculante (x: 77..90.5) */}
          <rect x="77" y="13" width="13.5" height="9.6" fill={wood} stroke={woodDark} strokeWidth="0.6" />
          <rect x="77.4" y="22.8" width="12.7" height="2.4" fill="#f1f5f9" stroke="#64748b" strokeWidth="0.5" />
          <rect x="78.8" y="47" width="10" height="1.8" rx="0.4" fill="#181e27" />
          <rect x="77" y="48.8" width="13.5" height="2" fill={wood} stroke={woodDark} strokeWidth="0.5" />
          {lowerDoorRect(77.4, 51, 6.1, 20, 'c80l')}
          {lowerDoorRect(84, 51, 6.1, 20, 'c80r')}
          {/* Torre Quente 70 (x: 91..107) */}
          <rect x="91" y="13" width="16" height="59" fill={wood} stroke={woodDark} strokeWidth="0.6" />
          {upperWoodDoor(91.6, 13.6, 7.1, 13.5, false, 'tl2')}
          {upperWoodDoor(99.3, 13.6, 7.1, 13.5, false, 'tr2')}
          <rect x="92.4" y="28.6" width="13.2" height="7.4" rx="0.5" fill="#181e27" />
          <rect x="92.4" y="38.2" width="13.2" height="8.4" rx="0.5" fill="#cbd5e1" />
          <rect x="93.5" y="39.5" width="8.6" height="5.4" fill="#d99a42" stroke="#1e293b" strokeWidth="0.5" />
          {lowerDoorRect(91.6, 51, 7.1, 20, 'tbl2')}
          {lowerDoorRect(99.3, 51, 7.1, 20, 'tbr2')}
        </g>
      );
  }
}

function BasicFront({ kind }: { kind: Kind }) {
  const oak = '#c99768';
  const oakDark = '#8b603b';
  const oakLight = '#e4be96';
  const walnut = '#7a563d';
  const fabric = '#7d98ae';
  const fabricDark = '#5d778c';
  const fabricLight = '#9fb6c9';
  const slate = '#384659';
  const ceramic = '#f6f8fa';
  const steel = '#cfd8e0';
  const steelDark = '#788999';

  switch (kind) {
    case 'sofa':
      return (
        <g>
          <ellipse cx="56" cy="73" rx="46" ry="3" fill="#2c3e55" opacity="0.16" />
          <rect x="16" y="65" width="4" height="7" rx="1" fill={walnut} />
          <rect x="92" y="65" width="4" height="7" rx="1" fill={walnut} />
          {/* Encosto 3 almofadas */}
          {[22, 44.5, 67].map((x, i) => (
            <rect key={i} x={x} y="27" width="21.5" height="23" rx="4" fill={fabric} stroke={fabricDark} strokeWidth="1" />
          ))}
          {/* Almofadinhas decorativas */}
          <rect x="23" y="36" width="11" height="11" rx="2.5" fill="#e7be90" stroke="#b28252" strokeWidth="0.8" transform="rotate(-8 28 41)" />
          <rect x="78" y="36" width="11" height="11" rx="2.5" fill="#f2efe8" stroke="#aeb8c4" strokeWidth="0.8" transform="rotate(8 83 41)" />
          {/* Assentos 3 módulos */}
          {[22, 44.5, 67].map((x, i) => (
            <rect key={i} x={x} y="47" width="21.5" height="11" rx="3" fill={fabricLight} stroke={fabricDark} strokeWidth="1" />
          ))}
          {/* Base + braços */}
          <rect x="14" y="57" width="84" height="9" rx="2" fill={fabricDark} />
          <rect x="12" y="39" width="10" height="27" rx="3.5" fill={fabric} stroke={fabricDark} strokeWidth="1" />
          <rect x="90" y="39" width="10" height="27" rx="3.5" fill={fabric} stroke={fabricDark} strokeWidth="1" />
        </g>
      );
    case 'sofaL':
      return (
        <g>
          <ellipse cx="56" cy="74" rx="47" ry="3" fill="#2c3e55" opacity="0.16" />
          <rect x="14" y="66" width="4" height="6" rx="1" fill={walnut} />
          <rect x="94" y="66" width="4" height="6" rx="1" fill={walnut} />
          {/* Encosto traseiro */}
          <rect x="16" y="25" width="78" height="24" rx="4" fill={fabric} stroke={fabricDark} strokeWidth="1" />
          <path d="M42 26V48M68 26V48" stroke={fabricDark} strokeWidth="0.9" />
          {/* Assentos esquerda */}
          <rect x="18" y="47" width="24" height="11" rx="2.5" fill={fabricLight} stroke={fabricDark} strokeWidth="1" />
          <rect x="42.5" y="47" width="24" height="11" rx="2.5" fill={fabricLight} stroke={fabricDark} strokeWidth="1" />
          <rect x="12" y="57" width="56" height="9" rx="2" fill={fabricDark} />
          <rect x="10" y="38" width="9" height="28" rx="3" fill={fabric} stroke={fabricDark} strokeWidth="1" />
          {/* Chaise projetada à frente (direita) */}
          <rect x="66" y="44" width="30" height="16" rx="3" fill="#b4c8d8" stroke={fabricDark} strokeWidth="1.1" />
          <rect x="66" y="58" width="34" height="10" rx="2" fill={fabricDark} />
          <rect x="93" y="38" width="8" height="30" rx="3" fill={fabric} stroke={fabricDark} strokeWidth="1" />
        </g>
      );
    case 'armchair':
      return (
        <g>
          <ellipse cx="56" cy="74" rx="28" ry="3" fill="#2c3e55" opacity="0.16" />
          <path d="M35 64L32 73M77 64L80 73" stroke={walnut} strokeWidth="3.2" strokeLinecap="round" />
          <rect x="33" y="23" width="46" height="28" rx="7" fill="#c79567" stroke="#8f6139" strokeWidth="1.1" />
          <rect x="34" y="47" width="44" height="12" rx="3.5" fill="#d8aa7e" stroke="#8f6139" strokeWidth="1" />
          <rect x="27" y="39" width="9" height="24" rx="4" fill="#c79567" stroke="#8f6139" strokeWidth="1" />
          <rect x="76" y="39" width="9" height="24" rx="4" fill="#c79567" stroke="#8f6139" strokeWidth="1" />
          <rect x="31" y="57" width="50" height="8" rx="2" fill="#9c6c42" />
        </g>
      );
    case 'puff':
      return (
        <g>
          <ellipse cx="56" cy="73" rx="28" ry="3" fill="#2c3e55" opacity="0.16" />
          <rect x="34" y="65" width="4" height="6" rx="1" fill={walnut} />
          <rect x="74" y="65" width="4" height="6" rx="1" fill={walnut} />
          <rect x="29" y="39" width="54" height="28" rx="10" fill="#c79567" stroke="#8f6139" strokeWidth="1.2" />
          <path d="M31 50H81" stroke="#9d6d43" strokeWidth="1" strokeDasharray="3 3" />
          <circle cx="46" cy="45" r="1.5" fill="#8f6139" />
          <circle cx="66" cy="45" r="1.5" fill="#8f6139" />
        </g>
      );
    case 'coffee':
      return (
        <g>
          <ellipse cx="56" cy="73" rx="40" ry="2.8" fill="#2c3e55" opacity="0.15" />
          <rect x="22" y="49" width="4" height="23" rx="1" fill={slate} />
          <rect x="86" y="49" width="4" height="23" rx="1" fill={slate} />
          <rect x="24" y="60" width="64" height="3" rx="0.8" fill={oakDark} opacity="0.7" />
          {/* Livros decorativos sobre a mesa */}
          <rect x="31" y="40" width="18" height="4.5" rx="0.8" fill="#3a4c63" />
          <rect x="33" y="36.5" width="14" height="3.8" rx="0.8" fill="#f1ece2" stroke="#9aa6b5" strokeWidth="0.6" />
          <rect x="16" y="44.5" width="80" height="6" rx="1.6" fill={oak} stroke={oakDark} strokeWidth="1.1" />
          <path d="M18 46.2H94" stroke={oakLight} strokeWidth="1" opacity="0.7" />
        </g>
      );
    case 'sideTable':
      return (
        <g>
          <ellipse cx="56" cy="74" rx="22" ry="2.6" fill="#2c3e55" opacity="0.15" />
          <path d="M40 36L36 73M72 36L76 73" stroke={slate} strokeWidth="3" strokeLinecap="round" />
          <rect x="34" y="32" width="44" height="5.5" rx="1.6" fill={oak} stroke={oakDark} strokeWidth="1.1" />
          <rect x="41" y="53" width="30" height="3.2" rx="1" fill={oak} stroke={oakDark} strokeWidth="0.8" />
        </g>
      );
    case 'desk':
      // Rack com TV widescreen
      return (
        <g>
          <ellipse cx="56" cy="75" rx="46" ry="2.6" fill="#2c3e55" opacity="0.16" />
          {/* TV */}
          <rect x="24" y="12" width="64" height="34" rx="2.5" fill="#18202c" stroke="#475569" strokeWidth="1.2" />
          <rect x="26.5" y="14.5" width="59" height="29" rx="1" fill="#263448" />
          <path d="M27 15H60L27 36Z" fill="#ffffff" opacity="0.1" />
          <rect x="52" y="46" width="8" height="6" fill={slate} />
          <rect x="44" y="51" width="24" height="2.4" rx="1" fill={slate} />
          {/* Rack */}
          <rect x="16" y="70" width="3.5" height="4.5" fill={walnut} />
          <rect x="92.5" y="70" width="3.5" height="4.5" fill={walnut} />
          <rect x="12" y="53.5" width="88" height="17" rx="1.5" fill={oak} stroke={oakDark} strokeWidth="1.1" />
          <rect x="14" y="55.5" width="24" height="13" rx="1" fill="#ede8df" stroke={oakDark} strokeWidth="0.8" />
          <rect x="40" y="55.5" width="32" height="6" rx="0.8" fill="#4f3928" />
          <rect x="40" y="62.5" width="32" height="6" rx="0.8" fill="#ede8df" stroke={oakDark} strokeWidth="0.8" />
          <rect x="74" y="55.5" width="24" height="13" rx="1" fill="#ede8df" stroke={oakDark} strokeWidth="0.8" />
        </g>
      );
    case 'sideboard':
      return (
        <g>
          <ellipse cx="56" cy="75" rx="44" ry="2.6" fill="#2c3e55" opacity="0.16" />
          <path d="M20 62L18 74M92 62L94 74" stroke={walnut} strokeWidth="3.2" strokeLinecap="round" />
          <rect x="14" y="30" width="84" height="33" rx="1.5" fill={oak} stroke={oakDark} strokeWidth="1.1" />
          {[16.5, 43.2, 69.9].map((x, i) => (
            <g key={i}>
              <rect x={x} y="33" width="25.5" height="27.5" rx="1" fill="#f0ece3" stroke={oakDark} strokeWidth="0.8" />
              <circle cx={x + 12.7} cy="46.5" r="1.4" fill={walnut} />
            </g>
          ))}
        </g>
      );
    case 'bookshelf':
      return (
        <g>
          <ellipse cx="56" cy="77" rx="30" ry="2.6" fill="#2c3e55" opacity="0.15" />
          <rect x="28" y="9" width="56" height="67" rx="1.5" fill={walnut} stroke="#573b27" strokeWidth="1.1" />
          {[12, 27, 42, 57].map((y, row) => (
            <g key={row}>
              <rect x="31" y={y} width="50" height="12.5" fill="#e9e2d6" />
              <rect x="33" y={y + 2} width="5" height="10.5" fill={row % 2 ? '#597a96' : '#c98856'} />
              <rect x="39" y={y + 3.5} width="4" height="9" fill="#89a087" />
              <rect x="44" y={y + 1.5} width="5.5" height="11" fill="#b7776b" />
              <rect x="65" y={y + 2.5} width="5" height="10" fill="#6d8199" />
              <rect x="71" y={y + 3.5} width="4.5" height="9" fill="#cfa968" />
              <rect x="76" y={y + 2} width="3.5" height="10.5" fill="#7c6352" />
            </g>
          ))}
        </g>
      );
    case 'table':
      return (
        <g>
          <ellipse cx="56" cy="74" rx="46" ry="2.8" fill="#2c3e55" opacity="0.15" />
          <rect x="18" y="34" width="4.5" height="39" rx="1" fill={walnut} />
          <rect x="89.5" y="34" width="4.5" height="39" rx="1" fill={walnut} />
          <rect x="26" y="34" width="3.5" height="35" rx="0.8" fill="#5e412d" opacity="0.7" />
          <rect x="82.5" y="34" width="3.5" height="35" rx="0.8" fill="#5e412d" opacity="0.7" />
          <rect x="12" y="28" width="88" height="6.5" rx="1.6" fill={oak} stroke={oakDark} strokeWidth="1.1" />
          <path d="M14 29.8H98" stroke={oakLight} strokeWidth="1.1" opacity="0.7" />
        </g>
      );
    case 'roundTable':
      return (
        <g>
          <ellipse cx="56" cy="74" rx="34" ry="2.8" fill="#2c3e55" opacity="0.15" />
          <path d="M40 73Q56 66 72 73Z" fill={walnut} stroke="#573b27" strokeWidth="1" />
          <rect x="52" y="33" width="8" height="37" rx="1.5" fill={walnut} />
          <rect x="22" y="27" width="68" height="6.5" rx="3" fill={oak} stroke={oakDark} strokeWidth="1.1" />
          <path d="M26 28.8H86" stroke={oakLight} strokeWidth="1" opacity="0.7" />
        </g>
      );
    case 'chair':
      return (
        <g>
          <ellipse cx="56" cy="75" rx="20" ry="2.6" fill="#2c3e55" opacity="0.15" />
          <rect x="40" y="48" width="3.5" height="26" rx="1" fill={walnut} />
          <rect x="68.5" y="48" width="3.5" height="26" rx="1" fill={walnut} />
          <rect x="41" y="20" width="3.2" height="29" rx="1" fill={walnut} />
          <rect x="67.8" y="20" width="3.2" height="29" rx="1" fill={walnut} />
          <rect x="39" y="16" width="34" height="21" rx="5" fill={fabric} stroke={fabricDark} strokeWidth="1.1" />
          <rect x="37" y="44" width="38" height="6.5" rx="2.5" fill={fabricLight} stroke={fabricDark} strokeWidth="1.1" />
        </g>
      );
    case 'stool':
      return (
        <g>
          <ellipse cx="56" cy="75" rx="17" ry="2.4" fill="#2c3e55" opacity="0.15" />
          <path d="M44 29L39 74M68 29L73 74" stroke={slate} strokeWidth="3" strokeLinecap="round" />
          <path d="M42 56H70" stroke={slate} strokeWidth="2.5" strokeLinecap="round" />
          <rect x="38" y="23" width="36" height="7" rx="3" fill={oak} stroke={oakDark} strokeWidth="1.1" />
        </g>
      );
    case 'bed':
    case 'singleBed': {
      const single = kind === 'singleBed';
      const w = single ? 50 : 76;
      const x0 = (112 - w) / 2;
      return (
        <g>
          <ellipse cx="56" cy="75" rx={w * 0.56} ry="3" fill="#2c3e55" opacity="0.16" />
          {/* Cabeceira */}
          <rect x={x0} y="16" width={w} height="34" rx="3" fill={walnut} stroke="#573b27" strokeWidth="1.1" />
          <rect x={x0 + 4} y="20" width={w - 8} height="22" rx="2" fill="#9a7254" />
          {/* Travesseiros */}
          {single ? (
            <rect x={x0 + 11} y="31" width={w - 22} height="12" rx="4" fill="#ffffff" stroke="#b9c3ce" strokeWidth="1" />
          ) : (
            <>
              <rect x={x0 + 7} y="31" width="28" height="12" rx="4" fill="#ffffff" stroke="#b9c3ce" strokeWidth="1" />
              <rect x={x0 + w - 35} y="31" width="28" height="12" rx="4" fill="#ffffff" stroke="#b9c3ce" strokeWidth="1" />
            </>
          )}
          {/* Colchão + cobre-leito */}
          <rect x={x0 + 1} y="42" width={w - 2} height="16" rx="3" fill="#f7f5f0" stroke="#aeb8c4" strokeWidth="1" />
          <path d={`M${x0 + 1} 49H${x0 + w - 1}V59Q${x0 + w - 1} 62 ${x0 + w - 4} 62H${x0 + 4}Q${x0 + 1} 62 ${x0 + 1} 59Z`}
            fill="#8fa8a0" stroke="#5c7770" strokeWidth="0.9" />
          {/* Base box + pés */}
          <rect x={x0} y="60" width={w} height="10" rx="1.5" fill={walnut} stroke="#573b27" strokeWidth="1" />
          <rect x={x0 + 3} y="70" width="4" height="4.5" rx="0.8" fill="#493323" />
          <rect x={x0 + w - 7} y="70" width="4" height="4.5" rx="0.8" fill="#493323" />
        </g>
      );
    }
    case 'bunkBed':
      return (
        <g>
          <ellipse cx="56" cy="77" rx="34" ry="2.6" fill="#2c3e55" opacity="0.16" />
          {/* Colunas laterais */}
          <rect x="24" y="10" width="4.5" height="66" rx="1" fill={walnut} />
          <rect x="83.5" y="10" width="4.5" height="66" rx="1" fill={walnut} />
          {/* Cama superior + grade proteção */}
          <rect x="28" y="16" width="56" height="3" fill={walnut} />
          <rect x="28" y="25" width="56" height="9" rx="2" fill="#f6f4ee" stroke="#aeb8c4" strokeWidth="0.9" />
          <rect x="28" y="34" width="56" height="4.5" fill={walnut} />
          {/* Cama inferior */}
          <rect x="28" y="54" width="56" height="10" rx="2" fill="#8fa8a0" stroke="#5c7770" strokeWidth="0.9" />
          <rect x="28" y="64" width="56" height="5" fill={walnut} />
          {/* Escada */}
          <rect x="70" y="20" width="2.5" height="56" fill="#5e412d" />
          <rect x="80" y="20" width="2.5" height="56" fill="#5e412d" />
          {[30, 41, 52, 63].map(y => (
            <path key={y} d={`M71 ${y}H81`} stroke="#5e412d" strokeWidth="2.2" />
          ))}
        </g>
      );
    case 'crib':
      return (
        <g>
          <ellipse cx="56" cy="75" rx="32" ry="2.6" fill="#2c3e55" opacity="0.15" />
          <rect x="26" y="18" width="4" height="56" rx="1" fill={oak} stroke={oakDark} strokeWidth="0.9" />
          <rect x="82" y="18" width="4" height="56" rx="1" fill={oak} stroke={oakDark} strokeWidth="0.9" />
          <rect x="28" y="52" width="56" height="9" rx="2" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="0.9" />
          <rect x="28" y="21" width="56" height="4" fill={oak} stroke={oakDark} strokeWidth="0.8" />
          <rect x="28" y="60" width="56" height="5" fill={oak} stroke={oakDark} strokeWidth="0.8" />
          {[36, 43, 50, 57, 64, 71, 78].map(x => (
            <path key={x} d={`M${x} 25V60`} stroke={oak} strokeWidth="2.2" />
          ))}
        </g>
      );
    case 'wardrobe':
      return (
        <g>
          <ellipse cx="56" cy="77" rx="44" ry="2.6" fill="#2c3e55" opacity="0.16" />
          <rect x="14" y="8" width="84" height="68" rx="1.5" fill="#d7cbbd" stroke="#7d6e5d" strokeWidth="1.1" />
          {[16, 43.2, 70.4].map((x, i) => (
            <g key={i}>
              <rect x={x} y="10.5" width="25.6" height="60" rx="0.8" fill="#f4f0e8" stroke="#9b8d7c" strokeWidth="0.9" />
              <path d={`M${x + 12.8} 10.5V70.5`} stroke="#b5a898" strokeWidth="0.7" />
              <path d={`M${x + 10.5} 34v13M${x + 15.1} 34v13`} stroke="#5a4e42" strokeWidth="1.4" strokeLinecap="round" />
            </g>
          ))}
          <rect x="15" y="71.5" width="82" height="4" fill="#9b8d7c" />
        </g>
      );
    case 'dresser':
      return (
        <g>
          <ellipse cx="56" cy="76" rx="35" ry="2.6" fill="#2c3e55" opacity="0.15" />
          <rect x="25" y="21" width="62" height="53" rx="1.5" fill={oak} stroke={oakDark} strokeWidth="1.1" />
          <rect x="23" y="18.5" width="66" height="3.8" rx="1" fill={oakLight} stroke={oakDark} strokeWidth="0.9" />
          {[24, 36.2, 48.4, 60.6].map((y, i) => (
            <g key={i}>
              <rect x="28" y={y} width="56" height="10.5" rx="1" fill="#f3eee5" stroke={oakDark} strokeWidth="0.8" />
              <path d={`M50 ${y + 5.2}h12`} stroke={walnut} strokeWidth="1.8" strokeLinecap="round" />
            </g>
          ))}
        </g>
      );
    case 'nightstand':
      return (
        <g>
          <ellipse cx="56" cy="75" rx="22" ry="2.6" fill="#2c3e55" opacity="0.15" />
          <rect x="38" y="66" width="3.5" height="8" rx="0.8" fill={walnut} />
          <rect x="70.5" y="66" width="3.5" height="8" rx="0.8" fill={walnut} />
          <rect x="35" y="33" width="42" height="34" rx="1.5" fill={oak} stroke={oakDark} strokeWidth="1.1" />
          <rect x="33.5" y="30.5" width="45" height="3.5" rx="1" fill={oakLight} stroke={oakDark} strokeWidth="0.9" />
          {[36, 51.5].map((y, i) => (
            <g key={i}>
              <rect x="38" y={y} width="36" height="13" rx="1" fill="#f3eee5" stroke={oakDark} strokeWidth="0.8" />
              <circle cx="56" cy={y + 6.5} r="1.6" fill={walnut} />
            </g>
          ))}
        </g>
      );
    case 'workDesk':
      return (
        <g>
          <ellipse cx="56" cy="75" rx="44" ry="2.6" fill="#2c3e55" opacity="0.15" />
          {/* Monitor */}
          <rect x="39" y="13" width="34" height="21" rx="2" fill="#1e293b" stroke="#475569" strokeWidth="1" />
          <rect x="41" y="15" width="30" height="17" fill="#334155" />
          <rect x="54" y="34" width="4" height="6" fill={slate} />
          <rect x="48" y="39" width="16" height="2" rx="0.8" fill={slate} />
          {/* Mesa */}
          <rect x="18" y="45" width="4" height="29" rx="1" fill={slate} />
          <rect x="90" y="45" width="4" height="29" rx="1" fill={slate} />
          <rect x="69" y="45" width="21" height="23" rx="1" fill="#e9e2d6" stroke={oakDark} strokeWidth="0.9" />
          <path d="M70 53H89M70 61H89" stroke={oakDark} strokeWidth="0.8" />
          <rect x="14" y="40.5" width="84" height="5" rx="1.4" fill={oak} stroke={oakDark} strokeWidth="1.1" />
        </g>
      );
    case 'officeChair':
      return (
        <g>
          <ellipse cx="56" cy="76" rx="22" ry="2.6" fill="#2c3e55" opacity="0.15" />
          <path d="M56 54V72M39 73L56 67L73 73" stroke={slate} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="39" cy="74" r="2.2" fill="#1e293b" />
          <circle cx="56" cy="74" r="2.2" fill="#1e293b" />
          <circle cx="73" cy="74" r="2.2" fill="#1e293b" />
          <rect x="37" y="13" width="38" height="31" rx="8" fill="#3d4b5f" stroke="#1e293b" strokeWidth="1.1" />
          <rect x="35" y="46" width="42" height="8" rx="3.5" fill="#4f6077" stroke="#1e293b" strokeWidth="1.1" />
          <path d="M35 34H30V50H36M77 34H82V50H76" fill="none" stroke="#1e293b" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );
    case 'vanity':
      return (
        <g>
          <ellipse cx="56" cy="75" rx="36" ry="2.6" fill="#2c3e55" opacity="0.15" />
          {/* Espelho */}
          <rect x="35" y="10" width="42" height="30" rx="3" fill="#bde0f2" stroke={walnut} strokeWidth="2.2" />
          <path d="M37 12H62L37 32Z" fill="#e6f6ff" opacity="0.7" />
          {/* Bancada com gavetas e pés */}
          <rect x="25" y="54" width="3.5" height="20" rx="1" fill={walnut} />
          <rect x="83.5" y="54" width="3.5" height="20" rx="1" fill={walnut} />
          <rect x="22" y="41" width="68" height="14" rx="1.4" fill="#f5f1e8" stroke={oakDark} strokeWidth="1.1" />
          <path d="M44.5 42V54M67.5 42V54" stroke={oakDark} strokeWidth="0.8" />
          <circle cx="33" cy="48" r="1.4" fill={walnut} />
          <circle cx="56" cy="48" r="1.4" fill={walnut} />
          <circle cx="79" cy="48" r="1.4" fill={walnut} />
        </g>
      );
    case 'cabinet':
      return (
        <g>
          <ellipse cx="56" cy="75" rx="38" ry="2.6" fill="#2c3e55" opacity="0.15" />
          <rect x="22" y="25" width="68" height="48" rx="1.5" fill="#c7b7a4" stroke="#7d6e5d" strokeWidth="1.1" />
          <rect x="20" y="21.5" width="72" height="4.5" rx="1" fill={oak} stroke={oakDark} strokeWidth="1" />
          <rect x="24.5" y="28" width="30.5" height="42" rx="1" fill="#f4f0e8" stroke="#8f8171" strokeWidth="0.9" />
          <rect x="57" y="28" width="30.5" height="42" rx="1" fill="#f4f0e8" stroke="#8f8171" strokeWidth="0.9" />
          <path d="M51 44v10M61 44v10" stroke="#526072" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      );
    case 'island':
      return (
        <g>
          <ellipse cx="56" cy="75" rx="46" ry="2.6" fill="#2c3e55" opacity="0.15" />
          <rect x="16" y="28" width="80" height="45" rx="1.5" fill="#cfd6dd" stroke="#64748b" strokeWidth="1.1" />
          <rect x="11" y="23" width="90" height="6" rx="1.4" fill="#f4f6f8" stroke="#64748b" strokeWidth="1.1" />
          <path d="M43 30V72M69 30V72" stroke="#94a3b8" strokeWidth="0.9" />
        </g>
      );
    case 'fridge':
      return (
        <g>
          <ellipse cx="56" cy="77" rx="26" ry="2.6" fill="#2c3e55" opacity="0.16" />
          <rect x="34" y="8" width="44" height="67" rx="3.5" fill={steel} stroke={steelDark} strokeWidth="1.2" />
          <path d="M36 10H64L36 46Z" fill="#ffffff" opacity="0.32" />
          {/* Divisão freezer / refrigerador */}
          <path d="M34.5 31H77.5" stroke={steelDark} strokeWidth="1.5" />
          {/* Puxadores inox */}
          <rect x="70.5" y="14" width="2.4" height="13" rx="1" fill="#475569" />
          <rect x="70.5" y="36" width="2.4" height="22" rx="1" fill="#475569" />
          {/* Painel dispenser discreto */}
          <rect x="44" y="38" width="14" height="15" rx="1.5" fill="#9fb0bd" stroke="#64748b" strokeWidth="0.8" />
        </g>
      );
    case 'stove':
      return (
        <g>
          <ellipse cx="56" cy="76" rx="28" ry="2.6" fill="#2c3e55" opacity="0.16" />
          {/* Tampa de vidro traseira */}
          <rect x="32" y="12" width="48" height="15" rx="1.5" fill="#d7e4ec" stroke="#64748b" strokeWidth="1" />
          {/* Queimadores */}
          <rect x="35" y="25" width="9" height="2.4" rx="0.8" fill="#1e293b" />
          <rect x="51" y="25" width="10" height="2.4" rx="0.8" fill="#1e293b" />
          <rect x="68" y="25" width="9" height="2.4" rx="0.8" fill="#1e293b" />
          {/* Corpo fogão */}
          <rect x="31" y="27.5" width="50" height="46" rx="1.8" fill={steel} stroke={steelDark} strokeWidth="1.1" />
          {/* Painel botões */}
          <rect x="32.5" y="29.5" width="47" height="7" fill="#334155" />
          {[38, 45, 52, 59, 66, 73].map(x => (
            <circle key={x} cx={x} cy="33" r="1.8" fill="#e2e8f0" />
          ))}
          {/* Porta do forno + puxador + visor */}
          <rect x="35" y="40" width="42" height="29" rx="1.8" fill="#1e293b" stroke="#475569" strokeWidth="1" />
          <rect x="39" y="47" width="34" height="18" rx="1.2" fill="#334155" stroke="#94a3b8" strokeWidth="0.7" />
          <path d="M40 43.5H72" stroke="#f8fafc" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );
    case 'cooktop':
      // Vista frontal/3-4 elevada realista do Cooktop 5 bocas em vidro temperado preto
      return (
        <g>
          <ellipse cx="56" cy="65" rx="44" ry="4" fill="#2c3e55" opacity="0.16" />
          {/* Tampo de vidro preto em perspectiva frontal */}
          <polygon points="20,30 92,30 100,58 12,58" fill="#171d26" stroke="#0b0f16" strokeWidth="1.4" />
          <polygon points="12,58 100,58 100,62 12,62" fill="#2d3748" stroke="#0f172a" strokeWidth="0.9" />
          <polygon points="22,31 58,31 28,56 15,56" fill="#ffffff" opacity="0.09" />
          {/* 5 queimadores com trempes elevadas */}
          {[
            [33, 37, 8, 4.2],
            [79, 37, 7.5, 4],
            [30, 49, 8, 4.4],
            [82, 49, 7.2, 4],
            [56, 43, 10.5, 5.2],
          ].map(([cx, cy, rx, ry], i) => (
            <g key={i}>
              <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#334155" stroke="#94a3b8" strokeWidth="1" />
              <ellipse cx={cx} cy={cy - 1} rx={rx * 0.52} ry={ry * 0.52} fill="#111827" stroke="#cbd5e1" strokeWidth="0.8" />
              <path d={`M${cx - rx - 1.5} ${cy}H${cx + rx + 1.5}M${cx} ${cy - ry - 1}V${cy + ry + 1}`}
                stroke="#0f172a" strokeWidth="1.2" />
            </g>
          ))}
          {/* 5 botões frontais metálicos */}
          {[36, 46, 56, 66, 76].map(x => (
            <g key={x}>
              <ellipse cx={x} cy="55.5" rx="2.5" ry="1.5" fill="#cbd5e1" stroke="#334155" strokeWidth="0.7" />
              <ellipse cx={x} cy="54.6" rx="1.6" ry="0.9" fill="#1e293b" />
            </g>
          ))}
        </g>
      );
    case 'rangeHood':
      // Vista frontal do Depurador / Suggar Slim branco e inox
      return (
        <g>
          <rect x="14" y="34" width="84" height="14" rx="2" fill="#2c3e55" opacity="0.14" transform="translate(2 3)" />
          {/* Corpo slim branco/inox */}
          <rect x="14" y="30" width="84" height="13" rx="1.8" fill="#f8fafc" stroke="#64748b" strokeWidth="1.2" />
          {/* Painel frontal metálico + visor + 4 botões */}
          <rect x="34" y="32.5" width="44" height="7.5" rx="1" fill="#cbd5e1" stroke="#64748b" strokeWidth="0.7" />
          <rect x="37" y="34.5" width="12" height="3.5" rx="0.6" fill="#1e293b" />
          {[54, 59.5, 65, 70.5].map(x => (
            <rect key={x} x={x} y="34.8" width="3.5" height="3" rx="0.5" fill="#334155" />
          ))}
          {/* Aba defletora de vidro fumê frontal */}
          <polygon points="16,43 96,43 99,49 13,49" fill="#94b0c2" fillOpacity="0.48" stroke="#64748b" strokeWidth="0.9" />
          {/* Brilho de luz LED inferior */}
          <path d="M36 45H76" stroke="#fde68a" strokeWidth="1.8" strokeLinecap="round" opacity="0.9" />
          {/* Linha guia de bancada abaixo */}
          <path d="M18 72H94" stroke="#9aaabf" strokeWidth="1" strokeDasharray="3 3" />
        </g>
      );
    case 'electricOven':
      return (
        <g>
          <ellipse cx="56" cy="68" rx="34" ry="3" fill="#2c3e55" opacity="0.15" />
          <rect x="20" y="61" width="6" height="5" fill="#1e293b" />
          <rect x="86" y="61" width="6" height="5" fill="#1e293b" />
          <rect x="17" y="25" width="78" height="37" rx="2.5" fill="#222730" stroke="#0f172a" strokeWidth="1.2" />
          <rect x="19" y="27" width="58" height="33" rx="1.6" fill="#cbd5e1" stroke="#475569" strokeWidth="0.9" />
          <rect x="23" y="33" width="50" height="21" rx="1.2" fill="#d99a42" stroke="#1e293b" strokeWidth="1.1" />
          <path d="M24 30h48" stroke="#f8fafc" strokeWidth="2.4" strokeLinecap="round" />
          <rect x="79" y="27" width="14" height="33" rx="1.2" fill="#0f172a" />
          <rect x="81.5" y="31" width="9" height="4.5" rx="0.8" fill="#34d399" />
          {[40, 45, 50, 55].map(y => (
            <path key={y} d={`M82 ${y}h2.8M87 ${y}h2.8`} stroke="#cbd5e1" strokeWidth="1.6" strokeLinecap="round" />
          ))}
        </g>
      );
    case 'microwave':
      return (
        <g>
          <ellipse cx="56" cy="68" rx="34" ry="3" fill="#2c3e55" opacity="0.15" />
          <rect x="20" y="61" width="6" height="5" fill="#1e293b" />
          <rect x="86" y="61" width="6" height="5" fill="#1e293b" />
          <rect x="17" y="26" width="78" height="36" rx="2.5" fill="#cbd5e1" stroke="#475569" strokeWidth="1" />
          <rect x="19" y="28" width="56" height="32" rx="1.5" fill="#151920" stroke="#64748b" strokeWidth="0.8" />
          <polygon points="22,30 46,30 30,58 21,58" fill="#ffffff" opacity="0.09" />
          <path d="M70 33v22" stroke="#e2e8f0" strokeWidth="2.6" strokeLinecap="round" />
          <rect x="77" y="28" width="16" height="32" rx="1.2" fill="#0f172a" />
          <rect x="80" y="31.5" width="10" height="4.5" rx="0.8" fill="#34d399" />
          {[40, 44.5, 49].map(y => <path key={y} d={`M80.5 ${y}h9`} stroke="#94a3b8" strokeWidth="1.5" strokeLinecap="round" />)}
          <circle cx="85" cy="55" r="3.2" fill="#cbd5e1" stroke="#334155" strokeWidth="0.8" />
        </g>
      );
    case 'inoxSink':
      return (
        <g>
          <ellipse cx="56" cy="64" rx="44" ry="3.4" fill="#2c3e55" opacity="0.14" />
          {/* Torneira monocomando cromada centralizada */}
          <path d="M56 44V26Q56 20 62 20H70" fill="none" stroke="#64748b" strokeWidth="3" strokeLinecap="round" />
          <path d="M55.2 44V26Q55.2 21 62 21H69" fill="none" stroke="#e2e8f0" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M50 35h6" stroke="#475569" strokeWidth="2.2" strokeLinecap="round" />
          {/* Frontão e borda inox */}
          <rect x="11" y="38" width="90" height="5.5" rx="0.9" fill="#9fb0bd" stroke="#52657a" strokeWidth="0.9" />
          <rect x="10" y="43.5" width="92" height="5.8" rx="1.1" fill="#d8e1e8" stroke="#52657a" strokeWidth="1" />
          <path d="M13 45.4H99" stroke="#ffffff" strokeWidth="1.2" opacity="0.8" />
          {/* Cuba centralizada projetada sob o tampo */}
          <path d="M40 49.3h32l-2 12H42Z" fill="#94a3b8" stroke="#475569" strokeWidth="1" />
          <path d="M16 74H96" stroke="#9aaabf" strokeWidth="1" strokeDasharray="3 3" />
        </g>
      );
    case 'sink':
      return (
        <g>
          <ellipse cx="56" cy="75" rx="40" ry="2.6" fill="#2c3e55" opacity="0.15" />
          <path d="M50 26V15Q50 11 54 11H59" fill="none" stroke="#475569" strokeWidth="2.4" strokeLinecap="round" />
          <rect x="18" y="25" width="76" height="5" rx="1" fill="#d8e1e8" stroke="#64748b" strokeWidth="1" />
          <rect x="20" y="30" width="72" height="43" rx="1.2" fill="#f3f0e9" stroke="#8c9aa6" strokeWidth="1.1" />
          <path d="M56 31V72" stroke="#8c9aa6" strokeWidth="1" />
          <path d="M52 46v10M60 46v10" stroke="#475569" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      );
    case 'washer':
      return (
        <g>
          <ellipse cx="56" cy="76" rx="28" ry="2.6" fill="#2c3e55" opacity="0.15" />
          <rect x="30" y="16" width="52" height="58" rx="3" fill={ceramic} stroke="#7c8c9c" strokeWidth="1.2" />
          <rect x="31" y="17" width="50" height="12" rx="2" fill="#e5ebf0" stroke="#94a3b8" strokeWidth="0.8" />
          <rect x="34" y="20" width="14" height="6" rx="1" fill="#ffffff" stroke="#94a3b8" strokeWidth="0.7" />
          <circle cx="56" cy="23" r="3.2" fill="#cbd5e1" stroke="#475569" strokeWidth="0.9" />
          <rect x="65" y="21" width="11" height="4" rx="0.8" fill="#1e293b" />
          <circle cx="56" cy="51" r="15.5" fill="#cbd5e1" stroke="#475569" strokeWidth="1.4" />
          <circle cx="56" cy="51" r="11" fill="#5e768c" stroke="#334155" strokeWidth="1" />
          <path d="M48 45Q56 41 64 46" fill="none" stroke="#dbeafe" strokeWidth="1.6" opacity="0.6" strokeLinecap="round" />
        </g>
      );
    case 'laundryTub':
      return (
        <g>
          <ellipse cx="56" cy="76" rx="22" ry="2.6" fill="#2c3e55" opacity="0.15" />
          <path d="M56 26V18Q56 15 60 15H63" fill="none" stroke="#475569" strokeWidth="2.2" strokeLinecap="round" />
          <rect x="46" y="47" width="20" height="28" rx="1.5" fill="#e4e9ee" stroke="#7c8c9c" strokeWidth="1" />
          <path d="M29 26H83V44Q83 51 74 51H38Q29 51 29 44Z" fill={ceramic} stroke="#64748b" strokeWidth="1.2" />
          <path d="M35 34H77M35 39H77M35 44H77" stroke="#b6c2ce" strokeWidth="1" />
        </g>
      );
    case 'toilet':
      return (
        <g>
          <ellipse cx="56" cy="76" rx="20" ry="2.6" fill="#2c3e55" opacity="0.15" />
          {/* Caixa acoplada */}
          <rect x="40" y="14" width="32" height="26" rx="3.5" fill={ceramic} stroke="#64748b" strokeWidth="1.2" />
          <rect x="52" y="12.5" width="8" height="2.2" rx="1" fill="#94a3b8" />
          {/* Bacia vista de frente */}
          <path d="M39 40H73Q74 58 64 62L67 74H45L48 62Q38 58 39 40Z" fill={ceramic} stroke="#64748b" strokeWidth="1.2" />
          <rect x="37" y="38.5" width="38" height="4.2" rx="2" fill="#e6ecf1" stroke="#64748b" strokeWidth="1" />
        </g>
      );
    case 'bathSink':
      return (
        <g>
          <ellipse cx="56" cy="76" rx="26" ry="2.6" fill="#2c3e55" opacity="0.15" />
          {/* Espelho */}
          <rect x="38" y="8" width="36" height="22" rx="2.5" fill="#c7e6f5" stroke="#64748b" strokeWidth="1.1" />
          <path d="M40 10H60L40 26Z" fill="#ffffff" opacity="0.55" />
          {/* Torneira + Cuba + Gabinete */}
          <path d="M56 38V33.5Q56 32 59 32" fill="none" stroke="#475569" strokeWidth="2" strokeLinecap="round" />
          <rect x="41" y="37" width="30" height="6" rx="2.5" fill={ceramic} stroke="#64748b" strokeWidth="1" />
          <rect x="32" y="43" width="48" height="31" rx="1.5" fill={oak} stroke={oakDark} strokeWidth="1.1" />
          <path d="M56 44V73" stroke={oakDark} strokeWidth="0.9" />
          <path d="M52 54v8M60 54v8" stroke={walnut} strokeWidth="1.5" strokeLinecap="round" />
        </g>
      );
    case 'shower':
      return (
        <g>
          <ellipse cx="56" cy="77" rx="32" ry="2.4" fill="#2c3e55" opacity="0.15" />
          <rect x="26" y="70" width="60" height="5" rx="1" fill="#e2e8f0" stroke="#64748b" strokeWidth="1" />
          {/* Ducha superior */}
          <path d="M56 12V19M49 21H63" stroke="#475569" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M51 25L48 33M56 25V34M61 25L64 33" stroke="#60a5fa" strokeWidth="1.2" strokeDasharray="2 2" />
          {/* Box de vidro */}
          <rect x="28" y="10" width="56" height="60" fill="#bce0f2" fillOpacity="0.48" stroke="#475569" strokeWidth="1.4" />
          <path d="M56 10V70" stroke="#475569" strokeWidth="1.2" />
          <path d="M30 12H52L30 46Z" fill="#ffffff" opacity="0.4" />
          <path d="M52 36v12" stroke="#334155" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      );
    case 'bathtub':
      return (
        <g>
          <ellipse cx="56" cy="75" rx="44" ry="3" fill="#2c3e55" opacity="0.16" />
          <path d="M84 39V28Q84 25 80 25H77" fill="none" stroke="#475569" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M16 39H96L91 68Q90 73 84 73H28Q22 73 21 68Z" fill={ceramic} stroke="#64748b" strokeWidth="1.3" />
          <rect x="14" y="36.5" width="84" height="4.5" rx="2" fill="#e9eff5" stroke="#64748b" strokeWidth="1" />
          <path d="M24 46Q56 49 88 46" fill="none" stroke="#cbd5e1" strokeWidth="1.2" />
        </g>
      );
    case 'rug':
      return (
        <g>
          <polygon points="22,42 90,42 102,68 10,68" fill="#dfd5c6" stroke="#8e816e" strokeWidth="1.2" />
          <polygon points="28,46 84,46 93,64 19,64" fill="none" stroke="#a69781" strokeWidth="1" strokeDasharray="4 2.5" />
          <path d="M10 68h92" stroke="#7d705e" strokeWidth="1.8" />
        </g>
      );
    case 'plant':
      return (
        <g>
          <ellipse cx="56" cy="76" rx="18" ry="2.6" fill="#2c3e55" opacity="0.15" />
          {/* Folhagem frontal em camadas */}
          <path d="M56 49C42 38 30 33 27 21C39 22 49 30 56 45Z" fill="#426f50" stroke="#2c4f38" strokeWidth="0.9" />
          <path d="M56 49C70 38 82 33 85 21C73 22 63 30 56 45Z" fill="#4b7b59" stroke="#2c4f38" strokeWidth="0.9" />
          <path d="M56 47C49 31 44 19 52 10C60 19 63 31 56 47Z" fill="#5e9168" stroke="#2c4f38" strokeWidth="0.9" />
          <path d="M56 49C42 44 33 45 28 38C39 36 49 39 56 49Z" fill="#76a374" stroke="#2c4f38" strokeWidth="0.8" />
          <path d="M56 49C70 44 79 45 84 38C73 36 63 39 56 49Z" fill="#76a374" stroke="#2c4f38" strokeWidth="0.8" />
          {/* Vaso */}
          <polygon points="41,49 71,49 66,74 46,74" fill="#d9c6b4" stroke="#8f7862" strokeWidth="1.2" />
          <rect x="39" y="46" width="34" height="4.5" rx="1.5" fill="#e6d6c7" stroke="#8f7862" strokeWidth="1" />
        </g>
      );
    case 'pillar':
      return (
        <g>
          <ellipse cx="56" cy="77" rx="20" ry="2.6" fill="#2c3e55" opacity="0.16" />
          <rect x="42" y="10" width="28" height="64" fill="#e6e3db" stroke="#526072" strokeWidth="1.2" />
          <rect x="39" y="8" width="34" height="5" rx="0.8" fill="#cbd5e1" stroke="#475569" strokeWidth="1" />
          <rect x="39" y="71" width="34" height="5" rx="0.8" fill="#cbd5e1" stroke="#475569" strokeWidth="1" />
        </g>
      );
    case 'stairs':
      return (
        <g>
          <path d="M16 74V62H32V50H48V38H64V26H80V14H96V74Z" fill="#e5e1d8" stroke="#475569" strokeWidth="1.2" />
          {[
            [16, 62], [32, 50], [48, 38], [64, 26], [80, 14],
          ].map(([x, y], i) => (
            <rect key={i} x={x - 1} y={y - 2} width="17" height="3.2" rx="0.6" fill={oak} stroke={oakDark} strokeWidth="0.7" />
          ))}
          <path d="M18 46L84 6" stroke={walnut} strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );
  }
}

/**
 * Elevação frontal (imagem de frente) usada na seleção de móveis do catálogo,
 * enquanto `FurnitureSymbol` exibe o desenho técnico visto de cima sobre a planta 2D.
 */
export function FurnitureFrontPreview({
  kind,
  modelId,
  className = 'rp-front-preview',
}: {
  kind: Kind;
  modelId?: string;
  className?: string;
}) {
  const florenca = parseFlorencaModelId(modelId);
  return (
    <svg
      className={className}
      viewBox="0 0 112 84"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      data-preview="front"
    >
      {kind === 'person' ? (
        <image width="112" height="84" preserveAspectRatio="xMidYMid meet" href={import.meta.env.BASE_URL + RODRIGO.thumbnail} />
      ) : florenca ? <FlorencaFront parsed={florenca} /> : <BasicFront kind={kind} />}
    </svg>
  );
}
