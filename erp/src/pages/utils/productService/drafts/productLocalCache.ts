import type Product from '../../../types/product.type';

export const LOCAL_STORAGE_KEY = 'local_products';

/** Lê os produtos do cache local (`localStorage`). */
export const getLocalProducts = (): Product[] => {
  if (typeof localStorage === 'undefined') return [];
  const data = localStorage.getItem(LOCAL_STORAGE_KEY);
  if (!data) return [];
  try {
    return JSON.parse(data);
  } catch (e) {
    console.error('Erro ao ler produtos locais:', e);
    return [];
  }
};

/** Grava os produtos no `localStorage`. */
export const saveLocalProducts = (products: Product[]) => {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(products));
};

export type SubscriptionCallback = (products: Product[]) => void;
const subscribers = new Set<{ callback: SubscriptionCallback; includeDeleted: boolean }>();

/**
 * Notifica assinantes locais evitando `JSON.parse` redundante quando não há listeners ativos
 * ou quando a lista em memória recém-persistida já está disponível.
 */
export const notifySubscribers = (productsSnapshot?: readonly Product[]) => {
  if (subscribers.size === 0) return;
  const products = productsSnapshot ?? getLocalProducts();
  subscribers.forEach((sub) => {
    const filtered = products.filter((p) => !p.deleted === sub.includeDeleted);
    sub.callback(filtered);
  });
};

export const subscribeToProducts = (
  callback: (products: Product[]) => void,
  includeDeleted = false,
  initializer?: () => Promise<Product[]>
) => {
  const run = async () => {
    const products: Product[] = initializer ? await initializer() : getLocalProducts();
    const filtered = products.filter((p) => !p.deleted === includeDeleted);
    callback(filtered);
  };
  void run();

  const subObj = { callback, includeDeleted };
  subscribers.add(subObj);

  return () => {
    subscribers.delete(subObj);
  };
};
