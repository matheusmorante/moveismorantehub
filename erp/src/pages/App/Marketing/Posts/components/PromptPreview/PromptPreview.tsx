import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { ElementModel, PostCampaign } from '../../types/postCreator';
import {
  PostCreationSpecification,
  PostOfficialAssetsSpec,
  PostProductImagesSpec,
  PostProductImagesValidation,
} from '../../types/postSpecification';
import {
  buildProductCatalogUrl,
  buildSingleSpecification,
  renderSpecificationAsPrompt,
} from '../../services/postSpecificationBuilder';
import { resolveProductImages } from '../../services/postProductImageResolver';
import {
  getProductImageSelection,
  ProductImageSelectionState,
} from '../../services/postProductImageSelections';
import { downloadPostContextZip } from '../../services/postZipPackageService';
import { PromptCopyableImagesList } from './PromptCopyableImagesList';
import { PromptContextSummary } from './sections/PromptContextSummary';
import { PromptPreviewHeader } from './sections/PromptPreviewHeader';
import { PromptStructuredTextPanel } from './sections/PromptStructuredTextPanel';
import { openChatGptProjectInBackground } from './utils/openChatGptProjectTab';

interface PromptPreviewProps {
  campaign: PostCampaign | undefined;
  activeModels?: ElementModel[];
  models?: ElementModel[];
  elementModels?: any[];
  globalRules?: string;
  product?: any | null;
  productSlug?: string | undefined;
  productName?: string | undefined;
  variationId?: string | null;
  productId?: string | undefined;
  isFocused?: boolean;
  onToggleFocus?: () => void;
  manualSelection?: ProductImageSelectionState | null;
  resolvedImages?: PostProductImagesSpec | null;
  imagesValidation?: PostProductImagesValidation | null;
}

/**
 * Coordinates the AI post prompt preview, copyable assets list, ZIP package export, and ChatGPT launch.
 */
