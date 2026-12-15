import { X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Image as SvgImage, Rect } from 'react-native-svg';
import { flattenFormErrors, useZodForm } from '../../../../hooks/useZodForm';
import { uploadMobileProductPhoto } from '../../services/products/mobileProductPhotoService';
import { squareImageCropFormSchema } from '../../../../../../shared-utils/fileFormSchemas';
import {
  createProductImageCropSourceFormSchema,
  mobileProductPhotoUploadFormSchema,
  productImageReplacementFormSchema,
} from '../../../../../../shared-utils/productImageFormSchemas';
import { deleteTemporaryProductPhotoUri } from '../domain/productCropImageSource';
import { renderSquaredCropWebpBlob } from './crop/productSquareCropExecution';
import { useProductSquareCropController } from './crop/useProductSquareCropController';
import { ProductSquareCropControls } from './ProductSquareCropControls';
import { ProductPhotoUploadProgressBand } from './ProductPhotoUploadProgressBand';
import { styles } from './productSquareImageCropModal.styles';

interface Props {
  visible: boolean;
  imageUrl: string;
  availableImageUrls?: readonly string[];
  dark: boolean;
  onCancel: () => void;
  onConfirm: (newUrl: string) => void | Promise<void>;
}

/**
 * Interactive 1:1 square image cropper modal with Zod-validated capture and upload flow.
 */
