import { useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { getPrimaryDeliveryResponsibleId } from '../../domain/deliveryRouteBuilder';
import {
  checkOutOfOrderRisk,
  useDeliveryRoute,
  type DeliveryRouteItem,
} from '../../hooks/useDeliveryRoute';
import { useDriverLocation } from '../../hooks/useDriverLocation';
import { useRoutesApi } from '../../hooks/useRoutesApi';
import { useTeamLocations } from '../../hooks/useTeamLocations';
import {
  applyOptimizedSequence,
  calculateOptimizedRoute,
  type OptimizationResult,
} from '../../services/routeOptimizationService';

interface UseTodayDeliveriesControllerParams {
  userProfile?: any;
  onSelectOrder: (order: any) => void;
}

/** Gerencia roteiro diário, localização da equipe, otimização de paradas e ações de entrega. */
export function useTodayDeliveriesController({
  userProfile,
  onSelectOrder,
}: UseTodayDeliveriesControllerParams) {
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [selectedMarkerItem, setSelectedMarkerItem] = useState<DeliveryRouteItem | null>(null);
  const [isCardDismissed, setIsCardDismissed] = useState<boolean>(true);
  const [showOptimizationModal, setShowOptimizationModal] = useState(false);
  const [optimizationResult, setOptimizationResult] = useState<OptimizationResult | null>(null);
  const [applyingOptimization, setApplyingOptimization] = useState(false);

  const {
    routeItems,
    currentDelivery,
    nextDelivery,
    stats,
    loading,
    refreshing,
    showingOffline,
    error,
    onRefresh,
  } = useDeliveryRoute();
  const { coords: driverCoords, gpsEnabled } = useDriverLocation();
  const primaryResponsibleId = getPrimaryDeliveryResponsibleId(currentDelivery);
  const isCurrentUserPrimaryResponsible = Boolean(
    currentDelivery &&
      primaryResponsibleId &&
      userProfile?.id &&
      userProfile.id === primaryResponsibleId
  );

  const { teamMembers } = useTeamLocations({
    userProfile,
    myCoords: driverCoords,
    isGpsActive: gpsEnabled && Boolean(driverCoords),
    isDelivering: false,
    activeOrder:
      currentDelivery && primaryResponsibleId
        ? {
            id: currentDelivery.id,
            code: currentDelivery.orderIndex,
            responsibleId: primaryResponsibleId,
          }
        : null,
    canBroadcastLocation: false,
    isMapVisible: viewMode === 'map',
  });

  const primaryResponsibleCoords = isCurrentUserPrimaryResponsible
    ? driverCoords
    : teamMembers[0]?.coords || null;

  const storeCoords = useMemo(
    () => ({
      latitude: -25.35205,
      longitude: -49.16948,
    }),
    []
  );

  const remainingRouteItems = useMemo(() => {
    if (!selectedMarkerItem) return routeItems;
    return routeItems.filter((item) => item.id !== selectedMarkerItem.id);
  }, [routeItems, selectedMarkerItem]);

  const { polylineCoords, distanceKm, durationMin } = useRoutesApi({
    origin: primaryResponsibleCoords || storeCoords,
    destination: selectedMarkerItem?.coords || null,
    enabled: viewMode === 'map' && !!selectedMarkerItem?.coords,
  });

  const totalRemainingMetrics = useMemo(() => {
    const pendingItems = routeItems.filter(
      (item) => item.status !== 'completed' && item.status !== 'unattended'
    );
    let totalKm = 0;
    let totalMin = 0;
    pendingItems.forEach((item) => {
      if (item.distanceKm) totalKm += item.distanceKm;
      if (item.durationMin) totalMin += item.durationMin;
    });

    const finalKm = totalKm > 0 ? totalKm : distanceKm || 0;
    const finalMin = totalMin > 0 ? totalMin : durationMin || 0;

    return {
      totalKm: finalKm > 0 ? finalKm : undefined,
      totalMin: finalMin > 0 ? finalMin : undefined,
    };
  }, [routeItems, distanceKm, durationMin]);

  const handleStartDelivery = (item: DeliveryRouteItem) => {
    const risk = checkOutOfOrderRisk(item, routeItems);
    if (risk.hasRisk) {
      Alert.alert(
        '⚠️ Risco de Atraso',
        `Fazer esta entrega para ${item.customerName} agora pode comprometer o horário da parada de ${risk.riskyItemName} (${risk.riskyTime}).\n\nDeseja continuar mesmo assim ou seguir a ordem sugerida?`,
        [
          {
            text: 'Voltar para a sugerida',
            style: 'cancel',
            onPress: () => {
              const suggested = routeItems.find(
                (routeItem) => routeItem.isSuggestedFirst || routeItem.status === 'pending'
              );
              if (suggested) setSelectedMarkerItem(suggested);
            },
          },
          {
            text: 'Continuar mesmo assim',
            style: 'destructive',
            onPress: () => {
              onSelectOrder({ ...item.order, _openDeliveryPreparation: true });
            },
          },
        ]
      );
      return;
    }

    onSelectOrder({ ...item.order, _openDeliveryPreparation: true });
  };

  const handleViewOrder = (item: DeliveryRouteItem) => onSelectOrder(item.order);
  const handleRegisterService = (item: DeliveryRouteItem) => onSelectOrder(item.order);

  const handleApplyOptimization = async () => {
    if (!optimizationResult) return;
    setApplyingOptimization(true);
    const success = await applyOptimizedSequence(optimizationResult.optimizedItems);
    setApplyingOptimization(false);
    setShowOptimizationModal(false);

    if (success) {
      Alert.alert('Roteiro Otimizado', 'A nova sequência de paradas foi salva com sucesso.');
      onRefresh();
    } else {
      Alert.alert('Erro', 'Não foi possível salvar a nova ordem no momento.');
    }
  };

  const handleSelectMarker = (item: DeliveryRouteItem) => {
    setSelectedMarkerItem(item);
    setIsCardDismissed(false);
  };

  return {
    viewMode,
    setViewMode,
    selectedMarkerItem,
    isCardDismissed,
    setIsCardDismissed,
    showOptimizationModal,
    setShowOptimizationModal,
    optimizationResult,
    setOptimizationResult,
    applyingOptimization,
    routeItems,
    currentDelivery,
    nextDelivery,
    stats,
    loading,
    refreshing,
    showingOffline,
    error,
    onRefresh,
    driverCoords,
    isCurrentUserPrimaryResponsible,
    teamMembers,
    storeCoords,
    remainingRouteItems,
    polylineCoords,
    totalRemainingMetrics,
    calculateOptimizedRoute,
    handleStartDelivery,
    handleViewOrder,
    handleRegisterService,
    handleApplyOptimization,
    handleSelectMarker,
  };
}
