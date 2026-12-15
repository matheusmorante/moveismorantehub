import { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { getSettings } from '@/pages/utils/settingsService';
import {
  QR_SCANNER_MOUNT_ID,
  SOUND_BATCH_QUIET_MS,
  playScannerBeep,
  recognizeNfeAccessKeyFromVideo,
} from './qrScannerHelpers';

export { QR_SCANNER_MOUNT_ID };

interface UseQRScannerControllerParams {
  isOpen: boolean;
  qrCodeOnly: boolean;
  closeOnScan: boolean;
  feedbackOnDetection: boolean;
  onScan: (decodedText: string) => void | Promise<void>;
  onClose: () => void;
}

/** Controla sessão da câmera Html5Qrcode, fila de leitura, áudio/háptica e OCR de chave NF-e. */
export function useQRScannerController({
  isOpen,
  qrCodeOnly,
  closeOnScan,
  feedbackOnDetection,
  onScan,
  onClose,
}: UseQRScannerControllerParams) {
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<string>('Iniciando...');
  const [isInitializing, setIsInitializing] = useState(false);
  const [showManualInput, setShowManualInput] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [isRecognizingText, setIsRecognizingText] = useState(false);
  const [isProcessingScan, setIsProcessingScan] = useState(false);

  const configSettings = getSettings().scannerConfig;
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const processingScanRef = useRef(false);
  const scanSessionRef = useRef(0);
  const scanQueueRef = useRef<string[]>([]);
  const pendingScansRef = useRef(new Set<string>());
  const soundBatchPlayedRef = useRef(false);
  const soundBatchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onScanRef = useRef(onScan);
  const onCloseRef = useRef(onClose);
  onScanRef.current = onScan;
  onCloseRef.current = onClose;

  const stopScanner = useCallback(async () => {
    scanSessionRef.current += 1;
    scanQueueRef.current = [];
    pendingScansRef.current.clear();
    processingScanRef.current = false;
    setIsProcessingScan(false);
    if (soundBatchTimerRef.current) clearTimeout(soundBatchTimerRef.current);
    soundBatchTimerRef.current = null;
    soundBatchPlayedRef.current = false;
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
      } catch (err) {
        console.warn('[Scanner] Cleanup issue:', err);
      } finally {
        const mount = document.getElementById(QR_SCANNER_MOUNT_ID);
        if (mount) mount.innerHTML = '';
        scannerRef.current = null;
      }
    }
  }, []);

  const handleClose = useCallback(async () => {
    await stopScanner();
    onCloseRef.current();
  }, [stopScanner]);

  const processScan = useCallback(
    async (text: string, scanSession: number) => {
      try {
        if (feedbackOnDetection && configSettings?.enableBeep !== false && !soundBatchPlayedRef.current) {
          soundBatchPlayedRef.current = true;
          playScannerBeep();
        }

        if (feedbackOnDetection && configSettings?.vibrate !== false && navigator.vibrate) {
          try {
            navigator.vibrate(80);
          } catch {
            /* no-op: intencionalmente silencioso */
          }
        }

        console.log('[Scanner v7] Código detectado:', text);
        await onScanRef.current(text);
        if (closeOnScan) await handleClose();
      } catch (err) {
        console.error('[Scanner] Falha ao processar leitura:', err);
      } finally {
        pendingScansRef.current.delete(text);
        if (scanSession === scanSessionRef.current) {
          const nextText = closeOnScan || qrCodeOnly ? undefined : scanQueueRef.current.shift();
          if (nextText !== undefined) {
            void processScan(nextText, scanSession);
          } else {
            processingScanRef.current = pendingScansRef.current.size > 0;
            if (!processingScanRef.current) setIsProcessingScan(false);
            if (!pendingScansRef.current.size && soundBatchPlayedRef.current) {
              soundBatchTimerRef.current = setTimeout(() => {
                soundBatchPlayedRef.current = false;
                soundBatchTimerRef.current = null;
              }, SOUND_BATCH_QUIET_MS);
            }
          }
        }
      }
    },
    [closeOnScan, configSettings?.enableBeep, configSettings?.vibrate, feedbackOnDetection, handleClose, qrCodeOnly]
  );

  const onSuccess = useCallback(
    (text: string, scanSession: number) => {
      if (scanSession !== scanSessionRef.current || pendingScansRef.current.has(text)) return;
      if (closeOnScan && processingScanRef.current) return;

      if (soundBatchTimerRef.current) {
        clearTimeout(soundBatchTimerRef.current);
        soundBatchTimerRef.current = null;
      }
      const queueSequentially = !closeOnScan && !qrCodeOnly && processingScanRef.current;
      pendingScansRef.current.add(text);
      if (queueSequentially) {
        scanQueueRef.current.push(text);
        return;
      }

      processingScanRef.current = true;
      setIsProcessingScan(true);
      void processScan(text, scanSession);
    },
    [closeOnScan, processScan, qrCodeOnly]
  );

  const startScanner = useCallback(async () => {
    if (!isOpen) return;

    setIsInitializing(true);
    setError(null);
    setStep('Otimizando Sensores...');

    try {
      await stopScanner();
      const scanSession = scanSessionRef.current;
      await new Promise((r) => setTimeout(r, 600));
      if (scanSession !== scanSessionRef.current) return;

      const mount = document.getElementById(QR_SCANNER_MOUNT_ID);
      if (!mount) throw new Error('Recipiente de vídeo não encontrado no DOM.');

      setStep('Buscando Câmeras...');
      const cameras = await Html5Qrcode.getCameras().catch(() => []);

      const formats = qrCodeOnly
        ? [Html5QrcodeSupportedFormats.QR_CODE]
        : [
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.QR_CODE,
          ];

      const config = {
        fps: 25,
        qrbox: qrCodeOnly
          ? undefined
          : (w: number, h: number) => ({
              width: Math.floor(w * 0.95),
              height: Math.floor(h * 0.3),
            }),
        aspectRatio: 1.7777778,
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        videoConstraints: {
          facingMode: 'environment',
          focusMode: 'continuous',
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          advanced: [
            {
              focusMode: 'continuous',
              whiteBalanceMode: 'continuous',
              exposureMode: 'continuous',
              zoom: 1.0,
            },
          ] as any,
        },
      };

      const scanner = new Html5Qrcode(QR_SCANNER_MOUNT_ID, {
        formatsToSupport: formats,
        verbose: false,
      });
      scannerRef.current = scanner;

      if (cameras.length > 0) {
        const backCamera =
          cameras.find((c) => /back|rear|traseir|extern/i.test(c.label)) || cameras[0];
        await scanner.start(backCamera.id, config, (text) => onSuccess(text, scanSession), () => {});
      } else {
        await scanner.start(
          { facingMode: 'environment' },
          config,
          (text) => onSuccess(text, scanSession),
          () => {}
        );
      }

      setStep('Aguardando Detecção...');
      setError(null);
    } catch (err) {
      console.error('[Scanner v7 Failure]:', err);
      setError('Não foi possível acessar a câmera traseira. Certifique-se de estar em HTTPS.');
    } finally {
      setIsInitializing(false);
    }
  }, [isOpen, onSuccess, qrCodeOnly, stopScanner]);

  const recognizeAccessKey = useCallback(async () => {
    const video = document.querySelector<HTMLVideoElement>(`#${QR_SCANNER_MOUNT_ID} video`);
    if (!video || !video.videoWidth || isRecognizingText) return;

    setIsRecognizingText(true);
    setStep('Lendo texto impresso...');
    try {
      const key = await recognizeNfeAccessKeyFromVideo(video, setStep);
      if (!key) {
        setStep('Chave não reconhecida. Ajuste o enquadramento e tente novamente.');
        return;
      }
      onScanRef.current(key);
      if (closeOnScan) await handleClose();
    } catch (err) {
      console.error('[NF-e access-key OCR]', err);
      setStep('Falha na leitura. Tente novamente ou digite a chave.');
    } finally {
      setIsRecognizingText(false);
    }
  }, [closeOnScan, handleClose, isRecognizingText]);

  useEffect(() => {
    if (isOpen) {
      void startScanner();
    } else {
      void stopScanner();
    }
    return () => {
      void stopScanner();
    };
  }, [isOpen, startScanner, stopScanner]);

  return {
    error,
    step,
    isInitializing,
    showManualInput,
    setShowManualInput,
    manualCode,
    setManualCode,
    isRecognizingText,
    isProcessingScan,
    startScanner,
    recognizeAccessKey,
    handleClose,
  };
}
