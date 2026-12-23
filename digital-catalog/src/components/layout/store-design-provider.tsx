'use client';

import { useEffect } from 'react';
import {
  getCachedStoreStyleSettings,
  seedStoreStyleSettings,
} from '@/lib/store-settings-cache';

const fallback = {
  primary_color: '#173f7a',
  accent_color: '#f4c430',
  background_color: '#ffffff',
  hero_overlay: 'dark',
};

const HERO_OVERLAYS = {
  soft: 'rgb(15 23 42 / 0.55)',
  dark: 'rgb(0 0 0 / 0.80)',
  vibrant: 'rgb(79 18 0 / 0.72)',
} as const;

function applyDesignVariables(data: Record<string, any> | null | undefined) {
  const design = { ...fallback, ...data };
  const root = document.documentElement;
  root.style.setProperty('--primary', design.primary_color);
  root.style.setProperty('--accent', design.accent_color);
  root.style.setProperty('--background', design.background_color);
  root.style.setProperty(
    '--hero-overlay',
    HERO_OVERLAYS[design.hero_overlay as keyof typeof HERO_OVERLAYS] || HERO_OVERLAYS.dark
  );
}

export function StoreDesignProvider({
  initialData,
}: {
  initialData?: Record<string, any> | null;
}) {
  useEffect(() => {
    if (initialData) {
      seedStoreStyleSettings(initialData);
      applyDesignVariables(initialData);
      return;
    }

    let cancelled = false;
    async function applyStoreDesign() {
      const { data } = await getCachedStoreStyleSettings();
      if (!cancelled) applyDesignVariables(data);
    }

    void applyStoreDesign();
    return () => {
      cancelled = true;
    };
  }, [initialData]);

  return null;
}