export const ProductSquareImageCropModal: React.FC<Props> = ({
  visible,
  imageUrl,
  availableImageUrls,
  dark,
  onCancel,
  onConfirm,
}) => {
  const insets = useSafeAreaInsets();
  const [applying, setApplying] = useState(false);
  const rendererRef = useRef<Svg>(null);
  const crop = useProductSquareCropController(visible, imageUrl, applying);

  const cropForm = useZodForm(squareImageCropFormSchema, {
    image: imageUrl,
    paddingPercent: crop.paddingPercent,
    displayWidth: 0,
    displayHeight: 0,
    sourceWidth: 0,
    sourceHeight: 0,
    selection: { x: 0, y: 0, size: 0 },
  });
  const sourceFormSchema = useMemo(
    () => createProductImageCropSourceFormSchema(availableImageUrls ?? []),
    [availableImageUrls]
  );
  const sourceForm = useZodForm(sourceFormSchema, { oldUrl: '' });
  const uploadForm = useZodForm(mobileProductPhotoUploadFormSchema, { photos: [] });
  const replacementForm = useZodForm(productImageReplacementFormSchema, { oldUrl: '', newUrl: '' });

  const close = () => {
    if (!applying) onCancel();
  };

  const showValidationError = (errors: unknown) => {
    const messages = flattenFormErrors(errors as never);
    Alert.alert('Recorte inválido', Object.values(messages)[0] || 'Revise a área selecionada.');
  };

  const applyCrop = async () => {
    if (!crop.sourceUri || !crop.selection || !crop.rendererReady || applying || crop.loadError) return;
    setApplying(true);
    let croppedSourceUri: string | undefined;
    try {
      if (availableImageUrls) {
        const ok = await sourceForm.validateAndRun({ oldUrl: imageUrl }, (v) => v.oldUrl, showValidationError);
        if (ok === false) return;
      }

      const cropResult = await cropForm.validateAndRun(
        {
          image: crop.sourceUri,
          paddingPercent: crop.paddingPercent,
          displayWidth: crop.frame.width,
          displayHeight: crop.frame.height,
          sourceWidth: crop.sourceDimensions.width,
          sourceHeight: crop.sourceDimensions.height,
          selection: crop.selection,
        },
        async (values) => {
          const renderer = rendererRef.current;
          if (!renderer) throw new Error('A prévia do recorte ainda não está pronta.');
          const rendered = await renderSquaredCropWebpBlob({
            renderer,
            selection: values.selection,
            displayWidth: values.displayWidth,
            displayHeight: values.displayHeight,
          });
          croppedSourceUri = rendered.croppedSourceUri;

          const uploadedUrl = await uploadForm.validateAndRun(
            {
              photos: [{
                file: rendered.file,
                name: `produto-recortado-${Date.now()}.webp`,
                contentType: 'image/webp',
                sourceUri: croppedSourceUri,
              }],
            },
            async ({ photos: [photo] }) =>
              uploadMobileProductPhoto(photo.file, photo.name, photo.contentType, photo.sourceUri),
            showValidationError
          );
          if (uploadedUrl === false) return false;

          const validUrl = await replacementForm.validateAndRun(
            { oldUrl: imageUrl, newUrl: uploadedUrl },
            ({ newUrl }) => newUrl,
            showValidationError
          );
          if (validUrl === false) return false;

          if (availableImageUrls) {
            const stillCurrent = await sourceForm.validateAndRun({ oldUrl: imageUrl }, (v) => v.oldUrl, showValidationError);
            if (stillCurrent === false) return false;
          }

          await onConfirm(validUrl);
          return true;
        },
        showValidationError
      );
      if (cropResult) onCancel();
    } catch (error) {
      Alert.alert('Erro ao recortar foto', error instanceof Error ? error.message : 'Tente novamente.');
    } finally {
      if (croppedSourceUri) await deleteTemporaryProductPhotoUri(croppedSourceUri);
      setApplying(false);
    }
  };

  const applyDisabled = crop.loading || !crop.rendererReady || Boolean(crop.loadError) || !crop.selection || applying;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <View style={[styles.overlay, { paddingTop: Math.max(insets.top, 24), paddingBottom: Math.max(insets.bottom, 24) }]}>
        <View style={[styles.card, dark && styles.darkCard]}>
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={[styles.title, dark && styles.lightText]}>Recortar foto (1:1)</Text>
              <Text style={[styles.helper, dark && styles.dimText]}>
                Arraste o quadrado e ajuste o tamanho antes de salvar.
              </Text>
            </View>
            <TouchableOpacity onPress={close} disabled={applying} accessibilityRole="button" accessibilityLabel="Fechar recorte" style={styles.closeButton}>
              <X size={20} color={dark ? '#cbd5e1' : '#475569'} />
            </TouchableOpacity>
          </View>

          {crop.loading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator color="#2563eb" />
              <Text style={[styles.helper, dark && styles.dimText]}>Carregando foto…</Text>
            </View>
          ) : crop.loadError ? (
            <View style={styles.loadingBox}>
              <Text style={[styles.errorText, dark && styles.errorTextDark]}>{crop.loadError}</Text>
            </View>
          ) : (
            <>
              <View
                onLayout={(event) => crop.setFrame({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}
                style={styles.preview}
              >
                {crop.sourceUri && crop.imageRect.width > 0 && crop.imageRect.height > 0 ? (
                  <Svg ref={rendererRef} width={crop.frame.width} height={crop.frame.height} viewBox={`0 0 ${crop.frame.width} ${crop.frame.height}`} style={styles.stage}>
                    <Rect x={0} y={0} width={crop.frame.width} height={crop.frame.height} fill="#ffffff" />
                    <SvgImage href={crop.sourceUri} x={crop.imageRect.x} y={crop.imageRect.y} width={crop.imageRect.width} height={crop.imageRect.height} preserveAspectRatio="xMidYMid meet" onLoad={() => crop.setRendererReady(true)} />
                  </Svg>
                ) : null}
                {crop.selection ? (
                  <View {...crop.panResponder.panHandlers} style={[styles.selection, { left: crop.selection.x, top: crop.selection.y, width: crop.selection.size, height: crop.selection.size }]}>
                    <View style={styles.ruleVertical} pointerEvents="none" />
                    <View style={styles.ruleHorizontal} pointerEvents="none" />
                    <Text style={styles.selectionHint} pointerEvents="none">MOVER</Text>
                  </View>
                ) : null}
                {!crop.rendererReady ? (
                  <View pointerEvents="none" style={styles.rendererLoading}>
                    <ActivityIndicator color="#2563eb" />
                    <Text style={styles.helper}>Preparando prévia…</Text>
                  </View>
                ) : null}
                {applying ? (
                  <View pointerEvents="none" style={styles.uploadProgressOverlay} accessibilityRole="progressbar" accessibilityLabel="Preparando e enviando foto recortada">
                    <ProductPhotoUploadProgressBand onImage />
                  </View>
                ) : null}
              </View>
              <ProductSquareCropControls
                dark={dark}
                selectionSize={crop.selection?.size ?? null}
                paddingPercent={crop.paddingPercent}
                applying={applying}
                onResizeSelection={crop.changeSelectionSize}
                onChangePadding={crop.changePaddingPercent}
                onCenterSelection={crop.resetSelection}
              />
            </>
          )}

          <View style={styles.footer}>
            <TouchableOpacity onPress={close} disabled={applying} style={[styles.footerButton, styles.cancelButton, dark && styles.darkCancelButton]}>
              <Text style={[styles.cancelText, dark && styles.lightText]}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => void applyCrop()} disabled={applyDisabled} accessibilityRole="button" accessibilityLabel="Aplicar recorte da foto" style={[styles.footerButton, styles.applyButton, applyDisabled && styles.disabledButton]}>
              <Text style={styles.applyText}>{applying ? 'Processando…' : 'Aplicar recorte'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};
