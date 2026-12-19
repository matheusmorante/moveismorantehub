// @vitest-environment happy-dom
import React, { useState } from 'react';
import { afterEach, describe, vi } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import type Shipping from '@/pages/types/Shipping.type';
import type Item from '@/pages/types/items.type';
import type { SchedulingSessionMemory } from './Agendamento';
import { OrderAppointments } from './OrderAppointments';
import { registerOrderAppointmentsNoticesAndModalCases } from './order-appointments-cases/orderAppointmentsNoticesAndModalCases';
import { registerOrderAppointmentsScheduleAndAddressCases } from './order-appointments-cases/orderAppointmentsScheduleAndAddressCases';
import { registerOrderAppointmentsAllocationCases } from './order-appointments-cases/orderAppointmentsAllocationCases';

vi.mock('./Agendamento', () => ({
  default: ({
    onChangeScheduling,
    title,
    modeSelector,
    groupPrimarySections,
    primarySectionExpanded,
    onTogglePrimarySection,
    scheduling,
    sessionMemoryRef,
  }: {
    onChangeScheduling: (key: string, value: string) => void;
    title?: string;
    modeSelector?: React.ReactNode;
    groupPrimarySections?: boolean;
    primarySectionExpanded?: boolean;
    onTogglePrimarySection?: () => void;
    scheduling?: Shipping['scheduling'];
    sessionMemoryRef?: React.MutableRefObject<SchedulingSessionMemory | null>;
  }) => (
    <>
      {sessionMemoryRef && !sessionMemoryRef.current && (() => {
        const date = scheduling?.date || '';
        const startTime = scheduling?.startTime || '';
        sessionMemoryRef.current = {
          initialized: true,
          lastHydratedSignature: '',
          dateMode: date ? 'custom_date' : null,
          timeMode: startTime ? 'custom_time' : null,
          customDate: date,
          customRangeStartDate: '',
          customRangeEndDate: '',
          customTime: startTime,
          customRangeStartTime: '',
          customRangeEndTime: '',
        };
      })()}
      {groupPrimarySections && (
        <button type="button" aria-expanded={primarySectionExpanded} onClick={onTogglePrimarySection}>
          {title}
        </button>
      )}
      {(!groupPrimarySections || primarySectionExpanded) && modeSelector}
      {(!groupPrimarySections || primarySectionExpanded) && (
        <button type="button" onClick={() => {
          onChangeScheduling('date', '2026-11-20');
          onChangeScheduling('startTime', '10:30');
        }}>Definir data e horário</button>
      )}
      <output data-testid="schedule-memory">{JSON.stringify(sessionMemoryRef?.current ?? null)}</output>
    </>
  ),
}));

vi.mock('./FreteDistancia', () => ({
  default: ({ title, value, onChangeValue }: { title: string; value: number; onChangeValue: (value: number) => void }) => (
    <div>
      <span>{title}</span>
      <output data-testid="operation-freight">{value}</output>
      <button type="button" onClick={() => onChangeValue(35)}>Definir frete da operação</button>
    </div>
  ),
}));

vi.mock('@/components/shared/AddressAutocompleteInput', () => ({
  AddressAutocompleteInput: ({
    value,
    onChange,
    label,
    className,
  }: {
    value?: string;
    onChange: (value: string) => void;
    label: string;
    className?: string;
  }) => (
    <label className={className}>
      {label}
      <input aria-label={label} value={value || ''} onChange={(event) => onChange(event.target.value)} />
    </label>
  ),
}));

vi.mock('@/pages/utils/settingsService', () => ({
  getSettings: () => ({ companyAddress: 'Avenida Principal, 1, Colombo, PR' }),
  useSettings: () => ({
    companyAddress: 'Avenida Principal, 1, Colombo, PR',
    deliveryHandlingOptions: [{ label: 'Entregue montado' }],
    pickupHandlingOptions: [{ label: 'Retirada na caixa' }],
  }),
}));

const initial: Shipping = {
  value: 0, deliveryMethod: 'delivery', orderType: 'sale',
  scheduling: { date: '2026-11-18', time: '09:00', startTime: '09:00', type: 'fixed' },
};
const items = [
  { orderItemId: 'line-1', description: 'Mesa', quantity: 1 },
  { orderItemId: 'line-2', description: 'Cadeira', quantity: 2 },
] as Item[];

function Harness({ initialShipping = initial, errors = {}, sessionMemoryRef, orderItems = items, isNewSale = false, isSale = false }: { initialShipping?: Shipping; errors?: Record<string, string>; sessionMemoryRef?: React.MutableRefObject<SchedulingSessionMemory | null>; orderItems?: Item[]; isNewSale?: boolean; isSale?: boolean }) {
  const [shipping, setShipping] = useState(initialShipping);
  return <><OrderAppointments shipping={shipping} setShipping={setShipping} items={orderItems} errors={errors} sessionMemoryRef={sessionMemoryRef} isNewSale={isNewSale} isSale={isSale} />
    <output data-testid="shipping">{JSON.stringify(shipping)}</output></>;
}

const clickLastButton = (name: string | RegExp) => fireEvent.click(screen.getAllByRole('button', { name }).at(-1)!);
const openOperation = (number: number) => clickLastButton(`Editar operação ${number}`);
const expandOperationSection = (name: string | RegExp) => {
  const section = screen.getByRole('button', { name });
  if (section.getAttribute('aria-expanded') !== 'true') fireEvent.click(section);
};
const expandOperationItems = () => expandOperationSection(/Itens desta operação/);
const expandOperationAddress = () => expandOperationSection('Endereço e frete');
const expandOperationSchedule = () => expandOperationSection('Programação');
const closeOperation = () => fireEvent.click(screen.getByRole('button', { name: 'Concluir' }));
const addOperation = () => fireEvent.click(screen.getByRole('button', { name: 'Adicionar operação' }));
const selectHandling = (ariaLabel: string, option: string) => {
  fireEvent.click(screen.getByRole('combobox', { name: ariaLabel }));
  fireEvent.click(screen.getByRole('option', { name: option }));
};

const ctx = {
  initial,
  items,
  Harness,
  clickLastButton,
  openOperation,
  expandOperationItems,
  expandOperationAddress,
  expandOperationSchedule,
  closeOperation,
  addOperation,
  selectHandling,
};

describe('agendamentos do pedido', () => {
  afterEach(cleanup);
  registerOrderAppointmentsNoticesAndModalCases(ctx);
  registerOrderAppointmentsScheduleAndAddressCases(ctx);
  registerOrderAppointmentsAllocationCases(ctx);
});
