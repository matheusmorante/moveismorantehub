import React from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { FormTextInput } from '../../../../components/shared/FormTextInput';
import { X, AlertTriangle, Camera, Check } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { LocalDeliveryProofMetadata } from '../../services/deliveryProofRules';
import { unattendedModalStyles as styles } from './unattended/unattendedModal.styles';
import { useUnattendedModalController } from './unattended/useUnattendedModalController';

interface Props {
  visible: boolean;
  onClose: () => void;
  onConfirm: (
    reason: string,
    notes: string,
    proofUrls: string[],
    proofMetadata?: LocalDeliveryProofMetadata[]
  ) => Promise<void>;
  isDarkMode: boolean;
  customerName: string;
  /**
   * 'arrival' (padrão): etapa de Chegada — "Não foi possível entregar".
   * 'preparation': etapa de Preparação — "Não será possível entregar" (motivos próprios,
   * campo de texto apenas em "Outro motivo", sem fotos).
   */
  variant?: 'preparation' | 'arrival';
}

export const UnattendedModal: React.FC<Props> = ({
  visible,
  onClose,
  onConfirm,
  isDarkMode,
  customerName,
  variant = 'arrival',
}) => {
  const insets = useSafeAreaInsets();
  const {
    isPreparation,
    reasons,
    selectedReason,
    setSelectedReason,
    showNotesField,
    notes,
    setNotes,
    proofUrls,
    uploadingProofs,
    submitting,
    handleConfirm,
    addProofImages,
    removeProofImage,
  } = useUnattendedModalController({ variant, onConfirm });

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View
        style={[
          styles.backdrop,
          { paddingTop: Math.max(insets.top, 24), paddingBottom: Math.max(insets.bottom, 24) },
        ]}
      >
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
          accessibilityLabel="Fechar modal ao clicar fora"
        />
        <View style={[styles.content, isDarkMode && styles.contentDark]}>
          <View style={styles.topRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <AlertTriangle size={20} color="#dc2626" />
              <Text style={[styles.title, isDarkMode && styles.textLight]}>
                {isPreparation ? 'Não será possível entregar' : 'Não foi possível realizar a entrega'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={[styles.closeBtn, isDarkMode && styles.closeBtnDark]}
              accessibilityRole="button"
              accessibilityLabel="Fechar modal"
            >
              <X size={18} color={isDarkMode ? '#94a3b8' : '#64748b'} />
            </TouchableOpacity>
          </View>

          <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
            <Text style={styles.customerSubtext}>Cliente: {customerName}</Text>

            <Text style={[styles.sectionLabel, isDarkMode && styles.textLight]}>
              Selecione o Motivo:
            </Text>
            <View style={styles.reasonsList}>
              {reasons.map((r) => {
                const isSelected = selectedReason === r;
                return (
                  <TouchableOpacity
                    key={r}
                    onPress={() => setSelectedReason(r)}
                    style={[
                      styles.reasonOption,
                      isSelected && styles.reasonOptionSelected,
                      isDarkMode && styles.reasonOptionDark,
                      isDarkMode && isSelected && styles.reasonOptionSelectedDark,
                    ]}
                  >
                    <Text
                      style={[
                        styles.reasonText,
                        isSelected && styles.reasonTextSelected,
                        isDarkMode && styles.textLight,
                      ]}
                    >
                      {r}
                    </Text>
                    {isSelected && <Check size={16} color="#dc2626" />}
                  </TouchableOpacity>
                );
              })}
            </View>

            {showNotesField && (
              <>
                <Text style={[styles.sectionLabel, isDarkMode && styles.textLight]}>
                  {isPreparation ? 'Descreva o motivo *:' : 'Detalhes / Observações:'}
                </Text>
                <FormTextInput
                  style={[styles.input, isDarkMode && styles.inputDark]}
                  placeholder={
                    isPreparation
                      ? 'Explique o motivo...'
                      : 'Explique o que aconteceu no local...'
                  }
                  placeholderTextColor="#94a3b8"
                  value={notes}
                  onChangeText={setNotes}
                  multiline
                  numberOfLines={3}
                />
              </>
            )}

            {!isPreparation && (
              <>
                <Text style={[styles.sectionLabel, isDarkMode && styles.textLight]}>
                  Fotos de Prova / Comprovante
                  {selectedReason === 'Ninguém Atendeu no Local' ? (
                    <>
                      <Text style={styles.requiredAsterisk}> *</Text>
                      <Text style={isDarkMode && styles.requiredTextDark}> (obrigatório)</Text>
                    </>
                  ) : (
                    ' (opcional)'
                  )}
                  {' — até 5:'}
                </Text>
                <View style={styles.proofList}>
                  {proofUrls.map((proofUrl, index) => (
                    <View
                      key={proofUrl}
                      style={[styles.proofThumbnail, isDarkMode && styles.proofThumbnailDark]}
                    >
                      <Image source={{ uri: proofUrl }} style={styles.proofImage} />
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Remover imagem ${index + 1}`}
                        onPress={() => removeProofImage(proofUrl)}
                        style={styles.removeProofButton}
                      >
                        <X size={16} color="#64748b" />
                      </TouchableOpacity>
                    </View>
                  ))}
                  {proofUrls.length < 5 && (
                    <TouchableOpacity
                      onPress={addProofImages}
                      disabled={uploadingProofs}
                      style={[styles.addProofButton, isDarkMode && styles.addProofButtonDark]}
                    >
                      {uploadingProofs ? (
                        <ActivityIndicator size="small" color={isDarkMode ? '#cbd5e1' : '#475569'} />
                      ) : (
                        <Camera size={16} color={isDarkMode ? '#cbd5e1' : '#475569'} />
                      )}
                      <Text style={[styles.addProofText, isDarkMode && styles.textLight]}>
                        {uploadingProofs
                          ? 'Enviando imagem...'
                          : `Adicionar imagem (${proofUrls.length}/5)`}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </>
            )}
          </ScrollView>

          <TouchableOpacity
            onPress={handleConfirm}
            disabled={submitting || uploadingProofs}
            style={[styles.confirmBtn, (submitting || uploadingProofs) && { opacity: 0.6 }]}
          >
            <Text style={styles.confirmBtnText}>
              {submitting
                ? 'REGISTRANDO...'
                : isPreparation
                  ? 'CONFIRMAR NÃO SERÁ POSSÍVEL ENTREGAR'
                  : 'CONFIRMAR NÃO FOI POSSÍVEL ENTREGAR'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};
