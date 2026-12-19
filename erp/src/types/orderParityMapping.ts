import React from 'react';

/**
 * MATRIZ DE MAPEAMENTO CAMPO A CAMPO
 * Auditoria Definitiva de Paridade: Legado (order_data / orders.items) vs Normalizado (orders, order_items, order_payments)
 *
 * Classificação:
 * Categoria A: Dado operacional normalizado (deve existir em coluna/tabela normalizada)
 * Categoria B: Snapshot histórico legítimo (deve permanecer em JSON/snapshot porque representa o estado histórico no momento da venda)
 * Categoria C: Compatibilidade temporária (existe para suportar leitores legados antes do desligamento total)
 * Categoria D: Dado derivável (reconstruível via SQL / computação funcional a partir da estrutura normalizada)
 * Categoria E: Suspeito / sem destino (bloqueia desligamento se for operacional e sem destino)
 */

import { ORDER_PARITY_ITEMS_MATRIX } from './orderParityItemsMapping';
import { ORDER_PARITY_PAYMENTS_AND_STATUS_MATRIX } from './orderParityPaymentsAndStatusMapping';

export interface FieldMapping {
  campoLegado: string;
  local: string;
  destinoNormalizado: string;
  categoria: 'A' | 'B' | 'C' | 'D' | 'E';
  consumidores: string;
  paridade: 'TOTAL' | 'PARCIAL' | 'SNAPSHOT_LEGITIMO' | 'DERIVAVEL';
  justificativa: string;
}

