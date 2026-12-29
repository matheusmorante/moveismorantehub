import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { LayoutGrid, ListTodo, Map, Wrench } from 'lucide-react-native';
import {
  useDeliveryRoute,
  DeliveryRouteDateScope,
  DeliveryRouteItem,
} from '../hooks/useDeliveryRoute';
import { DeliveriesMapExperience } from '../components/deliveryMap/DeliveriesMapExperience';
import { TodaySummaryCard } from '../components/TodaySummaryCard';
import { DeliveryTimelineView } from '../components/schedule/DeliveryTimelineView';
import { ConfirmMarkFulfilledModal } from '../../orders/components/ConfirmMarkFulfilledModal';
import { markOrderFulfilled } from '../../orders/services/markOrderFulfilledService';
import { NativeAssembliesScreen } from '../../assemblies/screens/NativeAssembliesScreen';
import { getAssemblyTasks } from '../../assemblies/assemblyTasks';
import { addDaysToLocalDateString, getLocalDateString } from '../../../utils/orderUtils';
import { useScopedOrderSchedule } from '../hooks/useScopedOrderSchedule';
import { useDeliveryHandlingOptions } from '../hooks/useDeliveryHandlingOptions';
import { styles } from './deliveriesHubScreen.styles';

export type DeliveriesSubTab = 'today' | 'schedule' | 'assemblies' | 'map';

const OPERATIONS_TABS = [
  { key: 'today', label: 'Resumo', Icon: LayoutGrid },
  { key: 'schedule', label: 'Programação', Icon: ListTodo },
  { key: 'assemblies', label: 'Montagens', Icon: Wrench },
  { key: 'map', label: 'Mapa', Icon: Map },
] as const;

interface Props {
  isDarkMode?: boolean;
  isAdmin?: boolean;
  initialTab?: DeliveriesSubTab;
  initialAssemblySubTab?: 'all' | 'internal' | 'outside';
  userProfile?: any;
  onSelectOrder: (order: any) => void;
}

