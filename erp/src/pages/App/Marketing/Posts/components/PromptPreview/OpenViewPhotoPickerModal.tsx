import React from 'react';
import { ProductPhotoPickerModal } from './modals/ProductPhotoPickerModal';

interface OpenViewPhotoPickerModalProps {
  photos: readonly string[];
  onSelect: (url: string | null) => void;
  onClose: () => void;
}

/**
 * Compatibility wrapper around `ProductPhotoPickerModal` for selecting or clearing the secondary photo.
 */
export const OpenViewPhotoPickerModal: React.FC<OpenViewPhotoPickerModalProps> = ({
  photos,
  onSelect,
  onClose,
}) => (
  <ProductPhotoPickerModal
    title="Trocar Imagem Secundária"
    description="Selecione uma das fotos oficiais do produto para usar como imagem secundária (aberto, ângulo alternativo ou detalhe):"
    photos={photos}
    emptyMessage="Nenhuma outra foto encontrada no produto."
    accentTone="amber"
    onSelect={(url) => onSelect(url)}
    onRemove={() => onSelect(null)}
    removeLabel="Remover imagem secundária"
    onClose={onClose}
  />
);
