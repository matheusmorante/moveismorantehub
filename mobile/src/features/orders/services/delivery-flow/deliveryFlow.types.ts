import type { DeliveryResponsibleItem } from '../../screens/delivery-preparation/deliveryPreparation.types';
import type { LocalDeliveryProofMetadata } from '../deliveryProofRules';

export interface StartRouteParams {
  orderId: string;
  currentData: Record<string, any>;
  checklist: Array<{ id: string; checked: boolean }>;
  responsibles: DeliveryResponsibleItem[];
  userProfileId?: string | null;
}

export interface ArriveDestinationParams {
  orderId: string;
  currentData: Record<string, any>;
}

export interface StartServiceParams {
  orderId: string;
  currentData: Record<string, any>;
}

export interface FinishDeliveryParams {
  orderId: string;
  currentData: Record<string, any>;
  payments: Array<Record<string, any>>;
}

export interface UnattendedDeliveryParams {
  orderId: string;
  currentData: Record<string, any>;
  reason: string;
  notes: string;
  proofUrls: string[];
  proofMetadata?: LocalDeliveryProofMetadata[];
}

export interface ConfirmedRemoteOrderSnapshot {
  orderData: Record<string, any>;
  deliveryStatus?: string | null;
}
