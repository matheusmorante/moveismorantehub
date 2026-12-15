import { getNextInventoryCodes } from '@/pages/utils/inventoryService';
import {
  saveWebInventoryDraft,
  type WebInventoryDraft,
} from '../../services/inventoryLocalDrafts';
import { listReservedLocalInventoryCodes } from '../../services/listReservedLocalInventoryCodes';

export const repairDuplicateLocalInventoryDraftCodes = async (
  localDrafts: WebInventoryDraft[],
  reservedInventoryCodes: string[]
): Promise<boolean> => {
  const reservedCodes = new Set<string>();
  reservedInventoryCodes.forEach((code) => {
    const normalizedCode = String(code || '').trim();
    if (normalizedCode) reservedCodes.add(normalizedCode);
  });

  localDrafts
    .filter((draft) => draft.status === 'pending_sync')
    .forEach((draft) => reservedCodes.add(draft.code));

  const inProgressDrafts = localDrafts
    .filter((draft) => draft.status === 'in_progress')
    .sort((left, right) => new Date(left.date).getTime() - new Date(right.date).getTime());

  const draftsToRepair: WebInventoryDraft[] = [];
  for (const draft of inProgressDrafts) {
    const currentCode = draft.code.trim();
    if (currentCode && !reservedCodes.has(currentCode)) {
      reservedCodes.add(currentCode);
      continue;
    }
    draftsToRepair.push(draft);
  }

  if (!draftsToRepair.length) return false;

  let allReservedCodes: string[] = [];
  let canReserveRemotely: boolean;
  try {
    const localReservedCodes = await listReservedLocalInventoryCodes(draftsToRepair[0].id);
    allReservedCodes = [
      ...new Set([
        ...localReservedCodes,
        ...[...reservedCodes]
          .map((code) => code.trim())
          .filter((code) => /^\d{1,6}$/.test(code))
          .map((code) => code.padStart(6, '0')),
      ]),
    ];
    canReserveRemotely = allReservedCodes.length <= 1000;
  } catch {
    canReserveRemotely = false;
  }

  let repaired = false;
  for (let offset = 0; offset < draftsToRepair.length; offset += 1000) {
    const batch = draftsToRepair.slice(offset, offset + 1000);
    let nextCodes: string[];
    try {
      if (!canReserveRemotely) throw new Error('A reserva remota não está disponível.');
      nextCodes = await getNextInventoryCodes(allReservedCodes, batch.length);
    } catch {
      nextCodes = batch.map((draft) => {
        let localCode = `LOCAL-${draft.id.replace(/-/g, '')}`;
        while (reservedCodes.has(localCode)) localCode += 'X';
        reservedCodes.add(localCode);
        return localCode;
      });
    }

    for (const [index, draft] of batch.entries()) {
      const nextCode = nextCodes[index];
      await saveWebInventoryDraft({
        ...draft,
        code: nextCode,
        updatedAt: new Date().toISOString(),
      });
      reservedCodes.add(nextCode);
      repaired = true;
    }
  }

  return repaired;
};
