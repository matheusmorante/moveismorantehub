import type React from 'react';
import type { FreightContractResponsible } from '../../../../../../../../shared-utils/fiscalTransportModel';
import { ThirdPartyTransporterFormFields } from '../ThirdPartyTransporterFormFields';
import type { ThirdPartyTransporterForm } from '../NfeTransportSection';

interface ThirdPartyFreightSectionProps {
  freightContractResponsible: FreightContractResponsible;
  onContractSelect: (contract: FreightContractResponsible) => void;
  thirdPartyTransporter: ThirdPartyTransporterForm;
  onThirdPartyTransporterChange: (
    updater: (prev: ThirdPartyTransporterForm) => ThirdPartyTransporterForm
  ) => void;
  disabled: boolean;
}

export const ThirdPartyFreightSection: React.FC<ThirdPartyFreightSectionProps> = ({
  freightContractResponsible,
  onContractSelect,
  thirdPartyTransporter,
  onThirdPartyTransporterChange,
  disabled,
}) => (
  <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/20 dark:border-blue-900/50 dark:bg-blue-950/10 space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
    <div>
      <span className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
        Responsável pela contratação do frete
      </span>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onContractSelect('SENDER')}
          className={`p-2.5 rounded-lg border text-left text-xs transition-all ${
            freightContractResponsible === 'SENDER'
              ? 'border-blue-600 bg-blue-50 text-blue-900 font-bold dark:bg-blue-950/60 dark:text-blue-200'
              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
          }`}
        >
          <span className="block font-bold">Remetente (CIF)</span>
          <span className="block text-[10px] text-slate-500 dark:text-slate-400">
            modFrete = 0
          </span>
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => onContractSelect('RECIPIENT')}
          className={`p-2.5 rounded-lg border text-left text-xs transition-all ${
            freightContractResponsible === 'RECIPIENT'
              ? 'border-blue-600 bg-blue-50 text-blue-900 font-bold dark:bg-blue-950/60 dark:text-blue-200'
              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
          }`}
        >
          <span className="block font-bold">Destinatário (FOB)</span>
          <span className="block text-[10px] text-slate-500 dark:text-slate-400">
            modFrete = 1
          </span>
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => onContractSelect('THIRD_PARTY')}
          className={`p-2.5 rounded-lg border text-left text-xs transition-all ${
            freightContractResponsible === 'THIRD_PARTY'
              ? 'border-blue-600 bg-blue-50 text-blue-900 font-bold dark:bg-blue-950/60 dark:text-blue-200'
              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
          }`}
        >
          <span className="block font-bold">Terceiros</span>
          <span className="block text-[10px] text-slate-500 dark:text-slate-400">
            modFrete = 2
          </span>
        </button>
      </div>
    </div>

    <ThirdPartyTransporterFormFields
      thirdPartyTransporter={thirdPartyTransporter}
      onThirdPartyTransporterChange={onThirdPartyTransporterChange}
      disabled={disabled}
    />
  </div>
);
