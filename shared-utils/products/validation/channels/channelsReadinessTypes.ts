import type {
  CatalogCharacteristicGroup,
  CatalogCharacteristicRequirement,
} from '../../../catalogPublication/types';

export interface ChannelRequirementCheck {
  readonly id: string;
  readonly label: string;
  readonly ready: boolean;
  readonly fieldKey: string;
  readonly mobileTab: 'geral' | 'fotos' | 'technical' | 'description' | 'estoque' | 'variacoes';
}

export interface VariationChannelsReadiness {
  readonly key: string;
  readonly label: string;
  readonly sku: string;
  readonly erpReady: boolean;
  readonly catalogReady: boolean;
  readonly erpItems: ChannelRequirementCheck[];
  readonly catalogItems: ChannelRequirementCheck[];
  readonly missingCatalogCharacteristics: string[];
}

export interface ProductChannelsReadinessSummary {
  readonly isMultiVariation: boolean;
  readonly isService: boolean;
  readonly isSalvado: boolean;
  readonly showErpChannel: boolean;
  readonly showCatalogChannel: boolean;
  readonly erpReady: boolean;
  readonly catalogReady: boolean;
  readonly erpStatusLabel: string;
  readonly catalogStatusLabel: string;
  readonly allChannelsReady: boolean;
  readonly erpItems: ChannelRequirementCheck[];
  readonly catalogItems: ChannelRequirementCheck[];
  readonly variations: VariationChannelsReadiness[];
}

export interface BuildProductChannelsReadinessOptions {
  readonly isService?: boolean;
  readonly isStockistOnly?: boolean;
  readonly hideCatalogPublicationStatus?: boolean;
  readonly categoryRequirements?: readonly CatalogCharacteristicRequirement[];
  readonly characteristicGroups?: readonly CatalogCharacteristicGroup[];
  readonly categoryRequirementsVerified?: boolean;
}
