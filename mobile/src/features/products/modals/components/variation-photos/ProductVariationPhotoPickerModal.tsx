import { ImagePlus, X } from 'lucide-react-native';
import type React from 'react';
import {
  Alert,
  Image,
  Modal,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';
import { flattenFormErrors, useZodForm } from '../../../../../hooks/useZodForm';
import { createVariationImageSelectionFormSchema } from '../../../../../../../shared-utils/productImageFormSchemas';
import { toggleAllParentProductImages } from '../../../../../../../shared-utils/productImageSelection';
import { MAX_VARIATION_IMAGES } from '../../../domain/productImageLimits';
import { variationPhotosEditorStyles as styles } from './variationPhotosEditor.styles';

interface ProductVariationPhotoPickerModalProps {
  visible: boolean;
  dark: boolean;
  insets: EdgeInsets;
  availableParentImages: string[];
  draftImages: string[];
  setDraftImages: React.Dispatch<React.SetStateAction<string[]>>;
  onClose: () => void;
  onConfirmImages: (images: string[]) => void;
}

/**
 * Modal de seleção de fotos da galeria do produto pai com validação RHF/Zod.
 */
export const ProductVariationPhotoPickerModal: React.FC<
  ProductVariationPhotoPickerModalProps
> = ({
  visible,
  dark,
  insets,
  availableParentImages,
  draftImages,
  setDraftImages,
  onClose,
  onConfirmImages,
}) => {
  const selectionForm = useZodForm(
    createVariationImageSelectionFormSchema(availableParentImages, MAX_VARIATION_IMAGES),
    { images: [] }
  );

  const selectableParentImageCount = Math.min(availableParentImages.length, MAX_VARIATION_IMAGES);
  const allSelectableParentImagesSelected = draftImages.length === selectableParentImageCount;

  const toggleAllParentImages = () => {
    setDraftImages((selected) =>
      toggleAllParentProductImages(selected, availableParentImages, MAX_VARIATION_IMAGES)
    );
  };

  const toggleImage = (url: string) => {
    if (draftImages.includes(url)) {
      setDraftImages(draftImages.filter((image) => image !== url));
      return;
    }
    if (draftImages.length >= MAX_VARIATION_IMAGES) {
      Alert.alert(
        'Limite de fotos',
        `O ERP permite vincular até ${MAX_VARIATION_IMAGES} fotos por variação.`
      );
      return;
    }
    setDraftImages([...draftImages, url]);
  };

  const handleConfirm = () => {
    void selectionForm.validateAndRun(
      { images: draftImages },
      (values) => {
        onConfirmImages(values.images);
        onClose();
      },
      (errors) => {
        const messages = flattenFormErrors(errors);
        Alert.alert(
          'Seleção de fotos inválida',
          Object.values(messages)[0] || 'Revise as fotos selecionadas.'
        );
      }
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View
        style={[
          styles.modalOverlay,
          { paddingTop: Math.max(insets.top, 24), paddingBottom: Math.max(insets.bottom, 24) },
        ]}
      >
        <View style={[styles.modalCard, dark && styles.darkCard]}>
          <View style={styles.modalHeader}>
            <View style={styles.titleGroup}>
              <Text style={[styles.title, dark && styles.lightText]}>Vincular Fotos</Text>
              <Text style={[styles.helper, dark && styles.dimText]}>
                Selecione até {MAX_VARIATION_IMAGES} fotos do produto pai.
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Fechar seleção de fotos"
              style={styles.closeButton}
            >
              <X size={22} color={dark ? '#cbd5e1' : '#475569'} />
            </TouchableOpacity>
          </View>
          <View style={styles.selectionToolbar}>
            <Text style={[styles.selectionCount, dark && styles.dimText]}>
              Selecionadas: {draftImages.length} de {MAX_VARIATION_IMAGES} máx.
            </Text>
            <TouchableOpacity
              onPress={toggleAllParentImages}
              accessibilityRole="button"
              accessibilityLabel={
                allSelectableParentImagesSelected
                  ? 'Desmarcar todas as fotos do produto pai'
                  : 'Selecionar todas as fotos do produto pai'
              }
              style={[styles.selectAllButton, dark && styles.darkSelectAllButton]}
            >
              <Text style={[styles.selectAllText, dark && styles.darkSelectAllText]}>
                {allSelectableParentImagesSelected ? 'Desmarcar todas' : 'Selecionar todas'}
              </Text>
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={styles.imageGrid}>
            {availableParentImages.map((url, index) => {
              const selected = draftImages.includes(url);
              const selectionOrder = draftImages.indexOf(url) + 1;
              return (
                <TouchableOpacity
                  key={url}
                  onPress={() => toggleImage(url)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`Selecionar foto do produto pai ${index + 1}`}
                  style={[styles.parentPhoto, selected && styles.selectedParentPhoto]}
                >
                  <Image source={{ uri: url }} style={styles.parentImage} />
                  {selected && (
                    <View style={styles.checkBadge}>
                      <Text style={styles.selectionOrderText}>{selectionOrder}</Text>
                    </View>
                  )}
                  <Text style={styles.parentPhotoLabel}>
                    {index === 0 ? 'Capa do produto' : `Foto ${index + 1}`}
                  </Text>
                </TouchableOpacity>
              );
            })}
            {availableParentImages.length === 0 && (
              <View style={styles.noImages}>
                <ImagePlus size={28} color="#94a3b8" />
                <Text style={[styles.helper, dark && styles.dimText]}>
                  O produto pai ainda não tem fotos.
                </Text>
              </View>
            )}
          </ScrollView>
          <View style={styles.modalFooter}>
            <TouchableOpacity onPress={onClose} style={[styles.footerButton, styles.cancelButton]}>
              <Text style={styles.cancelText}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleConfirm} style={[styles.footerButton, styles.confirmButton]}>
              <Text style={styles.confirmText}>Confirmar ({draftImages.length})</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};
