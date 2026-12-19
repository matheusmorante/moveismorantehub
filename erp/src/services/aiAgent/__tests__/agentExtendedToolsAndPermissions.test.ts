import { describe } from 'vitest';
import { registerPermissionsAndOrderToolsCases } from './extended-tools-cases/permissionsAndOrderToolsCases';
import { registerProductPaginationAndFiscalGuardCases } from './extended-tools-cases/productPaginationAndFiscalGuardCases';

describe('Extended Agent Tools & Profile Permission Guard (ERP & Mobile Parity)', () => {
  registerPermissionsAndOrderToolsCases();
  registerProductPaginationAndFiscalGuardCases();
});
