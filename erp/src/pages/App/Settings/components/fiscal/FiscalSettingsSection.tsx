import { CompanyFiscalDataSection } from '../CompanyFiscalDataSection';
import { NcmSelect } from '../../../SalesOrder/OrderActions/nfe-modal/NcmSelect';
import { NcmManagementPanel } from './NcmManagementPanel';
import { CFOP_OPTIONS } from '../../../../utils/nfe/fiscalConstants';
import { HmlCsosnSettings } from './HmlCsosnSettings';
import {
  DEFAULT_FISCAL_DEFAULTS,
  FISCAL_COMMON_CEST_OPTIONS,
  FISCAL_CSOSN_OPTIONS,
  FISCAL_ORIGEM_OPTIONS,
  FISCAL_PIS_COFINS_CST_OPTIONS,
} from './fiscal-settings/fiscalDefaultOptions';
import {
  AutoInboundScienceSection,
  FiscalSettingFieldRow,
} from './fiscal-settings/FiscalSettingFieldRow';
import { InverseCfopMappingsCard } from './fiscal-settings/InverseCfopMappingsCard';

interface FiscalSettingsSectionProps {
  settings: any;
  onChange: (path: string, value: any) => void;
}

const SELECT_FIELD_CLASS =
  'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl px-5 py-3 text-sm outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/20 focus:border-blue-500 dark:text-slate-200 w-full md:w-96 transition-all font-bold';

