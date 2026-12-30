import { z } from 'zod';

// As medidas são sugestões para novas aberturas. Ao trocar de modelo na
// planta, as medidas, o peitoril e a posição já escolhidos são preservados.
export const DOOR_HEIGHT = 2.12;
export const WINDOW_HEIGHT = 1.22;
export const WINDOW_SILL = 0.9;
export const FOLD_ANGLE = Math.PI * 5 / 12;
export const PIVOT_OFFSET = 0.18;

export const openingModels = {
  window: [
    { id: 'slide2', name: 'Correr · 2 folhas', w: 1.4, h: WINDOW_HEIGHT, sill: WINDOW_SILL, panels: 2 },
    { id: 'slide3', name: 'Correr · 3 folhas', w: 1.8, h: 1.2, sill: 0.9, panels: 3 },
    { id: 'slide4', name: 'Correr · 4 folhas', w: 2.4, h: 1.2, sill: 0.9, panels: 4 },
    { id: 'fixed', name: 'Fixa', w: 1.2, h: 1.2, sill: 0.9, panels: 1 },
    { id: 'casement', name: 'De abrir', w: 1.2, h: 1.1, sill: 1, panels: 2 },
    { id: 'awning', name: 'Maxim-ar', w: 0.8, h: 0.6, sill: 1.5, panels: 1 },
    { id: 'tilt', name: 'Basculante', w: 0.6, h: 0.6, sill: 1.5, panels: 3 },
    { id: 'shutter', name: 'Veneziana', w: 1.6, h: 1.2, sill: 0.9, panels: 4 },
  ],
  door: [
    { id: 'single', name: 'De abrir', w: 0.9, h: DOOR_HEIGHT, panels: 1 },
    { id: 'double', name: 'Dupla', w: 1.6, h: 2.1, panels: 2 },
    { id: 'pivot', name: 'Pivotante', w: 1.2, h: 2.3, panels: 1 },
    { id: 'barn', name: 'De correr', w: 0.9, h: 2.1, panels: 1 },
    { id: 'patio', name: 'Correr em vidro', w: 1.8, h: 2.1, panels: 2 },
    { id: 'french', name: 'Francesa', w: 1.6, h: 2.1, panels: 2 },
    { id: 'fold', name: 'Camarão', w: 0.8, h: 2.1, panels: 2 },
    { id: 'vented', name: 'Veneziana', w: 0.8, h: 2.1, panels: 1 },
  ],
} as const;

export type OpeningKind = keyof typeof openingModels;
export type OpeningModel = typeof openingModels[OpeningKind][number];
export type OpeningVariant = OpeningModel['id'];
const variants = [...openingModels.window, ...openingModels.door].map(model => model.id);
export const openingVariantSchema = z.enum(variants as [OpeningVariant, ...OpeningVariant[]]);

// O primeiro modelo de cada grupo corresponde ao formato das plantas antigas.
export function openingModel(kind: OpeningKind, variant?: OpeningVariant): OpeningModel {
  const models = openingModels[kind];
  return models.find(model => model.id === variant) ?? models[0];
}

export function openingDefaults(kind: OpeningKind, variant?: OpeningVariant) {
  const model = openingModel(kind, variant);
  return { variant: model.id, w: model.w, h: model.h, ...('sill' in model ? { sill: model.sill } : {}) };
}
