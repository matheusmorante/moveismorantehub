import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DragDropContext, Draggable, Droppable, type DraggableProvided, type DraggableStateSnapshot, type DropResult } from '@hello-pangea/dnd';
import { GripVertical } from 'lucide-react';
import { toast } from 'react-toastify';
import { useAuth } from '@/context/AuthContext';
import { ERPListPagination } from '@/components/shared/ERPListPagination';
import { SITE_ELEMENT_CONFIG, SITE_ELEMENT_KINDS, type SiteElementActivationFormValues, type SiteElementKind } from '../../../../../../shared-utils/siteElementSchemas';
import { CAROUSEL_BANNER_IMAGES, CAROUSEL_BANNER_VARIANTS, LEGACY_CAROUSEL_IMAGE } from '../../../../../../shared-utils/siteElementDimensions';
import SiteElementFormModal from './SiteElementFormModal';
import SiteElementDeleteDialog from './SiteElementDeleteDialog';
import SiteElementModelActions from './SiteElementModelActions';
import { fetchSiteElementModels, moveSiteElementCarousel, setSiteElementActivation, SITE_ELEMENT_PAGE_SIZE, siteElementErrorMessage, siteElementImageUrl, siteElementModelLabel, type SiteElementModel } from './siteElementService';

export default function SiteElementsPage() {
  const [kind, setKind] = useState<SiteElementKind | null>(null);
  return <div className="space-y-6 pb-12 text-slate-800 dark:text-slate-100">
    <header>
      <p className="mb-1 text-xs font-bold uppercase tracking-widest text-pink-600 dark:text-pink-400">Marketing</p>
      <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Elementos do site</h1>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Gerencie os modelos do carrossel de imagens e os avisos em texto do catálogo digital.</p>
    </header>
    {kind === null ? <nav aria-label="Submódulos de elementos do site" className="flex max-w-xl flex-col gap-2">
        {SITE_ELEMENT_KINDS.map((value) => <button key={value} type="button" aria-current={kind === value ? 'page' : undefined}
          onClick={() => setKind(value)}
          className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-4 text-left text-sm font-bold text-slate-700 transition-colors hover:border-pink-300 hover:bg-pink-50 hover:text-pink-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-pink-900 dark:hover:bg-pink-950/30 dark:hover:text-pink-300">
          <i className={`bi ${SITE_ELEMENT_CONFIG[value].icon}`} aria-hidden="true" />
          {SITE_ELEMENT_CONFIG[value].label}
          <i className="bi bi-chevron-right ml-auto text-xs" aria-hidden="true" />
        </button>)}
    </nav> : <div className="space-y-5">
      <button type="button" onClick={() => setKind(null)}
        className="inline-flex items-center gap-2 rounded-lg px-2 py-1 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white">
        <i className="bi bi-arrow-left" aria-hidden="true" />Voltar à lista de submódulos
      </button>
      <ElementModelsSection key={kind} kind={kind} />
    </div>}
  </div>;
}

