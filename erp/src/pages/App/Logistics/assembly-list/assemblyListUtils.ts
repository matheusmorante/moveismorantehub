import { matchesSearchText, normalizeSearchTerm } from '@/pages/utils/textUtils';

export interface AssemblySectionGroup {
  key: string;
  title: string;
  count: number;
  items: any[];
}

export const getLocalDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export const formatUpcomingDate = (dateKey: string) => {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(year, month - 1, day, 12);
  const weekday = date.toLocaleDateString('pt-BR', { weekday: 'long' }).toLocaleUpperCase('pt-BR');
  return `AGENDADO PARA ${weekday}, ${day}/${String(month).padStart(2, '0')}`;
};

/** Filtra montagens pela janela de data standalone e termo de busca normalizado. */
export function filterAssembliesForView(
  assemblies: any[],
  isStandalone: boolean,
  yesterdayKey: string,
  debouncedSearch: string
) {
  const normalizedSearchTerm = normalizeSearchTerm(debouncedSearch);
  return assemblies.filter((item) => {
    if (isStandalone && item.origin === 'order' && item.isOutside) return false;
    if (isStandalone && item.date && item.date < yesterdayKey) return false;

    const searchableText = [
      item.title,
      item.customerName,
      item.subtitle,
      item.id,
      item.item?.description,
    ]
      .filter(Boolean)
      .join(' ');
    return matchesSearchText(searchableText, normalizedSearchTerm);
  });
}

/** Agrupa montagens vigentes por data em ordem cronológica para exibição em seções expansíveis. */
export function buildAssemblyListSections(
  filteredAssemblies: any[],
  todayKey: string
): AssemblySectionGroup[] {
  const scopedAssemblies = filteredAssemblies.filter((item) => {
    if (item.origin === 'order') {
      const status = String(item.status || '').trim().toLowerCase();
      if (
        item.pendingScheduling ||
        status === 'draft' ||
        status === 'rascunho' ||
        !item.date ||
        item.date < todayKey
      ) {
        return false;
      }
    } else if (!item.date || item.date < todayKey) {
      return false;
    }
    return true;
  });

  const sortedAssemblies = [...scopedAssemblies].sort((a, b) => a.date.localeCompare(b.date));
  const grouped = sortedAssemblies.reduce(
    (groups, item) => {
      groups[item.date] ||= [];
      groups[item.date].push(item);
      return groups;
    },
    {} as Record<string, any[]>
  );

  return Object.keys(grouped)
    .sort((a, b) => a.localeCompare(b))
    .map((dateKey) => ({
      key: dateKey,
      title:
        dateKey === todayKey
          ? `PARA HOJE · ${grouped[dateKey].length}`
          : formatUpcomingDate(dateKey),
      count: grouped[dateKey].length,
      items: grouped[dateKey],
    }));
}

/** Agrupa montagens por chave de data para a linha do tempo standalone. */
export function groupAssembliesForTimeline(filteredAssemblies: any[]) {
  const grouped = filteredAssemblies.reduce(
    (acc, item) => {
      const key = item.date || 'sem-data';
      if (!acc[key]) acc[key] = [];
      acc[key].push(item);
      return acc;
    },
    {} as Record<string, any[]>
  );
  const sortedKeys = Object.keys(grouped).sort((a, b) => a.localeCompare(b));
  return { grouped, sortedKeys };
}

export function formatTimelineDateHeading(dateKey: string, itemsForDate: any[]): string {
  if (dateKey === 'sem-data') return 'Data não definida';
  const firstItem = itemsForDate[0];
  const isRange = firstItem?.timeInfo?.dateType === 'range' && firstItem?.timeInfo?.endDate;
  if (isRange) {
    return `De ${new Date(`${dateKey}T00:00:00`).toLocaleDateString('pt-BR')} até ${new Date(`${firstItem.timeInfo.endDate}T00:00:00`).toLocaleDateString('pt-BR')}`;
  }
  return new Date(`${dateKey}T00:00:00`).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
  });
}
