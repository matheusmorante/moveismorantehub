import { extractNfeAccessKeyFromOcrText } from '../../../../../../shared-utils/fiscalIdentifiers';

export const QR_SCANNER_MOUNT_ID = 'barcode-scanner-v7';
export const SOUND_BATCH_QUIET_MS = 500;

/** Reproduz um bipe curto via Web Audio API após leitura bem-sucedida. */
export function playScannerBeep(): void {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    const audioCtx = new AudioContextClass();
    const oscillator = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(880, audioCtx.currentTime);
    gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);

    oscillator.start();
    gainNode.gain.exponentialRampToValueAtTime(0.00001, audioCtx.currentTime + 0.1);
    oscillator.stop(audioCtx.currentTime + 0.1);
    oscillator.addEventListener('ended', () => void audioCtx.close(), { once: true });
  } catch {
    console.warn('Audio Context falhou (esperado se não houver interação prévia).');
  }
}

/** Captura o quadro atual do vídeo do scanner e tenta extrair a chave NF-e via OCR. */
export async function recognizeNfeAccessKeyFromVideo(
  video: HTMLVideoElement,
  onProgress: (statusMessage: string) => void
): Promise<string | null> {
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);

  const { createWorker, PSM } = await import('tesseract.js');
  const worker = await createWorker('eng', undefined, {
    logger: (message) => {
      if (message.status) onProgress(`OCR: ${message.status}`);
    },
  });
  try {
    await worker.setParameters({
      tessedit_char_whitelist: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      tessedit_pageseg_mode: PSM.SPARSE_TEXT,
    });
    const {
      data: { text },
    } = await worker.recognize(canvas);
    return extractNfeAccessKeyFromOcrText(text) || null;
  } finally {
    await worker.terminate();
  }
}
