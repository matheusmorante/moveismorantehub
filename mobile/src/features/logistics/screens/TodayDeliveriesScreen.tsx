import React from 'react';
import { ActivityIndicator, Platform, StatusBar, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DeliveryMapView } from '../components/deliveryMap/DeliveryMapView';
import { MapErrorBoundary } from '../components/deliveryMap/MapErrorBoundary';
import { NextDeliveryCard } from '../components/deliveryMap/NextDeliveryCard';
import { RouteOptimizationModal } from '../components/deliveryMap/RouteOptimizationModal';
import { RouteProgressHeader } from '../components/deliveryMap/RouteProgressHeader';
import { RouteListView } from '../components/routeList/RouteListView';
import { TodayDeliveriesTopBar } from './today-deliveries/TodayDeliveriesTopBar';
import { todayDeliveriesStyles as styles } from './today-deliveries/todayDeliveriesStyles';
import { useTodayDeliveriesController } from './today-deliveries/useTodayDeliveriesController';

interface Props {
  isDarkMode?: boolean;
  onBack?: () => void;
  userProfile?: any;
  onSelectOrder: (order: any) => void;
}

export const TodayDeliveriesScreen: React.FC<Props> = ({
  isDarkMode = false,
  onBack,
  userProfile,
  onSelectOrder,
}) => {
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 12
  );
  const controller = useTodayDeliveriesController({ userProfile, onSelectOrder });

  return (
    <View style={[styles.container, isDarkMode && styles.containerDark]}>
      {controller.showingOffline ? (
        <Text>Sem conexão. Exibindo os pedidos salvos neste aparelho.</Text>
      ) : null}
      {controller.error ? <Text accessibilityRole="alert">{controller.error}</Text> : null}

      <TodayDeliveriesTopBar
        topInset={topInset}
        isDarkMode={isDarkMode}
        totalStops={controller.stats.total}
        viewMode={controller.viewMode}
        onChangeViewMode={controller.setViewMode}
        onBack={onBack}
      />

      <RouteProgressHeader
        total={controller.stats.total}
        completed={controller.stats.completed}
        pending={controller.stats.pending}
        percent={controller.stats.percent}
        remainingKm={controller.totalRemainingMetrics.totalKm}
        remainingMin={controller.totalRemainingMetrics.totalMin}
        isDarkMode={isDarkMode}
      />

      {controller.loading ? (
        <View style={styles.loadingCenter}>
          <ActivityIndicator size="large" color="#2563eb" />
          <Text style={[styles.loadingText, isDarkMode && styles.textMuted]}>
            Carregando roteiro...
          </Text>
        </View>
      ) : controller.viewMode === 'map' ? (
        <View style={styles.mapArea}>
          <MapErrorBoundary isDarkMode={isDarkMode}>
            <DeliveryMapView
              items={controller.routeItems}
              driverCoords={
                controller.isCurrentUserPrimaryResponsible ? controller.driverCoords : null
              }
              storeCoords={controller.storeCoords}
              polylineCoords={controller.polylineCoords}
              selectedItem={controller.selectedMarkerItem}
              onSelectMarker={controller.handleSelectMarker}
              isDarkMode={isDarkMode}
              teamMembers={controller.teamMembers}
            />
          </MapErrorBoundary>

          {!controller.isCardDismissed && (
            <View style={styles.floatingCardContainer}>
              <NextDeliveryCard
                currentDelivery={controller.currentDelivery}
                nextDelivery={controller.nextDelivery}
                selectedDelivery={controller.selectedMarkerItem}
                allCompleted={
                  controller.stats.total > 0 && controller.stats.pending === 0
                }
                onCloseCard={() => controller.setIsCardDismissed(true)}
                onStartDelivery={controller.handleStartDelivery}
                onViewOrder={controller.handleViewOrder}
                onRegisterService={controller.handleRegisterService}
                isDarkMode={isDarkMode}
              />
            </View>
          )}
        </View>
      ) : (
        <RouteListView
          items={controller.remainingRouteItems}
          refreshing={controller.refreshing}
          onRefresh={controller.onRefresh}
          onSelect={(item) => onSelectOrder(item.order)}
          onStartDelivery={controller.handleStartDelivery}
          onViewOrder={controller.handleViewOrder}
          isDarkMode={isDarkMode}
        />
      )}

      <RouteOptimizationModal
        visible={controller.showOptimizationModal}
        result={controller.optimizationResult}
        applying={controller.applyingOptimization}
        onApply={controller.handleApplyOptimization}
        onClose={() => controller.setShowOptimizationModal(false)}
        isDarkMode={isDarkMode}
      />
    </View>
  );
};
