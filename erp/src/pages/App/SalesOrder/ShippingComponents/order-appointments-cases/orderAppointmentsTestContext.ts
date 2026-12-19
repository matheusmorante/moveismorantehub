import type React from 'react';
import type Shipping from '@/pages/types/Shipping.type';
import type Item from '@/pages/types/items.type';
import type { SchedulingSessionMemory } from '../Agendamento';

export interface OrderAppointmentsTestContext {
  initial: Shipping;
  items: Item[];
  Harness: React.FC<{
    initialShipping?: Shipping;
    errors?: Record<string, string>;
    sessionMemoryRef?: React.MutableRefObject<SchedulingSessionMemory | null>;
    orderItems?: Item[];
    isNewSale?: boolean;
    isSale?: boolean;
  }>;
  clickLastButton: (name: string | RegExp) => void;
  openOperation: (number: number) => void;
  expandOperationItems: () => void;
  expandOperationAddress: () => void;
  expandOperationSchedule: () => void;
  closeOperation: () => void;
  addOperation: () => void;
  selectHandling: (ariaLabel: string, option: string) => void;
}
