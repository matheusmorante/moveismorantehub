import { useCallback, useEffect, useRef, useState } from 'react';
import { withAbortTimeout } from '../../../../../shared-utils/core/withAbortTimeout';
import { connectivityService } from '../../../services/offline/connectivityService';
import { offlineStorageService } from '../../../services/offline/offlineStorageService';
import { supabase } from '../../../services/supabaseClient';
import type { AssemblyHandlingOption } from '../../../utils/aiSummaryHelper';

const HANDLING_OPTIONS_CACHE_KEY = 'order_handling_options_v1';

export function useAssemblyHandlingOptions(sharedHandlingOptions?: AssemblyHandlingOption[]) {
  const [loadedHandlingOptions, setLoadedHandlingOptions] = useState<AssemblyHandlingOption[]>([]);
  const [handlingOptionsRefreshing, setHandlingOptionsRefreshing] = useState(false);
  const [handlingOptionsError, setHandlingOptionsError] = useState<string | null>(null);
  const hasExternalHandlingOptions = sharedHandlingOptions !== undefined;
  const handlingOptionsRequestRef = useRef<{
    authGeneration: number;
    promise: Promise<void>;
  } | null>(null);
  const handlingOptionsAuthGenerationRef = useRef(0);
  const handlingOptionsCacheHydratedRef = useRef(false);

  const fetchSettings = useCallback(async () => {
    if (hasExternalHandlingOptions) return;
    const authGeneration = handlingOptionsAuthGenerationRef.current;
    const current = handlingOptionsRequestRef.current;
    if (current?.authGeneration === authGeneration) return current.promise;

    const promise = Promise.resolve().then(async () => {
      try {
        if (!handlingOptionsCacheHydratedRef.current) {
          let cached: { data: AssemblyHandlingOption[]; cachedAt: string } | null = null;
          try {
            cached = await offlineStorageService.getWorkingSet<AssemblyHandlingOption[]>(
              HANDLING_OPTIONS_CACHE_KEY
            );
          } catch {}
          handlingOptionsCacheHydratedRef.current = true;
          if (authGeneration !== handlingOptionsAuthGenerationRef.current) return;
          if (Array.isArray(cached?.data)) setLoadedHandlingOptions(cached.data);
        }

        if (!connectivityService.connected) return;

        setHandlingOptionsRefreshing(true);
        setHandlingOptionsError(null);
        const { data, error } = await withAbortTimeout(
          supabase
            .from('settings')
            .select('delivery:data->deliveryHandlingOptions,pickup:data->pickupHandlingOptions')
            .eq('id', 'app')
            .limit(1),
          'montagens:opcoes-manuseio',
          15_000
        );
        if (authGeneration !== handlingOptionsAuthGenerationRef.current) return;
        if (error || !data?.length) {
          setHandlingOptionsError(
            'Não foi possível atualizar as opções de manuseio. Tente atualizar novamente.'
          );
          return;
        }

        const settings = data[0] as {
          delivery?: AssemblyHandlingOption[];
          pickup?: AssemblyHandlingOption[];
        };
        const opts = [
          ...(Array.isArray(settings.delivery) ? settings.delivery : []),
          ...(Array.isArray(settings.pickup) ? settings.pickup : []),
        ];
        setLoadedHandlingOptions(opts);
        handlingOptionsCacheHydratedRef.current = true;
        await offlineStorageService
          .cacheWorkingSet(HANDLING_OPTIONS_CACHE_KEY, opts)
          .catch(() => {});
      } catch {
        if (authGeneration === handlingOptionsAuthGenerationRef.current) {
          setHandlingOptionsError(
            'Não foi possível atualizar as opções de manuseio. Tente atualizar novamente.'
          );
        }
      } finally {
        if (authGeneration === handlingOptionsAuthGenerationRef.current) {
          setHandlingOptionsRefreshing(false);
        }
      }
    });
    const pendingRequest = { authGeneration, promise };
    handlingOptionsRequestRef.current = pendingRequest;

    try {
      await promise;
    } finally {
      if (handlingOptionsRequestRef.current === pendingRequest) {
        handlingOptionsRequestRef.current = null;
      }
    }
  }, [hasExternalHandlingOptions]);

  useEffect(() => {
    if (hasExternalHandlingOptions) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      handlingOptionsAuthGenerationRef.current += 1;
      handlingOptionsRequestRef.current = null;
    });
    return () => {
      handlingOptionsAuthGenerationRef.current += 1;
      handlingOptionsRequestRef.current = null;
      subscription.unsubscribe();
    };
  }, [hasExternalHandlingOptions]);

  useEffect(() => {
    void fetchSettings();
  }, [fetchSettings]);

  useEffect(() => {
    if (hasExternalHandlingOptions) return;
    let wasConnected = connectivityService.connected;
    return connectivityService.subscribe((connected) => {
      const reconnected = !wasConnected && connected;
      wasConnected = connected;
      if (reconnected) void fetchSettings();
    });
  }, [fetchSettings, hasExternalHandlingOptions]);

  return {
    handlingOptions: sharedHandlingOptions ?? loadedHandlingOptions,
    handlingOptionsRefreshing,
    handlingOptionsError,
    hasExternalHandlingOptions,
    fetchSettings,
  };
}
