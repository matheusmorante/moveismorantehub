import { it, expect, vi } from 'vitest';
import {
  checkAgentToolPermission,
  describeOperatorPermissionsForPrompt,
  canAgentViewProductCost,
  filterAgentToolsByPermission,
} from '../../../../../../shared-utils/agentPermissionGuard';
import { getAgentOperationSearchTypes } from '../../../../../../shared-utils/agentOperationPermissions';
import {
  createOrderOperationForAgent,
  updateOrderOperationForAgent,
  upsertCustomerForAgent,
  parseScheduleTimes,
  normalizeDeliveryMethod,
} from '../../../../../../shared-utils/agentOrderAndPeopleOperations';
import { erpAgentTools } from '../../geminiToolDeclarations';
import {
  createProductForAgent,
  listProductCategoriesAndCharacteristicsForAgent,
  updateProductForAgent,
  sanitizeRawDbProductForAgent,
} from '../../../../../../shared-utils/agentProductOperations';

export function registerPermissionsAndOrderToolsCases() {
  it('verifica permissões de perfil (role + rolePermissions) para Financeiro, Pedidos/Orçamentos/Assistências/Devoluções e Produtos', () => {
    // 1. Administrador tem acesso total
    expect(
      checkAgentToolPermission(
        'criarMovimentacaoFinanceira',
        {},
        { role: 'administrator', enforced: true }
      ).allowed
    ).toBe(true);
    expect(
      checkAgentToolPermission(
        'criarPedidoOperacao',
        { tipoOperacao: 'orcamento' },
        { role: 'administrator', enforced: true }
      ).allowed
    ).toBe(true);
    expect(
      checkAgentToolPermission('criarProduto', {}, { role: 'administrator', enforced: true })
        .allowed
    ).toBe(true);

    // 2. Estoquista (stockist): pode consultar produtos e ajustar estoque, mas não pode operar Financeiro nem criar Pedidos
    expect(
      checkAgentToolPermission('buscarProdutos', {}, { role: 'stockist', enforced: true }).allowed
    ).toBe(true);
    expect(
      checkAgentToolPermission(
        'editarProduto',
        { codigoOuSku: '000010', estoque: 15 },
        { role: 'stockist', enforced: true }
      ).allowed
    ).toBe(true);
    expect(
      checkAgentToolPermission(
        'criarMovimentacaoFinanceira',
        {},
        { role: 'stockist', enforced: true }
      ).allowed
    ).toBe(false);
    expect(
      checkAgentToolPermission(
        'criarPedidoOperacao',
        { tipoOperacao: 'venda' },
        { role: 'stockist', enforced: true }
      ).allowed
    ).toBe(false);

    // 3. Vendedor (seller) com matriz rolePermissions liberando Orçamentos e Pedidos
    const sellerWithCustomPerms = {
      role: 'seller',
      rolePermissions: {
        viewOrders: ['manager', 'seller'],
        createEditOrders: ['manager', 'seller'],
        viewBudgets: ['manager', 'seller'],
      },
      enforced: true,
    };
    expect(
      checkAgentToolPermission(
        'criarPedidoOperacao',
        { tipoOperacao: 'orcamento' },
        sellerWithCustomPerms
      ).allowed
    ).toBe(true);
    expect(
      checkAgentToolPermission(
        'buscarOperacoes',
        { tipo: 'orcamento' },
        sellerWithCustomPerms
      ).allowed
    ).toBe(true);
    expect(
      checkAgentToolPermission('baixarContaFinanceira', {}, sellerWithCustomPerms).allowed
    ).toBe(false);

    const promptDesc = describeOperatorPermissionsForPrompt(sellerWithCustomPerms);
    expect(promptDesc).toContain('PERFIL DE ACESSO DO OPERADOR ATUAL');
    expect(promptDesc).toContain('Orçamentos (consulta)');
  });

  it('cria e edita Pedido de Venda, Orçamento, Assistência e Devolução com dados estruturados', async () => {
    const insertedOrders: any[] = [];
    const updatedOrders: any[] = [];

    const mockSupabase = {
      from: (table: string) => {
        if (table === 'products') {
          return {
            select: () => ({
              eq: () => ({
                or: () => ({
                  maybeSingle: () =>
                    Promise.resolve({
                      data: {
                        id: 'prod-uuid-1',
                        code: '000123',
                        sku: '000123',
                        name: 'Guarda-Roupa 6 Portas',
                        unit_price: 1800,
                        cost_price: 950,
                      },
                    }),
                }),
              }),
            }),
          };
        }
        if (table === 'orders') {
          return {
            select: () => ({
              eq: () => ({
                or: () => ({
                  maybeSingle: () =>
                    Promise.resolve({
                      data: insertedOrders[0] || {
                        id: 'ord-uuid-1',
                        status: 'draft',
                        order_data: {
                          orderNumber: '123456',
                          orderType: 'budget',
                          customerData: { fullName: 'Ana Paula' },
                          items: [],
                          payments: [],
                        },
                      },
                      error: null,
                    }),
                }),
              }),
            }),
            insert: (rows: any[]) => {
              const row = { id: 'ord-uuid-1', ...rows[0] };
              insertedOrders.push(row);
              return {
                select: () => ({
                  single: () => Promise.resolve({ data: row, error: null }),
                }),
              };
            },
            update: (patch: any) => {
              const row = { ...(insertedOrders[0] || {}), id: 'ord-uuid-1', ...patch };
              updatedOrders.push(row);
              return {
                eq: () => Promise.resolve({ data: row, error: null }),
              };
            },
          };
        }
        return {};
      },
    };

    const createdBudget = await createOrderOperationForAgent(mockSupabase, {
      tipoOperacao: 'orcamento',
      clienteNome: 'Ana Paula',
      itens: [{ codigoOuSku: '000123', nome: 'Guarda-Roupa 6 Portas', quantidade: 2 }],
    });

    expect(createdBudget.tipo).toBe('orçamento');
    expect(createdBudget.status).toBe('quoted');
    expect(createdBudget.valorTotal).toBe(3600);

    const editedToSale = await updateOrderOperationForAgent(mockSupabase, {
      pedidoId: '11111111-1111-4111-8111-111111111111',
      tipoOperacao: 'venda',
      status: 'scheduled',
      dataAgendamento: '2026-11-20',
    });

    expect(editedToSale.tipo).toBe('pedido de venda');
    expect(editedToSale.status).toBe('scheduled');
    expect(updatedOrders.length).toBe(1);
  });

  it('cria e edita cliente em people', async () => {
    const mockSupabase = {
      from: () => ({
        insert: (rows: any[]) => ({
          select: () => ({
            single: () =>
              Promise.resolve({
                data: { id: 'cust-1', ...rows[0] },
                error: null,
              }),
          }),
        }),
      }),
    };

    const res = await upsertCustomerForAgent(mockSupabase, {
      nome: 'Carlos Eduardo',
      telefone: '41999998888',
      cidade: 'Curitiba',
    });

    expect(res.acao).toBe('criado');
    expect(res.nome).toBe('Carlos Eduardo');
    expect(res.cidade).toBe('Curitiba');
  });

  it('alinha contratos de parâmetros: normaliza modalidadeEntrega, horário agendado, pagamentos e endereço do cliente', async () => {
    let capturedOrder: any = null;
    let capturedPerson: any = null;

    const mockSupabase = {
      from: (table: string) => {
        if (table === 'orders') {
          return {
            insert: (rows: any[]) => {
              capturedOrder = rows[0];
              return {
                select: () => ({
                  single: () => Promise.resolve({ data: { id: 'ord-100', ...rows[0] }, error: null }),
                }),
              };
            },
          };
        }
        if (table === 'people') {
          return {
            insert: (rows: any[]) => {
              capturedPerson = rows[0];
              return {
                select: () => ({
                  single: () => Promise.resolve({ data: { id: 'person-100', ...rows[0] }, error: null }),
                }),
              };
            },
          };
        }
        return {};
      },
    };

    // 1. Criação de pedido com parâmetros conforme declaração do agente
    const orderRes = await createOrderOperationForAgent(mockSupabase, {
      tipoOperacao: 'venda',
      clienteNome: 'Mariana Lima',
      modalidadeEntrega: 'entrega',
      horarioAgendamento: 'Manhã',
      dataAgendamento: '2026-11-25',
      descontoTotal: 80,
      itens: [
        {
          descricao: 'Mesa de Jantar 6 Cadeiras',
          quantidade: 1,
          precoUnitario: 1200,
        },
      ],
      pagamentos: [
        {
          metodo: 'PIX',
          valor: 1120,
          parcelas: 1,
        },
      ],
    });

    expect(orderRes.tipo).toBe('pedido de venda');
    expect(capturedOrder.delivery_method).toBe('delivery');
    expect(capturedOrder.scheduled_start_time).toBe('08:00');
    expect(capturedOrder.scheduled_end_time).toBe('12:00');
    expect(capturedOrder.total_discount).toBe(80);
    expect(capturedOrder.order_data.items[0].description).toBe('Mesa de Jantar 6 Cadeiras');
    expect(capturedOrder.order_data.payments[0].method).toBe('PIX');

    // 2. Cadastro de cliente com rua, estado e ativo=false
    await upsertCustomerForAgent(mockSupabase, {
      nome: 'Mariana Lima',
      rua: 'Avenida Sete de Setembro',
      estado: 'pr',
      ativo: false,
    });

    expect(capturedPerson.full_address.street).toBe('Avenida Sete de Setembro');
    expect(capturedPerson.full_address.state).toBe('PR');
    expect(capturedPerson.active).toBe(false);
  });

}
