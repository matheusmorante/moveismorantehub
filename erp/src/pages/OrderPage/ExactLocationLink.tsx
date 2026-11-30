import bwipjs from 'bwip-js';

interface ExactLocationLinkProps {
  url: string;
}

const makeQrCodeDataUrl = (url: string): string => {
  try {
    const toSVG = (bwipjs as unknown as {
      toSVG: (options: Record<string, unknown>) => string;
    }).toSVG;
    const svg = toSVG({
      bcid: 'qrcode',
      text: url,
      scale: 4,
      padding: 2,
      includetext: false,
      backgroundcolor: 'FFFFFF',
    });
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  } catch {
    return '';
  }
};

const isHttpUrl = (value: string): boolean => {
  try {
    const protocol = new URL(value).protocol;
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
};

const ExactLocationLink = ({ url }: ExactLocationLinkProps) => {
  const exactUrl = url.trim();
  if (!exactUrl || !isHttpUrl(exactUrl)) return null;

  const qrCodeDataUrl = makeQrCodeDataUrl(exactUrl);

  return (
    <div
      role="group"
      aria-label="Link da localização exata"
      className="flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50/60 p-2 print-exact-bg"
    >
      {qrCodeDataUrl && (
        <img
          src={qrCodeDataUrl}
          alt="QR Code para acessar o link da localização exata"
          className="h-24 w-24 shrink-0 bg-white object-contain"
        />
      )}
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-[9px] font-black uppercase tracking-widest text-slate-600">
          Link da localização exata
        </span>
        <a
          href={exactUrl}
          target="_blank"
          rel="noreferrer"
          className="break-all text-[10px] font-semibold text-blue-800 underline"
        >
          {exactUrl}
        </a>
      </div>
    </div>
  );
};

export default ExactLocationLink;