/** Seção principal de configurações fiscais padrões e dados do emitente no ERP. */
export default function FiscalSettingsSection({ settings, onChange }: FiscalSettingsSectionProps) {
  const fiscal = settings.fiscalDefaults || DEFAULT_FISCAL_DEFAULTS;
  const cfops = CFOP_OPTIONS.filter((option) => option.value.startsWith('5'));

  const updateFiscal = (field: string, value: any) => {
    onChange('fiscalDefaults', {
      ...fiscal,
      [field]: value,
    });
  };

  return (
    <div className="space-y-6">
      <CompanyFiscalDataSection settings={settings} onChange={onChange} />
      <AutoInboundScienceSection
        enabled={settings.autoInboundScienceEnabled === true}
        onToggle={(checked) => onChange('autoInboundScienceEnabled', checked)}
      />

      <div className="p-8 border-b border-slate-50 dark:border-slate-800 bg-blue-50/30 dark:bg-blue-950/10">
        <h3 className="text-sm font-black uppercase tracking-widest text-blue-600 flex items-center gap-2 mb-2">
          <i className="bi bi-shield-fill-check"></i> Regime Tributário: Simples Nacional
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-medium">
          Configure os parâmetros fiscais padrões utilizados na emissão de NF-e e NFC-e no Paraná.
          Estes valores serão sugeridos automaticamente ao cadastrar novos produtos ou variações,
          agilizando a emissão fiscal.
        </p>
      </div>

      <FiscalSettingFieldRow
        title="Origem da Mercadoria Padrão"
        description="Indica a procedência do produto (nacional ou importado)."
      >
        <select
          value={fiscal.origem || '0'}
          onChange={(e) => updateFiscal('origem', e.target.value)}
          className={SELECT_FIELD_CLASS}
        >
          {FISCAL_ORIGEM_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </FiscalSettingFieldRow>

      <HmlCsosnSettings />

      <FiscalSettingFieldRow
        title="CSOSN padrão do cadastro"
        description="Código de Situação da Operação do ICMS no Simples Nacional."
      >
        <select
          value={fiscal.cst || ''}
          onChange={(e) => updateFiscal('cst', e.target.value)}
          className={SELECT_FIELD_CLASS}
        >
          <option value="">Selecione o CSOSN</option>
          {FISCAL_CSOSN_OPTIONS.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </FiscalSettingFieldRow>

      <FiscalSettingFieldRow
        title="CFOP Padrão"
        description="Código Fiscal de Operações e Prestações nas vendas internas."
      >
        <select
          value={fiscal.cfop || '5102'}
          onChange={(e) => updateFiscal('cfop', e.target.value)}
          className={SELECT_FIELD_CLASS}
        >
          {cfops.map((cf) => (
            <option key={cf.value} value={cf.value}>
              {cf.label}
            </option>
          ))}
        </select>
      </FiscalSettingFieldRow>

      <FiscalSettingFieldRow
        title="CFOP padrão de devolução"
        description="Pré-seleção para NF-e de devolução interna. Confira por item antes de transmitir."
        extraClassName="border-t border-slate-100 dark:border-slate-800/50"
      >
        <div className="w-full md:w-96">
          <input
            aria-label="CFOP padrão de devolução"
            list="return-cfop-options"
            inputMode="numeric"
            value={fiscal.returnCfop ?? '1202'}
            onChange={(event) =>
              updateFiscal('returnCfop', event.target.value.replace(/\D/g, '').slice(0, 4))
            }
            className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl px-5 py-3 text-sm outline-none focus:border-blue-500 dark:text-slate-200 w-full font-bold"
          />
          <datalist id="return-cfop-options">
            {CFOP_OPTIONS.filter((option) => option.value.startsWith('1')).map((option) => (
              <option key={option.value} value={option.value} label={option.label} />
            ))}
          </datalist>
          <p className="mt-1 text-xs text-slate-500">
            {CFOP_OPTIONS.find((option) => option.value === (fiscal.returnCfop ?? '1202'))
              ?.label || 'CFOP informado manualmente: confirme a descrição e a aplicação fiscal.'}
          </p>
        </div>
      </FiscalSettingFieldRow>

      <InverseCfopMappingsCard
        saleCfopOptions={cfops}
        mappings={fiscal.inverseCfopMappings}
        onUpdateMappings={(next) => updateFiscal('inverseCfopMappings', next)}
      />

      <FiscalSettingFieldRow
        title="NCM Padrão"
        description="Nomenclatura Comum do Mercosul sugerida para móveis."
      >
        <div className="w-full md:w-96 flex flex-col gap-2">
          <NcmSelect
            value={fiscal.ncm || '94036000'}
            onChange={(ncmCode) => updateFiscal('ncm', ncmCode)}
            placeholder="Busque por código ou nome do NCM..."
          />
        </div>
      </FiscalSettingFieldRow>

      <FiscalSettingFieldRow
        title="CEST Padrão"
        description="Código Especificador da Substituição Tributária."
      >
        <div className="w-full md:w-96 flex flex-col gap-2">
          <select
            value={fiscal.cest || ''}
            onChange={(e) => updateFiscal('cest', e.target.value)}
            className={SELECT_FIELD_CLASS}
          >
            {FISCAL_COMMON_CEST_OPTIONS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <div className="relative">
            <input
              type="text"
              maxLength={7}
              placeholder="Ou digite outro CEST (7 dígitos)..."
              value={fiscal.cest || ''}
              onChange={(e) => updateFiscal('cest', e.target.value.replace(/\D/g, ''))}
              className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl px-5 py-2.5 text-xs outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/20 focus:border-blue-500 dark:text-slate-200 w-full transition-all font-mono font-bold"
            />
          </div>
        </div>
      </FiscalSettingFieldRow>

      <FiscalSettingFieldRow
        title="Alíquota ICMS Padrão (%)"
        description="Alíquota padrão para destacar ICMS próprio quando aplicável."
      >
        <div className="w-full md:w-96 relative">
          <input
            type="number"
            step="0.01"
            min={0}
            max={100}
            value={fiscal.icmsPercent || 0}
            onChange={(e) => updateFiscal('icmsPercent', parseFloat(e.target.value) || 0)}
            className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl pl-5 pr-10 py-3 text-sm outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/20 focus:border-blue-500 dark:text-slate-200 w-full transition-all font-bold"
          />
          <span className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">
            %
          </span>
        </div>
      </FiscalSettingFieldRow>

      <FiscalSettingFieldRow
        title="CST de PIS/COFINS Padrão"
        description="Código de Situação Tributária padrão para PIS e COFINS."
        extraClassName="border-b border-slate-100 dark:border-slate-800/50"
      >
        <select
          value={fiscal.pisCst || '99'}
          onChange={(e) => {
            const val = e.target.value;
            onChange('fiscalDefaults', {
              ...fiscal,
              pisCst: val,
              cofinsCst: val,
            });
          }}
          className={SELECT_FIELD_CLASS}
        >
          {FISCAL_PIS_COFINS_CST_OPTIONS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </FiscalSettingFieldRow>

      <NcmManagementPanel />
    </div>
  );
}
