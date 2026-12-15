'use client';

import { ShoppingCart } from 'lucide-react';
import { WhatsAppIcon } from '@/components/icons/whatsapp-icon';
import { Button } from '@/components/ui/button';
import { CardFooter } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { productCardStyleClasses, type ProductCardStyle } from '@/lib/product-card-style';

interface ProductCardActionsProps {
  buttonStyle: ProductCardStyle['button_style'];
  onAddToCart: (event: React.MouseEvent) => void;
  onWhatsAppOrder: (event: React.MouseEvent) => void;
}

/**
 * Renders the add-to-cart and WhatsApp order CTA buttons at the bottom of a product card.
 */
export function ProductCardActions({
  buttonStyle,
  onAddToCart,
  onWhatsAppOrder,
}: ProductCardActionsProps) {
  return (
    <CardFooter className="min-w-0 p-2 pt-0 flex flex-col gap-1 border-t-0 bg-transparent mt-auto">
      <Button
        variant="outline"
        size="sm"
        className="h-auto min-h-8 w-full justify-center gap-1 whitespace-normal px-1 py-2 text-center text-[10px] leading-tight border-primary text-primary hover:bg-primary hover:text-white sm:gap-2"
        onClick={onAddToCart}
      >
        <ShoppingCart className="h-3.5 w-3.5 shrink-0" />
        Adicionar
      </Button>
      <Button
        variant="default"
        size="lg"
        className={cn(
          'h-auto min-h-10 w-full justify-center gap-1 whitespace-normal px-1 py-2 text-center text-[10px] leading-tight bg-[#25D366] hover:bg-[#128C7E] text-white border-none font-bold shadow-md hover:shadow-lg transition-all sm:gap-2 sm:text-xs',
          productCardStyleClasses.button_style[buttonStyle]
        )}
        onClick={onWhatsAppOrder}
      >
        <WhatsAppIcon className="h-4 w-4 shrink-0" />
        Fazer Pedido
      </Button>
    </CardFooter>
  );
}
