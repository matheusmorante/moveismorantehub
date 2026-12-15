import React from 'react';
import { QR_SCANNER_MOUNT_ID } from './useQRScannerController';

interface QRScannerViewportProps {
  qrCodeOnly: boolean;
  isInitializing: boolean;
  step: string;
  error: string | null;
  onRetry: () => void;
}

/** Área visual da câmera, miras de leitura, estados de inicialização/erro e estilos de vídeo do scanner. */
export const QRScannerViewport: React.FC<QRScannerViewportProps> = ({
  qrCodeOnly,
  isInitializing,
  step,
  error,
  onRetry,
}) => (
  <>
    <div
      className={`relative w-full ${qrCodeOnly ? 'aspect-square max-w-sm mx-auto' : 'aspect-video'} rounded-3xl overflow-hidden bg-black border border-slate-200 dark:border-slate-800 shadow-inner`}
    >
      <div id={QR_SCANNER_MOUNT_ID} className="w-full h-full" />

      <div className="absolute inset-0 pointer-events-none opacity-40">
        <div className="absolute top-0 left-0 w-10 h-10 border-t-4 border-l-4 border-blue-500 rounded-tl-2xl" />
        <div className="absolute top-0 right-0 w-10 h-10 border-t-4 border-r-4 border-blue-500 rounded-tr-2xl" />
        <div className="absolute bottom-0 left-0 w-10 h-10 border-b-4 border-l-4 border-blue-500 rounded-bl-2xl" />
        <div className="absolute bottom-0 right-0 w-10 h-10 border-b-4 border-r-4 border-blue-500 rounded-br-2xl" />
      </div>

      {!qrCodeOnly && (
        <div className="absolute inset-x-0 h-full pointer-events-none overflow-hidden flex flex-col justify-center">
          <div className="w-full h-0.5 bg-rose-500 shadow-[0_0_15px_rgba(244,63,94,1)] animate-sweep" />
        </div>
      )}

      {isInitializing && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950 z-30 p-6 text-center">
          <div className="w-12 h-12 border-4 border-blue-500/20 border-t-blue-500 rounded-full animate-spin mb-4" />
          <p className="text-[10px] font-black uppercase tracking-widest text-blue-500">{step}</p>
        </div>
      )}

      {error && (
        <div className="absolute inset-0 z-40 bg-slate-900 flex flex-col items-center justify-center p-8 text-center text-white">
          <i className="bi bi-exclamation-triangle text-3xl text-amber-500 mb-4" />
          <p className="text-xs font-black uppercase opacity-80 mb-2">
            Ops! Falha na Inicialização
          </p>
          <p className="text-[10px] font-bold opacity-60 mb-6 max-w-[200px]">{error}</p>
          <button
            onClick={onRetry}
            className="px-8 py-3 bg-blue-600 rounded-full font-black uppercase text-[10px] tracking-widest shadow-lg shadow-blue-500/20 active:scale-95 transition-transform"
          >
            Recarregar Scanner
          </button>
        </div>
      )}
    </div>

    <style
      dangerouslySetInnerHTML={{
        __html: `
          #${QR_SCANNER_MOUNT_ID} video {
            width: 100% !important;
            height: 100% !important;
            object-fit: cover !important;
          }
          #${QR_SCANNER_MOUNT_ID} button { display: none !important; }
          @keyframes sweep {
            0% { transform: translateY(-70px); opacity: 0.2; }
            50% { opacity: 1; }
            100% { transform: translateY(70px); opacity: 0.2; }
          }
          .animate-sweep { animation: sweep 2s infinite ease-in-out; }
          @keyframes slide-up-custom {
            from { opacity: 0; transform: translateY(50px); }
            to { opacity: 1; transform: translateY(0); }
          }
          .animate-slide-up-custom { animation: slide-up-custom 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        `,
      }}
    />
  </>
);
