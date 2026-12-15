import { useState, type MutableRefObject } from 'react';
import { Alert } from 'react-native';
import { withTimeout } from '../../../../../../../../../shared-utils/core/withTimeout';
import * as stockService from '../../../../../../../services/stockService';
import { formatMoney } from '../../inboundCostUtils';
import type { MappingItem, Product } from '../../types';

interface UseInboundSuggestionLinkingParams {
  supplierId: string;
  isSalvadosSupplier: boolean;
  savingInFlight: MutableRefObject<boolean>;
  uncertainMappingOperation: MutableRefObject<string>;
  setErrorMessage: (message: string) => void;
  linkProduct: (item: MappingItem, product: Product) => Promise<boolean>;
}

/** Confirma preço atualizado de sugestão automática antes de vincular ao item da NF-e. */
export function useInboundSuggestionLinking({
  supplierId,
  isSalvadosSupplier,
  savingInFlight,
  uncertainMappingOperation,
  setErrorMessage,
  linkProduct,
}: UseInboundSuggestionLinkingParams) {
  const [checkingSuggestionPrice, setCheckingSuggestionPrice] = useState(false);

  const linkSuggestedProduct = async (item: MappingItem, suggestion: Product) => {
    if (isSalvadosSupplier || savingInFlight.current) return false;
    const uncertainMessage = uncertainMappingOperation.current;
    if (uncertainMessage) {
      setErrorMessage(uncertainMessage);
      return false;
    }
    if (!supplierId) {
      setErrorMessage('Confirme o fornecedor da nota antes de vincular a sugestão.');
      return false;
    }

    savingInFlight.current = true;
    setCheckingSuggestionPrice(true);
    setErrorMessage('');
    let waitingForPriceConfirmation = false;
    const releasePriceCheck = () => {
      savingInFlight.current = false;
      setCheckingSuggestionPrice(false);
    };

    try {
      const currentDetails = await withTimeout(
        stockService.fetchInboundInvoiceProductDetails(
          [{ productId: suggestion.productId, variationId: suggestion.variationId }],
          supplierId
        ),
        15_000,
        null,
        'entrada:confirmar-preco-da-sugestao'
      );
      if (!currentDetails) {
        throw new Error('Não foi possível confirmar o preço atual. Verifique a conexão e tente novamente.');
      }
      const current = currentDetails?.get(`${suggestion.productId}:${suggestion.variationId || ''}`);
      if (!current) {
        throw new Error(
          'O produto não está mais ativo ou vinculado a este fornecedor. Atualize a busca antes de vincular.'
        );
      }

      const refreshedProduct: Product = {
        ...suggestion,
        ...current,
        id: String(current.variationId || current.productId),
      };
      const referencePriceCents = Math.round(Number(suggestion.sellingPrice || 0) * 100);
      const currentPriceCents = Math.round(Number(refreshedProduct.sellingPrice || 0) * 100);
      if (referencePriceCents !== currentPriceCents) {
        Alert.alert(
          'Preço de venda atualizado',
          `${refreshedProduct.name}: o preço de referência era ${formatMoney(referencePriceCents / 100)} e agora é ${formatMoney(currentPriceCents / 100)}. Confirme para vincular com o valor atual.`,
          [
            { text: 'Cancelar', style: 'cancel', onPress: releasePriceCheck },
            {
              text: `Vincular por ${formatMoney(currentPriceCents / 100)}`,
              onPress: () => {
                releasePriceCheck();
                void linkProduct(item, refreshedProduct).catch((error: any) => {
                  setErrorMessage(error?.message || 'Não foi possível salvar o vínculo. Tente novamente.');
                });
              },
            },
          ],
          { cancelable: false }
        );
        waitingForPriceConfirmation = true;
        return false;
      }

      releasePriceCheck();
      return await linkProduct(item, refreshedProduct);
    } catch (error: any) {
      setErrorMessage(
        error?.message || 'Não foi possível confirmar o preço atual. Tente novamente antes de vincular.'
      );
      console.warn('[InboundInvoiceMappings] current suggestion price could not be confirmed', error);
      return false;
    } finally {
      if (!waitingForPriceConfirmation) releasePriceCheck();
    }
  };

  return { checkingSuggestionPrice, linkSuggestedProduct };
}
