import { describe, expect, it } from 'vitest';
import { availableLessons, searchCourse } from '../academyCourse';
import { ACADEMY_MODULES, ACADEMY_RULE_UPDATES, findAcademyLesson, findAcademyModule } from '../data';

const lessons = ACADEMY_MODULES.flatMap(availableLessons);
const sections = lessons.flatMap((lesson) => lesson.slides);

function checkDestination(themeId: string | null, lessonId?: string | null, slideId?: string | null) {
  const theme = findAcademyModule(themeId);
  expect(theme, themeId ?? 'Tema ausente').toBeDefined();
  if (!lessonId && !slideId) return;
  const lesson = findAcademyLesson(theme, lessonId ?? null);
  expect(lesson, lessonId ?? 'Tópico ausente').toBeDefined();
  expect(lesson?.inPreparation).not.toBe(true);
  if (slideId) expect(lesson?.slides.map((section) => section.id)).toContain(slideId);
}

describe('Integridade do conteúdo da Academia', () => {
  it('usa identificadores únicos na navegação, no progresso e nos avisos', () => {
    const groups = [ACADEMY_MODULES, lessons, sections, sections.flatMap((section) => section.checklist ?? []), ACADEMY_RULE_UPDATES];
    for (const group of groups) {
      const ids = group.map((item) => item.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('mantém os destinos dos avisos e das referências entre aulas', () => {
    for (const item of ACADEMY_RULE_UPDATES) checkDestination(item.moduleId, item.lessonId, item.slideId);
    for (const { link } of sections) {
      if (!link?.to.startsWith('/academia?')) continue;
      const params = new URLSearchParams(link.to.split('?')[1]);
      checkDestination(params.get('tema'), params.get('topico'), params.get('slide'));
    }
  });

  it.each([
    ['a lixeira remove', 'ven-cli-1'],
    ['opcoes intermediarias', 'ven-cr-simulacoes'],
    ['so a cor cinza forma um par', 'est-ci-impacto'],
    ['enquanto o recebimento estiver', 'ent-as-pagamento-parcial'],
    ['datas passadas', 'mnt-ls-localizar'],
    ['inscricao estadual', 'fin-m-2'],
  ])('localiza “%s” no conteúdo da seção %s', (query, slideId) => {
    const matches = searchCourse(ACADEMY_MODULES, query)
      .flatMap((theme) => theme.matches)
      .flatMap(({ lesson, indices }) => indices.map((index) => lesson.slides[index].id));
    expect(matches).toContain(slideId);
  });
});
