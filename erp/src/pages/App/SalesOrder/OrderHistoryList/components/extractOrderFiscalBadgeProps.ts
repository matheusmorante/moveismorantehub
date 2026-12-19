import type {
  OrderFiscalBadgeStatus,
  OrderFiscalBadgeStatuses,
} from '@/pages/utils/nfe/orderFiscalBadgeRules';

export function extractOrderFiscalBadgeProps(
  badgeInfo: OrderFiscalBadgeStatuses | OrderFiscalBadgeStatus | undefined,
  fiscalBadgeLoading: boolean
) {
  const obj = typeof badgeInfo === 'object' ? badgeInfo : undefined;
  return {
    fiscalBadgeStatus:
      typeof badgeInfo === 'string' ? badgeInfo : (badgeInfo?.production ?? 'not_issued'),
    fiscalHmlBadgeStatus: obj?.homologation ?? 'not_issued',
    fiscalBadgeLoading,
    fiscalDocumentId: obj?.productionDocumentId,
    fiscalHmlDocumentId: obj?.homologationDocumentId,
    fiscalCancellationState: obj?.cancellationState,
    fiscalCancellationDocuments: obj?.cancellationDocuments,
    fiscalEstornoBadgeStatus: obj?.estornoStatus,
    fiscalEstornoDocumentId: obj?.estornoDocumentId,
    fiscalEstornoDraftId: obj?.estornoDraftId,
    fiscalEstornoEnvironment: obj?.estornoEnvironment,
    fiscalDevolucaoBadgeStatus: obj?.devolucaoStatus,
    fiscalDevolucaoDocumentId: obj?.devolucaoDocumentId,
    fiscalDevolucaoEnvironment: obj?.devolucaoEnvironment,
    fiscalDevolucaoDocuments: obj?.devolucaoDocuments,
    fiscalReadyToReissueHml: obj?.readyToReissueHml,
    fiscalReadyToReissueProd: obj?.readyToReissueProd,
    fiscalHomologationBadges: obj?.homologationBadges,
    fiscalProductionBadges: obj?.productionBadges,
  };
}
