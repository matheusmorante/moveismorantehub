import type React from 'react';
import type {
  DeliveryMethod,
  FiscalModel,
  TransportResponsible,
} from '../../../../../../../../shared-utils/fiscalTransportModel';

interface TransportResponsibleSelectorProps {
  fiscalModel: FiscalModel;
  deliveryMethod: DeliveryMethod;
  resolvedResponsible: TransportResponsible | 'NONE';
  disabled: boolean;
  onSelect: (responsible: TransportResponsible) => void;
}

export const TransportResponsibleSelector: React.FC<TransportResponsibleSelectorProps> = ({
  fiscalModel,
  deliveryMethod,
  resolvedResponsible,
  disabled,
  onSelect,
}) => (
  <div>
    <span className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">
      Quem realiza o transporte?
    </span>
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
      <button
        type="button"
        disabled={disabled || deliveryMethod === 'pickup'}
        title={
          deliveryMethod === 'pickup'
            ? 'Indisponível: pedido registrado como retirada presencial.'
            : undefined
        }
        onClick={() => onSelect('OWN_COMPANY')}
        className={`flex flex-col items-start p-3 rounded-xl border text-left transition-all ${
          deliveryMethod === 'pickup' ? 'opacity-40 cursor-not-allowed' : ''
        } ${
          resolvedResponsible === 'OWN_COMPANY'
            ? 'border-blue-600 bg-blue-50/70 text-blue-900 ring-2 ring-blue-500/20 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-200'
            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
        }`}
      >
        <div className="flex items-center justify-between w-full">
          <span className="text-xs font-bold">Própria empresa</span>
          <i
            className={`bi ${
              resolvedResponsible === 'OWN_COMPANY'
                ? 'bi-check-circle-fill text-blue-600 dark:text-blue-400'
                : 'bi-circle text-slate-400'
            }`}
          />
        </div>
        <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
          Entrega realizada com veículos/equipe próprios
        </span>
      </button>

      <button
        type="button"
        disabled={disabled || fiscalModel === '65' || deliveryMethod === 'delivery'}
        title={
          deliveryMethod === 'delivery'
            ? 'Indisponível: pedido registrado como entrega.'
            : fiscalModel === '65'
              ? 'Indisponível na NFC-e 65 (Rejeição SEFAZ 753).'
              : undefined
        }
        onClick={() => onSelect('CUSTOMER')}
        className={`flex flex-col items-start p-3 rounded-xl border text-left transition-all ${
          fiscalModel === '65' || deliveryMethod === 'delivery'
            ? 'opacity-40 cursor-not-allowed'
            : ''
        } ${
          resolvedResponsible === 'CUSTOMER'
            ? 'border-blue-600 bg-blue-50/70 text-blue-900 ring-2 ring-blue-500/20 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-200'
            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
        }`}
      >
        <div className="flex items-center justify-between w-full">
          <span className="text-xs font-bold">Próprio cliente</span>
          <i
            className={`bi ${
              resolvedResponsible === 'CUSTOMER'
                ? 'bi-check-circle-fill text-blue-600 dark:text-blue-400'
                : 'bi-circle text-slate-400'
            }`}
          />
        </div>
        <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
          Cliente retira e transporta por meios próprios
        </span>
      </button>

      <button
        type="button"
        disabled={disabled || deliveryMethod === 'pickup'}
        title={
          deliveryMethod === 'pickup'
            ? 'Indisponível: pedido registrado como retirada presencial.'
            : undefined
        }
        onClick={() => onSelect('THIRD_PARTY')}
        className={`flex flex-col items-start p-3 rounded-xl border text-left transition-all ${
          deliveryMethod === 'pickup' ? 'opacity-40 cursor-not-allowed' : ''
        } ${
          resolvedResponsible === 'THIRD_PARTY'
            ? 'border-blue-600 bg-blue-50/70 text-blue-900 ring-2 ring-blue-500/20 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-200'
            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
        }`}
      >
        <div className="flex items-center justify-between w-full">
          <span className="text-xs font-bold">Transportador terceirizado</span>
          <i
            className={`bi ${
              resolvedResponsible === 'THIRD_PARTY'
                ? 'bi-check-circle-fill text-blue-600 dark:text-blue-400'
                : 'bi-circle text-slate-400'
            }`}
          />
        </div>
        <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
          Transportadora contratada (CIF, FOB ou Terceiros)
        </span>
      </button>
    </div>
  </div>
);
