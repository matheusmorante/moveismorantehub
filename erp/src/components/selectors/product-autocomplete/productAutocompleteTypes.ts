import React from 'react';
import type Product from '../../../pages/types/product.type';
import type { ProductKind, Variation } from '../../../pages/types/product.type';
import type { ProductAutocompleteExcludedLink } from '../productAutocompleteUtils';

export interface ProductAutocompleteProps {
  onSelect: (product: Product, variation?: Variation) => void;
  onSelectDescription?: (description: string) => void;
  onChange?: (value: string) => void;
  onBlur?: React.FocusEventHandler<HTMLInputElement | HTMLTextAreaElement>;
  title?: string;
  autoFocus?: boolean;
  preventBlurOnSelect?: boolean;
  inputAriaLabel?: string;
  onSearch?: () => void;
  onCreateNew?: () => void;
  isSelected?: boolean;
  multiline?: boolean;
  isTemporary?: boolean;
  inputEndAdornment?: React.ReactNode;
  isAiSuggestion?: boolean;
  onAcceptSuggestion?: () => void;
  onRejectSuggestion?: () => void;
  value?: string;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  supplierId?: string;
  onlyName?: boolean;
  variationsOnly?: boolean;
  compositionsOnly?: boolean;
  excludeCombos?: boolean;
  /** Limita a busca aos cadastros de produto, sem oferecer variações filhas. */
  parentsOnly?: boolean;
  /** Exibe somente itens individuais do tipo produto, ocultando serviços e composições. */
  productsOnly?: boolean;
  /** Inclui composições na busca de produtos, mantendo serviços ocultos. */
  includeCompositions?: boolean;
  /** Inclui produtos e variações desativados; variações fundidas continuam ocultas. */
  includeDeactivated?: boolean;
  /** Solicita a elegibilidade quando o consumidor usa a informação de lixeira. */
  includeTrashEligibility?: boolean;
  /** Aplica também no servidor a exclusão de combinações deste seletor. */
  filterCombosOnServer?: boolean;
  /** Usa projeção compacta exclusiva para selecionar componentes de composições. */
  compactComponentProjection?: boolean;
  /** Usa projeção compacta com os dados fiscais e comerciais necessários à venda. */
  compactSalesOrderProjection?: boolean;
  allowedProductKinds?: readonly ProductKind[];
  excludedProductLinks?: readonly ProductAutocompleteExcludedLink[];
  products?: Product[];
  clearOnSelect?: boolean;
  disabled?: boolean;
  isLoadingSuggestions?: boolean;
  onEditClick?: (product: Product, variation?: Variation) => void;
  maxSuggestions?: number;
}
