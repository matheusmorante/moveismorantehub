'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';

interface ProductPageBreadcrumbProps {
  displayTitle: string;
}

/**
 * Renders the navigation breadcrumb trail for a product detail page.
 */
export function ProductPageBreadcrumb({ displayTitle }: ProductPageBreadcrumbProps) {
  return (
    <nav className="flex items-center gap-2 text-[10px] sm:text-xs text-muted-foreground mb-6 font-bold uppercase tracking-widest">
      <Link href="/" className="hover:text-primary transition-colors">
        Início
      </Link>
      <ChevronRight className="h-3 w-3" />
      <span className="text-gray-400">Produtos</span>
      <ChevronRight className="h-3 w-3" />
      <span className="text-primary truncate max-w-[150px]">{displayTitle}</span>
    </nav>
  );
}
