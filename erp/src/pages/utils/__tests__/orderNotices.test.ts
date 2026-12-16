import { describe, expect, it } from 'vitest';
import {
  BRING_CARD_MACHINE_NOTICE,
  CALL_BEFORE_DELIVERY_NOTICE,
  CALL_ON_ARRIVAL_NOTICE,
  collectOrderImportantNotices,
  hydrateOperationNoticesFromObservation,
  joinNoticeTags,
  splitNoticeTags,
  stripManagedDeliveryNotices,
  syncManagedOperationNotices,
} from '../../../../../shared-utils/orders/orderNotices';

describe('orderNotices — Módulo compartilhado de avisos de venda e assistência', () => {
  it('divide tags legadas por ponto e vírgula e preserva ponto e vírgula em registros com quebra de linha', () => {
    expect(splitNoticeTags('Portão azul; Ligar antes')).toEqual(['Portão azul', 'Ligar antes']);
    expect(splitNoticeTags('Aviso; com detalhe\nLigar ao chegar')).toEqual([
      'Aviso; com detalhe',
      'Ligar ao chegar',
    ]);
    expect(joinNoticeTags(['  Tag 1 ', '', 'Tag 2'])).toBe('Tag 1\nTag 2');
  });

  it('sincroniza rádios gerenciados e remove tags antigas de observation livre', () => {
    const synced = syncManagedOperationNotices(
      {
        callBeforeDelivery: true,
        bringCardMachine: false,
        callOnArrival: true,
        instructions: `${BRING_CARD_MACHINE_NOTICE}\nPortão azul`,
      },
      false,
    );

    expect(synced.selectedNoticeLabels).toEqual([
      CALL_BEFORE_DELIVERY_NOTICE,
      CALL_ON_ARRIVAL_NOTICE,
    ]);
    expect(synced.customInstructions).toEqual(['Portão azul']);
    expect(synced.instructionsValue).toBe(
      `${CALL_BEFORE_DELIVERY_NOTICE}\n${CALL_ON_ARRIVAL_NOTICE}\nPortão azul`,
    );
    expect(stripManagedDeliveryNotices(synced.instructionsValue)).toBe('Portão azul');
  });

  it('hidrata avisos legados de assistência a partir de observation sem perder observações livres', () => {
    const hydrated = hydrateOperationNoticesFromObservation(
      `${CALL_BEFORE_DELIVERY_NOTICE}; Portão lateral; ${CALL_BEFORE_DELIVERY_NOTICE}`,
    );

    expect(hydrated).toEqual({
      callBeforeDelivery: true,
      bringCardMachine: undefined,
      callOnArrival: undefined,
      instructions: `${CALL_BEFORE_DELIVERY_NOTICE}\nPortão lateral`,
    });
  });

  it('coleta avisos importantes sem duplicidade e respeita flags explicitamente marcadas como Não', () => {
    const notices = collectOrderImportantNotices({
      observation: `Ligar antes da entrega\n${BRING_CARD_MACHINE_NOTICE}\nSubir escada`,
      shipping: {
        callBeforeDelivery: true,
        bringCardMachine: false,
        callOnArrival: true,
        notices: {
          callBeforeDelivery: true,
          bringCardMachine: false,
          callOnArrival: true,
          instructions: `${CALL_BEFORE_DELIVERY_NOTICE}\n${CALL_ON_ARRIVAL_NOTICE}\nSubir escada\nChamar no interfone`,
        },
      },
    });

    expect(notices).toEqual([
      'Ligar antes da entrega',
      'Subir escada',
      'Ligar ao chegar',
      'Chamar no interfone',
    ]);
    expect(notices).not.toContain(BRING_CARD_MACHINE_NOTICE);
  });
});
