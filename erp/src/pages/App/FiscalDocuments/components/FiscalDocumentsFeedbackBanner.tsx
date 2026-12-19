import React from 'react';
import { FiscalIssueCard } from '@/pages/App/shared/components/FiscalIssueCard';
import type { useFiscalSefazActions } from '../hooks/useFiscalSefazActions';

interface FiscalDocumentsFeedbackBannerProps {
  canOperateFiscal: boolean;
  sefaz: ReturnType<typeof useFiscalSefazActions>;
}

export const FiscalDocumentsFeedbackBanner: React.FC<FiscalDocumentsFeedbackBannerProps> = ({
  canOperateFiscal,
  sefaz,
}) => {
  if (!sefaz.fiscalIssueFeedback) return null;

  return (
    <FiscalIssueCard
      tone={sefaz.fiscalIssueFeedback.presentation.tone}
      title={sefaz.fiscalIssueFeedback.presentation.title}
      description={sefaz.fiscalIssueFeedback.presentation.description}
      nextStep={sefaz.fiscalIssueFeedback.presentation.nextStep}
      technicalDetails={sefaz.fiscalIssueFeedback.technicalDetails}
      onClose={() => sefaz.setFiscalIssueFeedback(null)}
    >
      {canOperateFiscal && sefaz.fiscalIssueFeedback.presentation.action === 'consult' && (
        <button
          type="button"
          onClick={() => void sefaz.handleConsultSituation(sefaz.fiscalIssueFeedback!.document)}
          disabled={!canOperateFiscal || sefaz.isConsulting}
          className="rounded-xl bg-amber-600 px-4 py-2 font-black text-white transition-colors hover:bg-amber-700 disabled:opacity-50"
        >
          {sefaz.isConsulting ? 'Consultando a SEFAZ…' : 'Consultar SEFAZ agora'}
        </button>
      )}
      {canOperateFiscal &&
        sefaz.fiscalIssueFeedback.presentation.action === 'retransmit-same-document' && (
          <button
            type="button"
            onClick={() => void sefaz.handleRetryHmlDocument(sefaz.fiscalIssueFeedback!.document)}
            disabled={
              !canOperateFiscal ||
              Boolean(sefaz.retryingHmlDocumentId) ||
              sefaz.fiscalIssueFeedback.document.ambiente !== 2 ||
              !sefaz.fiscalIssueFeedback.document.fiscal_ruleset_version?.startsWith('HML_')
            }
            className="rounded-xl bg-blue-700 px-4 py-2 font-black text-white transition-colors hover:bg-blue-800 disabled:opacity-50"
          >
            {sefaz.retryingHmlDocumentId === sefaz.fiscalIssueFeedback.document.id
              ? 'Verificando a mesma tentativa…'
              : 'Retomar esta tentativa confirmada'}
          </button>
        )}
      {canOperateFiscal &&
        sefaz.fiscalIssueFeedback.presentation.action === 'configure-certificate' && (
          <a
            href="/settings/fiscal"
            className="inline-flex rounded-xl bg-blue-700 px-4 py-2 font-black text-white transition-colors hover:bg-blue-800"
          >
            Verificar certificado
          </a>
        )}
    </FiscalIssueCard>
  );
};
