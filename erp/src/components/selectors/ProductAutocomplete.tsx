import React from 'react';
import { useProductAutocomplete } from '../hooks/useProductAutocomplete';
import { PRODUCT_AUTOCOMPLETE_MAX_SUGGESTIONS } from '../../../../shared-utils/productAutocompleteFormSchema';
import type { ProductAutocompleteProps } from './product-autocomplete/productAutocompleteTypes';
import { ProductAutocompleteAiSuggestionBar } from './product-autocomplete/ProductAutocompleteAiSuggestionBar';
import { ProductAutocompleteDropdown } from './product-autocomplete/ProductAutocompleteDropdown';

export type { ProductAutocompleteProps } from './product-autocomplete/productAutocompleteTypes';

const ProductAutocomplete: React.FC<ProductAutocompleteProps> = ({
  onSelect,
  onChange,
  onBlur,
  title,
  autoFocus = false,
  preventBlurOnSelect = false,
  inputAriaLabel,
  onSearch,
  onCreateNew,
  isSelected = false,
  multiline = false,
  isTemporary = false,
  inputEndAdornment,
  isAiSuggestion = false,
  onAcceptSuggestion,
  onRejectSuggestion,
  value = '',
  placeholder = 'Digite o nome ou código do produto...',
  className = '',
  inputClassName,
  supplierId,
  onlyName = false,
  variationsOnly = false,
  compositionsOnly = false,
  excludeCombos = false,
  parentsOnly = false,
  productsOnly = false,
  includeCompositions = false,
  includeDeactivated = false,
  includeTrashEligibility = false,
  filterCombosOnServer = false,
  compactComponentProjection = false,
  compactSalesOrderProjection = false,
  allowedProductKinds,
  excludedProductLinks,
  products: localProducts,
  clearOnSelect = false,
  disabled = false,
  isLoadingSuggestions = false,
  onEditClick,
  maxSuggestions = PRODUCT_AUTOCOMPLETE_MAX_SUGGESTIONS,
}) => {
  const {
    query,
    setQuery,
    handleQueryChange,
    suggestions,
    isLoading,
    showSuggestions,
    setShowSuggestions,
    wrapperRef,
    searchError,
    retrySearch,
    isCurrentSuggestion,
  } = useProductAutocomplete({
    value,
    supplierId,
    parentsOnly,
    productsOnly,
    includeCompositions,
    variationsOnly,
    compositionsOnly,
    includeDeactivated,
    includeTrashEligibility,
    filterCombosOnServer,
    compactComponentProjection,
    compactSalesOrderProjection,
    allowedProductKinds,
    excludedProductLinks,
    localProducts,
    excludeCombos,
    disabled,
    isSelected,
    onChange: (v) => {
      if (onChange) onChange(v);
    },
  });
  const multilineInputRef = React.useRef<HTMLTextAreaElement>(null);
  const suggestionListRef = React.useRef<HTMLDivElement>(null);
  const closeSuggestions = React.useCallback(() => setShowSuggestions(false), [setShowSuggestions]);

  const selectedInputStyle: React.CSSProperties | undefined = isSelected
    ? {
        borderTopWidth: 0,
        borderLeftWidth: 0,
        borderRightWidth: 0,
        borderBottomWidth: 2,
        borderBottomStyle: 'solid',
        borderBottomColor: '#10b981',
        borderRadius: 0,
        boxShadow: 'none',
      }
    : undefined;
  const selectedInputClasses = isSelected
    ? `${inputEndAdornment ? 'pr-14' : 'pr-9'} !text-slate-900 dark:!text-slate-100 focus:!border-emerald-600`
    : '';
  const stateClasses = isAiSuggestion
    ? 'border-amber-400 text-amber-950 dark:text-amber-100 focus:border-amber-500 bg-amber-50/20 dark:bg-amber-950/20 rounded-t-lg'
    : isTemporary
      ? 'border-amber-400 text-amber-950 dark:text-amber-100 focus:border-amber-500'
      : isSelected
        ? 'border-emerald-500 text-slate-900 dark:text-slate-100 font-semibold focus:border-emerald-600 pr-9'
        : 'border-slate-200 dark:border-slate-800 focus:border-blue-600 dark:focus:border-blue-500';
  const resolvedBaseClassName =
    inputClassName ||
    `w-full border-b-2 bg-transparent px-3 py-2 text-sm font-medium outline-none transition-colors ${stateClasses} ${disabled ? 'opacity-60 cursor-not-allowed' : ''} ${className}`;
  const adornmentPrefix = inputEndAdornment ? 'pr-10 ' : '';

  const sharedFieldProps = {
    autoFocus,
    'aria-busy': isLoadingSuggestions,
    'aria-label': inputAriaLabel,
    title,
    disabled,
    value: query || '',
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      handleQueryChange(e.target.value),
    onBlur,
    onFocus: () => setShowSuggestions(!isSelected && query.trim().length > 0),
    placeholder,
    style: selectedInputStyle,
  };

  React.useLayoutEffect(() => {
    if (!multiline) return;
    const input = multilineInputRef.current;
    if (!input) return;

    const fitHeight = () => {
      input.style.height = 'auto';
      const style = window.getComputedStyle(input);
      const borders = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
      input.style.height = `${input.scrollHeight + borders}px`;
    };
    fitHeight();

    const observer =
      input.parentElement && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(fitHeight)
        : null;
    if (observer && input.parentElement) observer.observe(input.parentElement);
    return () => observer?.disconnect();
  }, [multiline, query]);

  const statusAdornment = inputEndAdornment ? (
    <div className="absolute right-2 top-1/2 -translate-y-1/2">{inputEndAdornment}</div>
  ) : isLoadingSuggestions ? (
    <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 text-amber-600 dark:text-amber-400">
      <i className="bi bi-arrow-repeat animate-spin text-sm" />
    </div>
  ) : isLoading ? (
    <div className="absolute right-3 top-1/2 -translate-y-1/2">
      <i className="bi bi-arrow-repeat animate-spin text-slate-400" />
    </div>
  ) : isSelected ? (
    <div
      className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
      title="Produto vinculado ao catálogo"
    >
      <i className="bi bi-check-lg text-emerald-600 dark:text-emerald-400 text-sm" />
    </div>
  ) : isAiSuggestion ? (
    <div
      className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
      title="Sugestão de IA"
    >
      <i className="bi bi-stars text-amber-500 text-sm animate-pulse" />
    </div>
  ) : null;

  return (
    <div
      ref={wrapperRef}
      className={`relative ${className}`}
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (
          next instanceof Node &&
          !event.currentTarget.contains(next) &&
          !suggestionListRef.current?.contains(next)
        ) {
          closeSuggestions();
        }
      }}
    >
      {searchError && (
        <p role="alert" className="text-xs text-red-600">
          {searchError}{' '}
          <button type="button" disabled={disabled || isLoading} onClick={retrySearch}>
            Tentar buscar novamente
          </button>
        </p>
      )}
      <div className="flex gap-1.5">
        <div className="relative flex-1">
          {multiline ? (
            <textarea
              ref={multilineInputRef}
              rows={1}
              wrap="soft"
              aria-multiline="true"
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.preventDefault();
              }}
              className={`${adornmentPrefix}${resolvedBaseClassName} resize-none overflow-hidden leading-4 ${selectedInputClasses}`}
              {...sharedFieldProps}
            />
          ) : (
            <input
              type="text"
              autoComplete="off"
              className={`${adornmentPrefix}${
                inputClassName || `${resolvedBaseClassName} ${selectedInputClasses}`
              }`}
              {...sharedFieldProps}
            />
          )}

          {/* Faixa amarela animada passando no input durante o processamento */}
          {isLoadingSuggestions && (
            <div className="absolute inset-x-0 bottom-0 h-[2px] overflow-hidden rounded-b-lg pointer-events-none">
              <div className="ncm-input-shimmer absolute inset-0 w-1/2" />
            </div>
          )}

          {statusAdornment}
        </div>

        {onSearch && (
          <button
            type="button"
            onClick={onSearch}
            className="p-2 bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 border border-slate-100 dark:border-slate-700 rounded-xl hover:bg-slate-100 transition-all shadow-sm md:hidden"
            title="Busca Avançada (Lupa)"
          >
            <i className="bi bi-search" />
          </button>
        )}

        {onCreateNew && (
          <button
            type="button"
            onClick={onCreateNew}
            className="p-2 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-800 rounded-xl hover:bg-emerald-600 hover:text-white transition-all shadow-sm"
            title="Criar Novo Produto"
          >
            <i className="bi bi-plus-lg" />
          </button>
        )}
      </div>

      {isAiSuggestion && (
        <ProductAutocompleteAiSuggestionBar
          onAcceptSuggestion={onAcceptSuggestion}
          onRejectSuggestion={onRejectSuggestion}
        />
      )}

      <ProductAutocompleteDropdown
        anchorRef={wrapperRef}
        suggestionListRef={suggestionListRef}
        isOpen={showSuggestions && !disabled && !isSelected && query.trim().length > 0}
        onClose={closeSuggestions}
        query={query}
        isLoading={isLoading}
        searchError={searchError}
        suggestions={suggestions}
        maxSuggestions={maxSuggestions}
        preventBlurOnSelect={preventBlurOnSelect}
        onlyName={onlyName}
        clearOnSelect={clearOnSelect}
        isCurrentSuggestion={isCurrentSuggestion}
        onSelect={onSelect}
        onChange={onChange}
        setQuery={setQuery}
        setShowSuggestions={setShowSuggestions}
        onEditClick={onEditClick}
      />
    </div>
  );
};

export default ProductAutocomplete;
