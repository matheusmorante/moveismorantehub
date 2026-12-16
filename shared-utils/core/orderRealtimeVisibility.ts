// Trocas rápidas de aba/app não devem recriar a assinatura nem provocar leituras.
const PAUSE_DELAY_MS = 120_000;
const RESUME_TIMEOUT_MS = 3_000;

/** Uma instância por canal compartilhado, independente do número de telas. */
export function createOrderRealtimeVisibility(
  pause: () => void,
  resume: () => void,
  refreshWhileConnecting: () => void,
) {
  let state: 'active' | 'paused' | 'resuming' = 'active';
  let pauseTimer: ReturnType<typeof setTimeout> | undefined;
  let resumeTimer: ReturnType<typeof setTimeout> | undefined;

  const setBackground = (background: boolean) => {
    if (background) {
      if (pauseTimer !== undefined || state === 'paused') return;
      pauseTimer = setTimeout(() => {
        pauseTimer = undefined;
        clearTimeout(resumeTimer);
        state = 'paused';
        pause();
      }, PAUSE_DELAY_MS);
      return;
    }

    clearTimeout(pauseTimer);
    pauseTimer = undefined;
    if (state !== 'paused') return;
    state = 'resuming';
    // Se a conexão demorar, recupera a tela sem depender do WebSocket.
    // A confirmação tardia continua cobrindo a lacuna até a assinatura.
    resumeTimer = setTimeout(refreshWhileConnecting, RESUME_TIMEOUT_MS);
    resume();
  };

  return {
    setBackground,
    isPaused: () => state === 'paused',
    confirmSubscription: () => {
      if (state !== 'resuming') return false;
      clearTimeout(resumeTimer);
      state = 'active';
      return true;
    },
    reset: () => {
      clearTimeout(pauseTimer);
      clearTimeout(resumeTimer);
      pauseTimer = undefined;
      state = 'active';
    },
  };
}
