import { describe, expect, it, vi } from 'vitest';
import { resolveFiscalDocument } from '../../../../../../api/nfe/fiscalSnapshot';
import {
  hasApprovedInterstateOutboundRoute,
  INTERSTATE_OUTBOUND_FISCAL_MATRIX_RULES,
  type InterstateOutboundFiscalMatrixFacts,
  type InterstateOutboundFiscalMatrixRule,
  resolveInterstateOutboundFiscalMatrix,
  resolveInterstateStRole,
} from '../../../../../../api/nfe/interstateOutboundFiscalMatrix';
import { createNormalSaleRuleSet } from '../../../../../../api/nfe/normalSaleRuleSet';
import { resolveFiscalCfopOrderScope } from '../../../../../../shared-utils/fiscalCfopModel';
import { makeInterstateFacts } from './fixtures/fiscalCfopMatrix.fixtures';
import { registerInterstateOutboundFiscalMatrixSelectionCases } from './interstateOutboundFiscalMatrixSelectionCases';
import { registerInterstateOutboundFiscalMatrixFiscalContextXmlCase } from './interstateOutboundFiscalMatrixFiscalContextXmlCase';

import {
  anyDestinationRule,
  completeRule,
  facts,
  genericRule,
} from './interstate-matrix-cases/interstateMatrixFixtures';
import { registerMatrixCoreEvaluationCases } from './interstate-matrix-cases/matrixCoreEvaluationCases';
import {
  registerMatrixApprovalAndValidityCases,
  registerMatrixRoutingCases,
} from './interstate-matrix-cases/matrixRoutingAndApprovalCases';

describe('Matriz de Decisão Fiscal Interestadual de Saída server-side', () => {
  registerMatrixCoreEvaluationCases();
  registerMatrixRoutingCases();

  registerInterstateOutboundFiscalMatrixSelectionCases({
    facts,
    completeRule,
    genericRule,
    anyDestinationRule,
  });

  registerMatrixApprovalAndValidityCases();
  registerInterstateOutboundFiscalMatrixFiscalContextXmlCase({ facts, completeRule });
});
