export type AcademyCalloutTone = 'info' | 'warning' | 'danger' | 'success' | 'script';

export interface AcademyCallout {
  tone: AcademyCalloutTone;
  title: string;
  text: string;
}

export interface AcademyStep {
  label: string;
  detail: string;
}

export interface AcademyScreenshot {
  src: string;
  width: number;
  height: number;
  alt: string;
}

/** Área do controle em pixels da captura original. */
export interface AcademyImageRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AcademyWalkthrough {
  title: string;
  steps: (AcademyStep & {
    image: AcademyScreenshot;
    highlight: AcademyImageRegion;
  })[];
}

export interface AcademyHotspotGuide {
  title: string;
  image: AcademyScreenshot;
  points: readonly (AcademyStep & { highlight: AcademyImageRegion; marker?: { x: number; y: number } })[];
}

export interface AcademyChecklistItem {
  id: string;
  label: string;
}

export type AcademyFlowNodeTone = 'default' | 'primary' | 'success' | 'warning' | 'danger';

export interface AcademyFlowNode {
  id: string;
  label: string;
  detail?: string;
  icon?: string;
  tone?: AcademyFlowNodeTone;
}

export interface AcademyFlowBranch {
  condition: string;
  target: string;
  detail?: string;
  tone?: AcademyFlowNodeTone;
}

export interface AcademyFlowDiagram {
  title: string;
  caption?: string;
  nodes: AcademyFlowNode[];
  decision?: {
    question: string;
    branches: AcademyFlowBranch[];
  };
}

export interface AcademyReferenceTable {
  columns: readonly [string, string];
  rows: readonly (readonly [string, string])[];
  /** Mantém pares curtos, como parcelas e taxas, lado a lado em telas estreitas. */
  compact?: boolean;
}

interface AcademyGraphNode {
  id: string;
  label: string;
}

export interface AcademyRelationshipGraph {
  title: string;
  levels: readonly (readonly [AcademyGraphNode] | readonly [AcademyGraphNode, AcademyGraphNode])[];
  /** As ligações avançam de um nível ao seguinte. */
  connections: readonly { from: string; to: string; detail: string }[];
}

export interface AcademyTimeline {
  title: string;
  steps: readonly AcademyStep[];
}

export interface AcademySwimlane {
  title: string;
  lanes: readonly (AcademyStep & { handoff?: string })[];
}

export interface AcademyImpactComparison {
  title: string;
  scenarios: readonly { label: string; events: readonly string[] }[];
}

export interface AcademyExampleCards {
  title: string;
  items: readonly AcademyStep[];
}

export interface AcademyChart {
  title: string;
  unit: 'percent' | 'currency' | 'units' | 'area';
  values: { label: string; value: number }[];
  caption: string;
}

export type AcademyDocumentVariant =
  | 'sale-info'
  | 'operation-delivery'
  | 'operation-pickup'
  | 'receipt';

export interface AcademyDocumentItemRow {
  description: string;
  handling?: string;
  quantity: string;
  unitPrice: string;
  discount: string;
  total: string;
}

export interface AcademyDocumentOperation {
  heading?: string;
  address?: readonly AcademyStep[];
  locationLink?: string;
  metrics?: readonly AcademyStep[];
  schedule: string;
  alternatives?: string;
  items?: readonly string[];
  notices?: readonly string[];
}

export interface AcademyDocumentPaymentRow {
  method: string;
  amount: string;
  status?: string;
}

export interface AcademyDocumentPreview {
  title: string;
  caption: string;
  variant: AcademyDocumentVariant;
  headerTitle: string;
  responsible: string;
  orderCode?: string;
  issueDate?: string;
  operationLabel?: string;
  companyDetails?: readonly AcademyStep[];
  customerName: string;
  customerContacts: string;
  customerDocument?: string;
  customerAddress?: readonly AcademyStep[];
  customerObservation?: string;
  itemsHeading: string;
  items: readonly AcademyDocumentItemRow[];
  itemsSummary: {
    quantity: string;
    subtotal: string;
    discount: string;
    total: string;
  };
  operationsHeading?: string;
  operations?: readonly AcademyDocumentOperation[];
  payments: readonly AcademyDocumentPaymentRow[];
  totalFees: string;
  totalOrder: string;
  digitalSignature?: {
    badge: string;
    company: string;
    cnpj: string;
    issuer: string;
    issuedAt: string;
    validationCode: string;
    orderCode: string;
  };
  mascotQuote?: {
    quote: string;
    thanks: string;
  };
  highlights?: readonly AcademyStep[];
}

export interface AcademySlide {
  id: string;
  badge?: string;
  title: string;
  subtitle?: string;
  quickAnswer?: string;
  example?: { fields: AcademyStep[]; result: string };
  documentPreview?: AcademyDocumentPreview;
  paragraphs?: string[];
  bullets?: string[];
  steps?: AcademyStep[];
  walkthrough?: AcademyWalkthrough;
  hotspots?: AcademyHotspotGuide;
  flow?: AcademyFlowDiagram;
  graph?: AcademyRelationshipGraph;
  timeline?: AcademyTimeline;
  swimlane?: AcademySwimlane;
  impact?: AcademyImpactComparison;
  cards?: AcademyExampleCards;
  table?: AcademyReferenceTable;
  chart?: AcademyChart;
  callouts?: AcademyCallout[];
  checklist?: AcademyChecklistItem[];
  link?: {
    label: string;
    to: string;
    external?: boolean;
  };
}

export interface AcademyLesson {
  id: string;
  title: string;
  summary: string;
  durationMinutes: number;
  topic?: string;
  inPreparation?: boolean;
  slides: AcademySlide[];
}

export interface AcademyModule {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  icon: string;
  accentBgClass: string;
  accentTextClass: string;
  resourceLink?: {
    label: string;
    href: string;
    external?: boolean;
  };
  lessons: AcademyLesson[];
}

/**
 * Atualização real de regra ou lógica de funcionamento da loja.
 * Melhorias apenas de texto/clareza não devem entrar nesta lista.
 */
export interface AcademyRuleUpdate {
  id: string;
  date: string;
  title: string;
  areaLabel: string;
  moduleId: string;
  lessonId?: string;
  slideId?: string;
  summary: string;
  details?: string[];
}

export interface AcademyProgressState {
  completedLessonIds: string[];
  /** Mantém as marcações da versão anterior ao salvar o progresso já existente. */
  checkedChecklistIds: string[];
  lastLessonByModule: Record<string, string>;
  lastViewed?: { moduleId: string; lessonId: string; slideId: string };
  readRuleUpdateIds: string[];
}

export interface AcademyModuleProgress {
  completedCount: number;
  totalCount: number;
  percentage: number;
  isComplete: boolean;
}
