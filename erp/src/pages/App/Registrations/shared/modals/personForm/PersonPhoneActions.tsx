import { useId } from 'react';

export function PersonWhatsAppButton({ phone, disabled }: { phone: string; disabled?: boolean }) {
  const digits = phone.replace(/\D/g, '');

  return (
    <button
      type="button"
      onClick={() => {
        const number = digits.length >= 10 && digits.length <= 11 ? `55${digits}` : digits;
        window.open(`https://wa.me/${number}`, '_blank', 'noopener,noreferrer');
      }}
      disabled={disabled || !digits}
      title="Verificar WhatsApp"
      aria-label="Verificar WhatsApp"
      className="flex w-9 shrink-0 items-center justify-center self-stretch rounded-xl bg-[#198754] text-white hover:bg-[#146c43] disabled:opacity-40"
    >
      <i className="bi bi-whatsapp" aria-hidden="true" />
    </button>
  );
}

export function ConfirmCustomerPhone({
  enabled, checked, error, onChange,
}: {
  enabled: boolean;
  checked: boolean;
  error?: string;
  onChange: (confirmed: boolean) => void;
}) {
  const id = useId();

  return (
    <label
      title={enabled ? 'Confirmar que o número para contato está correto' : 'Informe um número para conferir'}
      className={`flex w-9 shrink-0 items-center justify-center self-stretch rounded-xl border focus-within:ring-2 focus-within:ring-blue-500 ${
        enabled ? 'cursor-pointer' : 'cursor-not-allowed opacity-40'
      } ${
        checked ? 'border-emerald-600 bg-emerald-600 text-white'
          : error ? 'border-red-500 text-red-600 dark:text-red-400'
            : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={!enabled}
        onChange={(event) => onChange(event.target.checked)}
        aria-label="Confirmar número para contato"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? id : undefined}
        className="sr-only"
      />
      <i className={checked ? 'bi bi-check-lg' : 'bi bi-square'} aria-hidden="true" />
      {error && <span id={id} className="sr-only">{error}</span>}
    </label>
  );
}
