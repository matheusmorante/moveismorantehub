import { useId } from 'react';
import { createPortal } from 'react-dom';
import {
  DragDropContext,
  Draggable,
  Droppable,
  type DraggableProvided,
  type DraggableStateSnapshot,
  type DropResult,
} from '@hello-pangea/dnd';
import { GripVertical } from 'lucide-react';
import { PatternFormat } from 'react-number-format';
import type { FieldErrors } from 'react-hook-form';
import {
  CUSTOMER_CONTACT_TYPES,
  type CustomerContact,
} from '../../../../../../../../shared-utils/people/customerContacts';
import { ConfirmCustomerPhone, PersonWhatsAppButton } from './PersonPhoneActions';

const baseLabelClass = 'block text-slate-600 dark:text-slate-300';
const primaryLabelClass = 'block text-sm font-bold text-slate-900 dark:text-slate-100';
const secondaryLabelClass = `${baseLabelClass} text-xs font-semibold`;
const baseInputClass = 'w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 aria-[invalid=true]:border-red-500 disabled:opacity-50';
const primaryInputClass = `${baseInputClass} py-2.5 text-base font-bold text-slate-950 dark:text-white`;
const secondaryInputClass = `${baseInputClass} py-2 text-sm`;
const errorClass = 'mt-1 text-xs text-red-600 dark:text-red-400';

type ContactRow = CustomerContact & { rowId: number };

interface CustomerContactsSectionProps {
  contacts: ContactRow[];
  errors?: FieldErrors<{ contacts: CustomerContact[] }>['contacts'];
  noPhone: boolean;
  phoneConfirmed: boolean;
  phoneConfirmationError?: string;
  onConfirmPhone: (confirmed: boolean) => void;
  onToggleNoPhone: () => void;
  onAdd: () => void;
  onChange: (rowId: number, patch: Partial<CustomerContact>) => void;
  onRemove: (rowId: number) => void;
  onMove: (fromIndex: number, toIndex: number) => void;
}

