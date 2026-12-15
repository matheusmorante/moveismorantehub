import React from 'react';
import { Modal, Text, TouchableOpacity, View } from 'react-native';
import { inventoryOperationContentStyles as styles } from './inventoryOperationContent.styles';

interface InventoryOperationConfirmModalProps {
  visible: boolean;
  isDarkMode: boolean;
  mutedColor: string;
  title: string;
  description: string;
  errorMessage: string;
  cancelLabel: string;
  confirmLabel: string;
  confirmPendingLabel: string;
  isPending: boolean;
  onRequestClose: () => void;
  onConfirm: () => void;
}

export const InventoryOperationConfirmModal: React.FC<InventoryOperationConfirmModalProps> = ({
  visible,
  isDarkMode,
  mutedColor,
  title,
  description,
  errorMessage,
  cancelLabel,
  confirmLabel,
  confirmPendingLabel,
  isPending,
  onRequestClose,
  onConfirm,
}) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onRequestClose}>
    <View style={styles.confirmOverlay}>
      <View
        style={[
          styles.confirmCard,
          { backgroundColor: isDarkMode ? '#0f172a' : '#ffffff' },
        ]}
      >
        <View style={styles.confirmIcon}>
          <Text style={styles.confirmIconText}>!</Text>
        </View>
        <Text
          style={{
            color: isDarkMode ? '#f1f5f9' : '#0f172a',
            fontSize: 19,
            fontWeight: '800',
            textAlign: 'center',
          }}
        >
          {title}
        </Text>
        <Text
          style={{
            color: mutedColor,
            fontSize: 14,
            lineHeight: 20,
            textAlign: 'center',
          }}
        >
          {description}
        </Text>
        {errorMessage ? (
          <Text accessibilityRole="alert" style={styles.cancelStageError}>
            {errorMessage}
          </Text>
        ) : null}
        <View style={styles.confirmActions}>
          <TouchableOpacity
            accessibilityRole="button"
            disabled={isPending}
            style={[
              styles.confirmCancelButton,
              { backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9' },
            ]}
            onPress={onRequestClose}
          >
            <Text style={{ color: isDarkMode ? '#cbd5e1' : '#475569', fontWeight: '700' }}>
              {cancelLabel}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            disabled={isPending}
            style={[styles.confirmDeleteButton, isPending && { opacity: 0.6 }]}
            onPress={onConfirm}
          >
            <Text style={{ color: '#ffffff', fontWeight: '800' }}>
              {isPending ? confirmPendingLabel : confirmLabel}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  </Modal>
);
