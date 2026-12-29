import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import ConfirmModal from '@/components/shared/ConfirmModal';
import { ACADEMY_RULE_UPDATES, findAcademyLesson, findAcademyModule } from './data';
import {
  EMPTY_ACADEMY_PROGRESS,
  getModuleProgress,
  getUnreadRuleUpdates,
  loadAcademyProgress,
  markRuleUpdatesAsRead,
  recordLastOpenedLesson,
  saveAcademyProgress,
  toggleLessonCompletion,
} from './academyProgressStorage';
import { availableLessons, resumeInTheme } from './academyCourse';
import { useAcademyReadingPosition } from './useAcademyReadingPosition';
import type { AcademyLesson } from './types';
import { AcademySearchBar } from './components/AcademySearchBar';
import { AcademyLibrary } from './components/AcademyLibrary';
import { AcademyTopicSidebar } from './components/AcademyTopicSidebar';
import { AcademyLessonPlayer } from './components/AcademyLessonPlayer';
import { AcademyRuleUpdatesModal } from './components/AcademyRuleUpdatesModal';
import './academyProgress.css';
import './academyLayout.css';

function AcademyCourse({ userId }: { userId?: string }) {
  const [params, setParams] = useSearchParams();
  const [progress, setProgress] = useState(() => loadAcademyProgress(userId));
  const [search, setSearch] = useState('');
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const previousProgress = useRef(progress);
  const theme = findAcademyModule(params.get('tema'));
  const lesson = findAcademyLesson(theme, params.get('topico')) ?? (theme && resumeInTheme(theme, progress));
  const slide = lesson?.slides.find((item) => item.id === params.get('slide')) ?? lesson?.slides[0];
  const lessons = theme ? availableLessons(theme) : [];
  const moduleLessons = lesson?.inPreparation ? [lesson] : lessons.filter((item) => item.topic === lesson?.topic);
  const top = useAcademyReadingPosition(theme?.id, lesson?.id, slide?.id, setParams);
  const unread = getUnreadRuleUpdates(ACADEMY_RULE_UPDATES, progress.readRuleUpdateIds);

  useEffect(() => {
    if (previousProgress.current !== progress) {
      saveAcademyProgress(userId, progress);
      previousProgress.current = progress;
    }
  }, [progress, userId]);

  useEffect(() => {
    if (theme && lesson && slide && !lesson.inPreparation) {
      setProgress((current) => recordLastOpenedLesson(current, theme.id, lesson.id, slide.id));
    }
  }, [theme, lesson, slide]);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = lesson
      ? `${lesson.title} · Academia Morante`
      : 'Academia Morante';
    return () => {
      document.title = previousTitle;
    };
  }, [lesson]);

  const handleQueryChange = (nextQuery: string) => {
    setSearch(nextQuery);
    if (nextQuery.trim() && theme) {
      setParams(new URLSearchParams());
    }
  };

  const open = (themeId: string, lessonId?: string, slideId?: string) => {
    const selected = findAcademyModule(themeId);
    if (!selected) return;
    const topic = findAcademyLesson(selected, lessonId ?? null) ?? resumeInTheme(selected, progress);
    if (!topic) return;
    const last = progress.lastViewed;
    const resume = !lessonId && last?.lessonId === topic.id && !progress.completedLessonIds.includes(topic.id);
    const target = slideId ?? (resume ? last?.slideId : undefined);
    const route = new URLSearchParams({ tema: selected.id, topico: topic.id });
    if (target && topic.slides.some((item) => item.id === target)) route.set('slide', target);
    setParams(route);
  };

  const back = () => setParams(new URLSearchParams());

  const complete = (topic: AcademyLesson, done: boolean) => {
    if (topic.inPreparation) return;
    setProgress((current) => toggleLessonCompletion(current, topic.id, done));
    setAnnouncement(`Tópico “${topic.title}” ${done ? 'concluído' : 'reaberto'}.`);
  };

  const advance = (topic: AcademyLesson) => {
    if (!theme || topic.inPreparation) return;
    const next = lessons[lessons.indexOf(topic) + 1];
    if (next) open(theme.id, next.id);
    else back();
  };

  return (
    <div ref={top} className="academy-page mx-auto flex w-full max-w-6xl scroll-mt-6 flex-col gap-4 sm:gap-5 pb-16 text-slate-800 dark:text-slate-100">
      <div className="sr-only" role="status" aria-live="polite">{announcement}</div>
      <header className="academy-header flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-blue-700 text-xl text-white" aria-hidden="true">
            <i className="bi bi-mortarboard-fill" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-2xl">Academia Morante</h1>
            {!theme && <p className="text-sm text-slate-600 dark:text-slate-400">Central de treinamento interno</p>}
          </div>
        </div>
        <div className="academy-library-search min-w-0">
          <AcademySearchBar value={search} onQueryChange={handleQueryChange} />
        </div>
        <button type="button" title="Atualizações de regras" onClick={() => setUpdatesOpen(true)}
          className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] font-semibold text-slate-700 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
          <i className="bi bi-megaphone" aria-hidden="true" />
          <span className="academy-updates-label">Atualizações de regras</span>
          {unread.length > 0 && (
            <span className="rounded-full bg-amber-300 px-2 text-xs font-bold leading-5 text-amber-950">
              {unread.length}<span className="sr-only"> por ler</span>
            </span>
          )}
        </button>
      </header>

      {theme && lesson && slide ? (
        <div className="academy-reader">
          <AcademyTopicSidebar theme={theme} progress={getModuleProgress(theme, progress.completedLessonIds)}
            selectedLessonId={lesson.id} completedLessonIds={progress.completedLessonIds}
            onBackToThemes={back} backLabel={search.trim() ? 'Resultados da busca' : undefined} onSelectLesson={(id) => open(theme.id, id)} />
          <div className="min-w-0 space-y-10">
            {moduleLessons.map((topic) => {
              const completed = progress.completedLessonIds.includes(topic.id);
              return (
                <AcademyLessonPlayer
                  key={topic.id}
                  lesson={topic}
                  moduleTitle={theme.title}
                  currentSectionId={topic === lesson ? slide.id : undefined}
                  onSelectSection={(id) => setParams({ tema: theme.id, topico: topic.id, slide: id }, { replace: true })}
                  isCompleted={completed}
                  hasNextLesson={topic !== lessons[lessons.length - 1]}
                  onToggleComplete={() => complete(topic, !completed)}
                  onNext={() => advance(topic)}
                  onCompleteAndNext={() => {
                    complete(topic, true);
                    advance(topic);
                  }}
                />
              );
            })}
          </div>
        </div>
      ) : (
        <AcademyLibrary progress={progress} unreadUpdates={unread} search={search}
          onReset={() => setResetOpen(true)} onOpen={open} />
      )}

      <AcademyRuleUpdatesModal isOpen={updatesOpen} updates={ACADEMY_RULE_UPDATES} readIds={progress.readRuleUpdateIds}
        onClose={() => setUpdatesOpen(false)}
        onMarkAllRead={() => {
          setProgress((current) => markRuleUpdatesAsRead(current, ACADEMY_RULE_UPDATES.map((item) => item.id)));
          setAnnouncement('Todas as atualizações de regras foram marcadas como lidas.');
        }}
        onOpenUpdate={(update) => {
          setProgress((current) => markRuleUpdatesAsRead(current, [update.id]));
          setUpdatesOpen(false);
          open(update.moduleId, update.lessonId, update.slideId);
        }}
      />
      <ConfirmModal
        isOpen={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={() => {
          setProgress(EMPTY_ACADEMY_PROGRESS);
          setAnnouncement('Progresso da Academia Morante reiniciado.');
        }}
        title="Reiniciar progresso da Academia?"
        message="O ponto de leitura, os tópicos concluídos e os avisos lidos serão limpos neste navegador."
        confirmLabel="Reiniciar progresso"
        type="warning"
      />
    </div>
  );
}

export default function AcademiaMorantePage() {
  const { user } = useAuth();
  return <AcademyCourse key={user?.id} userId={user?.id} />;
}
