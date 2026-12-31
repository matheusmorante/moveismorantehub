import { Camera, Info, Plus, Star } from 'lucide-react-native';
import type React from 'react';
import { useState } from 'react';
import { Alert, Image, Text, TouchableOpacity, View } from 'react-native';
import {
  MAX_PARENT_PRODUCT_IMAGES,
  MAX_VARIATION_IMAGES,
} from '../../../domain/productImageLimits';
import {
  moveMobileProductImageGlobally,
  replaceMobileProductImageGlobally,
} from '../../../domain/mobileProductImageOrdering';
import { ProductSquareImageCropModal } from '../../components/ProductSquareImageCropModal';
import { ProductPhotoUploadProgressBand } from '../../components/ProductPhotoUploadProgressBand';
import { removeProductImageGlobally } from '../../../../../../../shared-utils/productImageOperations';
import {
  buildProductGalleryCollections,
  formatGalleryPhotoCount,
  reorderVariationGalleryImages,
} from '../../../../../../../shared-utils/productGalleryCollections';
import {
  ProductGalleryBackCard,
  ProductGalleryCollectionCards,
} from './photos/ProductGalleryCollectionCards';
import { ProductPhotoActionsModal } from './photos/ProductPhotoActionsModal';
import { useProductFormPhotosUpload } from './photos/useProductFormPhotosUpload';
import { styles } from './productFormPhotosTab.styles';

interface Props {
  formData: any;
  setFormData: (fn: (prev: any) => any) => void;
  dark: boolean;
}

/**
 * Product gallery tab in mobile form, showing collections for multi-variation products,
 * upload progress feedback, and photo actions.
 */
