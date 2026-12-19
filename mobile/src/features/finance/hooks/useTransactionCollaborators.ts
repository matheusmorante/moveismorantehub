import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { supabase } from '../../../services/supabaseClient';
import { connectivityService } from '../../../services/offline/connectivityService';
import { withTimeout } from '../../../../../shared-utils/core/withTimeout';

export function useTransactionCollaborators(
  visible: boolean,
  isPersonnelCategory: boolean,
  mounted: React.MutableRefObject<boolean>
) {
  const [collaboratorsList, setCollaboratorsList] = useState<{ id: string; name: string }[]>([]);
  const [collaboratorsLoading, setCollaboratorsLoading] = useState(false);
  const [collaboratorsUnavailable, setCollaboratorsUnavailable] = useState(false);
  const collaboratorsLoaded = useRef(false);
  const collaboratorsRequestInFlight = useRef(false);

  useEffect(() => {
    if (!visible || !isPersonnelCategory) return;

    let wasConnected = connectivityService.connected;
    let retryAfterCurrentRequest = false;
    const loadCollaborators = async () => {
      if (collaboratorsLoaded.current || collaboratorsRequestInFlight.current) return;
      if (!connectivityService.connected) {
        setCollaboratorsUnavailable(true);
        return;
      }

      collaboratorsRequestInFlight.current = true;
      setCollaboratorsLoading(true);
      setCollaboratorsUnavailable(false);
      try {
        const response = await withTimeout(
          supabase.from('profiles').select('id, full_name').limit(50),
          15_000,
          null,
          'financeiro:colaboradores'
        );
        if (!mounted.current) return;
        if (!response || response.error) {
          throw response?.error || new Error('Consulta de colaboradores indisponível.');
        }
        setCollaboratorsList(
          (response.data || []).map((profile) => ({
            id: profile.id,
            name: profile.full_name || 'Colaborador',
          }))
        );
        collaboratorsLoaded.current = true;
      } catch {
        if (mounted.current) setCollaboratorsUnavailable(true);
      } finally {
        collaboratorsRequestInFlight.current = false;
        const shouldRetryAfterReconnect =
          retryAfterCurrentRequest &&
          !collaboratorsLoaded.current &&
          connectivityService.connected &&
          mounted.current;
        retryAfterCurrentRequest = false;
        if (shouldRetryAfterReconnect) void loadCollaborators();
        else if (mounted.current) setCollaboratorsLoading(false);
      }
    };

    void loadCollaborators();
    const unsubscribe = connectivityService.subscribe((isConnected) => {
      const reconnected = isConnected && !wasConnected;
      wasConnected = isConnected;
      if (reconnected) {
        if (collaboratorsRequestInFlight.current) retryAfterCurrentRequest = true;
        else void loadCollaborators();
      }
    });

    return unsubscribe;
  }, [visible, isPersonnelCategory, mounted]);

  return { collaboratorsList, collaboratorsLoading, collaboratorsUnavailable };
}
