import { ArrowDown, ArrowUp, Crop, RefreshCw, Star, Trash2, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type React from 'react';
import { Image, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { photoActionsModalStyles as styles } from './productPhotoActionsModal.styles';

interface ProductPhotoActionsModalProps {
  selectedPhotoIdx: number | null;
  activePhotoUrl: string | null;
  totalPhotos: number;
  dark: boolean;
  onClose: () => void;
  onStartCrop: (photoUrl: string) => void;
  onReplace: (index: number) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onMakeCover: (index: number) => void;
  onDelete: (index: number) => void;
}

/**
 * Action modal for inspecting, cropping, replacing, reordering, or deleting a gallery photo.
 */
export const ProductPhotoActionsModal: React.FC<ProductPhotoActionsModalProps> = ({
  selectedPhotoIdx,
  activePhotoUrl,
  totalPhotos,
  dark,
  onClose,
  onStartCrop,
  onReplace,
  onMove,
  onMakeCover,
  onDelete,
}) => {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={selectedPhotoIdx !== null}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.modalOverlay,
          { paddingTop: Math.max(insets.top, 24), paddingBottom: Math.max(insets.bottom, 24) },
        ]}
      >
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />

        <View style={[styles.modalCard, dark && styles.darkModalCard]}>
          {activePhotoUrl && (
            <View style={styles.modalPreviewWrapper}>
              <Image
                source={{ uri: activePhotoUrl }}
                style={styles.modalPreviewImg}
                resizeMode="cover"
              />
              {selectedPhotoIdx === 0 && (
                <View style={styles.coverBadgeModal}>
                  <Star size={10} color="#ffffff" fill="#ffffff" />
                  <Text style={styles.coverBadgeText}>FOTO DE CAPA</Text>
                </View>
              )}
            </View>
          )}

          <Text style={[styles.modalTitle, dark && styles.lightText]}>
            Opções da Foto #{selectedPhotoIdx !== null ? selectedPhotoIdx + 1 : ''}
          </Text>

          <View style={styles.modalActions}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Recortar foto em formato quadrado"
              style={[styles.modalBtn, styles.modalBtnCrop]}
              onPress={() => {
                if (activePhotoUrl) {
                  onStartCrop(activePhotoUrl);
                  onClose();
                }
              }}
            >
              <Crop size={16} color="#7e22ce" />
              <Text style={styles.modalBtnCropText}>Recortar foto (1:1)</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modalBtn, styles.modalBtnReplace]}
              onPress={() => selectedPhotoIdx !== null && onReplace(selectedPhotoIdx)}
            >
              <RefreshCw size={16} color="#2563eb" />
              <Text style={styles.modalBtnReplaceText}>Substituir Foto</Text>
            </TouchableOpacity>

            {selectedPhotoIdx !== null && (selectedPhotoIdx > 0 || selectedPhotoIdx < totalPhotos - 1) && (
              <View style={styles.modalReorderRow}>
                {selectedPhotoIdx > 0 && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Mover foto uma posição para cima"
                    style={[styles.modalReorderButton, dark && styles.darkModalReorderButton]}
                    onPress={() => onMove(selectedPhotoIdx, -1)}
                  >
                    <ArrowUp size={16} color={dark ? '#cbd5e1' : '#475569'} />
                    <Text style={[styles.modalReorderText, dark && styles.dimText]}>Mover para cima</Text>
                  </TouchableOpacity>
                )}
                {selectedPhotoIdx < totalPhotos - 1 && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Mover foto uma posição para baixo"
                    style={[styles.modalReorderButton, dark && styles.darkModalReorderButton]}
                    onPress={() => onMove(selectedPhotoIdx, 1)}
                  >
                    <ArrowDown size={16} color={dark ? '#cbd5e1' : '#475569'} />
                    <Text style={[styles.modalReorderText, dark && styles.dimText]}>Mover para baixo</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {selectedPhotoIdx !== null && selectedPhotoIdx > 0 && (
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCover]}
                onPress={() => onMakeCover(selectedPhotoIdx)}
              >
                <Star size={16} color="#d97706" />
                <Text style={styles.modalBtnCoverText}>Definir como Capa</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.modalBtn, styles.modalBtnDelete]}
              onPress={() => selectedPhotoIdx !== null && onDelete(selectedPhotoIdx)}
            >
              <Trash2 size={16} color="#ef4444" />
              <Text style={styles.modalBtnDeleteText}>Excluir Foto</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modalBtn, styles.modalBtnCancel, dark && styles.darkBtnCancel]}
              onPress={onClose}
            >
              <X size={16} color={dark ? '#94a3b8' : '#64748b'} />
              <Text style={[styles.modalBtnCancelText, dark && styles.dimText]}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};
