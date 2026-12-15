import {
  PRODUCT_PERMISSION_ACTIONS,
  type ProductPermissionRole,
} from '../../productPermissions';

export const DEFAULT_ACTION_ROLES: Record<
  string,
  readonly Exclude<ProductPermissionRole, 'administrator'>[]
> = {
  viewOrders: ['manager'],
  createEditOrders: ['manager'],
  deleteOrders: ['manager'],
  viewBudgets: ['manager'],
  viewAssistanceOrders: ['manager'],
  viewReturns: ['manager'],
  viewSalesReports: ['manager'],
  exportSalesReports: ['manager'],
  ...Object.fromEntries(PRODUCT_PERMISSION_ACTIONS.map((a) => [a.id, a.defaultRoles])),
  viewProductCost: ['manager'],
  viewStock: ['manager', 'deliverer', 'stockist'],
  viewStockMovements: ['manager', 'deliverer', 'stockist'],
  manualStockMovement: ['manager', 'stockist'],
  viewStockInventory: ['manager', 'deliverer', 'stockist'],
  finalizeStockInventory: ['manager', 'stockist'],
  viewSuppliers: ['manager', 'seller', 'stockist'],
  viewDeliverySchedule: ['manager', 'seller', 'deliverer'],
  startDelivery: ['manager', 'deliverer', 'seller', 'stockist'],
  viewAssemblyList: ['manager', 'seller', 'deliverer'],
  viewPeople: ['manager'],
  viewCustomers: ['manager'],
  createEditPeople: ['manager'],
  deletePeople: ['manager'],
  viewEmployees: ['manager'],
  viewFinancials: [],
  viewFinanceTransactions: [],
  viewFinancePayables: [],
  viewFinanceReceivables: [],
  viewFinanceSettings: [],
  exportReports: [],
  manageAccess: ['manager'],
  manageSettings: [],
};

export const ACTION_LABELS: Record<string, string> = {
  viewOrders: 'Visualizar Pedidos de Venda',
  createEditOrders: 'Criar e Editar Pedidos / Operações Comerciais',
  deleteOrders: 'Excluir ou Cancelar Pedidos',
  viewBudgets: 'Acessar Orçamentos',
  viewAssistanceOrders: 'Acessar Ordens de Assistência',
  viewReturns: 'Acessar Devoluções',
  viewDeliverySchedule: 'Acessar Agenda de Entregas',
  startDelivery: 'Operar Entregas e Rotas',
  viewAssemblyList: 'Acessar Lista de Montagem',
  viewProducts: 'Acessar Catálogo de Produtos',
  viewProductCost: 'Visualizar Preço de Custo de Produtos',
  productConfig: 'Criar e Editar Produtos',
  deleteProducts: 'Excluir ou Desativar Produtos',
  viewProductCharacteristics: 'Acessar Características de Produtos',
  viewProductCategories: 'Acessar Categorias de Produtos',
  viewStock: 'Acessar Estoque',
  manualStockMovement: 'Registrar Movimentações de Estoque',
  viewPeople: 'Acessar Cadastros de Pessoas',
  viewCustomers: 'Consultar Clientes',
  createEditPeople: 'Criar e Editar Clientes/Pessoas',
  viewEmployees: 'Consultar Colaboradores',
  viewFinancials: 'Acessar Módulo Financeiro',
  viewFinanceTransactions: 'Acessar e Operar Transações Financeiras',
  viewFinancePayables: 'Acessar e Operar Contas a Pagar',
  viewFinanceReceivables: 'Acessar e Operar Contas a Receber',
};

const CREATE_OPERATION_ROLE_MAP: Record<string, string[]> = {
  orcamento: ['createEditOrders', 'viewBudgets'],
  assistencia: ['createEditOrders', 'viewAssistanceOrders'],
  devolucao: ['createEditOrders', 'viewReturns'],
};

const SEARCH_OPERATIONS_ROLE_MAP: Record<string, string[]> = {
  venda: ['viewOrders', 'createEditOrders'],
  orcamento: ['viewBudgets', 'createEditOrders'],
  assistencia: ['viewAssistanceOrders', 'createEditOrders'],
  devolucao: ['viewReturns', 'createEditOrders'],
  entrega: ['viewDeliverySchedule', 'startDelivery', 'viewOrders', 'createEditOrders'],
  retirada: ['viewDeliverySchedule', 'startDelivery', 'viewOrders', 'createEditOrders'],
  montagem: ['viewAssemblyList', 'viewDeliverySchedule', 'viewOrders', 'createEditOrders'],
  todas: [
    'viewOrders',
    'createEditOrders',
    'viewBudgets',
    'viewAssistanceOrders',
    'viewReturns',
    'viewDeliverySchedule',
    'startDelivery',
    'viewAssemblyList',
  ],
};