export const ProductFormPhotosTab: React.FC<Props> = ({ formData, setFormData, dark }) => {
  const images: string[] = Array.isArray(formData.images) ? formData.images : [];
  const maxPhotos = MAX_PARENT_PRODUCT_IMAGES;
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState<number | null>(null);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(null);
  const [croppingPhotoUrl, setCroppingPhotoUrl] = useState('');
  const { uploadState, uploading, pickImages } = useProductFormPhotosUpload(() =>
    setSelectedPhotoIdx(null)
  );

  const collections = buildProductGalleryCollections(formData);
  const hasCollections = collections.length > 0;
  const selectedCollection = hasCollections
    ? collections.find((collection) => collection.id === selectedCollectionId) ?? null
    : null;
  const showingCollectionsGrid = hasCollections && !selectedCollection;
  const isAllCollection = !hasCollections || selectedCollection?.kind === 'all';
  const visibleImages: readonly string[] = selectedCollection ? selectedCollection.images : images;

  const handleSelectCollection = (collectionId: string) => {
    setSelectedPhotoIdx(null);
    setSelectedCollectionId(collectionId);
  };

  const handleBackToCollections = () => {
    setSelectedPhotoIdx(null);
    setSelectedCollectionId(null);
  };

  const handleAddPhoto = () => {
    const currentCount = images.length;
    if (currentCount >= maxPhotos) {
      Alert.alert('Limite de fotos', `O ERP permite até ${maxPhotos} fotos neste produto pai.`);
      return;
    }
    pickImages({
      multiple: true,
      uploadTarget: { kind: 'add' },
      imageLimit: { currentCount, maxCount: maxPhotos },
      onImagesPicked: (newUrls) => {
        setFormData((prev) => ({
          ...prev,
          images: [...(prev.images || []), ...newUrls],
        }));
      },
    });
  };

  const handleReplacePhoto = (idx: number) => {
    const oldUrl = visibleImages[idx];
    if (!oldUrl) return;
    const globalIndex = images.indexOf(oldUrl);
    pickImages({
      multiple: false,
      uploadTarget: { kind: 'replace', index: globalIndex >= 0 ? globalIndex : idx },
      onImagesPicked: ([newUrl]) => {
        if (!newUrl) return;
        setFormData((prev) =>
          replaceMobileProductImageGlobally(
            prev,
            oldUrl,
            newUrl,
            globalIndex >= 0 ? globalIndex : undefined
          )
        );
        setSelectedPhotoIdx(null);
      },
    });
  };

  const handleMakeCover = (idx: number) => {
    if (idx === 0) return;
    if (selectedCollection?.kind === 'variation' && selectedCollection.variationIndex !== undefined) {
      const targetVariationIndex = selectedCollection.variationIndex;
      setFormData((prev) =>
        reorderVariationGalleryImages(prev, targetVariationIndex, idx, 0)
      );
    } else {
      setFormData((prev) => moveMobileProductImageGlobally(prev, idx, 0));
    }
    setSelectedPhotoIdx(null);
  };

  const handleMovePhoto = (idx: number, direction: -1 | 1) => {
    const targetIdx = idx + direction;
    if (selectedCollection?.kind === 'variation' && selectedCollection.variationIndex !== undefined) {
      const targetVariationIndex = selectedCollection.variationIndex;
      setFormData((prev) =>
        reorderVariationGalleryImages(prev, targetVariationIndex, idx, targetIdx)
      );
    } else {
      setFormData((prev) => moveMobileProductImageGlobally(prev, idx, targetIdx));
    }
    setSelectedPhotoIdx(null);
  };

  const handleRemovePhoto = (idx: number) => {
    const imageUrl = visibleImages[idx];
    if (!imageUrl) return;
    setFormData((prev) => removeProductImageGlobally(prev, imageUrl));
    setSelectedPhotoIdx(null);
  };

  const activePhotoUrl = selectedPhotoIdx !== null ? visibleImages[selectedPhotoIdx] ?? null : null;

  return (
    <View style={styles.container}>
      <View style={[styles.infoBar, dark && styles.darkInfoBar]}>
        <Camera size={16} color="#2563eb" />
        <Text style={[styles.infoText, dark && styles.lightText]} numberOfLines={2}>
          {selectedCollection
            ? `Fotos do Produto (${images.length}/${maxPhotos}) · ${selectedCollection.label} (${formatGalleryPhotoCount(selectedCollection.images.length)})`
            : `Fotos do Produto (${images.length}/${maxPhotos}) · Armazenamento do catálogo`}
        </Text>
      </View>

      <View style={[styles.photoNote, dark && styles.darkPhotoNote]}>
        <Info size={16} color={dark ? '#60a5fa' : '#2563eb'} />
        <View style={styles.photoNoteCopy}>
          <Text style={[styles.photoNoteText, dark && styles.photoNoteTextDark]}>
            Adicione aqui as fotos principais do produto. As variações poderão vincular fotos desta
            galeria para mostrar imagens específicas de cada modelo.
          </Text>
          <Text
            style={[styles.photoNoteText, styles.photoNoteStrong, dark && styles.photoNoteTextDark]}
          >
            Limite da galeria: {maxPhotos} fotos.
          </Text>
          <Text style={[styles.photoNoteText, dark && styles.photoNoteTextDark]}>
            Se houver uma única variação, ela herda toda esta galeria. Produtos com várias
            variações permitem vincular até {MAX_VARIATION_IMAGES} fotos a cada uma.
          </Text>
          {images.length > maxPhotos && (
            <Text
              style={[
                styles.photoNoteText,
                styles.photoNoteOverLimit,
                dark && styles.photoNoteOverLimitDark,
              ]}
            >
              Este cadastro já possui {images.length} fotos, acima do limite de {maxPhotos}. As
              fotos existentes serão preservadas; remova algumas antes de incluir novas.
            </Text>
          )}
        </View>
      </View>

      {showingCollectionsGrid ? (
        <ProductGalleryCollectionCards
          collections={collections}
          dark={dark}
          onSelectCollection={handleSelectCollection}
        />
      ) : (
        <View style={styles.grid}>
          {hasCollections && (
            <ProductGalleryBackCard dark={dark} onBack={handleBackToCollections} />
          )}

          {isAllCollection && (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={handleAddPhoto}
              disabled={uploading || images.length >= maxPhotos}
              style={[styles.addCard, dark && styles.darkAddCard]}
            >
              <View style={styles.addIconCircle}>
                <Plus size={24} color="#2563eb" />
              </View>
              <Text style={styles.addCardText}>Adicionar Fotos</Text>
              <Text style={styles.addCardSubtext}>Galeria / Múltiplas imagens</Text>
            </TouchableOpacity>
          )}

          {visibleImages.map((url, idx) => {
            const globalIndex = images.indexOf(url);
            const isReplacing =
              uploadState?.kind === 'replace' && globalIndex >= 0 && uploadState.index === globalIndex;

            return (
              <TouchableOpacity
                key={url}
                activeOpacity={0.88}
                onPress={() => setSelectedPhotoIdx(idx)}
                disabled={uploading}
                style={[styles.photoCard, dark && styles.darkCard]}
              >
                {idx === 0 && (
                  <View style={styles.coverBadge}>
                    <Star size={10} color="#ffffff" fill="#ffffff" />
                    <Text style={styles.coverBadgeText}>CAPA</Text>
                  </View>
                )}
                {idx === 1 && (
                  <View style={styles.secondaryBadge}>
                    <Text style={styles.coverBadgeText}>SECUNDÁRIA</Text>
                  </View>
                )}

                <Image source={{ uri: url }} style={styles.photoImg} resizeMode="cover" />
                {isReplacing && (
                  <View
                    pointerEvents="none"
                    style={styles.photoUploadOverlay}
                    accessibilityRole="progressbar"
                    accessibilityLabel="Enviando substituição da foto"
                  >
                    <ProductPhotoUploadProgressBand onImage />
                  </View>
                )}
              </TouchableOpacity>
            );
          })}

          {isAllCollection &&
            uploadState?.kind === 'add' &&
            Array.from({ length: uploadState.count }, (_, index) => (
              <View
                key={`uploading-photo-${index}`}
                style={[styles.photoUploadCard, dark && styles.darkPhotoUploadCard]}
                accessibilityRole="progressbar"
                accessibilityLabel={`Enviando foto ${index + 1}`}
              >
                <ProductPhotoUploadProgressBand dark={dark} />
              </View>
            ))}

          {selectedCollection?.kind === 'variation' && visibleImages.length === 0 && (
            <Text style={[styles.emptyCollectionNote, dark && styles.emptyCollectionNoteDark]}>
              Nenhuma foto vinculada a esta variação.
            </Text>
          )}
        </View>
      )}

      <ProductPhotoActionsModal
        selectedPhotoIdx={selectedPhotoIdx}
        activePhotoUrl={activePhotoUrl}
        totalPhotos={visibleImages.length}
        dark={dark}
        onClose={() => setSelectedPhotoIdx(null)}
        onStartCrop={setCroppingPhotoUrl}
        onReplace={handleReplacePhoto}
        onMove={handleMovePhoto}
        onMakeCover={handleMakeCover}
        onDelete={handleRemovePhoto}
      />

      <ProductSquareImageCropModal
        visible={Boolean(croppingPhotoUrl)}
        imageUrl={croppingPhotoUrl}
        availableImageUrls={images}
        dark={dark}
        onCancel={() => setCroppingPhotoUrl('')}
        onConfirm={(newUrl) => {
          const oldUrl = croppingPhotoUrl;
          const fallbackIndex = images.indexOf(oldUrl);
          setFormData((prev) =>
            replaceMobileProductImageGlobally(
              prev,
              oldUrl,
              newUrl,
              fallbackIndex >= 0 ? fallbackIndex : undefined
            )
          );
          setCroppingPhotoUrl('');
        }}
      />
    </View>
  );
};
