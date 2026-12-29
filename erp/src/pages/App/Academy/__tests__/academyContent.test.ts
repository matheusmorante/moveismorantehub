import { describe, expect, it } from 'vitest';
import { availableLessons, findSlideExcerpt, searchCourse } from '../academyCourse';
import { getGlobalProgress } from '../academyProgressStorage';
import { ACADEMY_MODULES, ACADEMY_RULE_UPDATES, findAcademyLesson, findAcademyModule } from '../data';

const allLessons = ACADEMY_MODULES.flatMap((theme) => theme.lessons);
const lessons = ACADEMY_MODULES.flatMap(availableLessons);
const allSections = allLessons.flatMap((lesson) => lesson.slides);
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
    const groups = [ACADEMY_MODULES, allLessons, allSections, allSections.flatMap((section) => section.checklist ?? []), ACADEMY_RULE_UPDATES];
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

  it('mantém regiões de destaque dentro das dimensões das capturas', () => {
    for (const section of sections) {
      for (const step of section.walkthrough?.steps ?? []) {
        expect(step.highlight.x).toBeGreaterThanOrEqual(0);
        expect(step.highlight.y).toBeGreaterThanOrEqual(0);
        expect(step.highlight.x + step.highlight.width).toBeLessThanOrEqual(step.image.width);
        expect(step.highlight.y + step.highlight.height).toBeLessThanOrEqual(step.image.height);
      }
      if (section.hotspots) {
        const { image, points } = section.hotspots;
        for (const point of points) {
          expect(point.highlight.x).toBeGreaterThanOrEqual(0);
          expect(point.highlight.y).toBeGreaterThanOrEqual(0);
          expect(point.highlight.x + point.highlight.width).toBeLessThanOrEqual(image.width);
          expect(point.highlight.y + point.highlight.height).toBeLessThanOrEqual(image.height);
        }
      }
    }
  });

  it('mantém tópicos em preparação fora da busca e da contagem de progresso', () => {
    const pendingLessons = allLessons.filter((lesson) => lesson.inPreparation);
    expect(pendingLessons.length).toBeGreaterThan(0);
    expect(getGlobalProgress(ACADEMY_MODULES, []).totalCount).toBe(lessons.length);
    expect(searchCourse(ACADEMY_MODULES, 'fechamento de caixa')).toEqual([]);
  });

  it.each([
    ['a lixeira remove', 'ven-cli-1'],
    ['opcoes intermediarias', 'ven-cr-simulacoes'],
    ['so a cor cinza forma um par', 'est-ci-impacto'],
    ['enquanto o recebimento estiver', 'ent-as-pagamento-parcial'],
    ['datas passadas', 'mnt-ls-localizar'],
    ['inscricao estadual', 'fin-m-2'],
    ['selo rascunho na agenda', 'ent-as-1'],
    ['asterisco vermelho', 'est-cp-campos'],
    ['impressao de logotipos', 'int-rs-2'],
    ['retirada imediata', 'ven-op-retirada-imediata'],
    ['usar endereco diferente', 'ven-op-endereco'],
    ['agendamento alternativo', 'ven-ag-alternativo'],
    ['carregado: maquina de cartao', 'ven-ag-avisos-onde'],
    ['icp-brasil', 'ven-doc-exemplo-recibo'],
    ['chamar no interfone 302', 'ven-doc-exemplo-operacao'],
    ['observacoes sobre o cliente', 'ven-doc-so-papel-venda'],
    ['ultima unidade do mostruario', 'atd-ms-regra'],
    ['parte machucada ou lascada', 'atd-ms-descrever'],
    ['diminui devolucoes e perda de tempo', 'atd-ms-impacto'],
  ])('localiza “%s” no conteúdo da seção %s', (query, slideId) => {
    const matches = searchCourse(ACADEMY_MODULES, query)
      .flatMap((theme) => theme.matches)
      .flatMap(({ lesson, indices }) => indices.map((index) => lesson.slides[index]));
    const target = matches.find((slide) => slide.id === slideId);
    expect(target).toBeDefined();
    expect(findSlideExcerpt(target!, query)).toBeTruthy();
  });

  it('localiza o tema de estoque ao pesquisar pelo guia prático em PDF', () => {
    const themes = searchCourse(ACADEMY_MODULES, 'pdf ilustrado').map(({ theme }) => theme.id);
    expect(themes).toContain('estoque-inventario');
  });
});
