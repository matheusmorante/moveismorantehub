import type React from 'react';
import { useState } from 'react';
import { toast } from 'react-toastify';
import {
  MAX_PARENT_PRODUCT_IMAGES,
  MAX_VARIATION_IMAGES,
} from '@/pages/utils/productService/productImageLimits';
import { createBackgroundRemovedPngFile } from '@/pages/utils/images/backgroundRemoval';
import type Product from '../../../../types/product.type';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import { imageFilesFormSchema } from '../../../../../../../shared-utils/fileFormSchemas';
import {
  buildProductGalleryCollections,
  formatGalleryPhotoCount,
  reorderVariationGalleryImages,
} from '../../../../../../../shared-utils/productGalleryCollections';
import { moveProductImageGlobally, replaceProductImageGlobally } from './images/productImageOrdering';
import {
  ProductGalleryBackCard,
  ProductGalleryCollectionCards,
} from './images/ProductGalleryCollectionCards';
import { ProductGalleryPhotoCard } from './images/ProductGalleryPhotoCard';
import { SquareImageCropper } from './images/SquareImageCropper';
import { uploadOptimizedProductImage } from './images/productImageUpload';

interface ProductEcommerceTabProps {
  readonly formData: Partial<Product>;
  readonly setFormData: React.Dispatch<React.SetStateAction<Partial<Product>>>;
  readonly activeEcommerceSubTab?: 'vitrine' | 'photos' | 'descriptions' | 'logistics' | 'seo';
  readonly setActiveEcommerceSubTab?: React.Dispatch<
    React.SetStateAction<'vitrine' | 'photos' | 'descriptions' | 'logistics' | 'seo'>
  >;
  readonly isDraggingPhoto?: number;
  readonly setIsDraggingPhoto?: React.Dispatch<React.SetStateAction<number>>;
  readonly handleFileChange: (
    e: React.ChangeEvent<HTMLInputElement> | React.DragEvent | { files: File[] }
  ) => void;
  readonly onImagesSaved?: () => void;
  readonly removingPhoto?: string | null;
  readonly removePhoto: (url: string) => void;
  readonly handleGenerateAIDescription?: (type: 'whatsapp' | 'ecommerce') => void;
  readonly isGeneratingDescription?: boolean;
  readonly handleGenerateMarketplaceTitle?: () => void;
  readonly isGeneratingTitle?: boolean;
  readonly handleToggleActive?: () => void;
}

