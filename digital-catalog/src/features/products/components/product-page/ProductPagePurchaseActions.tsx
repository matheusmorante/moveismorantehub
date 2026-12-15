'use client';

import { ShoppingCart } from 'lucide-react';
import { WhatsAppIcon } from '@/components/icons/whatsapp-icon';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { productCardStyleClasses } from '@/lib/product-card-style';

interface ProductPagePurchaseActionsProps {
  variant: 'desktop' | 'mobile-bar';
  buttonStyle: 'standard' | 'rounded';
  onAddToCart: () => void;
  onWhatsApp: () => void;
}

/**
 * Renders the add-to-cart and WhatsApp purchase CTA pair for both desktop and mobile fixed bar layouts.
 */
export function ProductPagePurchaseActions({
  variant,
  buttonStyle,
  onAddToCart,
  onWhatsApp,
}: ProductPagePurchaseActionsProps) {
  const isMobileBar = variant === 'mobile-bar';

  return (
    <div
      className={
        isMobileBar
          ? 'fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-gray-200 p-3.5 flex gap-2.5 lg:hidden shadow-[0_-4px_25px_rgba(0,0,0,0.12)]'
          : 'hidden lg:flex flex-col xl:flex-row gap-3 pt-2'
      }
    >
      <Button
        onClick={onAddToCart}
        size="lg"
        className={cn(
          'flex-1 !h-14 py-4 bg-primary hover:bg-primary/90 text-white font-extrabold gap-2 transition-all active:scale-[0.98]',
          isMobileBar ? 'text-xs sm:text-sm shadow-sm' : 'text-sm sm:text-base shadow-md',
          productCardStyleClasses.button_style[buttonStyle]
        )}
      >
        <ShoppingCart className={cn('shrink-0', isMobileBar ? 'h-4.5 w-4.5' : 'h-5 w-5')} />
        Adicionar ao Carrinho
      </Button>
      <Button
        onClick={onWhatsApp}
        size="lg"
        className={cn(
          'flex-1 !h-14 py-4 bg-[#25D366] hover:bg-[#25D366]/90 text-white font-extrabold gap-2 shadow-md shadow-green-600/20 transition-all active:scale-[0.98]',
          isMobileBar ? 'text-xs sm:text-sm' : 'text-sm sm:text-base',
          productCardStyleClasses.button_style[buttonStyle]
        )}
      >
        <WhatsAppIcon className={cn('shrink-0', isMobileBar ? 'h-4.5 w-4.5' : 'h-5 w-5')} />
        {isMobileBar ? 'Fazer Pedido' : 'Fazer Pedido pelo WhatsApp'}
      </Button>
    </div>
  );
}
