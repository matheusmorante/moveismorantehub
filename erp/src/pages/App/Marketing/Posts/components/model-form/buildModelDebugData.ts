import { assemblePreviewPrompt } from '../../services/postModelPreviewGenerator';
import type { resolveModelAssets } from '../../services/postModelAssetResolver';
import type { PostTemplate } from '../../types/postTemplate';
import type { GenerationContextData } from '../GenerationContextModal';

type ResolvedAssets = ReturnType<typeof resolveModelAssets>;

export const readFileAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

export function buildModelDebugData(params: {
  draft: PostTemplate;
  prompt: string;
  format: '4:5' | '9:16';
  editorData: any;
  editorProduct: any;
  opportunityName?: string;
  productImages: { primary: string; secondary?: string; variations: string[] };
  resolvedAssets: ResolvedAssets;
}): GenerationContextData {
  const {
    draft,
    prompt,
    format,
    editorData,
    editorProduct,
    opportunityName,
    productImages,
    resolvedAssets,
  } = params;

  let finalPromptStr = '';
  try {
    if (editorData && prompt.trim()) {
      finalPromptStr = assemblePreviewPrompt({
        template: draft,
        product: {
          name: editorData.name,
          price: editorData.price,
          oldPrice: editorData.oldPrice,
          installmentValue: editorData.installmentValue,
          mainImageUrl: productImages.primary,
          category: editorProduct?.category,
          description: editorProduct?.description,
        },
        format,
        opportunityName,
        images: productImages,
        assets: resolvedAssets,
      });
    }
  } catch (e: any) {
    finalPromptStr = `[Erro na validação do prompt]: ${e.message}`;
  }

  return {
    productName: editorData?.name || 'Nenhum produto selecionado',
    productPrice: editorData?.price || '—',
    productOldPrice: editorData?.oldPrice,
    opportunityName,
    resolvedOpportunity: /queima|salvados/i.test(opportunityName || '')
      ? 'QUEIMA_DOS_SALVADOS'
      : 'SEM_OPORTUNIDADE',
    format,
    hasPrimaryImage: !!productImages.primary,
    hasSecondaryImage: !!productImages.secondary,
    variationImagesCount: productImages.variations.length,
    hasPrimaryVisualReference: !!resolvedAssets.primaryVisualReference,
    hasLogoAsset: !!resolvedAssets.logoAsset,
    hasOpportunityAsset: !!resolvedAssets.opportunityAsset,
    hasInstallmentAsset: !!resolvedAssets.installmentAsset,
    finalPrompt: finalPromptStr || prompt,
  };
}
