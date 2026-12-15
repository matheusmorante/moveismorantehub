import fs from 'fs';
import { MANUAL_OVERRIDES_PART_1 } from './prepare-products-enrichment/manualOverridesPart1.mjs';
import { MANUAL_OVERRIDES_PART_2 } from './prepare-products-enrichment/manualOverridesPart2.mjs';
import { MANUAL_OVERRIDES_PART_3 } from './prepare-products-enrichment/manualOverridesPart3.mjs';
import { buildProductEnrichmentUpdate } from './prepare-products-enrichment/buildProductEnrichmentUpdate.mjs';

const MANUAL_OVERRIDES = {
  ...MANUAL_OVERRIDES_PART_1,
  ...MANUAL_OVERRIDES_PART_2,
  ...MANUAL_OVERRIDES_PART_3,
};

const products = JSON.parse(
  fs.readFileSync('erp/scripts/target_products_full_inspection.json', 'utf8')
);

const updates = products.map((product) =>
  buildProductEnrichmentUpdate(product, MANUAL_OVERRIDES)
);

fs.writeFileSync('erp/scripts/prepared_updates.json', JSON.stringify(updates, null, 2));
console.log('Prepared updates for', updates.length, 'products.');
