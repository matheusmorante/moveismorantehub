/** Extrai o texto útil da resposta da IA, aceitando JSON estruturado ou texto puro. */
export function extractDescriptionText(rawResponse: string): string {
  let cleanText = rawResponse.trim();
  if (cleanText.startsWith('{') && cleanText.endsWith('}')) {
    try {
      const parsed = JSON.parse(cleanText);
      const extracted =
        parsed.product_description ||
        parsed.improvedDescription ||
        parsed.description ||
        parsed.text ||
        parsed.content;
      if (extracted && typeof extracted === 'string') {
        cleanText = extracted.trim();
      }
    } catch (err) {
      console.warn('[aiProductCatalogService] Falha no parse JSON de descrição:', err);
    }
  }
  return cleanText;
}

/**
 * Sanitiza a descrição gerada pela IA para garantir conformidade estrita com as regras de catálogo:
 * 1. A característica 'Cor' NUNCA deve ser apresentada na descrição do produto (pertence às variações)
 * 2. O termo com barra 'Modelo/Linha' ou 'Linha/Modelo' NUNCA deve ser apresentado com a barra '/'
 */
export function sanitizeGeneratedProductDescription(text: string): string {
  if (!text) return '';
  return text
    .split('\n')
    .filter((line) => !/^[-*•]?\s*cor\s*:\s*.+/i.test(line.trim()))
    .map((line) => {
      const match = line.match(
        /^([-*•]?\s*)(?:modelo\s*\/\s*linha|linha\s*\/\s*modelo)\s*:\s*(.+)$/i
      );
      if (match) {
        const [, prefix, value] = match;
        const valTrimmed = value.trim();
        const valLower = valTrimmed.toLowerCase();
        if (valLower.startsWith('linha ')) {
          return `${prefix}Linha: ${valTrimmed.replace(/^linha\s+/i, '')}`;
        }
        if (valLower.startsWith('modelo ')) {
          return `${prefix}Modelo: ${valTrimmed.replace(/^modelo\s+/i, '')}`;
        }
        return `${prefix}Modelo: ${valTrimmed}`;
      }
      return line;
    })
    .join('\n');
}

/** Decodifica JSON mesmo quando envolto em cercas markdown ou texto auxiliar. */
export function parseJsonSafe<T>(rawText: string, fallback: T): T {
  try {
    const cleaned = rawText
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
    const match = cleaned.match(/\{[\s\S]*\}/);
    return JSON.parse(match ? match[0] : cleaned);
  } catch {
    return fallback;
  }
}
