import {
  isProductIdentificationLabelOnlyProfile,
  isStockistOnlyProductProfile,
  shouldHideProductCatalogPublicationStatus,
} from '../../../../../shared-utils/productPermissions';
import type { ProductListMode } from '../components/header/ProductsHeaderModeSelector';
import { canShowMobileProductDeletionActions } from './mobileProductCardRules';

interface ResolvePermissionsInput {
  userProfile: any;
  canUseProductPermission: (key: any) => boolean;
  canUsePermission: (key: any, roles?: any[]) => boolean;
}

/**
 * Derives feature permissions and visible module modes for NativeProductsScreen.
 */
export function resolveNativeProductsPermissions({
  userProfile,
  canUseProductPermission,
  canUsePermission,
}: ResolvePermissionsInput) {
  const isStockistOnly = isStockistOnlyProductProfile(userProfile);
  const canViewCatalog = canUseProductPermission('viewProducts');
  const canEditProducts = canUseProductPermission('productConfig');
  const canDeleteProducts = canUseProductPermission('deleteProducts');
  const canDeleteProductsFromCardActions = canShowMobileProductDeletionActions({
    canEditProducts,
    canDeleteProducts,
  });
  const canViewCompositions = !isStockistOnly && canUseProductPermission('viewProductCompositions');
  const canCreateComposition = canEditProducts && !isStockistOnly;
  const canViewCategories = !isStockistOnly && canUseProductPermission('viewProductCategories');
  const canViewCharacteristics = canUseProductPermission('viewProductCharacteristics');
  const canViewMetaCatalog = canUsePermission('viewMetaCatalog', ['manager']);
  const canViewWhatsAppMarketplace = canUsePermission('viewWhatsAppMarketplace', ['manager']);
  const canPrintLabels = canUseProductPermission('printProductIdentificationLabels');

  const userRoles = Array.isArray(userProfile?.roles) ? userProfile.roles : [userProfile?.role];
  const isLabelOnlyProfile = isProductIdentificationLabelOnlyProfile(userRoles);
  const hideCatalogPublicationStatus = shouldHideProductCatalogPublicationStatus(userProfile);
  const canViewDetails =
    !canEditProducts && !isLabelOnlyProfile && (canViewCatalog || canViewCompositions);

  const availableModes: ProductListMode[] = [];
  if (canViewCatalog) availableModes.push('standard');
  else if (canViewCompositions) availableModes.push('composition');
  if (canViewCategories) availableModes.push('categories');

  const hasProductModules =
    availableModes.length > 0 || canViewCharacteristics || canViewMetaCatalog;

  return {
    isStockistOnly,
    canViewCatalog,
    canEditProducts,
    canDeleteProducts,
    canDeleteProductsFromCardActions,
    canViewCompositions,
    canCreateComposition,
    canViewCategories,
    canViewCharacteristics,
    canViewMetaCatalog,
    canViewWhatsAppMarketplace,
    canPrintLabels,
    isLabelOnlyProfile,
    hideCatalogPublicationStatus,
    canViewDetails,
    availableModes,
    hasProductModules,
  };
}
