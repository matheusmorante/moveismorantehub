import { matchesSearchText } from '@/pages/utils/textUtils';
import type { AcademyChart, AcademyLesson, AcademyModule, AcademyProgressState, AcademySlide, AcademyStep } from './types';

export function groupLessons(theme: AcademyModule) {
  const groups = new Map<string, AcademyLesson[]>();
  for (const lesson of theme.lessons) {
    const name = lesson.topic || 'Geral';
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name)!.push(lesson);
  }
  return Array.from(groups, ([name, lessons]) => ({ name, lessons }));
}

// A sequência do sumário também determina a próxima aula e a contagem do progresso.
export function availableLessons(theme: AcademyModule) {
  return groupLessons(theme).flatMap(({ lessons }) => lessons.filter((lesson) => !lesson.inPreparation));
}

export function firstPending(theme: AcademyModule, progress: AcademyProgressState) {
  return availableLessons(theme).find((lesson) => !progress.completedLessonIds.includes(lesson.id));
}

export function resumeInTheme(theme: AcademyModule, progress: AcademyProgressState) {
  const lessons = availableLessons(theme);
  const last = lessons.find((lesson) => lesson.id === progress.lastLessonByModule[theme.id]);
  if (last && !progress.completedLessonIds.includes(last.id)) return last;
  return firstPending(theme, progress) ?? last ?? lessons[0];
}

export function getStudyPoint(themes: readonly AcademyModule[], progress: AcademyProgressState) {
  const last = progress.lastViewed;
  const previous = themes.find((theme) => theme.id === last?.moduleId);
  const theme = previous && firstPending(previous, progress)
    ? previous
    : themes.find((item) => firstPending(item, progress));
  if (!theme) return undefined;
  const lesson = resumeInTheme(theme, progress);
  if (!lesson) return undefined;
  const slide = lesson.id === last?.lessonId
    ? lesson.slides.find((item) => item.id === last.slideId)
    : undefined;
  return { theme, lesson, slide };
}

const percent = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** Evita deixar o símbolo da moeda sozinho no fim da linha. */
export function keepCurrencyTogether(text: string) {
  return text.replace(/R\$ \d[\d.,]*(?: mil\b)?/g, (amount) => amount.replaceAll(' ', '\u00a0'));
}

export function formatChartValue(value: number, unit: AcademyChart['unit']) {
  if (unit === 'percent') return `${percent.format(value)}%`;
  if (unit === 'area') return `${value.toLocaleString('pt-BR')} m²`;
  if (unit === 'currency') return money.format(value);
  return `${value > 0 ? '+' : ''}${value} ${Math.abs(value) === 1 ? 'unidade' : 'unidades'}`;
}

const stepText = ({ label, detail }: AcademyStep) => [label, detail];
const pairText = ({ label, detail }: AcademyStep) => `${label}: ${detail}`;

function documentPreviewTextParts(doc: AcademySlide['documentPreview']): string[] {
  if (!doc) return [];
  return [
    doc.title,
    doc.caption,
    doc.headerTitle,
    doc.responsible,
    doc.orderCode,
    doc.issueDate,
    doc.operationLabel,
    doc.customerName,
    doc.customerContacts,
    doc.customerDocument,
    doc.customerObservation,
    doc.itemsHeading,
    doc.operationsHeading,
    doc.totalFees,
    doc.totalOrder,
    ...(doc.companyDetails?.map(pairText) ?? []),
    ...(doc.customerAddress?.map(pairText) ?? []),
    ...doc.items.flatMap((item) => [item.description, item.handling, item.quantity, item.unitPrice, item.discount, item.total]),
    ...(doc.operations?.flatMap((op) => [
      op.heading,
      op.schedule,
      op.alternatives,
      op.locationLink,
      ...(op.address?.map(pairText) ?? []),
      ...(op.metrics?.map(pairText) ?? []),
      ...(op.items ?? []),
      ...(op.notices ?? []),
    ]) ?? []),
    ...doc.payments.flatMap((payment) => [payment.method, payment.amount, payment.status]),
    doc.digitalSignature?.badge,
    doc.digitalSignature?.company,
    doc.digitalSignature?.cnpj,
    doc.digitalSignature?.issuer,
    doc.digitalSignature?.validationCode,
    doc.mascotQuote?.quote,
    doc.mascotQuote?.thanks,
    ...(doc.highlights?.map(pairText) ?? []),
  ].filter((part): part is string => Boolean(part && part.trim()));
}

