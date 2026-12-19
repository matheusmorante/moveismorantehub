import type React from 'react';
import { useState } from 'react';
import { Alert, TouchableOpacity } from 'react-native';
import { useMobileLabels } from '../../stock/labels/MobileLabelsProvider';
import { useMobileProductCardState } from '../hooks/useMobileProductCardState';
import { MobileProductCardHeader } from './MobileProductCardHeader';
import { MobileProductCardIdentity } from './MobileProductCardIdentity';
import { MobileProductCardSummary } from './MobileProductCardSummary';
import { MobileProductActionsMenu } from './MobileProductActionsMenu';
import { MobileProductVariationActionsMenu } from './MobileProductVariationActionsMenu';
import { MobileProductVariationList } from './MobileProductVariationList';
import { styles } from './MobileProductCard.styles';
import { useZodForm } from '../../../hooks/useZodForm';
import { productRestoreFromTrashFormSchema } from '../../../../../shared-utils/productVariationOperationFormSchemas';
import { getMobileProductCompositionCardItems } from '../domain/mobileProductCardDisplay';
import {
  canShowMobileSingleVariationReorganizationActions,
  canToggleProductActivationFromCardMenu,
} from '../domain/mobileProductCardRules';
import { getMobileVariationActionRequirements } from '../services/variations/mobileProductVariationActionsService';

interface Props {
  product: any;
  dark: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  canDeleteFromMenu?: boolean;
  canChangeCatalog?: boolean;
  showCatalogStatus?: boolean;
  canPrintLabels?: boolean;
  canViewDetails?: boolean;
  isLabelOnlyProfile?: boolean;
  showTrash?: boolean;
  onRestore?: (id: string) => void;
  onEdit: (product: any) => void;
  onViewDetails?: (product: any) => void;
  onToggleCatalog: (
    productId: string,
    currentStatus: string,
    isVariation?: boolean,
    varId?: string
  ) => void | Promise<void>;
  onToggleActive: (productId: string, currentActive: boolean) => void;
  onDelete: (productId: string, isDraft?: boolean) => void;
  onMoveToTrash?: (productId: string) => void;
  onDuplicate?: (product: any) => void;
  onShowOrders?: (product: any) => void;
  onMoveVariation?: (variation: any, parentProduct: any) => void;
  onMergeVariation?: (variation: any, parentProduct: any) => void;
}

/**
 * Card de produto do aplicativo mobile.
 * Apresenta dados consolidados do produto pai ou variação única, atalhos de edição,
 * badges de canais/estoque e lista de variações expansível.
 */
