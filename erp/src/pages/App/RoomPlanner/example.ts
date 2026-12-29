import { createItem, type Kind, type Opening, type Plan, type Room } from './plan';

const room = (id: string, name: string, x: number, y: number, w: number, d: number): Room =>
  ({ id, name, type: 'room', x, y, w, d });
const item = (kind: Kind, x: number, y: number, rotation = 0, w?: number, d?: number) => {
  const shape = createItem(kind, { x, y }, kind + '-' + x + '-' + y, rotation);
  return { ...shape, w: w ?? shape.w, d: d ?? shape.d };
};
const opening = (host: string, side: number, offset: number, w: number, flip = false): Opening =>
  ({ type: 'opening', id: host + '-' + side + '-' + offset, kind: w > 1 ? 'window' : 'door', host, side, offset, w, flip });

export const example: Plan = {
  version: 1, name: 'Apartamento modelo',
  shapes: [
    room('living', 'Sala de estar', 0, 0, 6.2, 4.5),
    room('bedroom', 'Quarto', 6.2, 0, 4.2, 4.5),
    room('kitchen', 'Cozinha', 0, 4.5, 4.4, 3.3),
    room('hall', 'Hall', 4.4, 4.5, 1.8, 3.3),
    room('bath', 'Banheiro', 6.2, 4.5, 2.4, 3.3),
    room('office', 'Escritório', 8.6, 4.5, 3.5, 3.3),
    opening('living', 0, 2.8, 2.6), opening('living', 3, 2.5, 1.8),
    opening('living', 2, 5.3, 1, true), opening('living', 1, 3.7, 0.9, true),
    opening('kitchen', 1, 0.8, 0.9), opening('kitchen', 3, 1.3, 1.5),
    opening('hall', 2, 0.9, 0.9, true), opening('bath', 3, 0.8, 0.8, true),
    opening('bath', 2, 1.2, 1.2), opening('bedroom', 0, 2, 1.8),
    opening('office', 0, 1.05, 0.9), opening('office', 1, 1.6, 1.8),
    item('sofa', 2.8, 0.84, 0, 2.95, 1.02), item('coffee', 2.8, 2.12, 0, 1.35, 0.7),
    item('armchair', 4.93, 1.77, 55), item('armchair', 0.97, 1.86, 305),
    item('desk', 2.8, 4.13, 0, 2.3, 0.48), item('plant', 0.58, 0.6),
    item('plant', 5.65, 0.58, 22, 0.72, 0.72),
    item('bed', 9.05, 1.7, 90, 1.92, 2.24),
    item('cabinet', 6.64, 1.51, 90, 2.55, 0.65),
    item('cabinet', 9.98, 0.41, 0, 0.59, 0.49), item('cabinet', 9.98, 3.02, 0, 0.59, 0.49),
    item('plant', 7.46, 0.51, 0, 0.5, 0.5),
    item('cabinet', 0.46, 6.3, 90, 1.48, 0.67), item('stove', 0.46, 7.37),
    item('sink', 1.59, 7.37, 0, 1.6), item('cabinet', 2.88, 7.37, 0, 0.97, 0.64),
    item('table', 2.3, 5.41, 0, 1.42, 0.78), item('chair', 1.29, 5.41, 270),
    item('chair', 3.31, 5.41, 90), item('chair', 1.91, 6.08, 180), item('chair', 2.67, 6.08, 180),
    item('sink', 7.85, 4.93, 180, 1.2), item('toilet', 8.08, 7.14, 180),
    item('cabinet', 6.73, 7.16, 0, 0.7, 0.9),
    item('table', 10.66, 7.18, 0, 1.9, 0.82), item('chair', 10.66, 6.44),
    item('cabinet', 11.02, 4.95, 0, 1.56, 0.61), item('plant', 9.14, 7.2, 0, 0.7, 0.7),
  ],
};
