import type React from 'react';
import { useState, useEffect } from 'react';
import {
  type DeliveryMethod,
  type FiscalModel,
  type FreightContractResponsible,
  resolveTransport,
  type TransportResponsible,
} from '../../../../../../../shared-utils/fiscalTransportModel';
import { TransportScenarioInfoModal } from './TransportScenarioInfoModal';
import { getTransportModalInfo } from './transport/getTransportModalInfo';
import { TransportResponsibleSelector } from './transport/TransportResponsibleSelector';
import { ThirdPartyFreightSection } from './transport/ThirdPartyFreightSection';

export interface ThirdPartyTransporterForm {
  personType: 'PJ' | 'PF';
  cnpjCpf: string;
  name: string;
  ie?: string;
  isIeExempt?: boolean;
  address?: string;
  city?: string;
  uf?: string;
}

interface NfeTransportSectionProps {
  fiscalModel: FiscalModel;
  deliveryMethod: DeliveryMethod;
  onDeliveryMethodChange?: (method: DeliveryMethod) => void;
  transportResponsible: TransportResponsible | 'NONE';
  onTransportResponsibleChange: (responsible: TransportResponsible) => void;
  freightContractResponsible: FreightContractResponsible;
  onFreightContractResponsibleChange: (contract: FreightContractResponsible) => void;
  thirdPartyTransporter: ThirdPartyTransporterForm;
  onThirdPartyTransporterChange: (
    updater: (prev: ThirdPartyTransporterForm) => ThirdPartyTransporterForm
  ) => void;
  disabled?: boolean;
}

export const NfeTransportSection: React.FC<NfeTransportSectionProps> = ({
  fiscalModel,
  deliveryMethod,
  onDeliveryMethodChange,
  transportResponsible,
  onTransportResponsibleChange,
  freightContractResponsible,
  onFreightContractResponsibleChange,
  thirdPartyTransporter,
  onThirdPartyTransporterChange,
  disabled = false,
}) => {
  const resolved = resolveTransport({
    fiscalModel,
    deliveryMethod,
    transportResponsible,
    freightContractResponsible,
  });

  const [isAccordionOpen, setIsAccordionOpen] = useState(resolved.hasTransport);
  useEffect(() => {
    setIsAccordionOpen(resolved.hasTransport);
  }, [resolved.hasTransport]);

  const [showInfoModal, setShowInfoModal] = useState(false);
  const [showTooltip, setShowTooltip] = useState(false);

  const modalInfo = getTransportModalInfo(resolved.modFrete, resolved.freightContractResponsible);
  const isThirdParty = resolved.hasTransport && resolved.transportResponsible === 'THIRD_PARTY';

  const handleResponsibleSelect = (resp: TransportResponsible) => {
    if (disabled) return;
    onTransportResponsibleChange(resp);
  };

  const handleContractSelect = (contract: FreightContractResponsible) => {
    if (disabled) return;
    onFreightContractResponsibleChange(contract);
  };

  const deliveryMethodSwitch = (
    <div className="flex items-center gap-2" onClick={(event) => event.stopPropagation()}>
      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
        Informar entrega?
      </span>
      <button
        type="button"
        role="switch"
        aria-label="Informar entrega ao cliente?"
        aria-checked={deliveryMethod === 'delivery'}
        disabled={disabled || !onDeliveryMethodChange}
        onClick={() =>
          onDeliveryMethodChange?.(deliveryMethod === 'delivery' ? 'pickup' : 'delivery')
        }
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
          deliveryMethod === 'delivery' ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
        }`}
      >
        <span className="sr-only">{deliveryMethod === 'delivery' ? 'Sim' : 'Não'}</span>
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
            deliveryMethod === 'delivery' ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
      <span className="min-w-7 text-xs font-bold text-slate-600 dark:text-slate-300">
        {deliveryMethod === 'delivery' ? 'Sim' : 'Não'}
      </span>
    </div>
  );

  if (!resolved.hasTransport) {
    return (
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <header className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 p-4 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <i className="bi bi-truck" />
            </span>
            <span className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Transporte
            </span>
          </div>
          {deliveryMethodSwitch}
        </header>
        <div
          role="status"
          className="flex items-start gap-3 border-t border-slate-100 p-4 dark:border-slate-800"
        >
          <div>
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
              {resolved.modFrete === '9' ? 'Sem ocorrência de transporte' : 'Retirada pelo cliente'}
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Modalidade fiscal: {resolved.modFreteDescription}
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden transition-all dark:border-slate-800 dark:bg-slate-900">
      <div className="w-full flex items-center justify-between p-4 bg-slate-50/70 hover:bg-slate-100/70 dark:bg-slate-900/50 dark:hover:bg-slate-800/50 transition-colors">
        <div
          className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer select-none"
          onClick={() => setIsAccordionOpen(!isAccordionOpen)}
        >
          <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400 flex items-center justify-center shrink-0">
            <i className="bi bi-truck text-base" />
          </div>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Transporte
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
              <span className="text-[11px] text-slate-600 dark:text-slate-300 font-medium">
                Modalidade Fiscal: {resolved.modFreteDescription}
              </span>
              <div className="relative inline-flex items-center">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowInfoModal(true);
                  }}
                  onMouseEnter={() => setShowTooltip(true)}
                  onMouseLeave={() => setShowTooltip(false)}
                  title={modalInfo.tooltip}
                  className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 underline underline-offset-2 transition-colors cursor-pointer inline-flex items-center gap-0.5"
                >
                  Saiba Mais
                  <i className="bi bi-info-circle text-[10px]" />
                </button>
                {showTooltip && (
                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-72 p-2.5 bg-slate-900 text-white text-[11px] rounded-xl shadow-2xl z-40 pointer-events-none animate-in fade-in zoom-in-95 duration-150 text-center leading-relaxed">
                    {modalInfo.tooltip}
                    <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-900" />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0 ml-3">
          {deliveryMethodSwitch}
          <button
            type="button"
            onClick={() => setIsAccordionOpen(!isAccordionOpen)}
            aria-expanded={isAccordionOpen}
            aria-label={
              isAccordionOpen
                ? 'Recolher detalhes de transporte'
                : 'Expandir detalhes de transporte'
            }
            className="p-1 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
          >
            <i
              className={`bi bi-chevron-down text-xs transition-transform duration-200 block ${
                isAccordionOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>
      </div>

      {isAccordionOpen && (
        <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 space-y-5">
          {resolved.hasTransport && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <TransportResponsibleSelector
                fiscalModel={fiscalModel}
                deliveryMethod={deliveryMethod}
                resolvedResponsible={resolved.transportResponsible}
                disabled={disabled}
                onSelect={handleResponsibleSelect}
              />

              {isThirdParty && (
                <ThirdPartyFreightSection
                  freightContractResponsible={freightContractResponsible}
                  onContractSelect={handleContractSelect}
                  thirdPartyTransporter={thirdPartyTransporter}
                  onThirdPartyTransporterChange={onThirdPartyTransporterChange}
                  disabled={disabled}
                />
              )}
            </div>
          )}
        </div>
      )}

      <TransportScenarioInfoModal
        isOpen={showInfoModal}
        onClose={() => setShowInfoModal(false)}
        title={modalInfo.title}
        description={modalInfo.description}
        sefazRule={modalInfo.sefazRule}
      />
    </section>
  );
};