function slideText(slide: AcademySlide) {
  const { flow, chart, table, graph, swimlane, timeline, impact, cards, hotspots } = slide;
  return [
    slide.title, slide.badge, slide.subtitle, slide.quickAnswer, slide.link?.label,
    slide.example?.result, ...(slide.example?.fields.flatMap(stepText) ?? []),
    ...documentPreviewTextParts(slide.documentPreview),
    ...(slide.paragraphs ?? []), ...(slide.bullets ?? []),
    ...(slide.steps?.flatMap(stepText) ?? []),
    slide.walkthrough?.title,
    ...(slide.walkthrough?.steps.flatMap(({ label, detail, image }) => [label, detail, image.alt]) ?? []),
    hotspots?.title, hotspots?.image.alt, ...(hotspots?.points.flatMap(stepText) ?? []),
    ...(slide.checklist?.map((item) => item.label) ?? []),
    ...(slide.callouts?.flatMap((item) => [item.title, item.text]) ?? []),
    flow?.title, flow?.caption, flow?.decision?.question,
    ...(flow?.nodes.flatMap((item) => [item.label, item.detail]) ?? []),
    ...(flow?.decision?.branches.flatMap((item) => [item.condition, item.target, item.detail]) ?? []),
    graph?.title, ...(graph?.levels.flat().map(({ label }) => label) ?? []),
    ...(graph?.connections.map(({ detail }) => detail) ?? []),
    timeline?.title, ...(timeline?.steps.flatMap(stepText) ?? []),
    swimlane?.title, ...(swimlane?.lanes.flatMap((lane) => [...stepText(lane), lane.handoff]) ?? []),
    impact?.title, ...(impact?.scenarios.flatMap(({ label, events }) => [label, ...events]) ?? []),
    cards?.title, ...(cards?.items.flatMap(stepText) ?? []),
    ...(table?.columns ?? []), ...(table?.rows.flat() ?? []),
    chart?.title, chart?.caption,
    ...(chart?.values.flatMap(({ label, value }) => [label, formatChartValue(value, chart.unit)]) ?? []),
  ].join(' ');
}

function slideTextParts(slide: AcademySlide): string[] {
  const { flow, chart, table, graph, swimlane, timeline, impact, cards, hotspots } = slide;
  return [
    slide.quickAnswer,
    slide.subtitle,
    ...(slide.paragraphs ?? []),
    ...(slide.bullets ?? []),
    ...(slide.steps?.map(pairText) ?? []),
    ...(slide.callouts?.map((item) => `${item.title}: ${item.text}`) ?? []),
    slide.example?.result,
    ...(slide.example?.fields.map(pairText) ?? []),
    ...documentPreviewTextParts(slide.documentPreview),
    ...(table?.rows.map(([label, detail]) => `${label}: ${detail}`) ?? []),
    ...(cards?.items.map(pairText) ?? []),
    ...(slide.checklist?.map((item) => item.label) ?? []),
    ...(flow?.nodes.map((item) => (item.detail ? `${item.label}: ${item.detail}` : item.label)) ?? []),
    ...(flow?.decision?.branches.map((item) => [item.condition, item.target, item.detail].filter(Boolean).join(' — ')) ?? []),
    flow?.caption,
    ...(graph?.connections.map(({ detail }) => detail) ?? []),
    ...(timeline?.steps.map(pairText) ?? []),
    ...(swimlane?.lanes.map((lane) => [pairText(lane), lane.handoff].filter(Boolean).join(' ')) ?? []),
    ...(impact?.scenarios.flatMap(({ label, events }) => [label, ...events]) ?? []),
    ...(slide.walkthrough?.steps.map(pairText) ?? []),
    ...(hotspots?.points.map(pairText) ?? []),
    chart?.caption,
  ].filter((part): part is string => Boolean(part && part.trim()));
}

export function findSlideExcerpt(slide: AcademySlide, query: string): string | undefined {
  const trimmed = query.trim();
  if (!trimmed) return slide.quickAnswer ?? slide.subtitle;
  const matched = slideTextParts(slide).find((part) => matchesSearchText(part, trimmed));
  const candidate = matched ?? slide.quickAnswer ?? slide.subtitle;
  if (!candidate) return undefined;
  return candidate.length > 160 ? `${candidate.slice(0, 157).trimEnd()}…` : candidate;
}

export function searchCourse(themes: readonly AcademyModule[], query: string) {
  if (!query.trim()) return [];
  return themes.flatMap((theme) => {
    const heading = [theme.title, theme.subtitle, theme.description, theme.resourceLink?.label].join(' ');
    const matches = availableLessons(theme).flatMap((lesson) => {
      const topic = [theme.title, lesson.topic, lesson.title].join(' ');
      const slides = lesson.slides.map(slideText);
      const direct = slides.flatMap((text, index) => matchesSearchText(text, query) ? [index] : []);
      if (direct.length) return [{ lesson, indices: direct }];
      const index = slides.findIndex((text) => matchesSearchText(`${topic} ${text}`, query));
      const combined = [topic, lesson.summary, ...slides].join(' ');
      return matchesSearchText(combined, query) ? [{ lesson, indices: [Math.max(0, index)] }] : [];
    });
    return matches.length || matchesSearchText(heading, query) ? [{ theme, matches }] : [];
  });
}
