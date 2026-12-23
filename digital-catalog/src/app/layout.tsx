import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Geist, Geist_Mono, Inter } from 'next/font/google';
import './globals.css';
import { Toaster } from '@/components/ui/sonner';
import { StoreDesignProvider, SiteChrome } from '@/components/layout';
import { ReactQueryProvider } from '@/lib/react-query-provider';
import { ConfirmDialogProvider } from '@/components/providers/confirm-dialog-provider';
import { CatalogVisitTracker } from '@/features/analytics/CatalogVisitTracker';
import { AnnouncementBar } from '@/features/announcement-bar';
import { getCachedStoreStyleSettings } from '@/lib/store-settings-cache';
import { getCachedCatalogMenuMetadata } from '@/lib/catalog-menu-server';

const inter = Inter({
  variable: '--font-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'Móveis Morante | Qualidade e Conforto para sua Casa',
  description:
    'Encontre os melhores móveis em Curitiba: Sofás, Colchões, Cozinhas e muito mais. Móveis Morante, tradição e confiança.',
  keywords:
    'móveis, móveis curitiba, sofás, colchões, cozinhas, quartos, móveis morante, catálogo de móveis',
  manifest: '/manifest.json',
  themeColor: '#0d1b2a',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Móveis Morante',
  },
  openGraph: {
    title: 'Móveis Morante | Catálogo Online',
    description: 'Os melhores móveis com os melhores preços.',
    images: ['/og-image.jpg'],
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [styleResult, initialCatalogMetadata] = await Promise.all([
    getCachedStoreStyleSettings().catch(() => ({ data: null, error: null })),
    getCachedCatalogMenuMetadata(),
  ]);

  return (
    <html
      lang="pt-BR"
      className={`${inter.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col font-sans overflow-x-hidden bg-background">
        <StoreDesignProvider initialData={styleResult?.data ?? null} />
        <ConfirmDialogProvider>
          <ReactQueryProvider initialCatalogMetadata={initialCatalogMetadata}>
            <Suspense fallback={null}>
              <CatalogVisitTracker />
              <SiteChrome announcementBar={<Suspense fallback={null}><AnnouncementBar /></Suspense>}>
                {children}
              </SiteChrome>
            </Suspense>
          </ReactQueryProvider>
        </ConfirmDialogProvider>
        <Toaster position="top-right" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                if (typeof window !== 'undefined') {
                  window.__NEXT_DATA__ = window.__NEXT_DATA__ || { query: {}, props: {}, page: '/' };
                }
              } catch (_) {}
              if ('serviceWorker' in navigator) {
                navigator.serviceWorker.getRegistrations().then(function(registrations) {
                  for (var i = 0; i < registrations.length; i++) {
                    registrations[i].unregister();
                  }
                });
              }
              if ('caches' in window) {
                caches.keys().then(function(names) {
                  names.forEach(function(name) {
                    caches.delete(name);
                  });
                });
              }
            `,
          }}
        />
      </body>
    </html>
  );
}
