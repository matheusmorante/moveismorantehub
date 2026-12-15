const BRANDS = [
  'Mopar', 'Faimec', 'Moval', 'Doripel', 'Darmovel', 'Castro', 'Móveis Sul', 'Moveis Sul',
  'Indekes', 'Evidência', 'Evidencia', 'Aramóveis', 'Aramoveis', 'Cadorin', 'JK',
  'Notável Móveis', 'Notável Moveis', 'Notavel', 'Qmovi', 'Gelius', 'Bianchi', 'Maxel',
  'Damulti', 'Telasul', 'Henn', 'MGM', 'Luciane', 'Móveis Europa', 'Moveis Europa', 'Cristalflex', 'Demóbile', 'Demobile', 'THB',
];

const BRAND_NORMALIZATIONS = [
  [/aram[oó]veis/i, 'Aramóveis'],
  [/evid[eê]ncia/i, 'Evidência'],
  [/not[aá]vel/i, 'Notável Móveis'],
  [/m[oó]veis sul/i, 'Móveis Sul'],
  [/m[oó]veis europa/i, 'Móveis Europa'],
  [/dem[oó]bile/i, 'Demóbile'],
];

const MODELS = [
  'Florida', 'Flórida', 'Texas', 'Turim', 'Viena', 'Curitiba', 'Espanha', 'Grécia', 'Grecia',
  'Paris', 'Genebra', 'San Marino', 'Siena', 'Fortaleza', 'Fênix', 'Fenix', 'Pequim',
  'Sonata', 'Serena', 'Florence', 'Coimbra', 'Americano', 'São Paulo', 'Sao Paulo',
  'Bragança', 'Braganca', 'Califórnia', 'California', 'Isabela', 'Bergamo', 'Bérgame',
  'Absolut', 'Moema', 'Chile', 'Montevideu', 'New Xangai', 'New Mônaco', 'New Monaco',
  'Portugal', 'Salvador', 'Q Encanto Slim', 'Las Vegas', 'Londres', 'Atlanta', 'Monza',
  'Moscou', 'Nt5015', 'Rudá', 'Ruda', 'Toquio', 'Tóquio', 'Sidney', 'Capri', 'Splendore',
  'Verona', 'Dueto', 'Grife', 'Flora', 'Vegas', 'Vênus', 'Venus', 'Lille', 'Malta', 'Lara',
  'Geórgia', 'Georgia', 'França', 'Franca', 'Aconchego', 'Pop', 'Florença', 'Florenca', 'Laura',
  'Isis', 'Dália New', 'Dalia New', 'Grazi', 'Sophia', 'Catarina', 'Star', 'Tunísia', 'Tunisia',
  'Divina', 'Cadis', 'Dulce', 'Lorena', 'Napoli', 'Dubai', 'Apolo', '2030',
];

const MODEL_NORMALIZATIONS = [
  [/fl[oó]rida/i, 'Flórida'],
  [/gr[eé]cia/i, 'Grécia'],
  [/f[eê]nix/i, 'Fênix'],
  [/s[aã]o paulo/i, 'São Paulo'],
  [/bragan[cç]a/i, 'Bragança'],
  [/calif[oó]rnia/i, 'Califórnia'],
  [/new m[oô]naco/i, 'New Mônaco'],
  [/t[oó]quio/i, 'Tóquio'],
  [/v[eê]nus/i, 'Vênus'],
  [/ge[oó]rgia/i, 'Geórgia'],
  [/fran[cç]a/i, 'França'],
  [/floren[cç]a/i, 'Florença'],
  [/d[aá]lia new/i, 'Dália New'],
  [/tun[ií]sia/i, 'Tunísia'],
  [/rud[aá]/i, 'Rudá'],
];

function canonicalizeMatch(rawValue, rules) {
  for (const [pattern, canonical] of rules) {
    if (pattern.test(rawValue)) return canonical;
  }
  return rawValue;
}

/** Extrai a marca padronizada a partir dos campos ou descrição do produto. */
export function extractBrand(p) {
  if (p.brand && p.brand.trim() && p.brand !== 'Não se aplica') return p.brand.trim();
  const text = `${p.name} ${p.description || ''}`;
  for (const b of BRANDS) {
    if (new RegExp(`\\b${b}\\b`, 'i').test(text)) {
      return canonicalizeMatch(b, BRAND_NORMALIZATIONS);
    }
  }
  return 'Móveis Morante';
}

