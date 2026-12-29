import React from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { CheckCircle2, X } from 'lucide-react-native';
import { getFulfillmentLabels } from '../domain/orderStatusPresentation';
import { formatOrderCode } from '../../../utils/orderUtils';

interface ConfirmMarkFulfilledModalProps {
  visible: boolean;
  order: any | null;
  loading: boolean;
  isDarkMode?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

/** Modal nativo Sim/Não para alterar uma operação agendada para atendido (Entregue/Retirado). */
export const ConfirmMarkFulfilledModal: React.FC<ConfirmMarkFulfilledModalProps> = ({
  visible,
  order,
  loading,
  isDarkMode = false,
  onClose,
  onConfirm,
}) => {
  if (!visible || !order) return null;

  const labels = getFulfillmentLabels(order, 'Atendido');
  const orderCode = formatOrderCode(order);
  const codeText = orderCode && orderCode !== '—' ? ` (#${orderCode})` : '';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={loading ? undefined : onClose}>
        <View
          style={[styles.modalCard, isDarkMode && styles.modalCardDark]}
          onStartShouldSetResponder={() => true}
        >
          <View style={styles.topRow}>
            <View style={[styles.iconCircle, isDarkMode && styles.iconCircleDark]}>
              <CheckCircle2 size={24} color={isDarkMode ? '#34d399' : '#059669'} />
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={[styles.closeBtn, isDarkMode && styles.closeBtnDark]}
              disabled={loading}
              accessibilityRole="button"
              accessibilityLabel="Fechar confirmação"
            >
              <X size={18} color={isDarkMode ? '#94a3b8' : '#64748b'} />
            </TouchableOpacity>
          </View>

          <Text style={[styles.title, isDarkMode && styles.textLight]}>
            Alterar para {labels.status}?
          </Text>

          <Text style={[styles.description, isDarkMode && styles.descriptionDark]}>
            {labels.confirmationQuestion} Deseja alterar esta operação{codeText} para{' '}
            <Text style={[styles.highlight, isDarkMode && styles.highlightDark]}>{labels.status}</Text>?
          </Text>

          <View style={styles.actionsRow}>
            <TouchableOpacity
              onPress={onClose}
              disabled={loading}
              accessibilityRole="button"
              accessibilityLabel="Não"
              style={[styles.cancelBtn, isDarkMode && styles.cancelBtnDark]}
            >
              <Text style={[styles.cancelBtnText, isDarkMode && styles.textLight]}>Não</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={onConfirm}
              disabled={loading}
              accessibilityRole="button"
              accessibilityLabel="Sim"
              style={[styles.confirmBtn, loading && styles.confirmBtnDisabled]}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={styles.confirmBtnText}>Sim</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 22,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    gap: 14,
  },
  modalCardDark: {
    backgroundColor: '#1e293b',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#d1fae5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircleDark: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnDark: {
    backgroundColor: '#334155',
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0f172a',
  },
  textLight: {
    color: '#f8fafc',
  },
  description: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748b',
    lineHeight: 19,
  },
  descriptionDark: {
    color: '#cbd5e1',
  },
  highlight: {
    fontWeight: '900',
    color: '#059669',
  },
  highlightDark: {
    color: '#34d399',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  cancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnDark: {
    backgroundColor: '#334155',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#475569',
  },
  confirmBtn: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnDisabled: {
    opacity: 0.7,
  },
  confirmBtnText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#ffffff',
  },
});