export function CustomerContactsSection({
  contacts,
  errors,
  noPhone,
  phoneConfirmed,
  phoneConfirmationError,
  onConfirmPhone,
  onToggleNoPhone,
  onAdd,
  onChange,
  onRemove,
  onMove,
}: CustomerContactsSectionProps) {
  const id = useId();
  const canReorder = contacts.length > 1;

  const handleDragEnd = (result: DropResult) => {
    if (!result.destination || result.source.index === result.destination.index) return;
    onMove(result.source.index, result.destination.index);
  };

  const renderContactRow = (
    contact: ContactRow,
    index: number,
    dragProvided: DraggableProvided,
    snapshot: DraggableStateSnapshot,
    isClone = false,
  ) => {
    const first = index === 0;
    const disabled = first && noPhone;
    const hasName = contact.type === 'third_party' && !disabled;
    const canConfirm = first && !disabled && /\d/.test(contact.phone);
    const phoneError = !isClone ? errors?.[index]?.phone?.message : undefined;
    const nameError = !isClone ? errors?.[index]?.name?.message : undefined;
    const contactId = `${id}-${contact.rowId}`;
    const labelClass = first ? primaryLabelClass : secondaryLabelClass;
    const inputClass = first ? primaryInputClass : secondaryInputClass;
    const handleLabel = first
      ? 'Arrastar contato principal para ordenar'
      : `Arrastar contato ${index + 1} para ordenar`;

    const rowStyle = isClone
      ? { ...dragProvided.draggableProps.style, zIndex: 10000000 }
      : dragProvided.draggableProps.style;

    return (
      <div
        ref={dragProvided.innerRef}
        {...dragProvided.draggableProps}
        style={rowStyle}
        role={isClone ? undefined : 'group'}
        aria-label={isClone ? undefined : first ? 'Contato principal' : `Contato ${index + 1}`}
        className={`relative flex items-center gap-2 px-2.5 transition-colors ${
          first
            ? 'border-l-4 border-l-blue-600 bg-blue-50/50 py-3.5 first:rounded-t-[11px] last:rounded-b-[11px] dark:border-l-blue-500 dark:bg-blue-950/25'
            : 'bg-white py-2.5 last:rounded-b-[11px] dark:bg-slate-900'
        } ${
          isClone
            ? 'customer-person-form pointer-events-none rounded-xl bg-white shadow-2xl ring-2 ring-blue-500/70 dark:bg-slate-900'
            : snapshot.isDragging
              ? 'opacity-90 shadow-lg ring-2 ring-blue-400'
              : ''
        }`}
      >
        <button
          type="button"
          {...(isClone ? { tabIndex: -1 } : dragProvided.dragHandleProps)}
          disabled={!canReorder}
          aria-label={handleLabel}
          title={canReorder ? 'Arraste para ordenar' : 'Adicione outro contato para ordenar'}
          className="flex h-9 w-7 shrink-0 cursor-grab items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-35 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        >
          <GripVertical aria-hidden="true" className="h-5 w-5" />
        </button>

        <div className="grid min-w-0 flex-1 grid-cols-[minmax(7.25rem,1fr)_minmax(0,1fr)] items-start gap-2 sm:grid-cols-[minmax(0,1.55fr)_8.75rem_minmax(0,1fr)_2rem]">
          <div className={`col-span-2 min-w-0 sm:col-span-1 ${first ? '' : 'pr-10 sm:pr-0'}`}>
            <label htmlFor={isClone ? undefined : `${contactId}-phone`} className={labelClass}>
              {first ? 'Telefone principal' : 'Telefone'}
              {!disabled && <span aria-hidden="true" className="ml-1 text-red-600">*</span>}
            </label>
            <div className="mt-1 flex gap-1">
              <PatternFormat
                id={isClone ? undefined : `${contactId}-phone`}
                format="(##) #####-####"
                inputMode="tel"
                value={contact.phone}
                readOnly={isClone}
                tabIndex={isClone ? -1 : undefined}
                onChange={isClone ? () => undefined : (event) => onChange(contact.rowId, { phone: event.target.value })}
                disabled={disabled}
                aria-required={!disabled}
                aria-invalid={Boolean(phoneError)}
                aria-describedby={phoneError ? `${contactId}-phone-error` : undefined}
                placeholder={disabled ? 'Sem telefone' : '(00) 00000-0000'}
                className={`${inputClass} flex-1`}
              />
              {first && (
                <>
                  <ConfirmCustomerPhone
                    enabled={canConfirm}
                    checked={canConfirm && phoneConfirmed}
                    error={isClone ? undefined : phoneConfirmationError}
                    onChange={isClone ? () => undefined : onConfirmPhone}
                  />
                  <PersonWhatsAppButton phone={contact.phone} disabled={disabled} />
                </>
              )}
            </div>
            {phoneError && <p id={`${contactId}-phone-error`} role="alert" className={errorClass}>{phoneError}</p>}
            {!isClone && first && phoneConfirmationError && (
              <p role="alert" className={errorClass}>{phoneConfirmationError}</p>
            )}
          </div>
          <div className={hasName ? 'min-w-0' : 'col-span-2 min-w-0 sm:col-span-1'}>
            <label htmlFor={isClone ? undefined : `${contactId}-type`} className={labelClass}>Tipo</label>
            <select
              id={isClone ? undefined : `${contactId}-type`}
              value={contact.type}
              disabled={disabled}
              tabIndex={isClone ? -1 : undefined}
              onChange={isClone ? () => undefined : (event) => onChange(contact.rowId, {
                type: event.target.value === 'third_party' ? 'third_party' : 'own',
              })}
              className={`mt-1 ${inputClass}`}
            >
              {CUSTOMER_CONTACT_TYPES.map(({ value, label }) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          {hasName && (
            <div className="min-w-0">
              <label htmlFor={isClone ? undefined : `${contactId}-name`} className={labelClass}>
                Nome do contato<span aria-hidden="true" className="ml-1 text-red-600">*</span>
              </label>
              <input
                id={isClone ? undefined : `${contactId}-name`}
                value={contact.name}
                readOnly={isClone}
                tabIndex={isClone ? -1 : undefined}
                onChange={isClone ? () => undefined : (event) => onChange(contact.rowId, { name: event.target.value })}
                aria-required="true"
                aria-invalid={Boolean(nameError)}
                aria-describedby={nameError ? `${contactId}-name-error` : undefined}
                className={`mt-1 ${inputClass}`}
                autoComplete="off"
              />
              {nameError && <p id={`${contactId}-name-error`} role="alert" className={errorClass}>{nameError}</p>}
            </div>
          )}
          {!first && (
            <button
              type="button"
              tabIndex={isClone ? -1 : undefined}
              onClick={isClone ? undefined : () => onRemove(contact.rowId)}
              aria-label={`Remover contato ${index + 1}`}
              title="Remover contato"
              className="absolute right-2.5 top-[1.85rem] h-9 w-8 rounded-lg text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/30 sm:static sm:col-start-4 sm:mt-5"
            >
              <i className="bi bi-trash" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <section className="space-y-2 md:col-span-2" aria-labelledby={id}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={id} className="text-sm font-bold text-slate-800 dark:text-slate-100">Contatos</h3>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-pressed={noPhone}
            onClick={onToggleNoPhone}
            className="rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {noPhone ? 'S/ Telefone' : 'Não possui?'}
          </button>
          <button
            type="button"
            onClick={onAdd}
            className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100 dark:bg-blue-900/40 dark:text-blue-200"
          >
            <i className="bi bi-plus-lg mr-1" aria-hidden="true" />Novo
          </button>
        </div>
      </div>
      <DragDropContext onDragEnd={handleDragEnd}>
        <Droppable
          droppableId={`customer-contacts-${id}`}
          renderClone={(dragProvided, snapshot, rubric) => {
            const contact = contacts[rubric.source.index];
            if (!contact) return <div ref={dragProvided.innerRef} {...dragProvided.draggableProps} />;
            return createPortal(
              renderContactRow(contact, rubric.source.index, dragProvided, snapshot, true),
              document.body,
            );
          }}
        >
          {(droppableProvided) => (
            <div
              ref={droppableProvided.innerRef}
              {...droppableProvided.droppableProps}
              className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-700 dark:border-slate-700"
            >
              {contacts.map((contact, index) => (
                <Draggable
                  key={contact.rowId}
                  draggableId={String(contact.rowId)}
                  index={index}
                  isDragDisabled={!canReorder}
                >
                  {(dragProvided, snapshot) => renderContactRow(contact, index, dragProvided, snapshot)}
                </Draggable>
              ))}
              {droppableProvided.placeholder}
            </div>
          )}
        </Droppable>
      </DragDropContext>
    </section>
  );
}