export const DeliveriesHubScreen: React.FC<Props> = ({
  isDarkMode = false,
  initialTab = 'today',
  initialAssemblySubTab = 'all',
  userProfile,
  onSelectOrder,
}) => {
  const [orderToMarkFulfilled, setOrderToMarkFulfilled] = useState<any | null>(null);
  const [markingFulfilled, setMarkingFulfilled] = useState(false);
  const [activeTab, setActiveTab] = useState<DeliveriesSubTab>(initialTab);
  const [scheduleDateScope, setScheduleDateScope] = useState<DeliveryRouteDateScope>('today');
  const handlingOptions = useDeliveryHandlingOptions();

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Hooks de dados e localização compartilhados entre Resumo, Programação e Mapa.
  const {
    orders,
    routeItems,
    dateScopeCounts,
    currentDelivery,
    loading,
    refreshing,
    showingOffline,
    error,
    onRefresh,
  } = useDeliveryRoute(scheduleDateScope);
  const summaryAssemblies = useScopedOrderSchedule(
    'assembly_mobile',
    { dateScope: scheduleDateScope },
    'assemblies_orders',
    activeTab === 'today' || activeTab === 'schedule'
  );
  const todayDate = getLocalDateString(new Date());
  const tomorrowDate = addDaysToLocalDateString(todayDate, 1);
  const assemblyTasks = useMemo(
    () => getAssemblyTasks(summaryAssemblies.orders, handlingOptions),
    [summaryAssemblies.orders, handlingOptions]
  );
  const visibleAssemblyTasks = useMemo(
    () =>
      assemblyTasks
        .filter((task) =>
          scheduleDateScope === 'today'
            ? task.dateKey === todayDate
            : scheduleDateScope === 'tomorrow'
              ? task.dateKey === tomorrowDate
              : task.dateKey > tomorrowDate
        )
        .sort(
          (a, b) =>
            a.dateKey.localeCompare(b.dateKey) ||
            (a.scheduledTime || '').localeCompare(b.scheduledTime || '')
        ),
    [assemblyTasks, scheduleDateScope, todayDate, tomorrowDate]
  );
  const activityDateCounts = useMemo(() => {
    if (activeTab !== 'today' && activeTab !== 'schedule') return dateScopeCounts;
    const assemblyCounts = summaryAssemblies.showingOffline
      ? {
          today: assemblyTasks.filter((task) => task.dateKey === todayDate).length,
          tomorrow: assemblyTasks.filter((task) => task.dateKey === tomorrowDate).length,
          next_days: assemblyTasks.filter((task) => task.dateKey > tomorrowDate).length,
        }
      : summaryAssemblies.counts;
    return {
      today: dateScopeCounts.today + (assemblyCounts.today || 0),
      tomorrow: dateScopeCounts.tomorrow + (assemblyCounts.tomorrow || 0),
      next_days: dateScopeCounts.next_days + (assemblyCounts.next_days || 0),
    };
  }, [
    activeTab,
    dateScopeCounts,
    summaryAssemblies.showingOffline,
    summaryAssemblies.counts,
    assemblyTasks,
    todayDate,
    tomorrowDate,
  ]);
  const handleSelectDeliveryOrder = useCallback(
    (item: DeliveryRouteItem) => {
      onSelectOrder(item.order);
    },
    [onSelectOrder]
  );

  const handleOpenDeliveryFlow = useCallback(
    (item: DeliveryRouteItem) => {
      onSelectOrder({ ...item.order, _openDeliveryPreparation: true });
    },
    [onSelectOrder]
  );
  const handleViewOrder = handleSelectDeliveryOrder;

  return (
    <View style={[styles.container, isDarkMode && styles.containerDark]}>
      {showingOffline ||
      ((activeTab === 'today' || activeTab === 'schedule') && summaryAssemblies.showingOffline) ? (
        <Text style={styles.loadingText}>
          Sem conexão. Exibindo os pedidos salvos neste aparelho.
        </Text>
      ) : null}
      {error || ((activeTab === 'today' || activeTab === 'schedule') && summaryAssemblies.error) ? (
        <Text accessibilityRole="alert" style={styles.loadingText}>
          {error || summaryAssemblies.error}
        </Text>
      ) : null}
      {/* Barra de abas de Operações */}
      <View style={[styles.headerContainer, isDarkMode && styles.headerContainerDark]}>
        <View style={styles.titleRow}>
          <View style={[styles.dateScopeContainer, isDarkMode && styles.dateScopeContainerDark]}>
            <TouchableOpacity
              style={[
                styles.dateScopeBtn,
                scheduleDateScope === 'today' && styles.dateScopeBtnActive,
              ]}
              onPress={() => setScheduleDateScope('today')}
              accessibilityRole="button"
              accessibilityState={{ selected: scheduleDateScope === 'today' }}
              hitSlop={{ top: 5, bottom: 5 }}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.dateScopeBtnText,
                  isDarkMode && styles.dateScopeBtnTextDark,
                  scheduleDateScope === 'today' && styles.dateScopeBtnTextActive,
                ]}
              >
                Hoje {activityDateCounts.today}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.dateScopeBtn,
                scheduleDateScope === 'tomorrow' && styles.dateScopeBtnActive,
              ]}
              onPress={() => setScheduleDateScope('tomorrow')}
              accessibilityRole="button"
              accessibilityState={{ selected: scheduleDateScope === 'tomorrow' }}
              hitSlop={{ top: 5, bottom: 5 }}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.dateScopeBtnText,
                  isDarkMode && styles.dateScopeBtnTextDark,
                  scheduleDateScope === 'tomorrow' && styles.dateScopeBtnTextActive,
                ]}
              >
                Amanhã {activityDateCounts.tomorrow}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.dateScopeBtn,
                scheduleDateScope === 'next_days' && styles.dateScopeBtnActive,
              ]}
              onPress={() => setScheduleDateScope('next_days')}
              accessibilityRole="button"
              accessibilityState={{ selected: scheduleDateScope === 'next_days' }}
              hitSlop={{ top: 5, bottom: 5 }}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.dateScopeBtnText,
                  isDarkMode && styles.dateScopeBtnTextDark,
                  scheduleDateScope === 'next_days' && styles.dateScopeBtnTextActive,
                ]}
              >
                Próximos {activityDateCounts.next_days}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Abas Resumo, Programação, Montagens e Mapa */}
        <View style={[styles.tabsViewport, isDarkMode && styles.tabsViewportDark]}>
          {OPERATIONS_TABS.map(({ key, label, Icon }) => {
            const selected = activeTab === key;
            const iconColor = selected
              ? isDarkMode
                ? '#60a5fa'
                : '#2563eb'
              : isDarkMode
                ? '#cbd5e1'
                : '#64748b';
            return (
              <TouchableOpacity
                key={key}
                style={[
                  styles.tabBtn,
                  isDarkMode && styles.tabBtnDark,
                  selected && styles.tabBtnActive,
                  selected && isDarkMode && styles.tabBtnActiveDark,
                ]}
                onPress={() => setActiveTab(key)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                activeOpacity={0.8}
              >
                <Icon size={17} color={iconColor} strokeWidth={2.2} />
                <Text
                  style={[
                    styles.tabBtnText,
                    isDarkMode && styles.tabBtnTextDark,
                    selected && styles.tabBtnTextActive,
                    selected && isDarkMode && styles.tabBtnTextActiveDark,
                  ]}
                  numberOfLines={1}
                >
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Conteúdo Dinâmico Conforme a Sub-aba Selecionada */}
      {activeTab === 'today' ? (
        /* Aba RESUMO: visão consolidada da operação */
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingVertical: 12 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#2563eb']} />
          }
        >
          <TodaySummaryCard
            orders={orders && orders.length > 0 ? orders : routeItems.map((item) => item.order)}
            activities={routeItems}
            assemblyTasks={visibleAssemblyTasks}
            onViewSchedule={() => setActiveTab('schedule')}
            onViewAssemblies={() => setActiveTab('assemblies')}
            periodFilter={scheduleDateScope}
            isDarkMode={isDarkMode}
          />
        </ScrollView>
      ) : activeTab === 'schedule' ? (
        /* Aba PROGRAMAÇÃO: timeline vertical de atividades */
        loading || summaryAssemblies.loading ? (
          <View style={styles.loadingCenter}>
            <ActivityIndicator size="large" color="#2563eb" />
            <Text style={[styles.loadingText, isDarkMode && styles.textMuted]}>
              Carregando atividades...
            </Text>
          </View>
        ) : (
          <DeliveryTimelineView
            items={routeItems}
            assemblyTasks={visibleAssemblyTasks}
            refreshing={refreshing || summaryAssemblies.refreshing}
            onRefresh={() => {
              onRefresh();
              summaryAssemblies.onRefresh();
            }}
            onViewOrder={handleViewOrder}
            onRequestMarkFulfilled={(targetOrder) => setOrderToMarkFulfilled(targetOrder)}
            onViewAssembly={onSelectOrder}
            handlingOptions={handlingOptions}
            dateScope={scheduleDateScope}
            isDarkMode={isDarkMode}
          />
        )
      ) : activeTab === 'assemblies' ? (
        <NativeAssembliesScreen
          isDarkMode={isDarkMode}
          initialSubTab={initialAssemblySubTab}
          dateScope={scheduleDateScope}
          handlingOptions={handlingOptions}
          onSelectOrder={onSelectOrder}
        />
      ) : null}

      <DeliveriesMapExperience
        active={activeTab === 'map'}
        isDarkMode={isDarkMode}
        userProfile={userProfile}
        routeItems={routeItems}
        currentDelivery={currentDelivery}
        loading={loading}
        dateScope={scheduleDateScope}
        onViewOrder={handleViewOrder}
        onOpenDeliveryFlow={handleOpenDeliveryFlow}
      />

      <ConfirmMarkFulfilledModal
        visible={Boolean(orderToMarkFulfilled)}
        order={orderToMarkFulfilled}
        loading={markingFulfilled}
        isDarkMode={isDarkMode}
        onClose={() => setOrderToMarkFulfilled(null)}
        onConfirm={async () => {
          if (!orderToMarkFulfilled || markingFulfilled) return;
          setMarkingFulfilled(true);
          try {
            const result = await markOrderFulfilled(orderToMarkFulfilled);
            setOrderToMarkFulfilled(null);
            Alert.alert(
              'Sucesso',
              result.pendingSync
                ? `${result.successMessage} Será sincronizado ao reconectar.`
                : result.successMessage
            );
            onRefresh();
            summaryAssemblies.onRefresh();
          } catch (err) {
            Alert.alert(
              'Não foi possível alterar',
              err instanceof Error ? err.message : 'Tente novamente em instantes.'
            );
          } finally {
            setMarkingFulfilled(false);
          }
        }}
      />
    </View>
  );
};
