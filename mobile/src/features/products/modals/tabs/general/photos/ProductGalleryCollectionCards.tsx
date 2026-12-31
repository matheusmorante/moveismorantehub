import { ArrowLeft, Image as ImageIcon, Images } from 'lucide-react-native';
import type React from 'react';
import { Image, Text, TouchableOpacity, View } from 'react-native';
import {
  formatGalleryPhotoCount,
  type ProductGalleryCollection,
} from '../../../../../../../../shared-utils/productGalleryCollections';
import { styles } from '../productFormPhotosTab.styles';

interface ProductGalleryCollectionCardsProps {
  readonly collections: readonly ProductGalleryCollection[];
  readonly dark: boolean;
  readonly onSelectCollection: (collectionId: string) => void;
}

/**
 * Grid of gallery collection cards shown in the mobile app for products with multiple variations:
 * "Todos" first, followed by one card per variation.
 */
export const ProductGalleryCollectionCards: React.FC<ProductGalleryCollectionCardsProps> = ({
  collections,
  dark,
  onSelectCollection,
}) => (
  <View style={styles.grid} accessibilityLabel="Coleções da galeria">
    {collections.map((collection) => {
      const countLabel = formatGalleryPhotoCount(collection.images.length);
      const isAll = collection.kind === 'all';

      return (
        <TouchableOpacity
          key={collection.id}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={`Abrir coleção ${collection.label} (${countLabel})`}
          onPress={() => onSelectCollection(collection.id)}
          style={styles.collectionCard}
        >
          <View style={[styles.collectionCover, dark && styles.darkCard]}>
            {collection.coverUrl ? (
              <Image
                source={{ uri: collection.coverUrl }}
                style={styles.photoImg}
                resizeMode="cover"
              />
            ) : (
              <View style={[styles.collectionEmptyCover, dark && styles.darkCollectionEmptyCover]}>
                {isAll ? (
                  <Images size={28} color={dark ? '#64748b' : '#94a3b8'} />
                ) : (
                  <ImageIcon size={28} color={dark ? '#64748b' : '#94a3b8'} />
                )}
                <Text style={[styles.collectionEmptyText, dark && styles.collectionEmptyTextDark]}>
                  SEM FOTOS
                </Text>
              </View>
            )}
          </View>
          <View style={styles.collectionMeta}>
            <Text
              numberOfLines={2}
              style={[styles.collectionTitle, dark && styles.lightText]}
            >
              {collection.label}
            </Text>
            <Text style={[styles.collectionCount, dark && styles.collectionCountDark]}>
              {countLabel}
            </Text>
          </View>
        </TouchableOpacity>
      );
    })}
  </View>
);

interface ProductGalleryBackCardProps {
  readonly dark: boolean;
  readonly onBack: () => void;
}

/** Square gallery card used as the first item inside an opened collection to return to all collections. */
export const ProductGalleryBackCard: React.FC<ProductGalleryBackCardProps> = ({ dark, onBack }) => (
  <TouchableOpacity
    activeOpacity={0.8}
    accessibilityRole="button"
    accessibilityLabel="Voltar para coleções"
    onPress={onBack}
    style={[styles.backCard, dark && styles.darkBackCard]}
  >
    <ArrowLeft size={24} color={dark ? '#e2e8f0' : '#334155'} />
    <Text style={[styles.backCardText, dark && styles.lightText]}>VOLTAR</Text>
  </TouchableOpacity>
);
