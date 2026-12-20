import type { AcademyLesson, AcademyModule } from '../types';
import { integrationModule } from './integrationModule';
import { salesModule } from './salesModule';
import { customerServiceModule } from './customerServiceModule';
import { stockModule } from './stockModule';
import { deliveriesModule } from './deliveriesModule';
import { assemblyModule } from './assemblyModule';
import { financeFiscalModule } from './financeFiscalModule';

export const ACADEMY_MODULES: readonly AcademyModule[] = [
  integrationModule,
  salesModule,
  customerServiceModule,
  stockModule,
  deliveriesModule,
  assemblyModule,
  financeFiscalModule,
];

export { ACADEMY_RULE_UPDATES } from './ruleUpdates';

export function findAcademyModule(moduleId: string | null): AcademyModule | undefined {
  if (!moduleId) return undefined;
  return ACADEMY_MODULES.find((mod) => mod.id === moduleId);
}

export function findAcademyLesson(
  module: AcademyModule | undefined,
  lessonId: string | null,
): AcademyLesson | undefined {
  if (!module || !lessonId) return undefined;
  return module.lessons.find((lesson) => lesson.id === lessonId);
}
