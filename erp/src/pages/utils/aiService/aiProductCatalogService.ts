import { aiProductCharacteristicsService } from './aiProductCharacteristicsService';
import type {
  ProductAiCharacteristicsContext,
  ProductAiDescriptiveTextContext,
  ProductAiSuggestedCharacteristics,
} from '../../../../../shared-utils/productAiFormSchemas';
import { productCatalogDescriptionService } from './product-catalog/productCatalogDescriptionService';
import { productCatalogQuickActions } from './product-catalog/productCatalogQuickActions';
import { sanitizeGeneratedProductDescription } from './product-catalog/productCatalogTextHelpers';

export { sanitizeGeneratedProductDescription };

/**
 * Serviço de IA para Catálogo de Produtos: títulos, descrições, cores, combos e precificação.
 * As tarefas complexas de visão e extração de características técnicas são delegadas ao aiProductCharacteristicsService.
 */
export const aiProductCatalogService = {
  ...productCatalogQuickActions,
  ...productCatalogDescriptionService,

  extractProductCharacteristicsWithAI: (
    context: ProductAiCharacteristicsContext
  ): Promise<ProductAiSuggestedCharacteristics> =>
    aiProductCharacteristicsService.extractProductCharacteristicsWithAI(context),

  extractFromDescriptiveTextWithAI: (
    context: ProductAiDescriptiveTextContext
  ): Promise<ProductAiSuggestedCharacteristics> =>
    aiProductCharacteristicsService.extractFromDescriptiveTextWithAI(context),
};
