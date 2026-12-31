import type React from 'react';
import {
  formatGalleryPhotoCount,
  type ProductGalleryCollection,
} from '../../../../../../../../shared-utils/productGalleryCollections';

interface ProductGalleryCollectionCardsProps {
  readonly collections: readonly ProductGalleryCollection[];
  readonly onSelectCollection: (collectionId: string) => void;
}

/**
 * Grid of gallery collection cards shown for products with multiple variations:
 * "Todos" first, followed by one card per variation.
 */
export const ProductGalleryCollectionCards: React.FC<ProductGalleryCollectionCardsProps> = ({
  collections,
  onSelectCollection,
}) => (
  <div
    className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4 select-none min-w-0 w-full"
    aria-label="Coleções da galeria"
  >
    {collections.map((collection) => {
      const countLabel = formatGalleryPhotoCount(collection.images.length);
      const isAll = collection.kind === 'all';

      return (
        <button
          key={collection.id}
          type="button"
          onClick={() => onSelectCollection(collection.id)}
          aria-label={`Abrir coleção ${collection.label} (${countLabel})`}
          className="group flex flex-col gap-2 text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 min-w-0"
        >
          <div className="relative aspect-square w-full overflow-hidden rounded-none border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm transition-all group-hover:border-purple-500 group-hover:shadow-md">
            {collection.coverUrl ? (
              <img
                src={collection.coverUrl}
                alt={`Capa da coleção ${collection.label}`}
                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105 pointer-events-none"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-slate-400 dark:text-slate-500 bg-slate-50 dark:bg-slate-900/80">
                <i
                  className={`bi ${isAll ? 'bi-images' : 'bi-image'} text-3xl`}
                  aria-hidden="true"
                />
                <span className="text-[9px] font-black uppercase tracking-widest">
                  Sem fotos
                </span>
              </div>
            )}
          </div>

          <div className="min-w-0 px-0.5">
            <span className="block text-xs font-bold text-slate-800 dark:text-slate-100 leading-snug line-clamp-2 break-words group-hover:text-purple-700 dark:group-hover:text-purple-300 transition-colors">
              {collection.label}
            </span>
            <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
              {countLabel}
            </span>
          </div>
        </button>
      );
    })}
  </div>
);

interface ProductGalleryBackCardProps {
  readonly onBack: () => void;
}

/** Square gallery tile acting as the first slot inside an opened collection to return to all collections. */
export const ProductGalleryBackCard: React.FC<ProductGalleryBackCardProps> = ({ onBack }) => (
  <button
    type="button"
    onClick={onBack}
    aria-label="Voltar para coleções"
    title="Voltar para coleções"
    className="group aspect-square w-full bg-white dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 rounded-none flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-purple-500 hover:bg-purple-50/30 dark:hover:bg-purple-950/30 transition-all shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
  >
    <i
      className="bi bi-arrow-left text-2xl text-slate-700 dark:text-slate-200 group-hover:text-purple-600 dark:group-hover:text-purple-400 group-hover:-translate-x-1 transition-all"
      aria-hidden="true"
    />
    <span className="text-[10px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-300 group-hover:text-purple-700 dark:group-hover:text-purple-300">
      Voltar
    </span>
  </button>
);
