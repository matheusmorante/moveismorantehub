import { excludeTestOrders } from '../../../../../shared-utils/testing/testArtifactQueries';
import { withAbortTimeout } from '../../../../../shared-utils/core/withAbortTimeout';
import Order from '../../types/order.type';
import type { GeoMapOrderProjection, RecentOrderProjection } from '../../types/dashboardOrderProjection.type';
import { supabase } from '@/pages/utils/supabaseConfig';
import { capitalizeOrder } from '../shared/formatters';
import { mapOrderFromDatabase } from '../orderMapper';
import { isHmlFiscalTestOrder } from '../hmlTestData';
import {
  TABLE_NAME,
  DASHBOARD_ORDERS_COLUMNS,
  RECENT_DASHBOARD_ORDERS_COLUMNS,
} from './orderSyncConstants';
import {
  DashboardOrdersDateRange,
} from './orderSyncTypes';
import { isValidOrderRow } from './orderPeopleEnrichment';
import { parseDashboardOrderDate } from '../../App/Dashboard/dashboardOrderDate';

/** Fonte C: Busca leve de apenas 5 pedidos recentes para o card da interface */
export const fetchRecentOrders = async (
  limit: number = 5,
  options: { throwOnError?: boolean } = {}
): Promise<RecentOrderProjection[]> => {
  try {
    const { data, error } = await excludeTestOrders(supabase
      .from(TABLE_NAME)
      .select(RECENT_DASHBOARD_ORDERS_COLUMNS))
      .in('status', ['scheduled', 'fulfilled'])
      .or('order_type.is.null,order_type.eq.sale,order_type.eq.showroom')
      .or('deleted.is.null,deleted.eq.false')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      throw error;
    }

    return (data || []).filter((row) => !isHmlFiscalTestOrder(row)).map(
      (r) =>
        ({
          id: String(r.id),
          orderNumber: r.order_number != null ? Number(r.order_number) : undefined,
          orderIndex: r.order_index != null ? Number(r.order_index) : undefined,
          status: r.status,
          orderType: r.order_type || 'sale',
          customerData: { fullName: r.customer_name || '' } as any,
          totalAmount: Number(r.total_amount || 0),
          date: r.created_at,
          deleted: false,
        })
    );
  } catch (err) {
    console.error('[OrdersSync] Falha em fetchRecentOrders:', err);
    if (options.throwOnError) throw err;
    return [];
  }
};

// Mantém a identificação de testes e os campos de endereço usados pelo mapa sem
// transferir CPF/CNPJ, telefone, email, itens, pagamentos e outros dados.
const GEO_MAP_COLUMNS = `
  id, total_amount, status, order_type, customer_name,
  map_customer_full_name:order_data->customerData->>fullName,
  map_customer_name:order_data->customerData->>name,
  map_addr_city:order_data->customerData->fullAddress->>city,
  map_addr_neighborhood:order_data->customerData->fullAddress->>neighborhood,
  map_addr_street:order_data->customerData->fullAddress->>street,
  map_addr_number:order_data->customerData->fullAddress->>number,
  map_destination_coords:order_data->shipping->destinationCoords,
  map_items_total:order_data->itemsSummary->itemsTotalValue,
  legacy_customer_full_name:order_data->customer_data->>fullName,
  legacy_customer_name_field:order_data->customer_data->>name,
  legacy_id:order_data->id, legacy_number:order_data->orderNumber,
  legacy_number_snake:order_data->order_number,
  legacy_customer_name:order_data->customerName,
  legacy_customer_name_snake:order_data->customer_name,
  test_notes:order_data->notes, test_observation:order_data->observation,
  test_is_test:order_data->is_test, test_isTest:order_data->isTest,
  test_environment:order_data->test_environment, test_environment_camel:order_data->testEnvironment,
  test_run_id:order_data->test_run_id, test_run_camel:order_data->testRunId,
  test_artifact:order_data->testArtifact,
  test_technical_specs:order_data->technical_specs, test_technical_specs_camel:order_data->technicalSpecs,
  test_full_address:order_data->full_address, test_full_address_camel:order_data->fullAddress,
  test_address:order_data->address, test_attributes:order_data->attributes,
  legacy_order_data:order_data->order_data, legacy_orderData:order_data->orderData
`;

type GeoMapRow = {
  id: string;
  total_amount: number | string | null;
  status: GeoMapOrderProjection['status'];
  order_type: GeoMapOrderProjection['orderType'] | null;
  customer_name: string | null;
  map_customer_full_name: string | null;
  map_customer_name: string | null;
  map_addr_city: string | null;
  map_addr_neighborhood: string | null;
  map_addr_street: string | null;
  map_addr_number: string | null;
  map_destination_coords: NonNullable<GeoMapOrderProjection['shipping']>['destinationCoords'] | null;
  map_items_total: number | string | null;
  legacy_customer_full_name: string | null;
  legacy_customer_name_field: string | null;
} & Record<string, unknown>;

