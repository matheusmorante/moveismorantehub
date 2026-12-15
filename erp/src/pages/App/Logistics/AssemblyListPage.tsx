import React, { useEffect, useRef, useState } from 'react';
import Order from '@/pages/types/order.type';
import { toast } from 'react-toastify';
import { requestConfirmation } from '@/components/shared/confirmationService';
import ShowcaseAssemblyModal from './components/ShowcaseAssemblyModal';
import { ShowcaseAssembly, deleteShowcaseAssembly } from '@/pages/utils/showcaseAssemblyService';
import { useAssemblyListQuery } from './hooks/useAssemblyListQuery';
import OrderDetailsModal from '../DeliverySchedule/OrderDetailsModal';
import { filterAssembliesForView, getLocalDateKey } from './assembly-list/assemblyListUtils';
import { AssemblyListHeader } from './assembly-list/AssemblyListHeader';
import { AssemblyGroupedListView } from './assembly-list/AssemblyGroupedListView';
import { AssemblyTimelineView } from './assembly-list/AssemblyTimelineView';

const AssemblyListPage = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const isStandalone = window.location.pathname.includes('/assembly-schedule');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm), 350);
    return () => clearTimeout(timer);
  }, [searchTerm]);
  const hasInitialScrolled = useRef(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedAssembly, setSelectedAssembly] = useState<ShowcaseAssembly | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = getLocalDateKey(yesterday);
  const { assemblies, loading, refetchAssemblies } = useAssemblyListQuery({
    search: debouncedSearch,
    ...(isStandalone ? { location: 'internal', startDate: yesterdayKey } : {}),
  });

  const handleDeleteShowcase = async (id: string) => {
    if (
      !(await requestConfirmation({
        title: 'Excluir montagem de mostruário?',
        message: 'Deseja realmente excluir esta montagem de mostruário?',
        confirmLabel: 'Excluir montagem',
        type: 'danger',
      }))
    ) {
      return;
    }
    try {
      await deleteShowcaseAssembly(id);
      toast.success('Montagem excluída!');
      refetchAssemblies();
    } catch {
      toast.error('Erro ao excluir montagem.');
    }
  };

  const handleEditShowcase = (item: ShowcaseAssembly) => {
    setSelectedAssembly(item);
    setIsModalOpen(true);
  };

  const handleAddShowcase = () => {
    setSelectedAssembly(null);
    setIsModalOpen(true);
  };

  const handleShareWhatsApp = () => {
    const REAL_URL = 'https://morantehub.vercel.app';
    const url = `${REAL_URL}/assembly-schedule`;
    const message = `🛠️ *Móveis Morante - Agenda de Montagens*\n\nOlá! Segue o link para *visualização em tempo real* da lista de montagens atualizada:\n\n🔗 ${url}\n\n_Favor conferir os itens e horários no link antes de iniciar os serviços._`;
    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank');
  };

  const todayKey = getLocalDateKey(new Date());
  const filteredAssemblies = filterAssembliesForView(
    assemblies,
    isStandalone,
    yesterdayKey,
    debouncedSearch
  );

  useEffect(() => {
    if (!isStandalone || loading || filteredAssemblies.length === 0 || hasInitialScrolled.current) {
      return;
    }

    const availableDates = filteredAssemblies
      .map((assembly) => assembly.date)
      .filter(Boolean)
      .sort();
    const targetDate = availableDates.find((date) => date >= todayKey) || availableDates[0];

    if (!targetDate) return;

    setTimeout(() => {
      const element = document.getElementById(`timeline-date-${targetDate}`);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        hasInitialScrolled.current = true;
      }
    }, 500);
  }, [filteredAssemblies, isStandalone, loading, todayKey]);

  const toggleSection = (key: string) => {
    setCollapsedSections((previous) => ({
      ...previous,
      [key]: !(previous[key] ?? key !== todayKey),
    }));
  };

  return (
    <div className="p-2 md:p-6 space-y-8 animate-fade-in pb-20 w-full">
      <AssemblyListHeader
        isStandalone={isStandalone}
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        onRefresh={() => refetchAssemblies()}
        onShareWhatsApp={handleShareWhatsApp}
        onAddShowcase={handleAddShowcase}
      />

      <style
        dangerouslySetInnerHTML={{
          __html: `.capitalize::first-letter { text-transform: uppercase; }`,
        }}
      />

      {isStandalone ? (
        <AssemblyTimelineView
          loading={loading}
          filteredAssemblies={filteredAssemblies}
          isStandalone={isStandalone}
          onEditShowcase={handleEditShowcase}
          onDeleteShowcase={handleDeleteShowcase}
        />
      ) : (
        <AssemblyGroupedListView
          loading={loading}
          filteredAssemblies={filteredAssemblies}
          todayKey={todayKey}
          collapsedSections={collapsedSections}
          onToggleSection={toggleSection}
          onSelectOrder={setSelectedOrder}
          onEditShowcase={handleEditShowcase}
          onDeleteShowcase={handleDeleteShowcase}
        />
      )}

      <ShowcaseAssemblyModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        assembly={selectedAssembly}
        onSaveSuccess={() => refetchAssemblies()}
      />

      {selectedOrder && (
        <OrderDetailsModal
          order={selectedOrder}
          isReadOnly
          onClose={() => setSelectedOrder(null)}
        />
      )}
    </div>
  );
};

export default AssemblyListPage;
