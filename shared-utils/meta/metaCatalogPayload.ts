export {
  META_CATALOG_GLOBAL_PREFIX,
  META_CATALOG_WHATSAPP_BASE_DESCRIPTION,
  type MetaCatalogItem,
  type MetaCatalogOpportunitySource,
  type MetaCatalogProductSource,
  type MetaCatalogVariationSource,
} from './metaCatalogConstants';
import {
  META_CATALOG_GLOBAL_PREFIX,
  META_CATALOG_WHATSAPP_BASE_DESCRIPTION,
  type MetaCatalogItem,
  type MetaCatalogOpportunitySource,
  type MetaCatalogProductSource,
  type MetaCatalogVariationSource,
} from './metaCatalogConstants';

function normalizeLineEndings(value: string | null | undefined): string {
  return String(value ?? '').replace(/\r\n/g, '\n').trim();
}

function formatBoldItalicLine(line: string): string {
  const trimmed = line.trim();
  if (!trimmed) return '';
  const unwrapped = trimmed
    .replace(/^\*{3}(.+)\*{3}$/, '$1')
    .replace(/^\*_(.+)_\*$/, '$1')
    .replace(/^_\*(.+)\*_$/, '$1')
    .trim();
  return unwrapped ? `*_${unwrapped}_*` : '';
}

/** Resolve a oportunidade associada ao item, aceitando relação única ou em lista do Supabase. */
export function resolveMetaCatalogOpportunity(source?: {
  opportunity?: MetaCatalogOpportunitySource | null;
  opportunities?: MetaCatalogOpportunitySource | readonly MetaCatalogOpportunitySource[] | null;
} | null): MetaCatalogOpportunitySource | null {
  if (!source) return null;
  if (source.opportunity) return source.opportunity;
  if (Array.isArray(source.opportunities)) return source.opportunities[0] ?? null;
  return source.opportunities ?? null;
}

/**
 * Formata o aviso da oportunidade em parágrafos separados, com negrito e itálico
 * compatível com o WhatsApp (`*_texto_*` por linha, sem atravessar quebras de linha).
 */
export function formatMetaCatalogOpportunityNotice(
  opportunity?: MetaCatalogOpportunitySource | null
): string {
  const rawObservations = normalizeLineEndings(opportunity?.observations);
  if (!rawObservations) return '';

  const oppName = String(opportunity?.name ?? '').trim();
  const oppLabel = oppName ? ` (${oppName})` : '';
  const lines = rawObservations.split('\n');

  if (lines.length === 1) {
    return formatBoldItalicLine(`⚠️ Aviso Importante${oppLabel}: ${rawObservations}`);
  }

  const formattedParagraphs = rawObservations
    .split(/\n{2,}/)
    .map((paragraph) =>
      paragraph
        .split('\n')
        .map(formatBoldItalicLine)
        .filter(Boolean)
        .join('\n')
    )
    .filter(Boolean);

  if (oppName && formattedParagraphs[0] === formatBoldItalicLine(oppName)) {
    formattedParagraphs.shift();
  }

  const header = formatBoldItalicLine(`⚠️ Aviso Importante${oppLabel}:`);
  return [header, ...formattedParagraphs].filter(Boolean).join('\n\n');
}

function stripLeadingPrefixes(text: string, prefixes: readonly string[]): string {
  const validPrefixes = prefixes.filter(Boolean);
  let remaining = text;
  let stripped = true;

  while (stripped && remaining) {
    stripped = false;
    for (const prefix of validPrefixes) {
      if (remaining.startsWith(prefix)) {
        remaining = remaining.slice(prefix.length).trim();
        stripped = true;
      }
    }
  }

  return remaining;
}

/**
 * Monta uma descrição única: descrição base (sem duplicar prefixo), aviso da
 * oportunidade em negrito/itálico em parágrafo separado (quando houver) e texto do item.
 */
