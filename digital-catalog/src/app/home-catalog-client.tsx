'use client';

import { Suspense } from 'react';
import { HeroBanner } from '@/components/layout';
import { FeaturedProducts } from '@/features/products/components/featured-products';
import { ProductGrid } from '@/features/products/components/product-grid';
import { AdvantagesSection } from '@/components/sections/advantages-section';
import { FilterContent } from '@/features/products/components/filter-sidebar';
import { GoogleReviews } from '@/components/sections/google-reviews';
import { ProductFilter } from '@/features/products/components/product-filter';
import type { StorefrontCarouselBanner } from '@/features/carousel-banners';
import { useHomeCatalogFilters } from '@/features/catalog/hooks/useHomeCatalogFilters';
import { ActiveFilterBadgesBar } from '@/features/catalog/components/ActiveFilterBadgesBar';
import { MobileFilterDrawer } from '@/features/catalog/components/MobileFilterDrawer';

interface HomeCatalogProps {
  responsiveBanners: StorefrontCarouselBanner[];
}

function HomeContent({ responsiveBanners }: HomeCatalogProps) {
  const {
    categories,
    filters,
    filterBadges,
    pageTitle,
    hasActiveFilters,
    showHeroAndAdvantages,
    isSidebarOpen,
    toggleSidebar,
    closeSidebar,
    handleFilterChange,
    clearFilters,
  } = useHomeCatalogFilters();

  return (
    <div className="flex flex-col gap-0">
      {showHeroAndAdvantages && (
        <>
          <HeroBanner responsiveBanners={responsiveBanners} />
          <AdvantagesSection />
        </>
      )}

      <div
        id="produtos"
        className={`w-full px-4 md:px-8 lg:px-12 scroll-mt-36 ${!showHeroAndAdvantages ? 'pt-6' : ''}`}
      >
        <div className="space-y-6 pb-20">
          <div className="space-y-4 pb-6 mb-8 pt-4">
            <h2 className="text-2xl md:text-3xl font-black text-primary">{pageTitle}</h2>

            {showHeroAndAdvantages && <FeaturedProducts />}

            {hasActiveFilters && (
              <ProductFilter
                filters={filters}
                categories={categories}
                onFilterChange={handleFilterChange}
                isSidebarOpen={isSidebarOpen}
                onToggleSidebar={toggleSidebar}
              />
            )}

            {hasActiveFilters && (
              <ActiveFilterBadgesBar
                filterBadges={filterBadges}
                isSidebarOpen={isSidebarOpen}
                onToggleSidebar={toggleSidebar}
                onClearAll={clearFilters}
              />
            )}
          </div>

          <div className="flex gap-8 items-start relative">
            {hasActiveFilters && (
              <aside className="hidden lg:block w-72 xl:w-80 shrink-0 self-start">
                <FilterContent filters={filters} onApply={handleFilterChange} />
              </aside>
            )}

            <div className="flex-1 min-w-0">
              <ProductGrid filters={{ ...filters, sortBy: filters.sortBy }} />
            </div>
          </div>
        </div>
      </div>

      <GoogleReviews />

      {hasActiveFilters && (
        <MobileFilterDrawer
          isOpen={isSidebarOpen}
          filters={filters}
          onApply={handleFilterChange}
          onClose={closeSidebar}
        />
      )}
    </div>
  );
}

export default function HomeCatalogClient({ responsiveBanners }: HomeCatalogProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gray-50 flex items-center justify-center font-bold text-primary animate-pulse">
          Carregando...
        </div>
      }
    >
      <HomeContent responsiveBanners={responsiveBanners} />
    </Suspense>
  );
}
