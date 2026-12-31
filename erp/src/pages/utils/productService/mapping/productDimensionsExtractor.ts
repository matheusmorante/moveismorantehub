import { sortProductImageRows } from '../../../../../../shared-utils/productImageOrdering';

const extractFallbackProductImages = (rawImages: unknown): string[] => {
  if (Array.isArray(rawImages)) {
    return rawImages
      .map((img: any) => (typeof img === 'string' ? img.trim() : String(img)))
      .filter(Boolean);
  }
  if (typeof rawImages === 'string' && rawImages.trim()) {
    const trimmed = rawImages.trim();
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((img: any) => String(img).trim()).filter(Boolean);
        }
      } catch {
        return [trimmed];
      }
    }
    if (trimmed.includes(',')) {
      return trimmed
        .split(',')
        .map((s: string) => s.trim())
        .filter(Boolean);
    }
    return [trimmed];
  }
  return [];
};

/**
 * Helper para extrair lista de imagens a partir de fontes diversas do Supabase
 */
export const extractProductImages = (data: any): string[] => {
  const fallbackImages = extractFallbackProductImages(data.images);
  if (Array.isArray(data.product_images) && data.product_images.length > 0) {
    const sortedImages = sortProductImageRows(data.product_images, fallbackImages);
    const relationImages = sortedImages
      .map((img: any) => (img.image_url ? String(img.image_url).trim() : ''))
      .filter(Boolean);
    if (relationImages.length > 0) return relationImages;
  }

  return fallbackImages;
};

/**
 * Helper para extrair dimensões (largura, altura, profundidade) a partir de colunas e texto de medidas
 */
export const extractProductDimensions = (
  data: any
): { width?: number; height?: number; depth?: number } => {
  let parsedWidth =
    data.width !== null && data.width !== undefined && String(data.width).trim() !== ''
      ? parseFloat(String(data.width).replace(',', '.'))
      : undefined;
  let parsedHeight =
    data.height !== null && data.height !== undefined && String(data.height).trim() !== ''
      ? parseFloat(String(data.height).replace(',', '.'))
      : undefined;
  let parsedDepth =
    data.depth !== null && data.depth !== undefined && String(data.depth).trim() !== ''
      ? parseFloat(String(data.depth).replace(',', '.'))
      : undefined;

  const measuresText = data.measures || '';
  if (measuresText) {
    const wMatch =
      measuresText.match(/larg(?:ura)?:\s*([0-9.,]+)/i) ||
      measuresText.match(/([0-9.,]+)\s*cm\s*de\s*larg/i);
    if (wMatch) {
      const val = parseFloat(wMatch[1].replace(',', '.'));
      if (!isNaN(val) && val > 0) parsedWidth = val;
    }

    const hMatch =
      measuresText.match(/alt(?:ura)?:\s*([0-9.,]+)/i) ||
      measuresText.match(/([0-9.,]+)\s*cm\s*de\s*alt/i);
    if (hMatch) {
      const val = parseFloat(hMatch[1].replace(',', '.'));
      if (!isNaN(val) && val > 0) parsedHeight = val;
    }

    const dMatch =
      measuresText.match(/prof(?:undidade)?:\s*([0-9.,]+)/i) ||
      measuresText.match(/([0-9.,]+)\s*cm\s*de\s*prof/i);
    if (dMatch) {
      const val = parseFloat(dMatch[1].replace(',', '.'));
      if (!isNaN(val) && val > 0) parsedDepth = val;
    }
  }

  return {
    width: parsedWidth,
    height: parsedHeight,
    depth: parsedDepth,
  };
};
