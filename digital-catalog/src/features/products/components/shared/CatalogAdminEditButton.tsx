'use client';

import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface CatalogAdminEditButtonProps {
  onClick: (event: React.MouseEvent) => void;
  variant: 'card-overlay' | 'page-header';
  className?: string;
}

/**
 * Quick-edit pencil button shown only when an administrator has admin mode enabled.
 */
export function CatalogAdminEditButton({
  onClick,
  variant,
  className,
}: CatalogAdminEditButtonProps) {
  if (variant === 'page-header') {
    return (
      <Button
        onClick={onClick}
        variant="outline"
        size="icon"
        className={cn(
          'absolute top-0 right-0 border-amber-500 text-amber-600 hover:bg-amber-50 rounded-full h-9 w-9 shadow-sm',
          className
        )}
        title="Editar Produto"
      >
        <Pencil className="h-4 w-4" />
      </Button>
    );
  }

  return (
    <button
      onClick={onClick}
      className={cn(
        'absolute right-2 bg-amber-500 text-white p-2 rounded-full shadow-lg hover:bg-amber-600 transition-all z-20 hover:scale-110 opacity-0 group-hover:opacity-100',
        className
      )}
      title="Editar Produto"
    >
      <Pencil className="h-4 w-4" />
    </button>
  );
}
