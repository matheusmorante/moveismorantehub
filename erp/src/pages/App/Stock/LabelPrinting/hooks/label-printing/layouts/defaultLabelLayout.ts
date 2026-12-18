/** Resolve o modelo fixado exclusivamente dentro da categoria informada. */
export function getPinnedLabelLayoutId(
  defaultLayoutIds: Record<string, string>,
  category?: string | null,
  type?: string | null
): string {
  if (!category) return '';
  if (category === 'logos') {
    return (
      defaultLayoutIds['logos'] ||
      (type ? defaultLayoutIds[`logos_${type}`] : '') ||
      defaultLayoutIds['logos_round'] ||
      defaultLayoutIds['logos_rect'] ||
      ''
    );
  }
  return (
    defaultLayoutIds[category] ||
    defaultLayoutIds[`${category}_rect`] ||
    (type ? defaultLayoutIds[`${category}_${type}`] : '') ||
    defaultLayoutIds[`${category}_round`] ||
    ''
  );
}

/** Alterna o modelo fixado apenas nas chaves da categoria informada, preservando as demais. */
export function togglePinnedLabelLayoutIds(
  defaultLayoutIds: Record<string, string>,
  category: string,
  type: string,
  modelId: string
): { nextDefaults: Record<string, string>; isUnpinning: boolean } {
  const pinnedId = getPinnedLabelLayoutId(defaultLayoutIds, category, type);
  const isUnpinning = pinnedId === modelId;
  const nextDefaults: Record<string, string> = { ...defaultLayoutIds };

  delete nextDefaults[category];
  delete nextDefaults[`${category}_rect`];
  delete nextDefaults[`${category}_round`];

  if (!isUnpinning) {
    if (category === 'logos') {
      nextDefaults[category] = modelId;
    }
    nextDefaults[`${category}_${type}`] = modelId;
  }

  return { nextDefaults, isUnpinning };
}
