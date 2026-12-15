import { hasRolePermission } from '../productPermissions';
import {
  clearCachedRuntimeAgentPermissionContext,
  extractNormalizedRoles,
  getActiveAgentPermissionContext,
  isPermissionContextEnforced,
  resolveRuntimeAgentPermissionContext,
  setActiveAgentPermissionContext,
  type AgentPermissionCheckResult,
  type AgentPermissionContext,
} from './permission-guard/agentPermissionContext';
import {
  ACTION_LABELS,
  DEFAULT_ACTION_ROLES,
  resolveRequiredActionsForTool,
} from './permission-guard/agentToolActionMap';

export type { AgentPermissionContext, AgentPermissionCheckResult };
export {
  setActiveAgentPermissionContext,
  clearCachedRuntimeAgentPermissionContext,
  getActiveAgentPermissionContext,
  extractNormalizedRoles,
  isPermissionContextEnforced,
  resolveRuntimeAgentPermissionContext,
  resolveRequiredActionsForTool,
};

export const canAgentViewProductCost = (
  context?: AgentPermissionContext | null
): boolean => {
  const effectiveContext = context ?? getActiveAgentPermissionContext();
  if (!effectiveContext) return false;
  if (effectiveContext.enforced === false) return true;
  return hasAgentActionPermission('viewProductCost', effectiveContext);
};

export const hasAgentActionPermission = (
  actionId: string,
  context?: AgentPermissionContext | null
): boolean => {
  const effective = context ?? getActiveAgentPermissionContext();
  if (!effective) return false;
  if (effective.enforced === false) return true;
  const roles = extractNormalizedRoles(effective);
  if (roles.length === 0) return false;
  if (roles.includes('administrator')) return true;
  if (actionId === 'manageSettings') return false;

  const defaultRoles = DEFAULT_ACTION_ROLES[actionId] ?? [];
  return hasRolePermission(actionId, roles, defaultRoles, effective?.rolePermissions);
};

export const checkAgentToolPermission = (
  toolName: string,
  args: Record<string, any> | undefined,
  context?: AgentPermissionContext | null
): AgentPermissionCheckResult => {
  if (toolName === 'registrarFeedbackAgente') {
    return { allowed: true, requiredActions: [] };
  }

  const effectiveContext = context ?? getActiveAgentPermissionContext();
  if (!isPermissionContextEnforced(effectiveContext)) {
    return { allowed: true, requiredActions: [] };
  }

  const roles = extractNormalizedRoles(effectiveContext);
  if (roles.length === 0) {
    return {
      allowed: false,
      requiredActions: [],
      code: 'PERMISSION_DENIED',
      error: 'Seu usuário não possui um perfil de acesso ativo ou atribuído no sistema.',
    };
  }

  const requiredActions = resolveRequiredActionsForTool(toolName, args || {});
  if (requiredActions.length === 0) {
    return { allowed: true, requiredActions: [] };
  }

  const hasAnyRequired = requiredActions.some((actionId) =>
    hasAgentActionPermission(actionId, effectiveContext)
  );
  if (hasAnyRequired) {
    return { allowed: true, requiredActions };
  }

  const labels = requiredActions.map((id) => ACTION_LABELS[id] || id);
  return {
    allowed: false,
    requiredActions,
    code: 'PERMISSION_DENIED',
    error: `Seu perfil de acesso atual não possui permissão para executar esta ação (${labels.join(' ou ')}). Solicite a liberação ao administrador caso precise deste acesso.`,
  };
};

export const isAgentToolPermitted = (
  toolName: string,
  context?: AgentPermissionContext | null
): boolean => {
  if (toolName === 'registrarFeedbackAgente') return true;
  const effectiveContext = context ?? getActiveAgentPermissionContext();
  if (!isPermissionContextEnforced(effectiveContext)) return true;
  const roles = extractNormalizedRoles(effectiveContext);
  if (roles.length === 0) return false;
  if (roles.includes('administrator')) return true;

  const requiredActions = resolveRequiredActionsForTool(toolName, {});
  if (requiredActions.length === 0) return true;
  return requiredActions.some((actionId) =>
    hasAgentActionPermission(actionId, effectiveContext)
  );
};

