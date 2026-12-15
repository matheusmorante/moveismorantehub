import { ArrowDown, ArrowUp, Crop, Link2, X } from 'lucide-react-native';
import type React from 'react';
import { useState } from 'react';
import { Alert, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createVariationImageListEditFormSchema } from '../../../../../../shared-utils/productImageFormSchemas';
import { ProductImage } from '../../../../components/shared/ProductImage';
import { flattenFormErrors, useZodForm } from '../../../../hooks/useZodForm';
import { MAX_VARIATION_IMAGES } from '../../domain/productImageLimits';
import { ProductSquareImageCropModal } from './ProductSquareImageCropModal';
import { ProductVariationPhotoPickerModal } from './variation-photos/ProductVariationPhotoPickerModal';
import { variationPhotosEditorStyles as styles } from './variation-photos/variationPhotosEditor.styles';

interface Props {
  images: string[];
  parentImages: string[];
  onChangeImages: (images: string[]) => void;
  onCropPhoto: (oldUrl: string, newUrl: string) => void;
  dark: boolean;
  inheritsParentGallery?: boolean;
}

/**
 * Editor de fotos vinculadas a uma variação com ordenação, recorte e vínculo com a galeria do pai.
 */
export const ProductVariationPhotosEditor: React.FC<Props> = ({
  images,
  parentImages,
  onChangeImages,
  onCropPhoto,
  dark,
  inheritsParentGallery = false,
}) => {
  const insets = useSafeAreaInsets();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [croppingPhotoUrl, setCroppingPhotoUrl] = useState('');
  const [draftImages, setDraftImages] = useState<string[]>([]);
  const availableParentImages = Array.from(new Set(parentImages.filter(Boolean)));
  const imageListEditForm = useZodForm(
    createVariationImageListEditFormSchema(MAX_VARIATION_IMAGES),
    { images: [] }
  );

  const commitImages = (nextImages: string[]) => {
    void imageListEditForm.validateAndRun(
      { images: nextImages },
      (values) => onChangeImages(values.images),
      (errors) => {
        const messages = flattenFormErrors(errors);
        Alert.alert(
          'Seleção de fotos inválida',
          Object.values(messages)[0] || 'Revise as fotos selecionadas.'
        );
      }
    );
  };

  const openPicker = () => {
    setDraftImages([...images]);
    setPickerOpen(true);
  };

  const moveImage = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= images.length) return;
    const next = [...images];
    [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
    commitImages(next);
  };

  return (
    <View style={[styles.card, dark && styles.darkCard]}>
      <View style={styles.header}>
        <View style={styles.titleGroup}>
          <Text style={[styles.title, dark && styles.lightText]}>Fotos da Variação</Text>
          <Text style={[styles.helper, dark && styles.dimText]}>
            Vincule fotos do produto pai. A primeira será a capa.
          </Text>
        </View>
        <Text style={[styles.counter, dark && styles.darkCounter]}>
          {inheritsParentGallery
            ? `${images.length} fotos herdadas`
            : `${images.length}/${MAX_VARIATION_IMAGES}`}
        </Text>
      </View>

      {images.length > 0 ? (
        <View style={styles.selectedList}>
          {images.map((url, index) => (
            <View key={url} style={[styles.selectedPhoto, dark && styles.darkPhoto]}>
              <ProductImage
                src={url}
                size="thumbnail"
                style={styles.thumbnail}
                accessibilityLabel={`Foto da variação ${index + 1}`}
              />
              <View style={styles.photoDetails}>
                <Text style={[styles.photoLabel, dark && styles.lightText]} numberOfLines={1}>
                  {index === 0 ? 'Capa' : `Foto ${index + 1}`}
                </Text>
                {!inheritsParentGallery && (
                  <View style={styles.photoActions}>
                    <TouchableOpacity
                      onPress={() => moveImage(index, -1)}
                      disabled={index === 0}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      accessibilityRole="button"
                      accessibilityLabel="Mover foto para cima"
                      style={[
                        styles.iconButton,
                        dark && styles.darkIconButton,
                        index === 0 && styles.disabledButton,
                      ]}
                    >
                      <ArrowUp size={15} color={dark ? '#cbd5e1' : '#475569'} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => moveImage(index, 1)}
                      disabled={index === images.length - 1}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      accessibilityRole="button"
                      accessibilityLabel="Mover foto para baixo"
                      style={[
                        styles.iconButton,
                        dark && styles.darkIconButton,
                        index === images.length - 1 && styles.disabledButton,
                      ]}
                    >
                      <ArrowDown size={15} color={dark ? '#cbd5e1' : '#475569'} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setCroppingPhotoUrl(url)}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      accessibilityRole="button"
                      accessibilityLabel={`Recortar foto da variação ${index + 1}`}
                      style={[styles.iconButton, styles.cropButton]}
                    >
                      <Crop size={15} color="#7e22ce" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => commitImages(images.filter((_, imageIndex) => imageIndex !== index))}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      accessibilityRole="button"
                      accessibilityLabel={`Desvincular foto ${index + 1}`}
                      style={[styles.iconButton, styles.removeButton]}
                    >
                      <X size={15} color="#dc2626" />
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            </View>
          ))}
        </View>
      ) : (
        <Text style={[styles.emptyText, dark && styles.dimText]}>
          {inheritsParentGallery
            ? 'Adicione fotos à galeria do produto para que esta variação as herde.'
            : 'Nenhuma foto vinculada a esta variação.'}
        </Text>
      )}

      {!inheritsParentGallery && (
        <TouchableOpacity
          onPress={openPicker}
          disabled={availableParentImages.length === 0}
          accessibilityRole="button"
          style={[styles.linkButton, availableParentImages.length === 0 && styles.disabledButton]}
        >
          <Link2 size={16} color="#ffffff" />
          <Text style={styles.linkButtonText}>
            {images.length ? 'Vincular fotos do pai' : 'Vincular fotos do produto pai'}
          </Text>
        </TouchableOpacity>
      )}
      {!inheritsParentGallery && availableParentImages.length === 0 && (
        <Text style={[styles.helper, dark && styles.dimText]}>
          Adicione fotos ao produto para poder vinculá-las à variação.
        </Text>
      )}

      <ProductVariationPhotoPickerModal
        visible={pickerOpen}
        dark={dark}
        insets={insets}
        availableParentImages={availableParentImages}
        draftImages={draftImages}
        setDraftImages={setDraftImages}
        onClose={() => setPickerOpen(false)}
        onConfirmImages={onChangeImages}
      />

      <ProductSquareImageCropModal
        visible={Boolean(croppingPhotoUrl)}
        imageUrl={croppingPhotoUrl}
        availableImageUrls={images}
        dark={dark}
        onCancel={() => setCroppingPhotoUrl('')}
        onConfirm={(newUrl) => {
          const oldUrl = croppingPhotoUrl;
          onCropPhoto(oldUrl, newUrl);
          setCroppingPhotoUrl('');
        }}
      />
    </View>
  );
};
