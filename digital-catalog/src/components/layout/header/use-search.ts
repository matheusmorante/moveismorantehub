'use client';

import { useState, useEffect, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import { submittedSearchFormSchema } from '@/shared-utils/lookupFormSchemas';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { catalogCategoriesQuery } from '@/lib/catalog-menu-queries';
import { withAbortTimeout } from '../../../../../shared-utils/core/withAbortTimeout';
import {
  isCatalogSearchLongEnough,
  MAX_PRODUCT_SEARCH_SUGGESTIONS,
} from '@/features/products/product-search-suggestions';

export function useSearch() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const currentSearchParam = searchParams?.get('search') || '';

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState(currentSearchParam);
  const form = useZodForm(submittedSearchFormSchema, { search: query });
  const { validateValues } = useZodForm(submittedSearchFormSchema, { search: query });
  const inputRef = useRef<HTMLInputElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(currentSearchParam);
  }, [currentSearchParam]);

  // Sugestões
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [suggestions, setSuggestions] = useState<{
    environments: any[];
    categories: any[];
    products: any[];
  }>({ environments: [], categories: [], products: [] });

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  // Fecha sugestões ao clicar fora do container de busca
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Normalização de texto sem acentos, sem hífens e minúsculo
  const normalizeText = (str: string) => {
    if (!str) return '';
    return str
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[-_/]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  };

  // Caching local de categorias para busca instantânea sem acento
  const { data: allDbCategories = [] } = useQuery(catalogCategoriesQuery);

  // Busca sugestões em tempo real ao digitar (Debounce)
  useEffect(() => {
    const trimmed = query.trim();
    if (!isOpen || !isCatalogSearchLongEnough(trimmed)) {
      setSuggestions({ environments: [], categories: [], products: [] });
      setShowSuggestions(false);
      return;
    }

    setLoadingSuggestions(true);
    setShowSuggestions(true);
    let isCurrent = true;
    const abortController = new AbortController();

    const timer = setTimeout(async () => {
      try {
        const values = await validateValues({ search: trimmed });
        if (!values || !isCurrent) return;
        const cleanQuery = normalizeText(values.search);
        const queryTokens = cleanQuery.split(' ').filter((token) => token.length >= 2);

        const getSynonyms = (token: string): string[] => {
          if (/^(roupa|roupas|guarda|roupeiro|roupeiros)$/.test(token)) {
            return ['roupa', 'roupas', 'guarda', 'roupeiro', 'roupeiros'];
          }
          if (/^(sofa|sofas|estofado|estofados)$/.test(token)) {
            return ['sofa', 'sofas', 'estofado', 'estofados'];
          }
          if (/^(colchao|colchoes|espuma|molas)$/.test(token)) {
            return ['colchao', 'colchoes'];
          }
          if (/^(cama|camas|box|sommier)$/.test(token)) {
            return ['cama', 'camas', 'box'];
          }
          if (/^(mesa|mesas)$/.test(token)) {
            return ['mesa', 'mesas'];
          }
          if (/^(painel|paineis|rack|racks)$/.test(token)) {
            return ['painel', 'paineis', 'rack', 'racks'];
          }
          return [token];
        };

        // 1. Filtrar Ambientes e Categorias localmente (insensível a acentos e hífens)
        const matched = allDbCategories.filter((c) => {
          const cleanCatName = normalizeText(c.name);
          return queryTokens.every((token) => {
            const synonyms = getSynonyms(token);
            return synonyms.some((syn) => cleanCatName.includes(syn));
          });
        });
        const environments = matched.filter((c) => c.type === 'environment').slice(0, 5);
        const categories = matched.filter((c) => c.type === 'category').slice(0, 5);

        // Sugestões usam uma única RPC compacta (1 round-trip ao Supabase), com cache curto e cancelamento em voo.
        const products = await queryClient.fetchQuery({
          queryKey: ['catalog-search-suggestions', cleanQuery],
          staleTime: 2 * 60 * 1000,
          gcTime: 10 * 60 * 1000,
          queryFn: async () => {
            const { data, error: prodErr } = await withAbortTimeout(
              supabase.rpc('search_catalog_suggestions_compact', {
                p_search: values.search,
                p_limit: MAX_PRODUCT_SEARCH_SUGGESTIONS,
              }),
              'catalogo:busca-sugestoes',
              15_000,
              abortController.signal
            );
            if (prodErr) throw prodErr;
            return Array.isArray(data) ? data : [];
          },
        });

        if (isCurrent) {
          setSuggestions({
            environments,
            categories,
            products,
          });
        }
      } catch (err) {
        if (isCurrent && !abortController.signal.aborted) {
          console.error('Erro ao buscar sugestões:', err);
        }
      } finally {
        if (isCurrent) setLoadingSuggestions(false);
      }
    }, 300);

    return () => {
      isCurrent = false;
      abortController.abort();
      clearTimeout(timer);
    };
  }, [isOpen, query, allDbCategories, validateValues, queryClient]);

  const submit = form.submit(({ search }) => {
    // Reseta filtros de ambiente e categoria anteriores para busca ampla
    router.push(`/?search=${encodeURIComponent(search)}`);
    setIsOpen(false);
    setShowSuggestions(false);
  }, (errors) => toast.error(Object.values(flattenFormErrors(errors))[0]));

  function close() {
    setIsOpen(false);
    setQuery('');
    setShowSuggestions(false);
  }

  return {
    isOpen,
    setIsOpen,
    query,
    setQuery,
    inputRef,
    searchContainerRef,
    submit,
    close,
    showSuggestions,
    setShowSuggestions,
    loadingSuggestions,
    suggestions,
  };
}