const getGeoMapTestData = (row: GeoMapRow) => ({
  id: row.legacy_id, orderNumber: row.legacy_number, order_number: row.legacy_number_snake,
  customerName: row.legacy_customer_name, customer_name: row.legacy_customer_name_snake,
  customerData: {
    fullName: row.map_customer_full_name,
    name: row.map_customer_name,
  },
  customer_data: {
    fullName: row.legacy_customer_full_name,
    name: row.legacy_customer_name_field,
  },
  notes: row.test_notes, observation: row.test_observation,
  is_test: row.test_is_test, isTest: row.test_isTest,
  test_environment: row.test_environment, testEnvironment: row.test_environment_camel,
  test_run_id: row.test_run_id, testRunId: row.test_run_camel,
  testArtifact: row.test_artifact,
  technical_specs: row.test_technical_specs, technicalSpecs: row.test_technical_specs_camel,
  full_address: row.test_full_address, fullAddress: row.test_full_address_camel,
  address: row.test_address, attributes: row.test_attributes,
  order_data: row.legacy_order_data, orderData: row.legacy_orderData,
});

/** Fonte B: até 50 pedidos para o radar geográfico. */
export const fetchGeoMapOrders = async (
  limit: number = 50,
  options: { throwOnError?: boolean; signal?: AbortSignal } = {}
): Promise<GeoMapOrderProjection[]> => {
  try {
    const request = excludeTestOrders(supabase
      .from(TABLE_NAME)
      .select(GEO_MAP_COLUMNS))
      .in('status', ['scheduled', 'fulfilled'])
      .or('order_type.is.null,order_type.eq.sale,order_type.eq.showroom')
      .or('deleted.is.null,deleted.eq.false')
      .order('created_at', { ascending: false })
      .limit(limit);
    const { data, error } = await withAbortTimeout(request, 'Mapa de pedidos do Dashboard', 15_000, options.signal);

    if (error) {
      throw error;
    }

    const rows = (data || []) as unknown as GeoMapRow[];
    return rows.filter((row) => !isHmlFiscalTestOrder(getGeoMapTestData(row))).map(
      (r) => {
        const hasAddress =
          r.map_addr_city != null ||
          r.map_addr_neighborhood != null ||
          r.map_addr_street != null ||
          r.map_addr_number != null;
        return {
          id: String(r.id),
          totalAmount: Number(r.total_amount || 0),
          status: r.status,
          orderType: r.order_type || 'sale',
          customerData: {
            fullName: r.map_customer_full_name || r.customer_name || '',
            ...(hasAddress
              ? {
                  fullAddress: {
                    city: r.map_addr_city ?? '',
                    neighborhood: r.map_addr_neighborhood ?? '',
                    street: r.map_addr_street ?? '',
                    number: r.map_addr_number ?? '',
                  },
                }
              : {}),
          },
          shipping: r.map_destination_coords == null ? {} : { destinationCoords: r.map_destination_coords },
          itemsSummary: {
            itemsTotalValue: Number(
              r.map_items_total ?? r.total_amount ?? 0
            ),
          },
          deleted: false,
        };
      }
    );
  } catch (err) {
    if (!options.signal?.aborted) console.error('[OrdersSync] Falha em fetchGeoMapOrders:', err);
    if (options.throwOnError) throw err;
    return [];
  }
};

/** Fonte A: Leitura otimizada para indicadores e gráficos do dashboard por período */
export const fetchAllOrdersForDashboard = async (
  range?: DashboardOrdersDateRange,
  options: { throwOnError?: boolean } = {}
): Promise<Order[]> => {
  const pageSize = 1000;
  const rows: any[] = [];
  let from = 0;

  try {
    while (true) {
      let query: any;
      if (range) {
        query = supabase.rpc('get_dashboard_orders_by_effective_date', {
          p_start: range.start.toISOString(),
          p_end: range.end.toISOString(),
        }).select(DASHBOARD_ORDERS_COLUMNS);
      } else {
        query = supabase.from(TABLE_NAME).select(DASHBOARD_ORDERS_COLUMNS);
      }
      query = excludeTestOrders(query)
        .order('created_at', { ascending: false })
        .order('id', { ascending: true });

      const { data, error } = await query.range(from, from + pageSize - 1);
      if (error) throw error;
      const page = Array.isArray(data) ? data : [];
      rows.push(...page);
      if (page.length < pageSize) break;
      from += pageSize;
    }

    return rows
      .filter(isValidOrderRow)
      .filter((row: any) => !isHmlFiscalTestOrder(row))
      .map((row: any) => {
        try {
          const mapped = mapOrderFromDatabase(row);
          if (!parseDashboardOrderDate(mapped.date)) {
            mapped.date = row.created_at || '';
          }
          return mapped;
        } catch {
          const fallback = capitalizeOrder({ ...(row.order_data || {}), id: String(row.id) } as Order);
          if (!parseDashboardOrderDate(fallback.date)) fallback.date = row.created_at || '';
          return fallback;
        }
      });
  } catch (error) {
    console.error('[OrdersSync] Erro ao buscar dados do dashboard:', error);
    if (options.throwOnError) throw error;
    return [];
  }
};
