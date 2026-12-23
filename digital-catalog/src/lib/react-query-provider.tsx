'use client';

import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { InitialCatalogMenuMetadata } from './catalog-menu-server';

export function ReactQueryProvider({
  children,
  initialCatalogMetadata,
}: {
  children: React.ReactNode;
  initialCatalogMetadata?: InitialCatalogMenuMetadata | null;
}) {
  const [queryClient] = useState(() => {
    const client = new QueryClient({
      defaultOptions: {
        queries: {
          staleTime: 3 * 60 * 1000, // 3 minutos de dados frescos no catálogo
          gcTime: 10 * 60 * 1000, // 10 minutos de retenção em cache inativo
          refetchOnWindowFocus: false, // Sem refetch em troca de janelas
          retry: 1,
        },
      },
    });

    if (initialCatalogMetadata) {
      const updatedAt = Date.now();
      client.setQueryData(['catalog-categories'], initialCatalogMetadata.categories, { updatedAt });
      client.setQueryData(
        ['catalog-category-relationships'],
        initialCatalogMetadata.relationships,
        { updatedAt }
      );
      client.setQueryData(['catalog-opportunities'], initialCatalogMetadata.opportunities, {
        updatedAt,
      });
    }

    return client;
  });

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
