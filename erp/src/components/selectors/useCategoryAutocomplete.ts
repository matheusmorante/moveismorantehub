import { useEffect, useState, type RefObject } from 'react';
import {
  fetchSelectedCategoryNodesByIds,
  searchCategoryAutocompleteNodes,
  type CategoryAutocompleteFilter,
  type CategoryNode,
} from '../../services/products/categorySearchService';

const SEARCH_DEBOUNCE_MS = 300;
const MIN_QUERY_LENGTH = 3;

interface UseCategoryAutocompleteParams {
  selectedIds: string[];
  filter: CategoryAutocompleteFilter;
  wrapperRef: RefObject<HTMLDivElement | null>;
  onSelect: (category: CategoryNode) => void;
}

/** Gerencia debounce, mínimo de 3 caracteres, hidratação de chips e busca segura de categorias. */
export const useCategoryAutocomplete = ({
  selectedIds,
  filter,
  wrapperRef,
  onSelect,
}: UseCategoryAutocompleteParams) => {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [resultsQuery, setResultsQuery] = useState('');
  const [suggestions, setSuggestions] = useState<CategoryNode[]>([]);
  const [knownSelectedNodes, setKnownSelectedNodes] = useState<CategoryNode[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const selectedIdsKey = JSON.stringify(selectedIds);
  const searchReady = query.trim().length >= MIN_QUERY_LENGTH && query.trim() === debouncedQuery;

  useEffect(() => {
    const ids = JSON.parse(selectedIdsKey) as string[];
    if (ids.length === 0) {
      setKnownSelectedNodes([]);
      return;
    }

    let active = true;
    const loadSelectedNames = async () => {
      try {
        const nodes = await fetchSelectedCategoryNodesByIds(ids);
        if (active) {
          setKnownSelectedNodes(nodes);
        }
      } catch (error) {
        // Preserva rótulos já conhecidos se a consulta auxiliar estiver temporariamente indisponível.
        console.warn('[CategoryAutocomplete] Falha ao carregar categorias selecionadas:', error);
      }
    };

    void loadSelectedNames();
    return () => {
      active = false;
    };
  }, [selectedIdsKey]);

  useEffect(() => {
    const trimmedQuery = query.trim();
    if (trimmedQuery.length < MIN_QUERY_LENGTH) {
      setDebouncedQuery('');
      return;
    }

    const timeoutId = setTimeout(() => setDebouncedQuery(trimmedQuery), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timeoutId);
  }, [query]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [wrapperRef]);

  useEffect(() => {
    const trimmedQuery = debouncedQuery.trim();
    if (trimmedQuery.length < MIN_QUERY_LENGTH) {
      setSuggestions([]);
      setResultsQuery('');
      setIsLoading(false);
      return;
    }

    let active = true;
    setIsLoading(true);
    setSearchFailed(false);

    const runSearch = async () => {
      try {
        const nextSuggestions = await searchCategoryAutocompleteNodes(trimmedQuery, filter);
        if (!active) return;
        setSuggestions(nextSuggestions);
        setResultsQuery(trimmedQuery);
      } catch (error) {
        if (!active) return;
        console.warn('[CategoryAutocomplete] Erro na busca de categorias:', error);
        setSuggestions([]);
        setResultsQuery(trimmedQuery);
        setSearchFailed(true);
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void runSearch();
    return () => {
      active = false;
    };
  }, [debouncedQuery, filter]);

  const handleSelect = (category: CategoryNode) => {
    setKnownSelectedNodes((current) => [
      ...current.filter((node) => node.id !== category.id),
      category,
    ]);
    onSelect(category);
    setQuery('');
  };

  return {
    query,
    setQuery,
    debouncedQuery,
    resultsQuery,
    suggestions,
    knownSelectedNodes,
    isLoading,
    searchFailed,
    showSuggestions,
    setShowSuggestions,
    searchReady,
    handleSelect,
  };
};
