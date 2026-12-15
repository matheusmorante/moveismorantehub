'use client';

import { SlidersHorizontal, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { CatalogFilterBadge } from '../utils/catalogFilterState';

interface ActiveFilterBadgesBarProps {
  filterBadges: CatalogFilterBadge[];
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  onClearAll: () => void;
}

export function ActiveFilterBadgesBar({
  filterBadges,
  isSidebarOpen,
  onToggleSidebar,
  onClearAll,
}: ActiveFilterBadgesBarProps) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex-1 flex items-center gap-3 bg-white border-none p-3 rounded-2xl min-w-0 overflow-hidden shadow-xs">
        <Button
          variant="outline"
          size="icon"
          onClick={onToggleSidebar}
          className={`lg:hidden h-8 w-8 rounded-full border-2 shrink-0 transition-all ${
            isSidebarOpen
              ? 'bg-primary border-primary text-white hover:bg-primary/95'
              : 'border-primary/30 text-primary hover:border-primary hover:bg-primary/5'
          }`}
          title={isSidebarOpen ? 'Fechar Filtros' : 'Abrir Filtros'}
        >
          <SlidersHorizontal className="h-4 w-4" />
        </Button>

        <div className="flex-1 overflow-x-auto overflow-y-hidden min-w-0">
          <div className="flex flex-row flex-nowrap items-center gap-2 py-0.5">
            {filterBadges.length === 0 && (
              <span className="text-xs text-muted-foreground italic whitespace-nowrap">
                Nenhum filtro aplicado
              </span>
            )}
            {filterBadges.map((badge) => (
              <Badge
                key={badge.id}
                variant="secondary"
                className="bg-white border text-gray-800 gap-1.5 py-1.5 px-3 rounded-xl font-bold text-xs shadow-sm hover:bg-gray-50 h-8 flex items-center shrink-0"
              >
                <span>{badge.label}</span>
                <button
                  onClick={badge.onRemove}
                  className="hover:text-destructive transition-colors flex items-center"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </Badge>
            ))}
          </div>
        </div>

        {filterBadges.length > 0 && (
          <button
            onClick={onClearAll}
            className="text-xs font-bold text-muted-foreground hover:text-destructive transition-colors shrink-0 pl-3 border-l border-gray-200 h-8 flex items-center whitespace-nowrap"
          >
            Limpar Tudo
          </button>
        )}
      </div>
    </div>
  );
}
