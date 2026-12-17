import React from 'react';

interface FiscalSettingFieldRowProps {
  title: string;
  description: string;
  extraClassName?: string;
  children: React.ReactNode;
}

/** Linha padronizada de configuração fiscal com rótulo explicativo à esquerda e controle à direita. */
export function FiscalSettingFieldRow({
  title,
  description,
  extraClassName = '',
  children,
}: FiscalSettingFieldRowProps) {
  return (
    <div
      className={`p-8 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors ${extraClassName}`.trim()}
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex-1 max-w-lg">
          <h4 className="font-bold text-slate-800 dark:text-slate-200 text-sm uppercase tracking-wider">
            {title}
          </h4>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 leading-relaxed">
            {description}
          </p>
        </div>
        {children}
      </div>
    </div>
  );
}

interface AutoInboundScienceSectionProps {
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
}

/** Seção explicativa de Ciência da Emissão automática (evento 210210) para NF-e de entrada. */
export function AutoInboundScienceSection({ enabled, onToggle }: AutoInboundScienceSectionProps) {
  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-6 dark:border-amber-900/60 dark:bg-amber-950/20">
      <div className="flex items-start gap-4">
        <input
          id="auto-inbound-science"
          type="checkbox"
          checked={enabled}
          onChange={(event) => onToggle(event.target.checked)}
          className="mt-1 h-5 w-5 shrink-0 accent-amber-600"
        />
        <div>
          <label
            htmlFor="auto-inbound-science"
            className="cursor-pointer text-sm font-black text-amber-900 dark:text-amber-200"
          >
            Enviar Ciência da Emissão automaticamente para notas resumo
          </label>
          <p className="mt-2 text-xs leading-relaxed text-amber-900/80 dark:text-amber-100/80">
            Ao ativar, você autoriza o MoranteHub a enviar o evento 210210 em Produção para NF-e
            modelo 55 destinadas ao CNPJ configurado. O sistema agrupa até 20 eventos por lote e
            aguarda cinco segundos após cada resposta da SEFAZ antes de enviar o próximo lote,
            enquanto a tela de NF de entrada estiver aberta. Depois que a Ciência for aceita, o
            sistema busca automaticamente o XML completo e carrega os itens da nota (respeitando os
            intervalos da SEFAZ e o prazo de 90 dias do Ambiente Nacional). O botão Obter XML
            continua disponível para importação manual imediata quando necessário.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-amber-900/80 dark:text-amber-100/80">
            Ciência não confirma a compra. A manifestação final deverá ser feita depois que a
            operação for verificada; o sistema nunca confirma recebimento automaticamente.
          </p>
        </div>
      </div>
    </section>
  );
}
