import React from 'react';
import { toast } from 'react-toastify';
import type { AppSettings } from '@/pages/utils/settingsService';
import { WHATSAPP_TEMPLATE_VARIABLE_OPTIONS } from './whatsappTemplateVariables';
import { WhatsAppTemplateSendTestControl } from './WhatsAppTemplateSendTestControl';

interface WhatsAppOrderTemplateCardProps {
  config: NonNullable<AppSettings['whatsappConfig']>;
  fetchedTemplates: any[];
  isLoadingTemplates: boolean;
  isTestingTemplate: boolean;
  testPhone: string;
  working: boolean;
  onFieldChange: (field: string, value: any) => void;
  onFetchTemplates: () => void;
  onTestPhoneChange: (phone: string) => void;
  onTestTemplateSend: () => void;
}

/** Card de configuração, consulta e teste do modelo Meta de confirmação de pedido. */
export const WhatsAppOrderTemplateCard: React.FC<WhatsAppOrderTemplateCardProps> = ({
  config,
  fetchedTemplates,
  isLoadingTemplates,
  isTestingTemplate,
  testPhone,
  working,
  onFieldChange,
  onFetchTemplates,
  onTestPhoneChange,
  onTestTemplateSend,
}) => (
  <div className="p-8 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors border-t border-slate-100 dark:border-slate-800/50">
    <div className="flex flex-col gap-6">
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
        <div className="flex-1 max-w-lg">
          <div className="flex items-center gap-2">
            <h4 className="font-bold text-emerald-600 dark:text-emerald-400 text-sm uppercase tracking-wider">
              Modelo: Mensagem do Pedido ao Cliente
            </h4>
            <span className="px-2 py-0.5 bg-emerald-50 dark:bg-emerald-900/30 text-[9px] font-black rounded text-emerald-500">
              FECHAMENTO DE VENDA
            </span>
          </div>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 leading-relaxed">
            Nome do modelo aprovado no <b>Meta Business Suite</b> para envio do resumo do pedido
            (produtos, valores e prazos) ao cliente quando o pedido é gerado.
          </p>

          {config.wabaId && (
            <button
              type="button"
              disabled={working}
              onClick={onFetchTemplates}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-all border border-slate-200 dark:border-slate-700 disabled:opacity-50"
            >
              <i
                className={`bi ${isLoadingTemplates ? 'bi-arrow-repeat animate-spin' : 'bi-arrow-clockwise'}`}
              />
              {isLoadingTemplates
                ? 'Consultando Meta...'
                : 'Consultar Modelos na Conta Meta (WABA)'}
            </button>
          )}
        </div>
        <div className="flex flex-col gap-3 w-full md:w-80">
          <div>
            <label className="text-[10px] font-black uppercase text-slate-400 dark:text-slate-500 tracking-wider mb-1 block">
              Nome do Modelo no Meta (Template Name)
            </label>
            <input
              type="text"
              value={config.templateNameOrderConfirmation || ''}
              onChange={(e) => onFieldChange('templateNameOrderConfirmation', e.target.value)}
              placeholder="Ex: confirmacao_pedido ou pedido_cliente"
              className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl px-5 py-3 text-sm outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/20 focus:border-blue-500 dark:text-slate-200 w-full transition-all font-mono font-medium"
            />
          </div>

          <div>
            <label className="text-[10px] font-black uppercase text-slate-400 dark:text-slate-500 tracking-wider mb-1 block">
              Quantidade de Variáveis do Modelo (Variáveis 1 a 7)
            </label>
            <select
              value={config.templateVariableCount ?? 7}
              onChange={(e) => onFieldChange('templateVariableCount', Number(e.target.value))}
              className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 text-xs outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/20 focus:border-blue-500 dark:text-slate-200 w-full transition-all font-medium"
            >
              {WHATSAPP_TEMPLATE_VARIABLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[10px] font-black uppercase text-slate-400 dark:text-slate-500 tracking-wider mb-1 block">
              Código do Idioma
            </label>
            <input
              type="text"
              value={config.templateLanguage || 'pt_BR'}
              onChange={(e) => onFieldChange('templateLanguage', e.target.value)}
              placeholder="pt_BR"
              className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl px-5 py-3 text-sm outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/20 focus:border-blue-500 dark:text-slate-200 w-full transition-all font-mono font-medium"
            />
          </div>
        </div>
      </div>

      {fetchedTemplates.length > 0 && (
        <div className="p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
          <p className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
            <i className="bi bi-list-check text-blue-500" />
            Modelos cadastrados na sua conta Meta (clique para selecionar):
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
            {fetchedTemplates.map((tpl, i) => {
              const bodyComp = tpl.components?.find((c: any) => c.type === 'BODY');
              const matches = bodyComp?.text?.match(/\{\{\d+\}\}/g);
              const varCount = matches ? new Set(matches).size : 0;
              const isSelected = config.templateNameOrderConfirmation === tpl.name;

              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    onFieldChange('templateNameOrderConfirmation', tpl.name);
                    onFieldChange('templateLanguage', tpl.language || 'pt_BR');
                    onFieldChange('templateVariableCount', varCount);
                    toast.info(`Modelo "${tpl.name}" selecionado (${varCount} variáveis)!`);
                  }}
                  className={`text-left p-3 rounded-xl border transition-all ${
                    isSelected
                      ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-700 ring-2 ring-blue-500/20'
                      : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-blue-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-800 dark:text-slate-200 font-mono truncate">
                      {tpl.name}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 text-[8px] font-black rounded uppercase ${
                        tpl.status === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                          : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {tpl.status}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-500">
                    <span>
                      Idioma: <b>{tpl.language}</b>
                    </span>
                    <span>•</span>
                    <span>
                      Variáveis: <b>{varCount}</b>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <WhatsAppTemplateSendTestControl
        testPhone={testPhone}
        isTesting={isTestingTemplate}
        disabled={working}
        onPhoneChange={onTestPhoneChange}
        onSend={onTestTemplateSend}
      />
    </div>
  </div>
);
