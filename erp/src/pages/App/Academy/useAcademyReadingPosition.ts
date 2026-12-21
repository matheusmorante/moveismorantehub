import { useLayoutEffect, useRef } from 'react';
import { useLocation, type SetURLSearchParams } from 'react-router-dom';

/** Links e retomada levam ao trecho. A rolagem só atualiza o endereço e o progresso. */
export function useAcademyReadingPosition(
  themeId: string | undefined,
  lessonId: string | undefined,
  sectionId: string | undefined,
  setParams: SetURLSearchParams,
) {
  const page = useRef<HTMLDivElement>(null);
  const { key, search } = useLocation();
  const fromScroll = useRef<string>();

  useLayoutEffect(() => {
    const root = page.current;
    if (!root) return;
    const scrolling = fromScroll.current === search;
    fromScroll.current = undefined;
    if (!themeId || !lessonId || !sectionId) {
      root.scrollIntoView?.({ block: 'start' });
      return;
    }

    const topics = Array.from(root.querySelectorAll<HTMLElement>('[data-academy-topic]'));
    const positions = topics.flatMap((topic) =>
      Array.from(topic.querySelectorAll<HTMLElement>('[data-academy-section]'), (section, index) => ({
        topic,
        section,
        // O título e o resumo também fazem parte da primeira seção.
        start: index === 0 ? topic : section,
        topicId: topic.dataset.academyTopic!,
        id: section.dataset.academySection!,
      })),
    );
    const current = positions.find((item) => item.topicId === lessonId && item.id === sectionId);
    if (!current) return;

    if (!scrolling) {
      const direct = new URLSearchParams(search).get('slide') === sectionId;
      const target = direct ? current.section : current.topic;
      target.focus({ preventScroll: true });
      const start = !direct && current.topic === topics[0] ? root : target;
      start.scrollIntoView?.({ block: 'start' });
    }
    if (positions.length < 2) return;

    let previousY = window.scrollY;
    let frame = 0;
    function readPosition() {
      frame = 0;
      if (window.scrollY === previousY) return;
      previousY = window.scrollY;
      const atEnd = previousY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      const readingLine = Math.min(180, window.innerHeight * 0.3);
      let visible = positions[0];
      for (const point of positions) {
        if (!atEnd && point.start.getBoundingClientRect().top > readingLine) break;
        visible = point;
      }
      if (visible === current) return;
      const route = new URLSearchParams(search);
      route.set('topico', visible.topicId);
      route.set('slide', visible.id);
      fromScroll.current = '?' + route.toString();
      setParams(route, { replace: true, preventScrollReset: true });
    }
    function onScroll() {
      if (!frame) frame = window.requestAnimationFrame(readPosition);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.cancelAnimationFrame(frame);
    };
  }, [key, search, themeId, lessonId, sectionId, setParams]);

  return page;
}
