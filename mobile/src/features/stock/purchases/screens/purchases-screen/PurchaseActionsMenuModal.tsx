import React from 'react';
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Eye, Pencil, Play, Plus, RotateCcw, Trash2, X } from 'lucide-react-native';
import { formatPurchaseNumber } from '../../../../../../../shared-utils/purchaseNumber';
import type { MobilePurchase } from '../../mobilePurchaseService';
import { styles } from './purchasesScreen.styles';
import type { PurchaseMenuAction } from './usePurchasesScreenState';

interface PurchaseActionsMenuModalProps {
  isDarkMode: boolean;
  colors: {
    text: string;
    muted: string;
  };
  isHeaderMenuOpen: boolean;
  headerMenuPosition: { top: number; right: number };
  onCloseHeaderMenu: () => void;
  onCreatePurchase: () => void;
  purchaseMenuPurchase: MobilePurchase | null;
  onClosePurchaseMenu: () => void;
  onPurchaseMenuAction: (action: PurchaseMenuAction) => void;
  canDiscardDrafts: boolean;
  canEditPurchase: (purchase: MobilePurchase) => boolean;
  canDeleteCancelled: boolean;
}

/** Modais de ações do cabeçalho e opções contextuais por pedido de compra. */
export const PurchaseActionsMenuModal: React.FC<PurchaseActionsMenuModalProps> = ({
  isDarkMode,
  colors,
  isHeaderMenuOpen,
  headerMenuPosition,
  onCloseHeaderMenu,
  onCreatePurchase,
  purchaseMenuPurchase,
  onClosePurchaseMenu,
  onPurchaseMenuAction,
  canDiscardDrafts,
  canEditPurchase,
  canDeleteCancelled,
}) => (
  <>
    <Modal
      visible={isHeaderMenuOpen}
      transparent
      animationType="fade"
      onRequestClose={onCloseHeaderMenu}
    >
      <View style={styles.menuOverlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onCloseHeaderMenu}
          accessibilityRole="button"
          accessibilityLabel="Fechar menu de pedidos de compra"
        />
        <View style={[styles.headerMenu, isDarkMode && styles.headerMenuDark, headerMenuPosition]}>
          <TouchableOpacity
            style={styles.headerMenuItem}
            onPress={onCreatePurchase}
            accessibilityRole="button"
            accessibilityLabel="Novo pedido"
          >
            <Plus size={17} color={isDarkMode ? '#93c5fd' : '#2563eb'} />
            <Text style={[styles.headerMenuText, isDarkMode && styles.headerMenuTextDark]}>
              Novo pedido
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>

    <Modal
      visible={Boolean(purchaseMenuPurchase)}
      transparent
      animationType="fade"
      onRequestClose={onClosePurchaseMenu}
    >
      <View style={styles.purchaseMenuOverlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClosePurchaseMenu}
          accessibilityRole="button"
          accessibilityLabel="Fechar opções do pedido"
        />
        <View style={[styles.purchaseMenuCard, isDarkMode && styles.headerMenuDark]}>
          <View style={styles.purchaseMenuHeader}>
            <Text style={[styles.purchaseMenuTitle, { color: colors.text }]}>
              Pedido #{formatPurchaseNumber(purchaseMenuPurchase?.purchaseNumber) || purchaseMenuPurchase?.id.slice(0, 8).toUpperCase()}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Fechar opções do pedido"
              onPress={onClosePurchaseMenu}
              style={styles.purchaseMenuClose}
            >
              <X size={18} color={colors.muted} />
            </TouchableOpacity>
          </View>
          {purchaseMenuPurchase?.status === 'draft' ? (
            <>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Retomar cadastramento"
                onPress={() => onPurchaseMenuAction('resume')}
                style={styles.purchaseMenuOption}
              >
                <Play size={17} color="#2563eb" />
                <Text style={[styles.purchaseMenuOptionText, { color: colors.text }]}>Retomar cadastramento</Text>
              </TouchableOpacity>
              {canDiscardDrafts ? (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Descartar rascunho"
                  onPress={() => onPurchaseMenuAction('discardDraft')}
                  style={styles.purchaseMenuOption}
                >
                  <Trash2 size={17} color="#dc2626" />
                  <Text style={[styles.purchaseMenuOptionText, { color: '#dc2626' }]}>Descartar rascunho</Text>
                </TouchableOpacity>
              ) : null}
            </>
          ) : null}
          {purchaseMenuPurchase && canEditPurchase(purchaseMenuPurchase) ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Editar pedido"
              onPress={() => onPurchaseMenuAction('edit')}
              style={styles.purchaseMenuOption}
            >
              <Pencil size={17} color={colors.muted} />
              <Text style={[styles.purchaseMenuOptionText, { color: colors.text }]}>Editar pedido</Text>
            </TouchableOpacity>
          ) : null}
          {purchaseMenuPurchase?.status === 'ordered' ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Voltar para Pendente"
              onPress={() => onPurchaseMenuAction('returnPending')}
              style={styles.purchaseMenuOption}
            >
              <RotateCcw size={17} color={colors.muted} />
              <Text style={[styles.purchaseMenuOptionText, { color: colors.text }]}>Voltar para Pendente</Text>
            </TouchableOpacity>
          ) : null}
          {purchaseMenuPurchase?.status !== 'draft' ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Ver detalhes"
              onPress={() => onPurchaseMenuAction('details')}
              style={styles.purchaseMenuOption}
            >
              <Eye size={17} color={colors.muted} />
              <Text style={[styles.purchaseMenuOptionText, { color: colors.text }]}>Ver detalhes</Text>
            </TouchableOpacity>
          ) : null}
          {purchaseMenuPurchase?.status === 'cancelled' && canDeleteCancelled ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Apagar pedido"
              onPress={() => onPurchaseMenuAction('delete')}
              style={styles.purchaseMenuOption}
            >
              <Trash2 size={17} color="#dc2626" />
              <Text style={[styles.purchaseMenuOptionText, { color: '#dc2626' }]}>Apagar pedido</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </Modal>
  </>
);