export const ORDER_PARITY_FIELD_MATRIX: FieldMapping[] = [
  // ── CABEÇALHO BÁSICO & IDENTIFICAÇÃO ──
  {
    campoLegado: 'id',
    local: 'order_data.id',
    destinoNormalizado: 'orders.id',
    categoria: 'A',
    consumidores: 'Todos os módulos (PK do pedido)',
    paridade: 'TOTAL',
    justificativa: 'Identificador primário do pedido mantido idêntico em ambas as estruturas.',
  },
  {
    campoLegado: 'orderNumber / orderIndex',
    local: 'order_data.orderNumber / order_data.orderIndex',
    destinoNormalizado: 'orders.order_number / orders.order_index',
    categoria: 'A',
    consumidores: 'Listagem, buscas, relatórios, impressão de comprovantes',
    paridade: 'TOTAL',
    justificativa: 'Código sequencial de 6 dígitos espelhado em colunas dedicadas indexadas.',
  },
  {
    campoLegado: 'status',
    local: 'order_data.status',
    destinoNormalizado: 'orders.status',
    categoria: 'A',
    consumidores: 'Esteira logística, filtros, agenda, relatórios de vendas, estoque',
    paridade: 'TOTAL',
    justificativa:
      'Máquina de estados (draft, scheduled, fulfilled, cancelled) mantida em orders.status.',
  },
  {
    campoLegado: 'orderType',
    local: 'order_data.orderType',
    destinoNormalizado: 'orders.order_type',
    categoria: 'A',
    consumidores: 'PDV, relatórios, devoluções, orçamentos, assistências',
    paridade: 'TOTAL',
    justificativa:
      'Tipo da operação (sale, budget, return, assistance) em coluna dedicada indexada.',
  },
  {
    campoLegado: 'date',
    local: 'order_data.date',
    destinoNormalizado: 'orders.created_at',
    categoria: 'A',
    consumidores: 'Linha do tempo, relatórios, ordenação cronológica',
    paridade: 'TOTAL',
    justificativa: 'Timestamp da venda refletido fielmente em created_at com fuso e precisão.',
  },
  {
    campoLegado: 'observation',
    local: 'order_data.observation',
    destinoNormalizado: 'orders.notes',
    categoria: 'A',
    consumidores: 'Agenda, romaneio de entrega, montadores, detalhe do pedido',
    paridade: 'TOTAL',
    justificativa: 'Observações e avisos gerais do pedido refletidos na coluna notes.',
  },

  // ── CLIENTE & CRM ──
  {
    campoLegado: 'customerData.id',
    local: 'order_data.customerData.id',
    destinoNormalizado: 'orders.customer_id',
    categoria: 'A',
    consumidores: 'CRM, histórico do cliente, busca por CPF/CNPJ',
    paridade: 'TOTAL',
    justificativa: 'FK para a tabela people (type=customers).',
  },
  {
    campoLegado: 'customerData.fullName',
    local: 'order_data.customerData.fullName',
    destinoNormalizado: 'orders.customer_name',
    categoria: 'A',
    consumidores: 'Listagem de pedidos, cards da agenda, buscas textuais',
    paridade: 'TOTAL',
    justificativa:
      'Nome congelado do cliente em orders.customer_name para pesquisas de alta performance.',
  },
  {
    campoLegado: 'customerData (snapshot completo)',
    local: 'order_data.customerData (phone, address, cpfCnpj)',
    destinoNormalizado: 'order_data.customerData / people (tabela)',
    categoria: 'B',
    consumidores: 'Impressão de contrato, romaneio de entrega, CRM',
    paridade: 'SNAPSHOT_LEGITIMO',
    justificativa:
      'Snapshot do cliente no instante da venda. Preservado para impedir que alterações cadastrais futuras no CRM alterem notas fiscais ou romaneios históricos já emitidos.',
  },

  // ── VENDEDOR & EQUIPE ──
  {
    campoLegado: 'seller / sellerData.fullName',
    local: 'order_data.seller / order_data.sellerData.fullName',
    destinoNormalizado: 'orders.seller_name',
    categoria: 'A',
    consumidores: 'Comissões, filtros por vendedor, relatórios',
    paridade: 'TOTAL',
    justificativa: 'Nome do vendedor mantido em coluna dedicada.',
  },
  {
    campoLegado: 'sellerId',
    local: 'order_data.sellerId',
    destinoNormalizado: 'orders.seller_id',
    categoria: 'A',
    consumidores: 'Comissões, autenticação, permissões por filial/vendedor',
    paridade: 'TOTAL',
    justificativa: 'FK para a tabela employees / people.',
  },

  // ── LOGÍSTICA, ENTREGA & AGENDAMENTO ──
  {
    campoLegado: 'shipping.deliveryMethod',
    local: 'order_data.shipping.deliveryMethod',
    destinoNormalizado: 'orders.delivery_method',
    categoria: 'A',
    consumidores: 'Agenda, romaneio, separação de pedidos, filtros',
    paridade: 'TOTAL',
    justificativa: 'Modalidade (delivery vs pickup) mantida em orders.delivery_method.',
  },
  {
    campoLegado: 'shipping.scheduling.date',
    local: 'order_data.shipping.scheduling.date',
    destinoNormalizado: 'orders.scheduled_date',
    categoria: 'A',
    consumidores: 'Calendário de rotas, agenda logística, kanban de entregas',
    paridade: 'TOTAL',
    justificativa: 'Data operacional da entrega/retirada mantida em coluna DATE indexada.',
  },
  {
    campoLegado: 'shipping.scheduling.startTime / endTime',
    local: 'order_data.shipping.scheduling.startTime / endTime',
    destinoNormalizado: 'orders.scheduled_start_time / orders.scheduled_end_time',
    categoria: 'A',
    consumidores: 'Roteirização de frotas, janelas de entrega na agenda',
    paridade: 'TOTAL',
    justificativa: 'Janelas horárias (ex: 14:00 - 18:00) normalizadas em colunas dedicadas.',
  },
  {
    campoLegado: 'shipping.deliveryStatus',
    local: 'order_data.shipping.deliveryStatus',
    destinoNormalizado: 'orders.delivery_status',
    categoria: 'A',
    consumidores: 'Tracking de motoristas mobile, painel de rotas',
    paridade: 'TOTAL',
    justificativa: 'Status da viagem (pending, in_transit, delivered) em coluna física.',
  },
  {
    campoLegado: 'shipping.routeGeoJSON / destinationCoords / distance',
    local: 'order_data.shipping.routeGeoJSON / destinationCoords',
    destinoNormalizado: 'order_data.shipping (snapshot geográfico)',
    categoria: 'B',
    consumidores: 'Roteirizador de mapas Leaflet/OSRM, auditoria de trajeto',
    paridade: 'SNAPSHOT_LEGITIMO',
    justificativa:
      'Polígono do trajeto e coordenadas calculadas no momento do agendamento. Dado pesado de telemetria que deve permanecer em snapshot sem onerar consultas relacionais.',
  },

  ...ORDER_PARITY_ITEMS_MATRIX,
  ...ORDER_PARITY_PAYMENTS_AND_STATUS_MATRIX,
];
