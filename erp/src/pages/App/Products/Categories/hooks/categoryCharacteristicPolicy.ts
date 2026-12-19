import { z } from 'zod';
import { catalogNameFormSchema } from '../../../../../../../shared-utils/catalogFormSchemas';
import { categoryAttributeSelectionsSchema } from '../../../../../../../shared-utils/categoryAttributeSelection';
import {
  isAlwaysAddedOptionalIdentityCharacteristicName,
  isCatalogNeverRequiredCharacteristicName,
} from '../../../../../../../shared-utils/catalogPublication/requiredCharacteristicPolicy';
import { isDiningSetCategoryName } from '../../../../../../../shared-utils/productCategoryResolution';
import { isDedicatedChairCountCharacteristic } from '../../../../../../../shared-utils/productTechnicalFieldRules';
import {
  characteristicCategoryApplicationsSchema,
  type CharacteristicCategoryApplication,
} from '../../../../../../../shared-utils/categoryCharacteristicApplication';
import type { ActiveCharacteristic } from '@/pages/utils/categoryService';
import type { ModalType } from '../types/categoryEnvironment.types';

export const areIdsEqual = (left: readonly string[], right: readonly string[]) => {
  if (left.length !== right.length) return false;
  const sortedLeft = [...left].sort();
  const sortedRight = [...right].sort();
  return sortedLeft.every((id, index) => id === sortedRight[index]);
};

export function buildCategoryFormSchema(
  showModal: ModalType | null,
  activeCharacteristics: readonly ActiveCharacteristic[]
) {
  return catalogNameFormSchema
    .extend({
      name: catalogNameFormSchema.shape.name.transform((value) => value.trim().toUpperCase()),
      linkedIds: z.array(z.string().min(1)),
      attributes: categoryAttributeSelectionsSchema,
      characteristicApplications: characteristicCategoryApplicationsSchema,
    })
    .superRefine((values, context) => {
      if (showModal !== 'categoria') return;
      const submittedIds = new Set(
        values.characteristicApplications.map((item) => item.attributeId)
      );
      if (
        submittedIds.size !== activeCharacteristics.length ||
        activeCharacteristics.some((attribute) => !submittedIds.has(attribute.id))
      ) {
        context.addIssue({
          code: 'custom',
          path: ['characteristicApplications'],
          message: 'Defina a aplicação de todas as características da categoria.',
        });
      }
    });
}

export function buildLoadedCharacteristicApplications(
  characteristics: readonly ActiveCharacteristic[],
  savedApplications: readonly Pick<
    CharacteristicCategoryApplication,
    'application' | 'attributeId' | 'showByDefault'
  >[],
  categoryName: string
): CharacteristicCategoryApplication[] {
  const applicationsByAttributeId = new Map(
    savedApplications.map((application) => [application.attributeId, application])
  );
  return characteristics.map((attribute) => ({
    attributeId: attribute.id,
    name: attribute.name,
    application: isAlwaysAddedOptionalIdentityCharacteristicName(attribute.name)
      ? 'optional'
      : isDedicatedChairCountCharacteristic(attribute.name)
        ? isDiningSetCategoryName(categoryName)
          ? applicationsByAttributeId.get(attribute.id)?.application === 'unavailable'
            ? 'optional'
            : applicationsByAttributeId.get(attribute.id)?.application ?? 'optional'
          : 'unavailable'
        : isCatalogNeverRequiredCharacteristicName(attribute.name)
          ? 'optional'
          : applicationsByAttributeId.get(attribute.id)?.application ?? 'optional',
    showByDefault:
      isAlwaysAddedOptionalIdentityCharacteristicName(attribute.name) ||
      applicationsByAttributeId.get(attribute.id)?.showByDefault === true,
  }));
}

export function normalizeCharacteristicApplicationsForSave(
  applications: readonly CharacteristicCategoryApplication[],
  categoryName: string
): CharacteristicCategoryApplication[] {
  const isDiningSetCategory = isDiningSetCategoryName(categoryName);
  return applications.map((application) => ({
    ...application,
    application: isDedicatedChairCountCharacteristic(application.name)
      ? isDiningSetCategory
        ? application.application === 'unavailable'
          ? ('optional' as const)
          : application.application
        : ('unavailable' as const)
      : isCatalogNeverRequiredCharacteristicName(application.name)
        ? ('optional' as const)
        : application.application,
    showByDefault:
      isAlwaysAddedOptionalIdentityCharacteristicName(application.name) ||
      application.showByDefault === true,
  }));
}
