// @vitest-environment happy-dom
import React from 'react';
import { afterEach, describe, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import type { Order } from '@/pages/types/order.type';
import { registerIssuedFiscalDocumentFullNfeDetailsCase } from './issuedFiscalDocumentFullNfeDetailsCase';
import { registerIssuedFiscalDetailsXmlAndDraftCases } from './issued-fiscal-details-cases/issuedFiscalDetailsXmlAndDraftCases';
import { registerIssuedFiscalDetailsActionsAndNoticeCases } from './issued-fiscal-details-cases/issuedFiscalDetailsActionsAndNoticeCases';
import type { FiscalDocumentDetails } from '../types/fiscalDocuments.types';

vi.mock('../services/fiscalDocumentsService', () => ({
  fetchFiscalDocumentDetails: vi.fn(),
}));

vi.mock('../services/fiscalDanfeXmlService', () => ({
  createDanfeShareFile: vi.fn(),
  downloadXml: vi.fn(),
  printDanfe: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

const fiscalDetails: FiscalDocumentDetails = {
  document: {
    id: 'fiscal-document-615',
    order_id: 'order-7001',
    numero_nfe: 615,
    serie: '1',
    chave_acesso: '41261044512248000107650010000006151000006150',
    modelo: '65',
    ambiente: 2,
    status: 'homologada',
    numero_protocolo: '141260000000001',
    valor_total: 1550,
    destinatario_nome: 'Cliente de Teste',
    destinatario_documento: '12345678901',
    created_at: '2026-10-05T15:30:00.000Z',
    updated_at: '2026-10-05T15:30:00.000Z',
    xml_nfe: '<NFe />',
    xml_protocolo: '<protNFe />',
  },
  events: [],
  parsedXml: {
    general: {
      natureOperation: 'VENDA DE MERCADORIA',
      issueDate: '2026-10-05T12:30:00-03:00',
      model: '65',
      series: '1',
      number: '615',
      operationType: '1',
      destination: '1',
      finalConsumer: '1',
      presence: '4',
      total: '1550.00',
      additionalInfo: '',
    },
    recipient: {
      name: 'Cliente de Teste',
      taxId: '12345678901',
      stateRegistration: 'ISENTO',
      stateRegistrationIndicator: '9',
      email: 'cliente@example.com',
      phone: '41999990000',
      street: 'Rua das Flores',
      number: '25',
      complement: 'Casa 2',
      district: 'Centro',
      municipality: 'Colombo',
      municipalityCode: '4105805',
      state: 'PR',
      postalCode: '83405000',
      country: 'Brasil',
    },
    items: [
      {
        code: 'SOFA-01',
        description: 'Sofá de teste',
        quantity: '1.0000',
        unit: 'UN',
        unitValue: '1500.00',
        discount: '0.00',
        total: '1500.00',
        ncm: '94016100',
        cfop: '5102',
        cst: '102',
        origin: '0',
        icmsBase: '0.00',
        icmsValue: '0.00',
        ipiValue: '0.00',
        icmsRate: '0.00',
        ipiRate: '0.00',
      },
    ],
    totals: [
      { label: 'Produtos', value: '1500.00' },
      { label: 'Frete', value: '50.00' },
      { label: 'Total da NF-e', value: '1550.00' },
    ],
    transport: ['modFrete: 9', 'xNome: Retirada pelo cliente'],
    payments: [{ method: 'PIX', value: '1550.00' }],
  },
};

const emissionResult = {
  success: true,
  documentId: fiscalDetails.document.id,
  environment: 2 as const,
  model: '65' as const,
  nfeNumber: 615,
  series: '1',
  accessKey: fiscalDetails.document.chave_acesso,
  protocolNumber: fiscalDetails.document.numero_protocolo || undefined,
};

const order = { id: 'order-7001', orderNumber: 7001 } as Order;

vi.mock('../modals/NfeOperationDraftModal', () => ({ default: (props: any) => <div role="dialog" aria-label="Revisão fiscal">{props.sourceDocument.id} {props.initialDraftId}<button onClick={props.onClose}>Fechar revisão</button></div> }));

describe('IssuedFiscalDocumentDetailsModal', () => {
  const ctx = { fiscalDetails, emissionResult, order };
  registerIssuedFiscalDetailsXmlAndDraftCases(ctx);
  registerIssuedFiscalDocumentFullNfeDetailsCase();
  registerIssuedFiscalDetailsActionsAndNoticeCases(ctx);
});
