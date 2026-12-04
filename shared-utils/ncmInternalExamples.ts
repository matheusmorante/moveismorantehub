/** An internal search alias used as a product example for an NCM. */
export interface NcmInternalExample {
  term: string;
  weight: number | null;
}

const GENERIC_WORDS = new Set([
  'a', 'aco', 'as', 'com', 'da', 'das', 'de', 'dos', 'do', 'e', 'em', 'estofada', 'estofado',
  'inox', 'madeira', 'madeiras', 'mdf', 'mdp', 'metal', 'metalica', 'metalico', 'metalicos',
  'moveis', 'movel', 'na', 'nas', 'no', 'nos', 'o', 'os', 'outras', 'outros', 'para', 'plastico',
  'plasticos',
]);

const PRODUCT_TYPES: Readonly<Record<string, ReadonlySet<string>>> = {
  mesa: new Set(['jantar', 'centro', 'lateral', 'cabeceira', 'reuniao', 'escritorio', 'computador', 'apoio']),
  cadeira: new Set(['jantar', 'dobravel', 'infantil', 'jardim']),
  armario: new Set(['aereo', 'multiuso', 'forno', 'cozinha', 'quarto', 'escritorio', 'banheiro']),
  balcao: new Set(['cooktop', 'pia', 'fruteira', 'buffet', 'tampo']),
};

const getExampleCategory = (term: string): string => {
  const words = term
    .toLocaleLowerCase('pt-BR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const category = words.find((word) => !GENERIC_WORDS.has(word)) || words[0] || '';
  const qualifier = words.find((word) => PRODUCT_TYPES[category]?.has(word));
  return qualifier ? `${category}:${qualifier}` : category;
};

/** Show the available kinds of products, keeping the matching search term first. */
export const summarizeNcmInternalExamples = (
  aliases: readonly NcmInternalExample[],
  priorityTerm?: string | null,
): string | null => {
  const ordered = [...aliases].sort((left, right) =>
    (right.weight ?? 0) - (left.weight ?? 0) ||
    right.term.length - left.term.length ||
    left.term.localeCompare(right.term, 'pt-BR')
  );
  if (priorityTerm) {
    const index = ordered.findIndex(({ term }) => term === priorityTerm);
    if (index > 0) ordered.unshift(...ordered.splice(index, 1));
  }

  const seenCategories = new Set<string>();
  const examples: string[] = [];
  for (const { term: rawTerm } of ordered) {
    const term = rawTerm.trim();
    const category = getExampleCategory(term);
    if (!term || !category || seenCategories.has(category)) continue;
    seenCategories.add(category);
    examples.push(term);
  }
  return examples.length ? examples.join('; ') : null;
};
