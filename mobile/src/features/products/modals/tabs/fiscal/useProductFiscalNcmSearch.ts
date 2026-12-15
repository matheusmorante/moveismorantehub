import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchMobileNcmCatalogEntry,
  searchMobileNcms,
} from '../../../services/mobileProductFiscalService';
import {
  fillMissingProductFiscalNcmDescription,
  updateProductFiscalNcmCode,
} from '../../../../../../../shared-utils/productFiscalNcm';

interface UseProductFiscalNcmSearchParams {
  itemType: string | undefined;
  ncmValue: string | undefined;
  setFormData: (fn: (prev: any) => any) => void;
}

/** Formata o subtítulo de NCM combinando descrição oficial e interna. */
export const formatMobileNcmSubtitle = (official?: string | null, internal?: string | null) => {
  const officialText = String(official || '').trim().replace(/^(?:[-–—]\s*)+/, '');
  const internalText = String(internal || '').trim();
  if (!officialText) return internalText;
  return internalText ? `${officialText} — ${internalText}` : officialText;
};

/**
 * Gerencia busca com debounce, lookup do catálogo NCM e preenchimento automático da descrição oficial.
 */
export function useProductFiscalNcmSearch({
  itemType,
  ncmValue,
  setFormData,
}: UseProductFiscalNcmSearchParams) {
  const [ncmSearch, setNcmSearch] = useState(String(ncmValue || ''));
  const [ncmResults, setNcmResults] = useState<any[]>([]);
  const [ncmLoading, setNcmLoading] = useState(false);
  const [ncmCatalog, setNcmCatalog] = useState<any>(null);
  const pendingManualNcmDescriptionCode = useRef<string | null>(null);

  useEffect(() => setNcmSearch(String(ncmValue || '')), [ncmValue]);

  useEffect(() => {
    const query = ncmSearch.trim();
    if (itemType === 'service') {
      setNcmResults([]);
      setNcmLoading(false);
      return;
    }
    if (query.length < 2 || /^\d{8}$/.test(query)) {
      setNcmResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setNcmLoading(true);
      try {
        const results = await searchMobileNcms(query);
        if (!cancelled) setNcmResults(results);
      } catch (error) {
        console.warn('[ProductFormFiscalTab] Falha ao pesquisar NCM:', error);
        if (!cancelled) setNcmResults([]);
      } finally {
        if (!cancelled) setNcmLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ncmSearch, itemType]);

  useEffect(() => {
    const code = String(ncmValue || '').replace(/\D/g, '');
    if (itemType === 'service' || code.length !== 8) {
      setNcmCatalog(null);
      if (itemType === 'service') pendingManualNcmDescriptionCode.current = null;
      return;
    }
    let cancelled = false;
    fetchMobileNcmCatalogEntry(code).then((entry) => {
      if (cancelled) return;
      setNcmCatalog(entry);
      if (pendingManualNcmDescriptionCode.current !== code) return;
      pendingManualNcmDescriptionCode.current = null;
      if (!entry?.official_description) return;
      setFormData((prev) => ({
        ...prev,
        fiscal: fillMissingProductFiscalNcmDescription(
          prev.fiscal || {},
          code,
          entry.official_description
        ),
      }));
    });
    return () => {
      cancelled = true;
    };
  }, [ncmValue, itemType, setFormData]);

  const setManuallyEnteredNcmCode = useCallback(
    (code: string) => {
      const cachedEntry = ncmCatalog?.code === code ? ncmCatalog : null;
      pendingManualNcmDescriptionCode.current = cachedEntry?.official_description ? null : code;
      setFormData((prev) => {
        const nextFiscal = updateProductFiscalNcmCode(prev.fiscal || {}, code);
        return {
          ...prev,
          fiscal: cachedEntry?.official_description
            ? fillMissingProductFiscalNcmDescription(
                nextFiscal,
                code,
                cachedEntry.official_description
              )
            : nextFiscal,
        };
      });
    },
    [ncmCatalog, setFormData]
  );

  const handleNcmSearchChange = useCallback(
    (value: string) => {
      setNcmSearch(value);
      const code = value.trim();
      if (/^\d{8}$/.test(code)) {
        setManuallyEnteredNcmCode(code);
        return;
      }
      pendingManualNcmDescriptionCode.current = null;
      setFormData((prev) => ({
        ...prev,
        fiscal: updateProductFiscalNcmCode(prev.fiscal || {}, code ? value : ''),
      }));
    },
    [setFormData, setManuallyEnteredNcmCode]
  );

  const selectNcmResult = useCallback(
    (result: any) => {
      pendingManualNcmDescriptionCode.current = null;
      setFormData((prev) => ({
        ...prev,
        fiscal: {
          ...updateProductFiscalNcmCode(prev.fiscal || {}, result.code),
          ncmDescription: result.official_description,
        },
      }));
      setNcmSearch(result.code);
      setNcmResults([]);
    },
    [setFormData]
  );

  return {
    ncmSearch,
    ncmResults,
    ncmLoading,
    ncmCatalog,
    handleNcmSearchChange,
    selectNcmResult,
  };
}
