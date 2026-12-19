import { describe } from 'vitest';
import { registerVariabilityAndApplicabilityCases } from './product-characteristics-cases/variabilityAndApplicabilityCases';
import { registerAliasesGroupsAndDimensionsCases } from './product-characteristics-cases/aliasesGroupsAndDimensionsCases';

describe('productCharacteristics', () => {
  registerVariabilityAndApplicabilityCases();
  registerAliasesGroupsAndDimensionsCases();
});
