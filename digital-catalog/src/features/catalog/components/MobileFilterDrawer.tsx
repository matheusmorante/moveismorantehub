'use client';

import { X } from 'lucide-react';
import { FilterContent } from '@/features/products/components/filter-sidebar';
import type { CatalogFilters } from '../utils/catalogFilterState';

interface MobileFilterDrawerProps {
  isOpen: boolean;
  filters: CatalogFilters;
  onApply: (next: Partial<CatalogFilters>) => void;
  onClose: () => void;
}

export function MobileFilterDrawer({
  isOpen,
  filters,
  onApply,
  onClose,
}: MobileFilterDrawerProps) {
  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden animate-in fade-in duration-200"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <div
        className={`fixed top-0 left-0 z-50 h-full w-full sm:w-96 shadow-2xl transition-transform duration-300 ease-in-out lg:hidden ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Painel de filtros"
      >
        <div className="relative h-full w-full bg-white flex flex-col">
          <button
            onClick={onClose}
            className="absolute top-5 right-5 z-50 p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100 transition-colors"
            aria-label="Fechar painel de filtros"
          >
            <X className="h-6 w-6" />
          </button>

          <FilterContent filters={filters} onApply={onApply} onClose={onClose} />
        </div>
      </div>
    </>
  );
}
