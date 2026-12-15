import type { DanfeData } from './danfe.types';
import {
  canGenerateDanfeNfceQrCode,
  getDanfeNfceA4UnavailableReason,
} from './nfce-a4/danfeNfceA4Validation';
import { buildDanfeNfceA4ViewModel } from './nfce-a4/danfeNfceA4ViewModel';
import { renderDanfeNfceA4Html } from './nfce-a4/danfeNfceA4HtmlTemplate';

export { canGenerateDanfeNfceQrCode, getDanfeNfceA4UnavailableReason };

/**
 * Gera o documento de impressão A4 do DANFE NFC-e (modelo 65),
 * seguindo o Manual de Especificações Técnicas do DANFE NFC-e e QR Code v6.0.
 */
export function generateDanfeNfceA4Html(data: DanfeData): string {
  const unavailableReason = getDanfeNfceA4UnavailableReason(data);
  if (unavailableReason) throw new Error(unavailableReason);

  const viewModel = buildDanfeNfceA4ViewModel(data);
  return renderDanfeNfceA4Html(viewModel);
}
