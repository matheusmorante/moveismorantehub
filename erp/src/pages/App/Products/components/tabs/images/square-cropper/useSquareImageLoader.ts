import { useEffect, useState } from 'react';
import { buildImageFetchCandidates } from '@/pages/utils/images/imageFetchCandidates';

/** Carrega a imagem candidata em blob ou fallback direto, com cancelamento por timeout e desmontagem. */
export function useSquareImageLoader(imageUrl: string) {
  const [imageSrc, setImageSrc] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<boolean>(false);

  useEffect(() => {
    setLoadError(false);
    setLoading(true);

    let isEffectActive = true;
    let expired = false;
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      expired = true;
      controller.abort();
      if (isEffectActive) {
        setLoading(false);
        setLoadError(true);
      }
    }, 15_000);
    const current = () => isEffectActive && !expired;
    let objectUrl = '';

    async function prepareImage() {
      if (!imageUrl) {
        setLoading(false);
        setLoadError(true);
        return;
      }
      if (imageUrl.startsWith('data:') || imageUrl.startsWith('blob:')) {
        setImageSrc(imageUrl);
        setLoading(false);
        return;
      }
      for (const url of buildImageFetchCandidates(imageUrl, true)) {
        if (!current()) return;
        try {
          const res = await fetch(url, { signal: controller.signal });
          if (res.ok) {
            const blob = await res.blob();
            if (!current()) return;
            objectUrl = URL.createObjectURL(blob);
            setImageSrc(objectUrl);
            setLoading(false);
            return;
          }
        } catch {
          // Tenta a próxima URL da lista
        }
      }
      if (!current()) return;
      setImageSrc(imageUrl);
      setLoading(false);
    }

    void prepareImage()
      .catch(() => {
        if (current()) {
          setLoading(false);
          setLoadError(true);
        }
      })
      .finally(() => clearTimeout(timeout));

    return () => {
      isEffectActive = false;
      clearTimeout(timeout);
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [imageUrl]);

  return { imageSrc, loading, loadError };
}
