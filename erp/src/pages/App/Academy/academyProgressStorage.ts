import { availableLessons } from './academyCourse';
import type {
  AcademyModule,
  AcademyModuleProgress,
  AcademyProgressState,
  AcademyRuleUpdate,
} from './types';

const STORAGE_PREFIX = 'morante-academy-progress-v1';

export const EMPTY_ACADEMY_PROGRESS: AcademyProgressState = {
  completedLessonIds: [],
  checkedChecklistIds: [],
  lastLessonByModule: {},
  readRuleUpdateIds: [],
};

function getStorageKey(userId?: string | null): string {
  return `${STORAGE_PREFIX}:${userId || 'anon'}`;
}

export function loadAcademyProgress(userId?: string | null): AcademyProgressState {
  if (typeof window === 'undefined') return EMPTY_ACADEMY_PROGRESS;
  try {
    const raw = window.localStorage.getItem(getStorageKey(userId));
    if (!raw) return EMPTY_ACADEMY_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<AcademyProgressState>;
    const position = parsed.lastViewed;
    return {
      lastViewed: position && typeof position.moduleId === 'string' &&
        typeof position.lessonId === 'string' && typeof position.slideId === 'string'
        ? position : undefined,
      completedLessonIds: Array.isArray(parsed.completedLessonIds)
        ? parsed.completedLessonIds.filter((id): id is string => typeof id === 'string')
        : [],
      checkedChecklistIds: Array.isArray(parsed.checkedChecklistIds)
        ? parsed.checkedChecklistIds.filter((id): id is string => typeof id === 'string')
        : [],
      lastLessonByModule:
        parsed.lastLessonByModule && typeof parsed.lastLessonByModule === 'object'
          ? parsed.lastLessonByModule
          : {},
      readRuleUpdateIds: Array.isArray(parsed.readRuleUpdateIds)
        ? parsed.readRuleUpdateIds.filter((id): id is string => typeof id === 'string')
        : [],
    };
  } catch {
    return EMPTY_ACADEMY_PROGRESS;
  }
}

export function saveAcademyProgress(
  userId: string | null | undefined,
  state: AcademyProgressState,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStorageKey(userId), JSON.stringify(state));
  } catch {
    // Keep in-memory state working even when browser storage is blocked.
  }
}

export function formatAcademyDate(isoDate?: string): string {
  if (!isoDate) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function getUnreadRuleUpdates(
  updates: readonly AcademyRuleUpdate[],
  readRuleUpdateIds: readonly string[],
): AcademyRuleUpdate[] {
  return updates.filter((item) => !readRuleUpdateIds.includes(item.id));
}

export function markRuleUpdatesAsRead(
  state: AcademyProgressState,
  updateIds: readonly string[],
): AcademyProgressState {
  const nextSet = new Set(state.readRuleUpdateIds);
  let changed = false;
  for (const id of updateIds) {
    if (!nextSet.has(id)) {
      nextSet.add(id);
      changed = true;
    }
  }
  if (!changed) return state;
  return { ...state, readRuleUpdateIds: Array.from(nextSet) };
}

export function toggleLessonCompletion(
  state: AcademyProgressState,
  lessonId: string,
  forceComplete?: boolean,
): AcademyProgressState {
  const alreadyDone = state.completedLessonIds.includes(lessonId);
  const shouldComplete = forceComplete ?? !alreadyDone;
  if (shouldComplete === alreadyDone) return state;
  return {
    ...state,
    completedLessonIds: shouldComplete
      ? [...state.completedLessonIds, lessonId]
      : state.completedLessonIds.filter((id) => id !== lessonId),
  };
}

export function recordLastOpenedLesson(
  state: AcademyProgressState,
  moduleId: string,
  lessonId: string,
  slideId: string,
): AcademyProgressState {
  const last = state.lastViewed;
  if (last?.moduleId === moduleId && last.lessonId === lessonId && last.slideId === slideId) return state;
  return {
    ...state,
    lastViewed: { moduleId, lessonId, slideId },
    lastLessonByModule: {
      ...state.lastLessonByModule,
      [moduleId]: lessonId,
    },
  };
}

export function getModuleProgress(
  module: AcademyModule,
  completedLessonIds: readonly string[],
): AcademyModuleProgress {
  const lessons = availableLessons(module);
  const totalCount = lessons.length;
  const completedCount = lessons.filter((lesson) =>
    completedLessonIds.includes(lesson.id),
  ).length;
  const percentage = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);
  return {
    completedCount,
    totalCount,
    percentage,
    isComplete: totalCount > 0 && completedCount === totalCount,
  };
}

export function getGlobalProgress(
  modules: readonly AcademyModule[],
  completedLessonIds: readonly string[],
): AcademyModuleProgress {
  const allLessonIds = modules.flatMap(availableLessons).map((lesson) => lesson.id);
  const totalCount = allLessonIds.length;
  const completedCount = allLessonIds.filter((id) => completedLessonIds.includes(id)).length;
  const percentage = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);
  return {
    completedCount,
    totalCount,
    percentage,
    isComplete: totalCount > 0 && completedCount === totalCount,
  };
}
