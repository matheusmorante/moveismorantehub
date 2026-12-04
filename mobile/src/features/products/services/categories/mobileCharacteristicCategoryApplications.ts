import { supabase } from '../../../../services/supabaseClient';
import { withTimeout } from '../../../../../../shared-utils/core/withTimeout';
import type { CharacteristicCategoryApplication } from '../../../../../../shared-utils/catalog/categoryCharacteristicApplication';
import {
  isAlwaysAddedOptionalIdentityCharacteristicName,
  isCatalogNeverRequiredCharacteristicName,
} from '../../../../../../shared-utils/catalogPublication/requiredCharacteristicPolicy';
import { isDiningSetCategoryName } from '../../../../../../shared-utils/productCategoryResolution';
import { isDedicatedChairCountCharacteristic } from '../../../../../../shared-utils/productTechnicalFieldRules';

const TIMEOUT_MS = 20_000;

export const normalizeMobileCharacteristicApplication = (
  item: CharacteristicCategoryApplication,
  categoryName: string,
): CharacteristicCategoryApplication => {
  if (isDedicatedChairCountCharacteristic(item.name)) {
    if (!isDiningSetCategoryName(categoryName)) {
      return { ...item, application: 'unavailable', showByDefault: false };
    }
    if (item.application === 'unavailable') {
      return { ...item, application: 'optional', showByDefault: false };
    }
  }
  if (isCatalogNeverRequiredCharacteristicName(item.name)) {
    return {
      ...item,
      application: 'optional',
      ...(isAlwaysAddedOptionalIdentityCharacteristicName(item.name) ? { showByDefault: true } : {}),
    };
  }
  return item;
};

export const fetchMobileCharacteristicApplications = async (
  categoryId?: string,
  categoryName = '',
): Promise<CharacteristicCategoryApplication[]> => {
  const requests = [
    supabase.from('attributes').select('id, name').or('active.is.null,active.eq.true').order('name').limit(10000),
    categoryId
      ? supabase.from('attribute_category_applications')
          .select('attribute_id, application, show_by_default').eq('category_id', categoryId).limit(10000)
      : Promise.resolve({ data: [], error: null }),
  ] as const;
  const results = await withTimeout(Promise.all(requests), TIMEOUT_MS, null, 'mobile:category-characteristic-applications');
  if (!results) throw new Error('Tempo esgotado ao carregar as características da categoria.');
  const [attributes, applications] = results;
  if (attributes.error) throw attributes.error;
  if (applications.error) throw applications.error;
  const saved = new Map((applications.data ?? []).map((row) => [String(row.attribute_id), row]));
  return (attributes.data ?? []).map((attribute) => {
    const row = saved.get(String(attribute.id));
    return normalizeMobileCharacteristicApplication({
      attributeId: String(attribute.id),
      name: String(attribute.name),
      application: (row?.application ?? 'optional') as CharacteristicCategoryApplication['application'],
      showByDefault: row?.show_by_default === true,
    }, categoryName);
  });
};

export const saveMobileCharacteristicApplications = async (
  categoryId: string,
  items: readonly CharacteristicCategoryApplication[],
): Promise<void> => {
  const result = await withTimeout(
    supabase.rpc('save_product_category_characteristic_applications', {
      p_category_id: categoryId,
      p_applications: items.map(({ attributeId, application, showByDefault }) => ({
        attributeId,
        application,
        showByDefault: application === 'optional' && showByDefault === true,
      })),
    }),
    TIMEOUT_MS,
    null,
    'mobile:save-category-characteristic-applications',
  );
  if (!result) throw new Error('Tempo esgotado ao salvar as características da categoria.');
  if (result.error) throw result.error;
};
