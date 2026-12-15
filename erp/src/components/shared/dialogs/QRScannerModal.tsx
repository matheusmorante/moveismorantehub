import React from 'react';
import { createPortal } from 'react-dom';
import { ManualScanForm } from '../ManualScanForm';
import { QRScannerViewport } from './qr-scanner/QRScannerViewport';
import { useQRScannerController } from './qr-scanner/useQRScannerController';

interface QRScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScan: (decodedText: string) => void | Promise<void>;
  title?: string;
  closeOnScan?: boolean;
  accessKeyMode?: boolean;
  qrCodeOnly?: boolean;
  allowManualInput?: boolean;
  showScannerStatus?: boolean;
  subtitle?: string;
  scanInstruction?: string;
  footerContent?: React.ReactNode;
  feedbackOnDetection?: boolean;
}

/** Modal de câmera QR/código de barras com entrada manual de SKU/chave e OCR opcional de NF-e. */
const QRScannerModal: React.FC<QRScannerModalProps> = ({
  isOpen,
  onClose: parentOnClose,
  onScan: parentOnScan,
  title = 'Escanear Código',
  closeOnScan = true,
  accessKeyMode = false,
  qrCodeOnly = false,
  allowManualInput = true,
  showScannerStatus = true,
  subtitle,
  scanInstruction,
  footerContent,
  feedbackOnDetection = true,
}) => {
  const scanner = useQRScannerController({
    isOpen,
    qrCodeOnly,
    closeOnScan,
    feedbackOnDetection,
    onScan: parentOnScan,
    onClose: parentOnClose,
  });

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[10000000] flex items-center justify-center p-0 sm:p-6 overflow-hidden">
      <div
        className="absolute inset-0 bg-slate-950/95 backdrop-blur-md"
        onClick={() => void scanner.handleClose()}
      />

      <div className="relative w-full h-full sm:h-auto sm:max-h-[calc(100dvh-3rem)] max-w-lg bg-white dark:bg-slate-900 sm:rounded-[2.5rem] shadow-2xl overflow-y-auto animate-slide-up-custom border border-white/10">
        <div className="px-6 pt-6 flex justify-between items-start">
          <div>
            <h3 className="text-xl font-black text-slate-800 dark:text-slate-100 uppercase italic tracking-tighter">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
                {subtitle}
              </p>
            )}
            {showScannerStatus && (
              <p className="text-[10px] font-bold text-blue-500 uppercase tracking-widest mt-1">
                <span className="inline-block w-2 h-2 bg-blue-500 rounded-full animate-ping mr-2" />
                {scanner.step}
              </p>
            )}
          </div>
          <button
            onClick={() => void scanner.handleClose()}
            disabled={scanner.isProcessingScan}
            className="p-3 bg-slate-100 dark:bg-slate-800 text-slate-500 rounded-2xl hover:text-rose-500 transition-colors disabled:opacity-50"
          >
            <i className="bi bi-x-lg" />
          </button>
        </div>

        <div className="p-6">
          {!scanner.showManualInput ? (
            <div className="space-y-6">
              <QRScannerViewport
                qrCodeOnly={qrCodeOnly}
                isInitializing={scanner.isInitializing}
                step={scanner.step}
                error={scanner.error}
                onRetry={() => void scanner.startScanner()}
              />

              {accessKeyMode && (
                <button
                  type="button"
                  onClick={() => void scanner.recognizeAccessKey()}
                  disabled={scanner.isRecognizingText}
                  className="mb-3 w-full py-4 bg-blue-600 text-white rounded-2xl font-black uppercase tracking-widest text-[10px] flex items-center justify-center gap-2 hover:bg-blue-700 disabled:opacity-60"
                >
                  <i className="bi bi-fonts text-base" />
                  {scanner.isRecognizingText ? 'Lendo chave impressa...' : 'Ler chave impressa (OCR)'}
                </button>
              )}

              {allowManualInput && (
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => scanner.setShowManualInput(true)}
                    className="py-4 bg-slate-50 dark:bg-slate-800/50 text-slate-500 rounded-2xl font-black uppercase tracking-widest text-[9px] flex items-center justify-center gap-2 hover:bg-slate-100 transition-colors"
                  >
                    <i className="bi bi-keyboard text-base" />{' '}
                    {accessKeyMode ? 'Digitar chave' : 'Digitar SKU'}
                  </button>
                  <button
                    onClick={() => void scanner.handleClose()}
                    className="py-4 bg-rose-50 text-rose-500 rounded-2xl font-black uppercase tracking-widest text-[9px] flex items-center justify-center gap-2 hover:bg-rose-100 transition-colors"
                  >
                    <i className="bi bi-x-circle text-base" /> Cancelar
                  </button>
                </div>
              )}

              <p className="text-center text-xs font-medium text-slate-500 dark:text-slate-400">
                {scanInstruction ||
                  (qrCodeOnly
                    ? 'Posicione o QR Code dentro do quadro'
                    : 'Posicione o código no meio da linha')}
              </p>
              {footerContent}
            </div>
          ) : (
            <ManualScanForm
              code={scanner.manualCode}
              onCodeChange={scanner.setManualCode}
              onValid={(code) => {
                if (code) {
                  parentOnScan(code);
                  if (closeOnScan) void scanner.handleClose();
                }
              }}
              onReturnToCamera={() => scanner.setShowManualInput(false)}
            />
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default QRScannerModal;