export const filterAgentToolsByPermission = <T extends { name: string }>(
  tools: Array<{ functionDeclarations: T[] }>,
  context?: AgentPermissionContext | null
): Array<{ functionDeclarations: T[] }> => {
  if (!context) {
    return tools
      .map((toolGroup) => ({
        ...toolGroup,
        functionDeclarations: toolGroup.functionDeclarations.filter(
          (decl) => decl.name === 'registrarFeedbackAgente'
        ),
      }))
      .filter((toolGroup) => toolGroup.functionDeclarations.length > 0);
  }
  return tools
    .map((toolGroup) => ({
      ...toolGroup,
      functionDeclarations: toolGroup.functionDeclarations.filter((decl) =>
        isAgentToolPermitted(decl.name, context)
      ),
    }))
    .filter((toolGroup) => toolGroup.functionDeclarations.length > 0);
};

export const describeOperatorPermissionsForPrompt = (
  context?: AgentPermissionContext | null
): string => {
  const effective = context ?? getActiveAgentPermissionContext();
  if (!isPermissionContextEnforced(effective)) {
    return '';
  }
  const roles = extractNormalizedRoles(effective);
  if (roles.includes('administrator')) {
    return '\nPERFIL DE ACESSO DO OPERADOR ATUAL: Administrador (acesso total liberado para Financeiro, Pedidos/Orçamentos/Assistências/Devoluções, Produtos/Estoque e Pessoas).';
  }
  const allowedAreas: string[] = [];
  const restrictedAreas: string[] = [];

  const checkGroup = (label: string, actions: string[]) => {
    if (actions.some((a) => hasAgentActionPermission(a, effective))) {
      allowedAreas.push(label);
    } else {
      restrictedAreas.push(label);
    }
  };

  checkGroup('Financeiro (consulta e lançamentos)', [
    'viewFinancials',
    'viewFinanceTransactions',
    'viewFinancePayables',
    'viewFinanceReceivables',
  ]);
  checkGroup('Pedidos de Venda (consulta)', ['viewOrders', 'createEditOrders']);
  checkGroup('Pedidos/Orçamentos/Assistências/Devoluções (criação e edição)', ['createEditOrders']);
  checkGroup('Orçamentos (consulta)', ['viewBudgets', 'viewOrders', 'createEditOrders']);
  checkGroup('Assistências (consulta)', ['viewAssistanceOrders', 'viewOrders', 'createEditOrders']);
  checkGroup('Devoluções (consulta)', ['viewReturns', 'viewOrders', 'createEditOrders']);
  checkGroup('Produtos (consulta)', ['viewProducts', 'productConfig', 'viewStock']);
  checkGroup('Preço de custo de produtos (consulta)', ['viewProductCost']);
  checkGroup('Produtos (criação e edição de cadastro/preços/variações)', ['productConfig']);
  checkGroup('Estoque (ajuste de saldo)', ['productConfig', 'manualStockMovement']);
  checkGroup('Clientes (consulta)', ['viewCustomers', 'viewPeople', 'createEditPeople', 'viewOrders']);
  checkGroup('Clientes (criação e edição)', ['createEditPeople', 'createEditOrders']);

  return `\nPERFIL DE ACESSO DO OPERADOR ATUAL (${roles.join(', ') || 'sem perfil'}):
- Áreas/ações PERMITIDAS para este operador: ${allowedAreas.join('; ') || 'Nenhuma'}.
- Áreas/ações SEM PERMISSÃO para este operador: ${restrictedAreas.join('; ') || 'Nenhuma'}.
Se o operador pedir uma consulta ou ação em área sem permissão (ou se a ferramenta retornar PERMISSION_DENIED), explique educadamente que o perfil de acesso atual dele não possui permissão para essa operação.`;
};
