'use client';

import Image from 'next/image';
import { Flame, Link as LinkIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { WhatsAppIcon } from '@/components/icons/whatsapp-icon';
import { cn } from '@/lib/utils';
import { productCardStyleClasses } from '@/lib/product-card-style';
import type { OpportunityVisualMeta } from '@/features/products/utils/opportunityDisplay';
import { CatalogAdminEditButton } from '../shared/CatalogAdminEditButton';

interface ProductPageHeaderProps {
  displayTitle: string;
  opportunityName?: string | null;
  opportunityVisual: OpportunityVisualMeta | null;
  buttonStyle: 'standard' | 'rounded';
  showAdminEdit: boolean;
  onEditClick: () => void;
  onShareWhatsApp: () => void;
  onCopyLink: () => void;
}

/**
 * Renders the product page heading, opportunity badge, admin edit trigger, and share actions.
 */
export function ProductPageHeader({
  displayTitle,
  opportunityName,
  opportunityVisual,
  buttonStyle,
  showAdminEdit,
  onEditClick,
  onShareWhatsApp,
  onCopyLink,
}: ProductPageHeaderProps) {
  const isSalvados = opportunityVisual?.kind === 'salvados';
  const isMegaLiquidacao = opportunityVisual?.kind === 'liquidacao';
  const badgeBackground = opportunityVisual?.backgroundColor ?? 'inherit';

  return (
    <div className="space-y-3 relative">
      {opportunityName &&
        (isMegaLiquidacao ? (
          <Image
            src="/images/mega-liquidacao-badge.png"
            alt="Mega Liquidação"
            width={2164}
            height={727}
            className="h-11 w-auto object-contain"
            priority
          />
        ) : (
          <Badge
            className={cn(
              'pointer-events-none w-fit max-w-full rounded-md px-3 py-1.5 text-[11px] font-black uppercase tracking-wide shadow-xs flex items-center gap-1.5',
              isSalvados ? 'bg-orange-500 text-white border-orange-600/30' : 'text-white border-white/20'
            )}
            style={
              isSalvados || badgeBackground === 'inherit'
                ? undefined
                : { backgroundColor: badgeBackground }
            }
          >
            {isSalvados && <Flame className="size-3.5 shrink-0 fill-white" />}
            <span className="truncate">{opportunityName}</span>
          </Badge>
        ))}

      <h1 className="text-2xl sm:text-3xl font-extrabold text-black leading-[1.1] tracking-tight pr-12 capitalize">
        {displayTitle}
      </h1>

      {showAdminEdit && <CatalogAdminEditButton variant="page-header" onClick={onEditClick} />}

      <div className="h-1 w-12 bg-accent rounded-full" />

      <div className="flex flex-wrap gap-2 pt-1 pb-2">
        <Button
          onClick={onShareWhatsApp}
          variant="outline"
          size="sm"
          className={cn(
            'rounded-full border-gray-200 hover:border-emerald-500/40 hover:bg-emerald-50 text-[#25D366] font-bold text-[11px] py-4 px-4 transition-all flex items-center gap-1.5',
            productCardStyleClasses.button_style[buttonStyle]
          )}
        >
          <WhatsAppIcon className="h-3.5 w-3.5 shrink-0" />
          Compartilhar no WhatsApp
        </Button>
        <Button
          onClick={onCopyLink}
          variant="outline"
          size="sm"
          className={cn(
            'rounded-full border-gray-200 hover:border-primary/40 hover:bg-primary/5 text-gray-700 font-bold text-[11px] py-4 px-4 transition-all flex items-center gap-1.5',
            productCardStyleClasses.button_style[buttonStyle]
          )}
        >
          <LinkIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
          Copiar Link
        </Button>
      </div>
    </div>
  );
}
