import { test } from '@playwright/test';
import { registerUnattendedDeliveryModalCase } from './deliveryFlowUnattendedModalCase';
import { registerOnlineDeliveryFlowCase } from './delivery-flow-cases/onlineDeliveryFlowCase';
import { registerOfflineDeliveryFlowCase } from './delivery-flow-cases/offlineDeliveryFlowCase';
import { registerCancelDeliveryFlowCase } from './delivery-flow-cases/cancelDeliveryFlowCase';

test.describe('Fluxo de Entrega Completo (Online e Offline) — E2E Browser UI', () => {
  registerOnlineDeliveryFlowCase();
  registerOfflineDeliveryFlowCase();
  registerCancelDeliveryFlowCase();
  registerUnattendedDeliveryModalCase();
});