export function buildMetaCatalogDescription(
  productDescription: string | null | undefined,
  whatsappBaseDescription?: string | null,
  opportunity?: MetaCatalogOpportunitySource | null
): string {
  const globalPrefix = normalizeLineEndings(META_CATALOG_GLOBAL_PREFIX);
  const configuredBase = normalizeLineEndings(
    whatsappBaseDescription ?? META_CATALOG_WHATSAPP_BASE_DESCRIPTION
  );
  const itemDescription = stripLeadingPrefixes(
    normalizeLineEndings(productDescription),
    [globalPrefix, configuredBase]
  );
  const opportunityNotice = formatMetaCatalogOpportunityNotice(opportunity);
  const shouldInsertNotice = Boolean(
    opportunityNotice && !itemDescription.startsWith(opportunityNotice)
  );

  return [
    configuredBase,
    shouldInsertNotice ? opportunityNotice : '',
    itemDescription,
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Resolve a taxonomia do produto para a Meta: "Ambiente > Categoria"
 */
export function resolveProductType(product: {
  product_categories?: Array<{
    categories?: { name?: string | null; type?: string | null } | null;
  }> | null;
  group_name?: string | null;
  groupName?: string | null;
}): string {
  const relations = product.product_categories || [];

  const parentCategories = relations
    .map((pc) => pc.categories)
    .filter((cat): cat is { name: string; type: string } => Boolean(cat && cat.type === 'category'))
    .map((cat) => cat.name)
    .filter(Boolean);

  const environments = relations
    .map((pc) => pc.categories)
    .filter((cat): cat is { name: string; type: string } => Boolean(cat && cat.type === 'environment'))
    .map((cat) => cat.name)
    .filter(Boolean);

  if (environments.length > 0 && parentCategories.length > 0) {
    return `${environments[0]} > ${parentCategories[0]}`;
  }
  if (parentCategories.length > 0) {
    return String(parentCategories[0]);
  }
  if (environments.length > 0) {
    return String(environments[0]);
  }

  const group = product.groupName || product.group_name;
  if (group && group !== 'Furniture') {
    return group;
  }

  return 'Móveis';
}

/**
 * Detecta se uma string é um slug em vez de um SKU canônico.
 */
export function isSlugSku(val: string | null | undefined): boolean {
  if (!val) return false;
  const s = String(val).trim();
  if (s === '01-7bdb15') return true;
  if (/^[a-z0-9]+(-[a-z0-9]+){2,}$/.test(s) && /[a-z]/.test(s)) {
    if (!/^(sku|default|cod)-/i.test(s)) {
      return true;
    }
  }
  return false;
}

/**
 * Extrai características de Cor e Tamanho da variação.
 */
export function extractVariationAttributes(attributes: unknown): { color: string; size: string } {
  let color = '';
  let size = '';

  if (Array.isArray(attributes)) {
    const corAttr = attributes.find(
      (a: any) =>
        a &&
        (a.name?.toLowerCase() === 'cor' ||
          a.key?.toLowerCase() === 'cor' ||
          a.attribute_name?.toLowerCase() === 'cor')
    );
    if (corAttr) color = String(corAttr.value || corAttr.option || '').trim();

    const tamAttr = attributes.find(
      (a: any) =>
        a &&
        (a.name?.toLowerCase() === 'tamanho' ||
          a.key?.toLowerCase() === 'tamanho' ||
          a.attribute_name?.toLowerCase() === 'tamanho')
    );
    if (tamAttr) size = String(tamAttr.value || tamAttr.option || '').trim();
  } else if (attributes && typeof attributes === 'object') {
    const record = attributes as Record<string, unknown>;
    color = String(record.Cor || record.cor || '').trim();
    size = String(record.Tamanho || record.tamanho || '').trim();
  }

  return { color, size };
}

/**
 * Constrói a descrição combinando prefixo comercial, aviso de oportunidade e texto base.
 */
export function buildDescription(
  parentTitle: string,
  baseDescription: string | null | undefined,
  opportunity?: MetaCatalogOpportunitySource | null
): string {
  const globalPrefix = normalizeLineEndings(META_CATALOG_GLOBAL_PREFIX);
  const opportunityNotice = formatMetaCatalogOpportunityNotice(opportunity);
  const content = normalizeLineEndings(baseDescription || parentTitle);

  return [globalPrefix, opportunityNotice, content].filter(Boolean).join('\n\n');
}

/**
 * Constrói a lista final de itens do catálogo Meta a partir dos produtos e variações elegíveis.
 */
export function buildMetaCatalogItems(
  products: readonly MetaCatalogProductSource[],
  variations: readonly MetaCatalogVariationSource[],
  opportunities: readonly MetaCatalogOpportunitySource[]
): MetaCatalogItem[] {
  const oppMap = new Map<string, MetaCatalogOpportunitySource>();
  opportunities.forEach((opportunity) => {
    oppMap.set(opportunity.id, opportunity);
  });

  const allItems: MetaCatalogItem[] = [];

  for (const parent of products) {
    if (
      parent.deleted ||
      parent.deleted_at !== null ||
      parent.status !== 'published' ||
      parent.is_draft
    ) {
      continue;
    }

    // Exclui produtos desativados (active: false), exceto salvados que têm active: false por definição
    const isSalvado = parent.is_salvado === true || parent.product_kind === 'salvado';
    if (!isSalvado && parent.active === false) {
      continue;
    }

    const isParentPublished = parent.status === 'published';
    const parentVariations = variations.filter(
      (variation) =>
        variation.product_id === parent.id &&
        variation.status !== 'hidden' &&
        variation.status !== 'draft' &&
        (isSalvado || variation.active !== false) &&
        (variation.status === 'published' || (!variation.status && isParentPublished))
    );
    const hasPublishedVars = parentVariations.some((v) => v.status === 'published');

    if (!isParentPublished && !hasPublishedVars) {
      continue;
    }

    const parentTitle =
      parent.name ||
      parent.title ||
      (parent.description ? parent.description.split('\n')[0] : 'Produto Morante');

    const opportunity = parent.opportunity_id ? oppMap.get(parent.opportunity_id) : null;
    const baseDescription = parent.whatsapp_description || parent.description || parentTitle;
    const fullDescription = buildDescription(parentTitle, baseDescription, opportunity);
    const productType = resolveProductType(parent);
    const parentCondition =
      parent.condition === 'usado' || parent.condition === 'used'
        ? 'used'
        : parent.is_salvado
          ? 'refurbished'
          : 'new';
    const parentSlug = parent.slug || parent.id;

    if (parentVariations.length > 0) {
      for (const variation of parentVariations) {
        const { color: attrColor, size: attrSize } = extractVariationAttributes(variation.attributes);
        const color = variation.color || attrColor || '';
        const size = variation.size || attrSize || '';

        const fallbackVariationTitle = [color, size].filter(Boolean).join(' / ');
        const variationTitle =
          String(variation.name || '').trim() ||
          (fallbackVariationTitle ? `${parentTitle} - ${fallbackVariationTitle}` : parentTitle);

        let variationImages: string[] = [];
        if (variation.image_url) {
          variationImages = String(variation.image_url)
            .split(',')
            .map((image) => image.trim())
            .filter(Boolean);
        }
        if (
          variationImages.length === 0 &&
          Array.isArray(parent.images) &&
          parent.images.length > 0
        ) {
          variationImages = parent.images;
        }

        const hasVarSpecificPrice = Boolean(variation.sales_price || variation.price);
        const isParentPrice =
          variation.use_parent_price === true ||
          (!hasVarSpecificPrice && variation.use_parent_price !== false);
        const rawVarPrice = isParentPrice
          ? parent.sales_price || parent.unit_price || parent.price || 0
          : variation.sales_price || variation.price || parent.sales_price || parent.price || 0;

        const hasVarSpecificPromo = Boolean(variation.promo_price);
        const isParentPromo =
          variation.use_parent_promo_price === true ||
          (!hasVarSpecificPromo && variation.use_parent_promo_price !== false);
        const rawVarPromo = isParentPromo
          ? parent.promo_price
          : variation.promo_price || parent.promo_price;

        let varPrice = Number(rawVarPrice || 0);
        const varPromo = Number(rawVarPromo || 0);
        if (varPrice <= 0 && varPromo > 0) {
          varPrice = varPromo;
        }

        const varLink = `https://moveismorante.com.br/produto/${parentSlug}?var=${variation.id}`;

        const rawVarSku = String(variation.sku || variation.code || '').trim();
        const varSku =
          (!isSlugSku(rawVarSku) && rawVarSku ? rawVarSku : '') ||
          (parent.code
            ? `${parent.code}-${String(parentVariations.indexOf(variation) + 1).padStart(2, '0')}`
            : variation.id);

        allItems.push({
          id: variation.id,
          code: varSku,
          name: variationTitle,
          description: fullDescription,
          sales_price: varPrice,
          promo_price: varPromo > 0 && varPromo < varPrice ? varPromo : undefined,
          opportunityName: opportunity?.name || undefined,
          activeCampaignNames: variation.activeCampaignNames || [],
          stock: variation.stock !== undefined ? variation.stock : parent.stock,
          active: true,
          status: 'published',
          isPublished: true,
          images: variationImages,
          brand: parent.brand || 'Móveis Morante',
          group_name: parent.group_name,
          productType,
          condition: parentCondition,
          is_salvado: Boolean(parent.is_salvado),
          material: parent.material || undefined,
          color: color || undefined,
          size: size || undefined,
          slug: parentSlug,
          url: varLink,
          isVariation: true,
          productId: parent.id,
        });
      }
    } else {
      let parentPrice = Number(
        parent.sales_price || parent.unit_price || parent.price || 0
      );
      const parentPromo = Number(parent.promo_price || 0);
      if (parentPrice <= 0 && parentPromo > 0) {
        parentPrice = parentPromo;
      }

      const prodLink = `https://moveismorante.com.br/produto/${parentSlug}`;
      const rawParentCode = String(parent.code || '').trim();
      const rawParentSku = String(parent.sku || '').trim();
      const parentSku =
        (!isSlugSku(rawParentCode) && rawParentCode ? rawParentCode : '') ||
        (!isSlugSku(rawParentSku) && rawParentSku ? rawParentSku : '') ||
        parent.id;

      allItems.push({
        id: parent.id,
        code: parentSku,
        name: parentTitle,
        description: fullDescription,
        sales_price: parentPrice,
        promo_price: parentPromo > 0 && parentPromo < parentPrice ? parentPromo : undefined,
        opportunityName: opportunity?.name || undefined,
        activeCampaignNames: parent.activeCampaignNames || [],
        stock: parent.stock,
        active: true,
        status: 'published',
        isPublished: true,
        images: Array.isArray(parent.images) ? parent.images : [],
        brand: parent.brand || 'Móveis Morante',
        group_name: parent.group_name,
        productType,
        condition: parentCondition,
        is_salvado: Boolean(parent.is_salvado),
        material: parent.material || undefined,
        slug: parentSlug,
        url: prodLink,
        isVariation: false,
      });
    }
  }

  return allItems;
}