/** Resolve as ações de permissão exigidas para cada ferramenta do agente de IA. */
export const resolveRequiredActionsForTool = (
  toolName: string,
  args: Record<string, any> = {}
): string[] => {
  switch (toolName) {
    case 'registrarFeedbackAgente':
      return [];

    case 'buscarCategoriasFinanceiras':
    case 'buscarMovimentacoesFinanceiras':
    case 'obterResumoFinanceiro':
    case 'criarMovimentacaoFinanceira':
    case 'editarMovimentacaoFinanceira':
    case 'cancelarOuExcluirMovimentacaoFinanceira':
      return ['viewFinanceTransactions', 'viewFinancials'];

    case 'buscarContasAPagar':
    case 'criarContaAPagar':
    case 'editarContaAPagar':
      return ['viewFinancePayables', 'viewFinancials'];

    case 'buscarContasAReceber':
    case 'criarContaAReceber':
    case 'editarContaAReceber':
      return ['viewFinanceReceivables', 'viewFinancials'];

    case 'baixarContaFinanceira':
      return args?.tipoConta === 'receivable'
        ? ['viewFinanceReceivables', 'viewFinancials']
        : ['viewFinancePayables', 'viewFinancials'];

    case 'buscarPedidosEntregas':
    case 'obterDetalhesPedidoEntrega':
      return ['viewDeliverySchedule', 'startDelivery', 'viewOrders', 'createEditOrders'];

    case 'buscarOperacoes': {
      const tipo = String(args?.tipo || 'todas').toLowerCase();
      return SEARCH_OPERATIONS_ROLE_MAP[tipo] || ['viewOrders', 'createEditOrders'];
    }

    case 'obterDetalhesOperacao':
      return [
        'viewOrders',
        'createEditOrders',
        'viewBudgets',
        'viewAssistanceOrders',
        'viewReturns',
      ];

    case 'criarPedidoOperacao': {
      const tipo = String(args?.tipoOperacao || 'venda').toLowerCase();
      return CREATE_OPERATION_ROLE_MAP[tipo] || ['createEditOrders'];
    }

    case 'editarPedidoOperacao': {
      const status = String(args?.status || '').toLowerCase();
      if (status === 'cancelled' || status === 'cancelado' || args?.excluir === true) {
        return ['deleteOrders', 'createEditOrders'];
      }
      const tipo = String(args?.tipoOperacao || '').toLowerCase();
      return CREATE_OPERATION_ROLE_MAP[tipo] || ['createEditOrders'];
    }

    case 'buscarProdutos':
    case 'obterDetalhesProduto':
      return ['viewProducts', 'productConfig', 'viewStock'];

    case 'listarCategoriasECaracteristicasProduto':
      return [
        'viewProducts',
        'productConfig',
        'viewProductCategories',
        'viewProductCharacteristics',
      ];

    case 'criarProduto':
      return ['productConfig'];

    case 'editarProduto': {
      if (args?.moverParaLixeira === true || args?.ativo === false) {
        return ['deleteProducts', 'productConfig'];
      }
      const providedKeys = Object.keys(args || {}).filter(
        (key) => key !== 'codigoOuSku' && args[key] !== undefined
      );
      const isStockOnlyEdit =
        providedKeys.length > 0 &&
        providedKeys.every((key) => ['estoque', 'estoqueMinimo', 'unidade'].includes(key));
      return isStockOnlyEdit ? ['productConfig', 'manualStockMovement'] : ['productConfig'];
    }

    case 'buscarClientes':
      return ['viewCustomers', 'viewPeople', 'createEditPeople', 'viewOrders', 'createEditOrders'];

    case 'criarOuEditarCliente':
      return ['createEditPeople', 'createEditOrders'];

    case 'buscarColaboradores':
      return ['viewEmployees', 'viewPeople', 'manageAccess', 'viewOrders', 'createEditOrders'];

    default:
      return [];
  }
};
