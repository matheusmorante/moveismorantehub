import { useCallback } from 'react';
import { buildMobileProductSavePayload } from '../../domain/productSavePayload';
import { getNextSequentialProductCode } from '../../services/products/mobileProductCodeService';
import {
  createMobileProductOperationUuid,
  type UseMobileProductDraftAutoSaveParams,
} from './mobileDraftAutoSaveHelpers';

type PayloadBuilderParams = Pick<
  UseMobileProductDraftAutoSaveParams,
  | 'product'
  | 'setFormDataRaw'
  | 'saveOperationIdRef'
  | 'saveRequestedAtRef'
  | 'clientProductIdRef'
  | 'clientProductCodeRef'
  | 'serverProductIdRef'
  | 'serverProductVersionRef'
>;

/** Gerencia geração idempotente de chave de operação e montagem do payload móvel. */
export function useMobileProductAutoSavePayload({
  product,
  setFormDataRaw,
  saveOperationIdRef,
  saveRequestedAtRef,
  clientProductIdRef,
  clientProductCodeRef,
  serverProductIdRef,
  serverProductVersionRef,
}: PayloadBuilderParams) {
  const getSaveOperation = useCallback(() => {
    if (!saveOperationIdRef.current) {
      saveOperationIdRef.current = createMobileProductOperationUuid();
      saveRequestedAtRef.current = new Date().toISOString();
    }
    return {
      operationId: saveOperationIdRef.current,
      saveUpdatedAt: saveRequestedAtRef.current || new Date().toISOString(),
    };
  }, [saveOperationIdRef, saveRequestedAtRef]);

  const prepareSavePayload = useCallback(
    async (validated: any, saveAsDraft: boolean) => {
      const operation = getSaveOperation();
      const productCode =
        String(validated.code || clientProductCodeRef.current || '').trim() ||
        (product?.id ? '' : await getNextSequentialProductCode());
      clientProductCodeRef.current = productCode;
      if (productCode && !validated.code) {
        setFormDataRaw((previous: any) => ({ ...previous, code: productCode }));
      }
      return buildMobileProductSavePayload({
        validated,
        product,
        productCode,
        operation,
        savedProductId: serverProductIdRef.current,
        savedProductVersion: serverProductVersionRef.current,
        clientProductId: clientProductIdRef.current,
        saveAsDraft,
      });
    },
    [
      clientProductCodeRef,
      clientProductIdRef,
      getSaveOperation,
      product,
      serverProductIdRef,
      serverProductVersionRef,
      setFormDataRaw,
    ]
  );

  return { prepareSavePayload };
}
