/** @jsxImportSource react */
import React from 'react';
import { AppSettings } from '@/pages/utils/settingsService';
import { useWhatsAppConfigSection } from './useWhatsAppConfigSection';
import { WhatsAppOrderTemplateCard } from './WhatsAppOrderTemplateCard';

interface WhatsAppConfigSectionProps {
  settings: AppSettings;
  onChange: (path: string, value: any) => void;
}

export default function WhatsAppConfigSection({ settings, onChange }: WhatsAppConfigSectionProps) {
  const {
    config,
    isTesting,
    isTestingTemplate,
    isLoadingTemplates,
    fetchedTemplates,
    testPhone,
    setTestPhone,
    operationError,
    working,
    handleFieldChange,
    handleTestConnection,
    handleFetchTemplates,
    handleTestTemplateSend,
  } = useWhatsAppConfigSection({ settings, onChange });

  return (
    <div className="flex flex-col gap-8">
      {operationError && <p role="alert" className="text-sm text-red-700">{operationError}</p>}
      {working && (
        <p role="status">
          <i className="bi bi-arrow-repeat animate-spin inline-block mr-2" aria-hidden="true" />
          {isTestingTemplate ? 'Confirmando mensagem de teste...' : 'Consultando WhatsApp...'}
        </p>
      )}
      <fieldset disabled={working} className="min-w-0 flex flex-col gap-8">
        <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800/30 p-6 rounded-2xl flex flex-col md:flex-row justify-between gap-4">
          <div className="flex gap-4">
            <i className="bi bi-exclamation-triangle-fill text-amber-500 text-xl"></i>
            <div className="flex-1">
              <h5 className="text-amber-800 dark:text-amber-400 font-bold text-sm uppercase tracking-wider">
                Atenção
              </h5>
              <p className="text-amber-700/80 dark:text-amber-500/80 text-xs mt-1 leading-relaxed font-medium">
                O token da Meta é lido apenas no servidor pela variável secreta{' '}
                <code> WHATSAPP_ACCESS_TOKEN</code>. Não o salve nestas configurações. Para que as
                ações de pedidos usem a API da Meta, configure essa variável como <code>sensitive/secret</code>{' '}
                no Vercel.
              </p>
            </div>
          </div>
          <button
            onClick={handleTestConnection}
            disabled={working}
            className="flex items-center justify-center gap-2 px-6 py-3 bg-white dark:bg-slate-900 border-2 border-amber-200 dark:border-amber-800/50 rounded-xl text-[10px] font-black uppercase tracking-widest text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/30 transition-all shadow-sm disabled:opacity-50 min-w-[180px]"
          >
            {isTesting ? (
              <div className="w-3 h-3 border-2 border-amber-400 border-t-transparent rounded-full animate-spin"></div>
            ) : (
              <i className="bi bi-broadcast"></i>
            )}
            Testar Conexão
          </button>
        </div>

        <div className="p-8 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors border-b border-slate-100 dark:border-slate-800/50">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
            <div className="flex-1 max-w-lg">
              <div className="flex items-center gap-2">
                <h4 className="font-bold text-slate-800 dark:text-slate-200 text-sm uppercase tracking-wider">
                  Modo de Envio de Mensagens
                </h4>
                <span className="px-2 py-0.5 bg-green-50 dark:bg-green-900/30 text-[9px] font-black rounded text-green-600 dark:text-green-400">
                  WHATSAPP
                </span>
              </div>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 leading-relaxed">
                Escolha se as notificações de pedidos e entregas serão enviadas diretamente em segundo
                plano via Meta Graph API ou se abrirão o WhatsApp Web (wa.me) no navegador.
              </p>
            </div>

            <div className="flex flex-col gap-3 w-full md:w-80">
              <label
                className={`flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition-all ${config.sendMode !== 'graph_api' ? 'bg-emerald-50/50 border-emerald-300 dark:bg-emerald-900/20 dark:border-emerald-700 shadow-sm ring-2 ring-emerald-500/20' : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-slate-300'}`}
              >
                <input
                  type="radio"
                  name="whatsappSendMode"
                  value="wame"
                  checked={config.sendMode !== 'graph_api'}
                  onChange={() => handleFieldChange('sendMode', 'wame')}
                  className="mt-0.5 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                />
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-tight flex items-center gap-1.5">
                    <i className="bi bi-whatsapp text-emerald-500" />
                    WhatsApp Web / App (wa.me)
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5 font-medium">
                    Abre o WhatsApp Web ou aplicativo com o texto do pedido pré-preenchido para envio.
                  </span>
                </div>
              </label>

              <label
                className={`flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition-all ${config.sendMode === 'graph_api' ? 'bg-blue-50/50 border-blue-200 dark:bg-blue-900/20 dark:border-blue-800 shadow-sm ring-2 ring-blue-500/20' : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-slate-300'}`}
              >
                <input
                  type="radio"
                  name="whatsappSendMode"
                  value="graph_api"
                  checked={config.sendMode === 'graph_api'}
                  onChange={() => handleFieldChange('sendMode', 'graph_api')}
                  className="mt-0.5 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-tight flex items-center gap-1.5">
                    <i className="bi bi-cloud-check-fill text-blue-500" />
                    Meta Cloud API (Direto)
                  </span>
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 leading-tight mt-0.5 font-medium">
                    Envia mensagem diretamente em segundo plano via servidor oficial da Meta.
                  </span>
                </div>
              </label>
            </div>
          </div>
        </div>

        <div className="p-8 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
          <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20">
            <i className="bi bi-shield-lock-fill mt-0.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <div>
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">Credencial protegida no servidor</h4>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                O token da Meta fica nas variáveis de ambiente do Vercel e não é exibido nem salvo nas configurações do ERP.
              </p>
            </div>
          </div>
        </div>

        <div className="p-8 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex-1 max-w-lg">
              <h4 className="font-bold text-slate-800 dark:text-slate-200 text-sm uppercase tracking-wider">
                Phone Number ID
              </h4>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 leading-relaxed">
                Identificador numérico do número de telefone registrado na API.
              </p>
            </div>
            <input
              type="text"
              value={config.phoneNumberId}
              onChange={(e) => handleFieldChange('phoneNumberId', e.target.value)}
              placeholder="Ex: 1020981007772705"
              className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl px-5 py-3 text-sm outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/20 focus:border-blue-500 dark:text-slate-200 w-full md:w-80 transition-all font-medium"
            />
          </div>
        </div>

        <div className="p-8 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex-1 max-w-lg">
              <h4 className="font-bold text-slate-800 dark:text-slate-200 text-sm uppercase tracking-wider">
                WABA ID (Opcional)
              </h4>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 leading-relaxed">
                WhatsApp Business Account ID (usado para listagem automática de modelos).
              </p>
            </div>
            <input
              type="text"
              value={config.wabaId}
              onChange={(e) => handleFieldChange('wabaId', e.target.value)}
              placeholder="Ex: 987654321..."
              className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl px-5 py-3 text-sm outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/20 focus:border-blue-500 dark:text-slate-200 w-full md:w-80 transition-all font-medium"
            />
          </div>
        </div>

        <WhatsAppOrderTemplateCard
          config={config}
          fetchedTemplates={fetchedTemplates}
          isLoadingTemplates={isLoadingTemplates}
          isTestingTemplate={isTestingTemplate}
          testPhone={testPhone}
          working={working}
          onFieldChange={handleFieldChange}
          onFetchTemplates={handleFetchTemplates}
          onTestPhoneChange={setTestPhone}
          onTestTemplateSend={handleTestTemplateSend}
        />

        <div className="p-8 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors border-t border-slate-100 dark:border-slate-800/50">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex-1 max-w-lg">
              <div className="flex items-center gap-2">
                <h4 className="font-bold text-blue-600 dark:text-blue-400 text-sm uppercase tracking-wider">
                  Catalog ID
                </h4>
                <span className="px-2 py-0.5 bg-blue-50 dark:bg-blue-900/30 text-[9px] font-black rounded text-blue-500">
                  MARKETPLACE
                </span>
              </div>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 leading-relaxed">
                Opcional. Usado para integração de catálogo de produtos.
              </p>
            </div>
            <input
              type="text"
              value={config.catalogId}
              onChange={(e) => handleFieldChange('catalogId', e.target.value)}
              placeholder="Ex: 123456789..."
              className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl px-5 py-3 text-sm outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/20 focus:border-blue-500 dark:text-slate-200 w-full md:w-80 transition-all font-medium"
            />
          </div>
        </div>

        <div className="p-8 border-t border-slate-100 dark:border-slate-800/50">
          <div className="flex flex-col gap-2 max-w-2xl">
            <div className="flex items-center gap-2">
              <h4 className="font-bold text-slate-800 dark:text-slate-200 text-sm uppercase tracking-wider">
                Catálogo Meta (Facebook/Instagram)
              </h4>
              <span className="px-2 py-0.5 bg-blue-50 dark:bg-blue-900/30 text-[9px] font-black rounded text-blue-500">
                GRAPH API
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Use Produtos &gt; Catálogo Meta para a carga completa inicial ou para reenviar todos os
              produtos. Depois, alterações e remoções feitas no ERP e no aplicativo seguem pela
              Graph API para o catálogo do WhatsApp e para o catálogo de criativos do Meta Ads (ID
              3884846918337684). O feed CSV legado não deve ser cadastrado no Commerce Manager nem
              usado para confirmar publicação ou remoção; confira os itens no catálogo pelo
              retailer_id ou SKU.
            </p>
          </div>
        </div>

        <div className="p-6 md:p-8 border-t border-slate-100 dark:border-slate-800/50 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <h4 className="font-bold text-slate-800 dark:text-slate-200 text-xs uppercase tracking-wider">
                Descrição Base do WhatsApp
              </h4>
              <span className="px-2 py-0.5 bg-emerald-50 dark:bg-emerald-900/30 text-[8px] font-black rounded text-emerald-700 dark:text-emerald-300">
                APLICADA VIA GRAPH API
              </span>
            </div>
            <p className="text-xs text-slate-400 dark:text-slate-500 leading-relaxed">
              Este texto é acrescentado após o prefixo comercial compartilhado e antes da descrição do
              produto nos envios da Graph API, incluindo sincronizações manuais e automáticas do ERP e do
              aplicativo. O Catálogo Digital não usa esta configuração.
            </p>

            <textarea
              rows={4}
              value={settings.channelBaseDescriptions?.whatsapp || ''}
              onChange={(e) => onChange('channelBaseDescriptions.whatsapp', e.target.value)}
              placeholder={`🏠 *Móveis Morante*\n📍 R. Cascavel, 306 - Colombo - PR\n⌚ Seg-Sex: 9h às 18h | Sáb: 9h às 17h\n📞 (41) 99749-3547\n\n――――――――――――`}
              className="w-full px-4 py-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl outline-none focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/20 text-xs font-mono leading-relaxed"
            />
          </div>
        </div>
      </fieldset>
    </div>
  );
}