const ProductEcommerceTab: React.FC<ProductEcommerceTabProps> = ({
  formData,
  setFormData,
  handleFileChange,
  onImagesSaved,
  removePhoto,
  isDraggingPhoto = 0,
}) => {
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [processingImage, setProcessingImage] = useState<{ url: string; label: string } | null>(null);
  const [croppingUrl, setCroppingUrl] = useState<string | null>(null);
  const [activeImageUrl, setActiveImageUrl] = useState<string | null>(null);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const replaceForm = useZodForm(imageFilesFormSchema, { files: [] });
  const maxPhotos = MAX_PARENT_PRODUCT_IMAGES;
  const parentImages = formData.images || [];
  const currentCount = parentImages.length;
  const isSimpleProduct =
    !formData.hasVariations && (formData.variations || []).length <= 1;
  const collections = buildProductGalleryCollections(formData);
  const hasCollections = collections.length > 0;
  const selectedCollection = hasCollections
    ? collections.find((collection) => collection.id === selectedCollectionId) ?? null
    : null;
  const showingCollectionsGrid = hasCollections && !selectedCollection;
  const isAllCollection = !hasCollections || selectedCollection?.kind === 'all';
  const visibleImages = selectedCollection ? selectedCollection.images : parentImages;

  const handleSelectCollection = (collectionId: string) => {
    setActiveImageUrl(null);
    setDraggedIndex(null);
    setSelectedCollectionId(collectionId);
  };

  const handleBackToCollections = () => {
    setActiveImageUrl(null);
    setDraggedIndex(null);
    setSelectedCollectionId(null);
  };

  const handleReplacePhoto = async (
    targetUrl: string,
    file: File,
    displayPosition: number,
    options?: { silentToast?: boolean }
  ) => {
    return replaceForm.validateAndRun({ files: [file] }, async ({ files: [selectedFile] }) => {
      file = selectedFile;
      setProcessingImage({ url: targetUrl, label: `Substituindo foto ${displayPosition + 1}` });
      try {
        const parentIndex = parentImages.indexOf(targetUrl);
        const fallbackIndex = parentIndex >= 0 ? parentIndex : undefined;
        const newUrl = await uploadOptimizedProductImage(file);

        setFormData((prev) => replaceProductImageGlobally(prev, targetUrl, newUrl, fallbackIndex));
        onImagesSaved?.();
        if (!options?.silentToast) {
          toast.success('Foto substituída com sucesso!');
        }
        return true;
      } catch (error: unknown) {
        console.error('Erro ao substituir foto:', error);
        toast.error('Erro ao substituir a imagem.');
        return false;
      } finally {
        setProcessingImage(null);
      }
    }, (errors) => toast.error(Object.values(flattenFormErrors(errors))[0]));
  };

  const handleRemoveBackground = async (displayPosition: number, imageUrl: string) => {
    if (processingImage) return;
    setActiveImageUrl(null);
    setProcessingImage({ url: imageUrl, label: `Removendo fundo da foto ${displayPosition + 1}` });
    try {
      const file = await createBackgroundRemovedPngFile(imageUrl, `produto-${displayPosition + 1}`);
      setProcessingImage({ url: imageUrl, label: `Enviando foto ${displayPosition + 1} sem fundo` });
      if (await handleReplacePhoto(imageUrl, file, displayPosition, { silentToast: true })) {
        toast.success('Fundo removido e foto do produto atualizada!');
      }
    } catch (error: unknown) {
      console.error('Erro ao remover fundo da foto:', error);
      toast.error(error instanceof Error ? error.message : 'Não foi possível remover o fundo.');
    } finally {
      setProcessingImage(null);
    }
  };

  const handleCropPhoto = async (file: File) => {
    if (!croppingUrl) return;
    const targetUrl = croppingUrl;
    const displayPosition = Math.max(visibleImages.indexOf(targetUrl), 0);
    setCroppingUrl(null);
    if (await handleReplacePhoto(targetUrl, file, displayPosition, { silentToast: true })) {
      toast.success('Foto recortada em 1:1 e atualizada!');
    }
  };
  return (
    <div className="flex flex-col gap-8 animate-in fade-in slide-in-from-bottom-2 duration-300">
      {/* PHOTOS SECTION */}
      <div id="field-product-images" className="flex flex-col gap-6 transition-all p-2 rounded-2xl">
        <div
          role="note"
          aria-label="Limite de fotos do produto"
          className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-blue-900 dark:border-blue-800/70 dark:bg-blue-950/30 dark:text-blue-200"
        >
          <i
            className="bi bi-info-circle-fill mt-0.5 shrink-0 text-blue-600 dark:text-blue-400"
            aria-hidden="true"
          />
          <div className="space-y-1 text-xs">
            <p>
              Adicione aqui as fotos principais do produto. As variações poderão vincular fotos
              desta galeria para mostrar imagens específicas de cada modelo.
            </p>
            <p className="font-black">Limite da galeria: {maxPhotos} fotos.</p>
            {isSimpleProduct && (
              <p className="font-semibold">
                Arraste para reordenar: a primeira foto é a Capa e a segunda é a Secundária.
              </p>
            )}
            <p>
              Produtos com várias variações podem vincular até {MAX_VARIATION_IMAGES} fotos por
              variação. Com uma única variação, toda a galeria é vinculada automaticamente.
            </p>
            {currentCount > maxPhotos && (
              <p className="font-semibold">
                Este cadastro já possui {currentCount} fotos, acima do limite de {maxPhotos}. As
                fotos existentes serão preservadas; remova algumas antes de incluir novas.
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-b pb-2 border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200 font-bold text-xs uppercase tracking-wider min-w-0">
            <i className="bi bi-camera text-base text-purple-600 dark:text-purple-400 shrink-0"></i>
            <span className="truncate">
              {selectedCollection
                ? `Galeria (${currentCount}/${maxPhotos}) · ${selectedCollection.label}`
                : `Galeria (${currentCount}/${maxPhotos})`}
            </span>
          </div>
          {selectedCollection && (
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 shrink-0">
              {formatGalleryPhotoCount(selectedCollection.images.length)}
            </span>
          )}
        </div>

        <div className="transition-colors rounded-[2rem] border-2 border-dashed border-slate-150 dark:border-slate-800 p-4 sm:p-6 bg-slate-50/50 dark:bg-slate-955/10">
          {showingCollectionsGrid ? (
            <ProductGalleryCollectionCards
              collections={collections}
              onSelectCollection={handleSelectCollection}
            />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4 select-none min-w-0 w-full">
              {hasCollections && (
                <ProductGalleryBackCard onBack={handleBackToCollections} />
              )}
              {visibleImages.map((url, index) => (
                <ProductGalleryPhotoCard
                  key={url}
                  url={url}
                  index={index}
                  isSimpleProduct={isSimpleProduct}
                  isLinkedToVariation={
                    selectedCollection?.kind === 'variation'
                      ? true
                      : (formData.variations || []).some((variation) =>
                          (variation.images || []).includes(url)
                        )
                  }
                  isActive={activeImageUrl === url}
                  isBusy={Boolean(processingImage)}
                  processingLabel={processingImage?.url === url ? processingImage.label : null}
                  draggedIndex={draggedIndex}
                  onToggleActive={() => setActiveImageUrl((prev) => (prev === url ? null : url))}
                  onClearActive={() => setActiveImageUrl(null)}
                  onDragStart={() => setDraggedIndex(index)}
                  onDragReorder={(fromIndex) => {
                    setDraggedIndex(index);
                    if (selectedCollection?.kind === 'variation' && selectedCollection.variationIndex !== undefined) {
                      const targetVariationIndex = selectedCollection.variationIndex;
                      setFormData((prev) =>
                        reorderVariationGalleryImages(prev, targetVariationIndex, fromIndex, index)
                      );
                    } else {
                      setFormData((prev) => moveProductImageGlobally(prev, fromIndex, index));
                    }
                    onImagesSaved?.();
                  }}
                  onDragEnd={() => setDraggedIndex(null)}
                  onOpenCrop={() => setCroppingUrl(url)}
                  onReplaceFile={(file) => handleReplacePhoto(url, file, index)}
                  onRemoveBackground={() => void handleRemoveBackground(index, url)}
                  onDelete={() => removePhoto(url)}
                />
              ))}
              {isAllCollection && Array.from({ length: isDraggingPhoto }, (_, index) => (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: placeholder list during upload
                  key={`uploading-${index}`}
                  role="status"
                  aria-label={`Enviando foto ${index + 1}`}
                  className="relative aspect-square w-full overflow-hidden rounded-none border-2 border-slate-200 bg-slate-200/75 dark:border-slate-800 dark:bg-slate-800/80"
                >
                  <span className="product-photo-upload-beam" aria-hidden="true" />
                </div>
              ))}
              {isAllCollection && currentCount < maxPhotos && (
                <label className="aspect-square w-full bg-white dark:bg-slate-900 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-none flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-purple-500 hover:bg-purple-50/20 dark:hover:bg-purple-955/20 transition-all group shadow-sm">
                  <i className="bi bi-plus text-2xl text-purple-600 dark:text-purple-400 group-hover:scale-125 transition-transform"></i>
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                    Adicionar
                  </span>
                  <input
                    type="file"
                    className="hidden"
                    accept="image/*"
                    multiple
                    onChange={handleFileChange}
                  />
                </label>
              )}
              {selectedCollection?.kind === 'variation' && visibleImages.length === 0 && (
                <div className="col-span-full sm:col-span-2 flex items-center text-xs font-semibold text-slate-500 dark:text-slate-400 px-2">
                  Nenhuma foto vinculada a esta variação.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      {croppingUrl && (
        <SquareImageCropper
          imageUrl={croppingUrl}
          onCancel={() => setCroppingUrl(null)}
          onConfirm={handleCropPhoto}
        />
      )}
    </div>
  );
};

export default ProductEcommerceTab;