export function PromptPreview({
  campaign,
  activeModels,
  models,
  elementModels,
  globalRules = 'Regras de Marca Móveis Morante',
  product,
  productSlug: propProductSlug,
  productName: propProductName,
  variationId,
  productId: propProductId,
  isFocused,
  onToggleFocus,
  manualSelection: propManualSelection,
  resolvedImages: propResolvedImages,
  imagesValidation: propImagesValidation,
}: PromptPreviewProps) {
  const [currentSpec, setCurrentSpec] = useState<PostCreationSpecification | null>(null);
  const [promptText, setPromptText] = useState('');
  const [catalogUrl, setCatalogUrl] = useState('');
  const [resolvedImages, setResolvedImages] = useState<PostProductImagesSpec | null>(null);
  const [officialAssets, setOfficialAssets] = useState<PostOfficialAssetsSpec | null>(null);
  const [imagesValidation, setImagesValidation] = useState<PostProductImagesValidation | null>(null);
  const [manualSelection, setManualSelection] = useState<ProductImageSelectionState | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);

  const effectiveModels = useMemo(() => {
    const combined = [...(activeModels || models || [])];
    for (const elementModel of (elementModels as ElementModel[]) || []) {
      if (!combined.some((item) => item.id === elementModel.id)) {
        combined.push(elementModel);
      }
    }
    return combined;
  }, [activeModels, models, elementModels]);

  const effectiveProductId = product?.id || propProductId;
  const effectiveProductSlug = product?.slug || product?.id || propProductSlug;
  const isEmpty = !campaign || !effectiveProductSlug;

  useEffect(() => {
    if (propManualSelection !== undefined) {
      setManualSelection(propManualSelection);
    } else if (effectiveProductId) {
      setManualSelection(getProductImageSelection(effectiveProductId));
    } else {
      setManualSelection(null);
    }
  }, [effectiveProductId, propManualSelection]);

  const specKey = useMemo(
    () =>
      `${campaign?.id}|${effectiveProductSlug}|${variationId}|${product?.opportunity_id || product?.opportunityId || 'none'}|${JSON.stringify(manualSelection)}|${product?.images?.length || 0}|${product?.variations?.length || 0}|${effectiveModels.map((m) => `${m.id}:${m.updatedAt || ''}`).join(',')}`,
    [campaign?.id, effectiveProductSlug, variationId, product, manualSelection, effectiveModels]
  );

  useEffect(() => {
    if (!campaign || !effectiveProductSlug) {
      setCurrentSpec(null);
      setPromptText('');
      setCatalogUrl('');
      setResolvedImages(null);
      setOfficialAssets(null);
      setImagesValidation(null);
      return;
    }

    const url = buildProductCatalogUrl(effectiveProductSlug, variationId);
    setCatalogUrl(url);

    if (propResolvedImages !== undefined) {
      setResolvedImages(propResolvedImages);
      setImagesValidation(propImagesValidation || null);
    } else if (product) {
      const { productImages, validation } = resolveProductImages({
        product,
        selectedVariationId: variationId || undefined,
        manualOverrides: manualSelection,
      });
      setResolvedImages(productImages);
      setImagesValidation(validation);
    } else {
      setResolvedImages(null);
      setImagesValidation(null);
    }

    void buildSingleSpecification({
      productCatalogUrl: url,
      campaign,
      activeModels: effectiveModels,
      elementModels:
        (elementModels as ElementModel[]) || (models as ElementModel[]) || effectiveModels,
      globalRules,
      product,
      selectedVariationId: variationId || undefined,
      manualOverrides: manualSelection,
    }).then((spec) => {
      setCurrentSpec(spec);
      setOfficialAssets(spec.officialAssets || null);
      setPromptText(renderSpecificationAsPrompt(spec));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specKey, globalRules, propResolvedImages, propImagesValidation]);

  const handleDownloadZip = async () => {
    if (!currentSpec || !campaign) {
      toast.warn('Nenhuma especificação disponível para download.');
      return;
    }
    if (imagesValidation && !imagesValidation.valid) {
      toast.warn('Atenção: O produto não possui foto principal cadastrada.');
    }

    setDownloadingZip(true);
    try {
      await downloadPostContextZip({
        specification: currentSpec,
        campaign,
        activeModels: effectiveModels,
        product,
      });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Falha ao gerar arquivo ZIP.');
    } finally {
      setDownloadingZip(false);
    }
  };

  return (
    <div className="flex h-full flex-col gap-3 min-w-0">
      <PromptPreviewHeader
        isFocused={isFocused}
        onToggleFocus={onToggleFocus}
        onOpenChatGpt={(event) => {
          event.preventDefault();
          openChatGptProjectInBackground();
        }}
        onDownloadZip={() => void handleDownloadZip()}
        canDownloadZip={Boolean(currentSpec)}
        downloadingZip={downloadingZip}
      />

      {isEmpty ? (
        <div className="flex h-full min-h-[300px] items-center justify-center text-center text-sm text-slate-500 border border-dashed border-slate-800 rounded-xl p-8">
          <div>
            <div className="mb-3 text-4xl">📋</div>
            <p className="font-semibold text-slate-300">Selecione uma campanha e um produto</p>
            <p className="mt-1 text-xs text-slate-500">
              para visualizar a composição dos assets, fotos reais e o Prompt Estruturado
            </p>
          </div>
        </div>
      ) : (
        <div className="flex-1 space-y-4 overflow-y-auto pr-1">
          <PromptContextSummary
            productName={product?.name || propProductName || 'Produto'}
            catalogUrl={catalogUrl}
            campaignName={campaign?.name || 'Campanha'}
          />

          <PromptCopyableImagesList
            productImages={resolvedImages}
            officialAssets={officialAssets}
            product={product}
            models={effectiveModels}
            elementModels={(elementModels as ElementModel[]) || (models as ElementModel[]) || []}
          />

          <PromptStructuredTextPanel promptText={promptText} />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-[10px] text-slate-500">
        <p>
          O prompt é gerado 100% localmente e deterministicamente — zero custo de IA na montagem.
        </p>
        {campaign && (
          <span className="flex items-center gap-1">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Campanha: {campaign.name}
          </span>
        )}
      </div>
    </div>
  );
}
