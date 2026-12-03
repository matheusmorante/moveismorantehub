import { supabase } from '@/pages/utils/supabaseConfig';
import { normalizeVariationSku } from '../productVariationDefaults';
import { getLocalProducts } from '../drafts/productLocalCache';
import { readReservedProductCode } from '../../../../../../shared-utils/products/core/productCodeReservation';
import { generateVariationSku } from '../../../../../../shared-utils/productVariationSku';

export { generateVariationSku };

export const TABLE_NAME = 'products';

/**
 * Gera um código (SKU) numérico único de 6 dígitos que não está em uso
 * por nenhum outro produto no cache local.
 * Estratégia: pega o maior valor numérico existente e incrementa.
 */
export const generateUniqueCode = (excludeProductId?: string, itemType?: string): string => {
  const isComp = itemType === 'composition';
  const products = getLocalProducts().filter((p) => !p.deleted);
  let maxNum = 0;
  const usedCodes = new Set<string>();

  products.forEach((p) => {
    if (excludeProductId && String(p.id) === String(excludeProductId)) return;
    if (p.code) {
      usedCodes.add(p.code);
      if (isComp) {
        if (p.code.endsWith('-COMP')) {
          const num = parseInt(p.code.replace('-COMP', ''), 10);
          if (!isNaN(num) && num > maxNum) maxNum = num;
        }
      } else {
        const num = parseInt(p.code, 10);
        if (!isNaN(num) && num > maxNum) maxNum = num;
      }
    }
    (p.variations || []).forEach((v: any) => {
      if (v.sku) {
        usedCodes.add(v.sku);
        if (isComp) {
          // Variations for compositions might be like 000001-COMP-01, we want the base number
          if (v.sku.includes('-COMP')) {
            const num = parseInt(v.sku.split('-COMP')[0], 10);
            if (!isNaN(num) && num > maxNum) maxNum = num;
          }
        } else {
          const num = parseInt(v.sku, 10);
          if (!isNaN(num) && num > maxNum) maxNum = num;
        }
      }
    });
  });

  let candidate = maxNum + 1;
  let candidateStr = String(candidate).padStart(6, '0') + (isComp ? '-COMP' : '');
  // Garante que não há colisão (por SKUs não-numéricos já presentes)
  while (usedCodes.has(candidateStr)) {
    candidate++;
    candidateStr = String(candidate).padStart(6, '0') + (isComp ? '-COMP' : '');
  }
  return candidateStr;
};

export const checkSkusUniquenessBatch = async (
  skus: string[],
  excludeProductId?: string,
  legacyId?: string
): Promise<{ [sku: string]: string }> => {
  const uniqueSkus = Array.from(new Set(skus.filter((s) => s && s.trim() !== '')));
  if (uniqueSkus.length === 0) return {};

  const duplicates: { [sku: string]: string } = {};
  const products = getLocalProducts().filter((p) => !p.deleted);

  const exId = excludeProductId ? String(excludeProductId).toLowerCase() : '';
  const legId = legacyId ? String(legacyId).toLowerCase() : '';

  products.forEach((p) => {
    const pId = String(p.id || '').toLowerCase();
    if (exId && pId === exId) return;
    if (legId && pId === legId) return;

    if (p.code && uniqueSkus.includes(p.code)) {
      duplicates[p.code] = p.description;
    }

    const vrs = p.variations || [];
    uniqueSkus.forEach((s) => {
      if (!duplicates[s] && vrs.some((v: any) => v.sku === s)) {
        duplicates[s] = p.description;
      }
    });
  });

  return duplicates;
};

/**
 * Calcula o próximo SKU sequencial para uma família de produto.
 * Preenche o menor sufixo numérico disponível entre as variações existentes
 * (reutiliza lacunas como -01, -02 quando disponíveis) e retorna `{código-pai}-{menor_disponível:02d}`.
 */
export const calculateNextVariationSku = (parentCode: string, existingSkus: string[]): string => {
  const cleanParent = String(parentCode || '').trim();
  if (!cleanParent) return '';

  const usedSuffixes = new Set<number>();
  const prefixPattern = new RegExp(
    `^${cleanParent.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-(\\d+)$`,
    'i'
  );

  for (const rawSku of existingSkus) {
    const skuStr = String(rawSku || '').trim();
    if (!skuStr) continue;

    const matchPrefix = skuStr.match(prefixPattern);
    if (matchPrefix?.[1]) {
      const num = Number.parseInt(matchPrefix[1], 10);
      if (!Number.isNaN(num) && num > 0) usedSuffixes.add(num);
    }
  }

  let candidate = 1;
  while (usedSuffixes.has(candidate)) {
    candidate++;
  }

  const nextSuffix = String(candidate).padStart(2, '0');
  return `${cleanParent}-${nextSuffix}`;
};

/** Reserves a code shared by the ERP, app and agent. */
export const getNextSequentialProductCode = (): Promise<string> =>
  readReservedProductCode(supabase.rpc('reserve_next_product_code'), 'erp:reservar-codigo-produto');