/** Extrai o nome do modelo/linha a partir do nome ou descrição do produto. */
export function extractModel(p) {
  for (const m of MODELS) {
    const reg = new RegExp(`\\b${m}\\b`, 'i');
    if (reg.test(p.name) || reg.test(p.description || '')) {
      return canonicalizeMatch(m, MODEL_NORMALIZATIONS);
    }
  }
  return p.name
    .replace(/guarda[ -]?roupa|cômoda|comoda|balcão|balcao|cozinha compacta|cozinha modulada/gi, '')
    .trim()
    .split(' ')[0] || 'Padrão';
}

/** Extrai a quantidade de portas formatada. */
export function extractDoors(p) {
  const text = `${p.name} ${p.description || ''}`;
  const m = text.match(/(\d+)\s*(?:portas?|pt\b|p\b)/i);
  if (!m) return null;
  const num = parseInt(m[1], 10);
  return num === 1 ? '1 porta' : `${num} portas`;
}

/** Extrai a quantidade de gavetas formatada. */
export function extractDrawers(p) {
  const text = `${p.name} ${p.description || ''}`;
  const m = text.match(/(\d+)\s*(?:gavetas?|gv\b)/i);
  if (!m) return null;
  const num = parseInt(m[1], 10);
  return num === 1 ? '1 gaveta' : `${num} gavetas`;
}

function extractMeasureDimension(text, labelPattern, currentValue, meterThreshold) {
  if (currentValue && currentValue !== '0') return currentValue;
  const match = text.match(
    new RegExp(`${labelPattern}(?:\\s*externa|\\s*total)?\\s*[:=]\\s*(\\d+(?:[.,]\\d+)?)\\s*(?:cm|m\\b|mm)?`, 'i')
  );
  if (!match) return currentValue;
  let value = match[1].replace(',', '.');
  if (parseFloat(value) < meterThreshold) {
    value = Math.round(parseFloat(value) * 100).toString();
  }
  return value;
}

/** Extrai altura, largura e profundidade em centímetros. */
export function extractDimensions(p) {
  const text = `${p.description || ''} ${p.measures || ''}`;
  return {
    altura: extractMeasureDimension(text, 'altura', p.height || null, 3.5),
    largura: extractMeasureDimension(text, 'largura', p.width || null, 3.5),
    profundidade: extractMeasureDimension(text, 'profundidade', p.depth || null, 1.5),
  };
}

/** Infere o material estrutural do produto (MDP, MDF/MDP ou 100% MDF). */
export function extractStructure(p) {
  const text = `${p.name} ${p.description || ''}`;
  if (/100%\s*mdf/i.test(text)) return '100% MDF';
  if (/mdf\/mdp|mdp\/mdf/i.test(text)) return 'MDF/MDP';
  if (/\bmdp\b/i.test(text) && !/\bmdf\b/i.test(text)) return 'MDP';
  if (/\bmdf\b/i.test(text) && !/\bmdp\b/i.test(text)) return '100% MDF';
  return 'MDP';
}

/** Infere o tipo de abertura das portas. */
export function extractDoorType(p) {
  const text = `${p.name} ${p.description || ''}`;
  if (/correr.*basculante|basculante.*correr/i.test(text)) return 'Correr + Basculante';
  if (/bater.*basculante|basculante.*bater/i.test(text)) return 'Bater + Basculante';
  if (/portas? de correr/i.test(text)) return 'Correr';
  if (/basculante/i.test(text)) return 'Basculante';
  return 'Bater';
}

/** Infere o tipo/material da corrediça. */
export function extractSlideType(p) {
  const text = `${p.name} ${p.description || ''}`;
  if (/telesc[oó]pica/i.test(text)) return 'Corrediça telescópica';
  if (/met[aá]lica/i.test(text)) return 'Corrediça metálica simples';
  if (/pl[aá]stica/i.test(text)) return 'Guia plástica';
  return 'Corrediça metálica simples';
}

/** Infere se o produto possui espelho. */
export function extractMirror(p) {
  const text = `${p.name} ${p.description || ''}`;
  if (/sem espelho/i.test(text)) return 'Não';
  if (/com espelho|espelhad[ao]|possui espelho/i.test(text)) return 'Sim';
  return 'Não';
}