export const MobileProductCard: React.FC<Props> = ({
  product,
  dark,
  canEdit = false,
  canDelete = false,
  canDeleteFromMenu = canDelete,
  canChangeCatalog = false,
  showCatalogStatus = true,
  canPrintLabels = false,
  canViewDetails = false,
  isLabelOnlyProfile = false,
  showTrash = false,
  onRestore,
  onEdit,
  onViewDetails,
  onToggleCatalog,
  onToggleActive,
  onDelete,
  onMoveToTrash,
  onDuplicate,
  onShowOrders,
  onMoveVariation,
  onMergeVariation,
}) => {
  const [expanded, setExpanded] = useState(false);
  const { openLabels } = useMobileLabels();
  const [menuVisible, setMenuVisible] = useState(false);
  const [variationMenuVisible, setVariationMenuVisible] = useState(false);
  const restoreForm = useZodForm(productRestoreFromTrashFormSchema, {
    productId: String(product?.id ?? ''),
    action: 'restore',
  });

  const {
    variations,
    isParent,
    singleVariation,
    isSingleVariationCard,
    hasExpandableVars,
    isSingleVariationMerged,
    isMerged,
    isDraft,
    cardActionAvailability,
    cardStatus,
    isPublished,
    isActive,
    displayTitle,
    cardImage,
    cardUnitPrice,
    cardPromoPrice,
    hasCardPromo,
    cardPrice,
    cardStock,
    isLowStock,
    cardUnit,
    canShowVariationMenu,
    canPrintIdentificationLabel,
    oppName,
    supplierNames,
    isSalvado,
    isNonConventional,
    oppBadgeInfo,
    displaySku,
  } = useMobileProductCardState({
    product,
    isLabelOnlyProfile,
    canPrintLabels,
    canEdit,
  });
  void cardPromoPrice;
  const compositionCardItems = getMobileProductCompositionCardItems(product);
  const singleVariationActionRequirements = getMobileVariationActionRequirements(
    product,
    singleVariation
  );
  const canReorganizeSingleVariation = canShowMobileSingleVariationReorganizationActions({
    canEditProducts: canEdit,
    isLabelOnlyProfile,
    isDraft,
    isMerged: isSingleVariationMerged,
    isVirtual: Boolean(singleVariation?.isVirtual),
    showTrash,
  });

  const handlePrintLabel = () => {
    const parentId = product.id || singleVariation?.productId || singleVariation?.id;
    const variationId =
      singleVariation && !singleVariation.isVirtual ? singleVariation.id : undefined;
    if (!parentId) {
      Alert.alert('Produto indisponível', 'Não foi possível identificar o produto para a etiqueta.');
      return;
    }
    openLabels({ category: 'identificacao', productId: String(parentId), variationId, fillSheet: true });
  };

  return (
    <TouchableOpacity
      activeOpacity={0.88}
      accessible={false}
      onPress={() => hasExpandableVars && setExpanded((prev) => !prev)}
      style={[
        styles.card,
        dark && styles.darkCard,
        isParent && !isSingleVariationCard && (dark ? styles.darkParentCard : styles.parentCard),
        !isActive && !isDraft && !isSalvado && styles.deactivatedCard,
      ]}
    >
      <MobileProductCardHeader
        product={product}
        dark={dark}
        displaySku={displaySku}
        displayTitle={displayTitle}
        hasExpandableVars={hasExpandableVars}
        expanded={expanded}
        onToggleExpand={() => setExpanded((prev) => !prev)}
        variationsCount={variations.length}
        isDraft={isDraft}
        isMerged={isMerged}
        singleVariation={singleVariation}
        showTrash={showTrash}
        isLabelOnlyProfile={isLabelOnlyProfile}
        canEdit={canEdit}
        canDeleteFromMenu={canDeleteFromMenu}
        canViewDetails={canViewDetails}
        isSingleVariationCard={isSingleVariationCard}
        canShowVariationMenu={canShowVariationMenu}
        restoreForm={restoreForm}
        onRestore={onRestore}
        onEdit={onEdit}
        onViewDetails={onViewDetails}
        onShowOrders={onShowOrders}
        onOpenVariationMenu={() => setVariationMenuVisible(true)}
        onOpenMenu={() => setMenuVisible(true)}
      />

      <MobileProductCardIdentity
        product={product}
        dark={dark}
        isParent={isParent}
        isSingleVariationCard={isSingleVariationCard}
        cardImage={cardImage}
        displayTitle={displayTitle}
        compositionCardItems={compositionCardItems}
        singleVariation={singleVariation}
        oppName={oppName}
        supplierNames={supplierNames}
        oppBadgeInfo={oppBadgeInfo}
      />

      <MobileProductCardSummary
        product={product}
        dark={dark}
        isParent={isParent}
        isSingleVariationCard={isSingleVariationCard}
        hasCardPromo={hasCardPromo}
        cardUnitPrice={cardUnitPrice}
        cardPrice={cardPrice}
        cardStock={cardStock}
        cardUnit={cardUnit}
        isLowStock={isLowStock}
        isSalvado={isSalvado}
        isNonConventional={isNonConventional}
        isActive={isActive}
        isPublished={isPublished}
        isDraft={isDraft}
        showCatalog={(!isParent || isSingleVariationCard) && showCatalogStatus}
        canDelete={canDelete}
        canChangeCatalog={canChangeCatalog}
        isMerged={isMerged}
        cardStatus={cardStatus}
        onToggleActive={() =>
          onToggleActive(singleVariation ? singleVariation.id : product.id, isActive)
        }
        onToggleCatalog={() =>
          singleVariation && !singleVariation.isVirtual
            ? onToggleCatalog(product.id, cardStatus, true, singleVariation.id)
            : onToggleCatalog(product.id, cardStatus)
        }
      />

      {hasExpandableVars && expanded && (
        <MobileProductVariationList
          variations={variations}
          opportunityName={oppName ?? undefined}
          dark={dark}
          isParentDraft={isDraft}
          onToggleCatalog={(varId, st) => onToggleCatalog(product.id, st, true, varId)}
          onToggleActive={canDelete ? (varId, act) => onToggleActive(varId, act) : undefined}
          canViewDetails={canViewDetails}
          onViewDetails={onViewDetails}
          parentProduct={product}
          onEdit={canEdit && !isLabelOnlyProfile ? onEdit : undefined}
          onMoveVariation={canEdit && !isLabelOnlyProfile ? onMoveVariation : undefined}
          onMergeVariation={canEdit && !isLabelOnlyProfile ? onMergeVariation : undefined}
          onShowOrders={onShowOrders}
          canShowLinkedOrders={cardActionAvailability.canShowLinkedOrders}
          canChangeCatalog={canChangeCatalog}
          showCatalogStatus={showCatalogStatus}
          canPrintLabel={canPrintLabels}
          isLabelOnlyProfile={isLabelOnlyProfile}
        />
      )}

      <MobileProductActionsMenu
        visible={menuVisible && !isSingleVariationCard}
        dark={dark}
        product={product}
        isDraft={isDraft}
        isActive={isActive}
        canEdit={canEdit && !isLabelOnlyProfile}
        canDelete={canDeleteFromMenu && !isLabelOnlyProfile}
        canToggleActive={canToggleProductActivationFromCardMenu({
          isFamilyParent: hasExpandableVars,
          canDelete,
          isLabelOnlyProfile,
          isNonConventional,
        })}
        onClose={() => setMenuVisible(false)}
        onEdit={onEdit}
        onToggleActive={onToggleActive}
        onDelete={onDelete}
        onMoveToTrash={onMoveToTrash}
        onDuplicate={
          canEdit && !isLabelOnlyProfile && cardActionAvailability.canDuplicate
            ? onDuplicate
            : undefined
        }
        onShowOrders={cardActionAvailability.canShowLinkedOrders ? onShowOrders : undefined}
      />

      {singleVariation && (
        <MobileProductVariationActionsMenu
          visible={variationMenuVisible}
          dark={dark}
          variationName={displayTitle}
          isMerged={isSingleVariationMerged}
          onClose={() => setVariationMenuVisible(false)}
          onPrintLabel={canPrintIdentificationLabel ? handlePrintLabel : undefined}
          onEdit={
            canEdit && !isLabelOnlyProfile && !isSingleVariationMerged
              ? () => onEdit(product)
              : undefined
          }
          onDuplicate={
            canEdit && !isLabelOnlyProfile && cardActionAvailability.canDuplicate && onDuplicate
              ? () => onDuplicate(product)
              : undefined
          }
          onShowOrders={
            (cardActionAvailability.canShowLinkedOrders || isSingleVariationCard) &&
            onShowOrders &&
            !isSingleVariationMerged &&
            singleVariation.id
              ? () => onShowOrders(product)
              : undefined
          }
          onMoveToAnotherFamily={
            canReorganizeSingleVariation && onMoveVariation
              ? () => onMoveVariation(singleVariation, product)
              : undefined
          }
          onMergeWithAnotherVariation={
            canReorganizeSingleVariation && onMergeVariation
              ? () => onMergeVariation(singleVariation, product)
              : undefined
          }
          hasSupplier={singleVariationActionRequirements.hasSupplier}
          hasValidAttributes={singleVariationActionRequirements.hasValidAttributes}
          onMoveProductToTrash={
            canDeleteFromMenu && !showTrash && !isDraft && onMoveToTrash
              ? () => onMoveToTrash(product.id)
              : undefined
          }
          canMoveProductToTrash={product.can_trash === true}
          trashBlockReason={product.trash_block_reason}
        />
      )}
    </TouchableOpacity>
  );
};