function ElementModelsSection({ kind }: { kind: SiteElementKind }) {
  const config = SITE_ELEMENT_CONFIG[kind];
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<SiteElementModel | 'new' | null>(null);
  const [deleting, setDeleting] = useState<SiteElementModel | null>(null);
  const queryKey = ['site-element-models', user?.id];
  const listKey = [...queryKey, kind, page];
  const carouselOrderMutation = useMutation({
    mutationFn: moveSiteElementCarousel,
    onError: (error) => toast.error(siteElementErrorMessage(error)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: [...queryKey, 'carousel'] }),
  });
  const announcementActivation = useMutation({
    mutationFn: setSiteElementActivation,
    onSettled: () => queryClient.invalidateQueries({ queryKey: [...queryKey, 'top_bar'] }),
  });
  const query = useQuery({
    queryKey: listKey,
    queryFn: ({ signal }) => fetchSiteElementModels(kind, page, signal),
    enabled: !!user,
    retry: false,
  });
  const finishMutation = (message: string, cleanupFailed: boolean) => {
    if (editor === 'new') setPage(1);
    setEditor(null); setDeleting(null);
    toast.success(message);
    if (cleanupFailed) toast.warning('O cadastro foi atualizado, mas não foi possível remover o arquivo antigo do armazenamento.');
    void queryClient.invalidateQueries({ queryKey });
  };
  const changeActivation = async (values: SiteElementActivationFormValues) => {
    if (values.kind === 'top_bar') {
      await announcementActivation.mutateAsync(values);
      return;
    }

    const elementQueries = { queryKey: [...queryKey, values.kind] };
    try {
      const updated = await setSiteElementActivation(values);
      await queryClient.cancelQueries({ queryKey: listKey, exact: true });
      queryClient.setQueriesData<Awaited<ReturnType<typeof fetchSiteElementModels>>>(elementQueries, (data) => data && {
        ...data,
        rows: data.rows.map((model) => model.id === updated.id && model.kind === updated.kind && model.updated_at === values.updated_at
          ? { ...model, active: updated.active, updated_at: updated.updated_at } : model),
      });
    } catch (error) {
      void queryClient.invalidateQueries(elementQueries);
      throw error;
    }
  };
  const rows = query.data?.rows || [];
  const carouselReorderingDisabled = query.isFetching || carouselOrderMutation.isPending;
  const carouselPageCount = Math.ceil((query.data?.count || 0) / SITE_ELEMENT_PAGE_SIZE);
  const handleCarouselDragEnd = (result: DropResult) => {
    const destination = result.destination;
    if (!destination || carouselReorderingDisabled) return;

    const model = rows[result.source.index];
    if (!model || model.kind !== 'carousel') return;
    const pageStart = (page - 1) * SITE_ELEMENT_PAGE_SIZE;
    const sourcePosition = pageStart + result.source.index;
    let destinationPosition: number;

    if (destination.droppableId === 'carousel-models') {
      destinationPosition = pageStart + destination.index;
    } else if (destination.droppableId === 'carousel-previous-page' && page > 1) {
      destinationPosition = pageStart - 1;
    } else if (destination.droppableId === 'carousel-next-page' && page < carouselPageCount) {
      destinationPosition = pageStart + rows.length;
    } else {
      return;
    }

    if (sourcePosition === destinationPosition) return;

    carouselOrderMutation.mutate({
      id: model.id,
      direction: destinationPosition < sourcePosition ? 'up' : 'down',
      steps: Math.abs(destinationPosition - sourcePosition),
    });
  };
  const renderModelCard = (
    model: SiteElementModel,
    drag?: { provided: DraggableProvided; snapshot: DraggableStateSnapshot },
  ) => {
    return <article
      key={model.id}
      ref={drag?.provided.innerRef}
      {...(drag?.provided.draggableProps || {})}
      className={`overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 ${drag?.snapshot.isDragging ? 'shadow-xl ring-2 ring-pink-300 dark:ring-pink-800' : ''}`}
    >
      <div className="flex min-w-0">
        {model.kind === 'carousel' && <div role="group" aria-label={`Ordenar banner ${model.name}`}
          className="flex w-11 shrink-0 items-center justify-center border-r border-slate-100 bg-slate-50/80 py-4 dark:border-slate-800 dark:bg-slate-800/40">
          <button type="button" title="Arraste para ordenar"
            aria-label={`Arrastar banner ${model.name} para ordenar`}
            {...(drag?.provided.dragHandleProps || {})}
            disabled={!drag || carouselReorderingDisabled}
            className="flex h-9 w-9 cursor-grab items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-pink-100 hover:text-pink-700 active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 disabled:cursor-not-allowed disabled:opacity-35 dark:text-slate-400 dark:hover:bg-pink-950/40 dark:hover:text-pink-300">
            <GripVertical aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>}
        <div className="min-w-0 flex-1">
          {model.kind === 'top_bar' ? <div className="border-b border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex min-h-12 items-center justify-center rounded-lg px-3 py-2 text-center leading-snug break-words"
              style={{ backgroundColor: model.background_color, color: model.text_color, fontWeight: model.font_weight, fontSize: `${model.font_size_px}px` }}>
              {model.message}
            </div>
          </div> : <div className="flex min-h-24 items-center border-b border-slate-100 bg-slate-100 dark:border-slate-800 dark:bg-slate-800">
            <img src={siteElementImageUrl(model.image_path)} alt={model.name} loading="lazy" decoding="async" width={model.width} height={model.height}
              className="w-full object-contain" style={{ aspectRatio: `${model.width} / ${model.height}` }} />
          </div>}
          <div className="space-y-3 p-4">
            <h3 className="break-words font-bold">{siteElementModelLabel(model)}</h3>
            {model.kind === 'top_bar' && <div className="space-y-1 text-xs text-slate-500">
              <p>Fonte {model.font_weight} · {model.font_size_px} px</p>
              {(model.starts_at || model.ends_at) && <p>Exibição: {formatAnnouncementSchedule(model.starts_at, model.ends_at)}</p>}
            </div>}
            {model.kind === 'carousel' && <>
              <p className="truncate text-xs text-slate-500" title={model.file_name}>{model.file_name}</p>
              <p className="text-xs text-slate-400">{model.width} × {model.height} px · {(model.size_bytes / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} KB</p>
              {model.height === LEGACY_CAROUSEL_IMAGE.height && <p className="text-xs text-amber-800 dark:text-amber-300">
                Adicione as três versões para exibir este banner no catálogo.
              </p>}
            </>}
            <SiteElementModelActions model={model} onEdit={() => setEditor(model)} onDelete={() => setDeleting(model)}
              onActivationChange={changeActivation} disabled={model.kind === 'top_bar' && announcementActivation.isPending} />
          </div>
        </div>
      </div>
    </article>;
  };
  return <section aria-labelledby={`site-section-${kind}`} className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div>
        <h2 id={`site-section-${kind}`} className="text-lg font-bold">{config.label}</h2>
        <p className="mt-1 text-sm text-slate-500">{config.description}</p>
        {kind === 'top_bar' && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Ao ativar um aviso, o anterior é desativado. O catálogo exibe o aviso ativo durante o período definido.
        </p>}
      {kind === 'carousel' && <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-pink-600 dark:text-pink-400">
        {CAROUSEL_BANNER_VARIANTS.map((variant) => {
          const { label, width, height } = CAROUSEL_BANNER_IMAGES[variant];
          return <span key={variant}>{label} {width} × {height} px</span>;
        })}
      </div>}
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={() => setEditor('new')} className="flex items-center gap-2 rounded-xl bg-pink-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-pink-700"><i className="bi bi-plus-lg" />{kind === 'top_bar' ? 'Novo aviso' : 'Novo modelo'}</button>
      </div>
    </div>
    {query.isFetching && <div role="status" className="flex animate-pulse items-center gap-2 rounded-xl bg-pink-50 p-4 text-sm text-pink-700 dark:bg-pink-950/30 dark:text-pink-300"><i className="bi bi-arrow-repeat animate-spin" />Carregando modelos…</div>}
    {query.isError ? <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">{siteElementErrorMessage(query.error)} Recarregue a página para tentar novamente.</div>
      : !query.isPending && rows.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900">
        <i className={`bi ${config.icon} mb-3 inline-block text-4xl text-slate-300`} aria-hidden="true" />
        <h3 className="text-lg font-bold">{kind === 'top_bar' ? 'Nenhum aviso cadastrado' : 'Nenhum modelo cadastrado'}</h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">{kind === 'top_bar'
          ? 'Cadastre avisos com texto, cores, tipografia e período opcional de exibição.'
          : 'Adicione um modelo de carrossel com imagens para desktop, tablet e mobile.'}</p>
        <button type="button" onClick={() => setEditor('new')} className="mt-5 text-sm font-bold text-pink-600 hover:underline">{kind === 'top_bar' ? 'Adicionar primeiro aviso' : 'Adicionar primeiro modelo'}</button>
      </div> : kind === 'carousel' ? <DragDropContext onDragEnd={handleCarouselDragEnd}>
        <div className="space-y-3">
          {page > 1 && <Droppable droppableId="carousel-previous-page" isDropDisabled={carouselReorderingDisabled}>
            {(provided, snapshot) => <div {...provided.droppableProps} ref={provided.innerRef}
              className={`flex min-h-10 items-center justify-center gap-2 rounded-xl border border-dashed px-3 py-2 text-center text-xs font-semibold transition-colors ${snapshot.isDraggingOver
                ? 'border-pink-400 bg-pink-50 text-pink-700 dark:border-pink-700 dark:bg-pink-950/30 dark:text-pink-300'
                : 'border-slate-200 text-slate-400 dark:border-slate-700 dark:text-slate-500'}`}>
              <GripVertical aria-hidden="true" className="h-4 w-4" />
              Solte aqui para mover ao final da página anterior
              {provided.placeholder}
            </div>}
          </Droppable>}
          <Droppable droppableId="carousel-models" direction="vertical" isDropDisabled={carouselReorderingDisabled}>
            {(provided) => <div {...provided.droppableProps} ref={provided.innerRef} className="space-y-4">
              {rows.map((model, position) => <Draggable key={model.id} draggableId={model.id} index={position}
                isDragDisabled={carouselReorderingDisabled}>
                {(dragProvided, snapshot) => renderModelCard(model, { provided: dragProvided, snapshot })}
              </Draggable>)}
              {provided.placeholder}
            </div>}
          </Droppable>
          {page < carouselPageCount && <Droppable droppableId="carousel-next-page" isDropDisabled={carouselReorderingDisabled}>
            {(provided, snapshot) => <div {...provided.droppableProps} ref={provided.innerRef}
              className={`flex min-h-10 items-center justify-center gap-2 rounded-xl border border-dashed px-3 py-2 text-center text-xs font-semibold transition-colors ${snapshot.isDraggingOver
                ? 'border-pink-400 bg-pink-50 text-pink-700 dark:border-pink-700 dark:bg-pink-950/30 dark:text-pink-300'
                : 'border-slate-200 text-slate-400 dark:border-slate-700 dark:text-slate-500'}`}>
              <GripVertical aria-hidden="true" className="h-4 w-4" />
              Solte aqui para mover ao início da próxima página
              {provided.placeholder}
            </div>}
          </Droppable>}
        </div>
      </DragDropContext> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((model) => renderModelCard(model))}
      </div>}
    <ERPListPagination page={page} pageSize={SITE_ELEMENT_PAGE_SIZE} totalItems={query.data?.count || 0} onPageChange={setPage}
      loading={query.isFetching} itemLabel={kind === 'top_bar' ? 'avisos' : 'modelos'} ariaLabel={`Paginação ${kind === 'top_bar' ? 'dos avisos' : 'dos modelos'} de elementos do site`} />
    {editor && <SiteElementFormModal kind={kind} model={editor === 'new' ? undefined : editor} onClose={() => setEditor(null)} onSaved={(failed) => finishMutation(kind === 'top_bar' ? 'Aviso salvo.' : 'Modelo salvo.', failed)} />}
    {deleting && <SiteElementDeleteDialog model={deleting} onClose={() => setDeleting(null)} onDeleted={(failed) => finishMutation(kind === 'top_bar' ? 'Aviso excluído.' : 'Modelo excluído.', failed)} />}
  </section>;
}

function formatAnnouncementSchedule(startsAt: string | null, endsAt: string | null) {
  const formatter = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  const start = startsAt ? formatter.format(new Date(startsAt)) : 'sem início';
  const end = endsAt ? formatter.format(new Date(endsAt)) : 'sem fim';
  return `${start} – ${end}`;
}
