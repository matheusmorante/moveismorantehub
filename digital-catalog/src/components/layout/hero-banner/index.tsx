'use client';

import { useEffect, useState } from 'react';
import type { UseEmblaCarouselType } from 'embla-carousel-react';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '@/components/ui/carousel';

import { ResponsiveBanner } from './responsive-banner';
import type { StorefrontCarouselBanner } from '@/features/carousel-banners';

type CarouselApi = UseEmblaCarouselType[1];

interface HeroBannerProps {
  responsiveBanners?: StorefrontCarouselBanner[];
}

function CarouselControls() {
  return (
    <div className="hidden md:block">
      <CarouselPrevious className="left-4 md:left-8 bg-white/10 hover:bg-white/20 text-white border-white/20 h-10 w-10 md:h-12 md:w-12" />
      <CarouselNext className="right-4 md:right-8 bg-white/10 hover:bg-white/20 text-white border-white/20 h-10 w-10 md:h-12 md:w-12" />
    </div>
  );
}

export function HeroBanner({ responsiveBanners = [] }: HeroBannerProps) {
  const [unavailable, setUnavailable] = useState<string[]>([]);
  const [carouselApi, setCarouselApi] = useState<CarouselApi>();
  const banners = responsiveBanners
    .map((banner) => ({ banner, version: Object.values(banner.images).join(' ') }))
    .filter(({ version }) => !unavailable.includes(version));

  useEffect(() => {
    if (!carouselApi || banners.length < 2) return;

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        carouselApi.scrollNext();
      }
    }, 5_000);

    return () => window.clearInterval(interval);
  }, [carouselApi, banners.length]);

  if (banners.length === 0) return null;

  return (
    <section aria-label="Banners do catálogo" className="w-full relative group/hero overflow-hidden">
      <Carousel className="w-full" opts={{ loop: banners.length > 1 }} setApi={setCarouselApi}>
        <CarouselContent>
          {banners.map(({ banner, version }, index) => (
            <CarouselItem key={banner.id}>
              <ResponsiveBanner banner={banner} first={index === 0} onError={() => {
                setUnavailable((previous) => previous.includes(version) ? previous : [...previous, version]);
              }} />
            </CarouselItem>
          ))}
        </CarouselContent>
        {banners.length > 1 && <CarouselControls />}
      </Carousel>
    </section>
  );
}
