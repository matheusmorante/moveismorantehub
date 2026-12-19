import React, { useState, useCallback } from 'react';
import { toast } from 'react-toastify';
import { flattenFormErrors, useZodForm } from '@/hooks/useZodForm';
import type { CharacteristicCategoryApplication } from '../../../../../../../shared-utils/categoryCharacteristicApplication';
import {
  createEnvironment,
  updateEnvironment,
  createCategory,
  updateCategory,
  fetchCategoryAttributes,
  fetchActiveCharacteristics,
  fetchCharacteristicCategoryApplications,
  type CategoryAttributeSelection,
  type ActiveCharacteristic,
} from '@/pages/utils/categoryService';
import type {
  EnvironmentNode,
  CategoryNode,
  ModalType,
  EditingNode,
  ActiveViewType,
  CategoryFilterType,
} from '../types/categoryEnvironment.types';
import {
  areIdsEqual,
  buildCategoryFormSchema,
  buildLoadedCharacteristicApplications,
  normalizeCharacteristicApplicationsForSave,
} from './categoryCharacteristicPolicy';
import { useCategoriesCatalogData } from './useCategoriesCatalogData';

export function useCategoriesAndEnvironments() {
  const catalog = useCategoriesCatalogData();
  const { environments, categories, loadData } = catalog;
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const [activeView, setActiveView] = useState<ActiveViewType>('ambiente');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilterType>('todas');
  const [searchTerm, setSearchTerm] = useState<string>('');

  const [showModal, setShowModal] = useState<ModalType | null>(null);
  const [editingNode, setEditingNode] = useState<EditingNode | null>(null);
  const [nameInput, setNameInput] = useState<string>('');
  const [selectedLinks, setSelectedLinks] = useState<string[]>([]);
  const [initialSelectedLinks, setInitialSelectedLinks] = useState<string[]>([]);
  const [selectedAttributes, setSelectedAttributes] = useState<CategoryAttributeSelection[]>([]);
  const [initialAttributeIds, setInitialAttributeIds] = useState<string[]>([]);
  const [isLoadingAttributes, setIsLoadingAttributes] = useState<boolean>(false);
  const [attributeLoadFailed, setAttributeLoadFailed] = useState<boolean>(false);
  const [activeCharacteristics, setActiveCharacteristics] = useState<ActiveCharacteristic[]>([]);
  const [selectedCharacteristicApplications, setSelectedCharacteristicApplications] = useState<
    CharacteristicCategoryApplication[]
  >([]);
  const [isLoadingCharacteristicApplications, setIsLoadingCharacteristicApplications] =
    useState<boolean>(false);
  const [characteristicApplicationsLoadFailed, setCharacteristicApplicationsLoadFailed] =
    useState<boolean>(false);

  const categorySchema = buildCategoryFormSchema(showModal, activeCharacteristics);
  const { validateAndRun: validateCategory } = useZodForm(categorySchema, {
    name: nameInput,
    linkedIds: selectedLinks,
    attributes: selectedAttributes.map((attribute) => ({ ...attribute })),
    characteristicApplications: selectedCharacteristicApplications.map((application) => ({
      ...application,
    })),
  });

  const loadCharacteristicApplications = useCallback(
    async (categoryId?: string, categoryName = '') => {
      setIsLoadingCharacteristicApplications(true);
      setCharacteristicApplicationsLoadFailed(false);
      setActiveCharacteristics([]);
      setSelectedCharacteristicApplications([]);
      try {
        const [characteristics, savedApplications] = await Promise.all([
          fetchActiveCharacteristics(),
          categoryId ? fetchCharacteristicCategoryApplications(categoryId) : Promise.resolve([]),
        ]);
        setActiveCharacteristics(characteristics);
        setSelectedCharacteristicApplications(
          buildLoadedCharacteristicApplications(characteristics, savedApplications, categoryName)
        );
      } catch (error) {
        console.error(
          '[useCategoriesAndEnvironments] Erro ao carregar aplicações das características:',
          error
        );
        setCharacteristicApplicationsLoadFailed(true);
        toast.error('Não foi possível carregar as aplicações das características desta categoria.');
      } finally {
        setIsLoadingCharacteristicApplications(false);
      }
    },
    []
  );

  const closeForm = useCallback(() => {
    setShowModal(null);
    setEditingNode(null);
    setNameInput('');
    setSelectedLinks([]);
    setInitialSelectedLinks([]);
    setSelectedAttributes([]);
    setInitialAttributeIds([]);
    setIsLoadingAttributes(false);
    setAttributeLoadFailed(false);
    setActiveCharacteristics([]);
    setSelectedCharacteristicApplications([]);
    setIsLoadingCharacteristicApplications(false);
    setCharacteristicApplicationsLoadFailed(false);
  }, []);

  const handleSave = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      return validateCategory(
        {
          name: nameInput,
          linkedIds: selectedLinks,
          attributes: selectedAttributes.map((attribute) => ({ ...attribute })),
          characteristicApplications: selectedCharacteristicApplications.map((application) => ({
            ...application,
          })),
        },
        async (values) => {
          const name = values.name;
          const characteristicApplications = normalizeCharacteristicApplicationsForSave(
            values.characteristicApplications,
            name
          );
          if (!name) {
            toast.error('O nome não pode estar vazio.');
            return;
          }

          const isEnv = showModal === 'ambiente';
          if (
            !isEnv &&
            (isLoadingAttributes ||
              attributeLoadFailed ||
              isLoadingCharacteristicApplications ||
              characteristicApplicationsLoadFailed)
          ) {
            toast.error('Aguarde o carregamento das características antes de salvar.');
            return;
          }

          const duplicate = isEnv
            ? environments.find(
                (item) => item.name.trim().toUpperCase() === name && item.id !== editingNode?.id
              )
            : categories.find(
                (item) => item.name.trim().toUpperCase() === name && item.id !== editingNode?.id
              );

          if (duplicate) {
            toast.error(`Já existe um ${isEnv ? 'Ambiente' : 'Categoria'} com o nome "${name}".`);
            return;
          }

          setIsSubmitting(true);
          try {
            if (editingNode?.id) {
              const linksUnchanged = areIdsEqual(values.linkedIds, initialSelectedLinks);
              const environmentIds = linksUnchanged ? undefined : values.linkedIds;
              if (isEnv) {
                await updateEnvironment(editingNode.id, name, environmentIds);
              } else {
                await updateCategory(
                  editingNode.id,
                  name,
                  environmentIds,
                  values.attributes,
                  undefined,
                  characteristicApplications
                );
              }
              toast.success(isEnv ? 'Ambiente atualizado!' : 'Categoria atualizada!');
            } else {
              if (isEnv) {
                await createEnvironment(name, values.linkedIds);
              } else {
                await createCategory(
                  name,
                  values.linkedIds,
                  values.attributes,
                  { meta_title: `${name} | Móveis Morante` },
                  characteristicApplications
                );
              }
              toast.success(isEnv ? 'Ambiente criado!' : 'Categoria criada!');
            }
            closeForm();
            await loadData(true);
          } catch (err) {
            console.error('[useCategoriesAndEnvironments] Erro ao salvar:', err);
            toast.error('Erro ao salvar.');
          } finally {
            setIsSubmitting(false);
          }
        },
        (errors) => toast.error(Object.values(flattenFormErrors(errors))[0])
      );
    },
    [
      nameInput,
      showModal,
      environments,
      categories,
      editingNode,
      selectedLinks,
      initialSelectedLinks,
      selectedAttributes,
      selectedCharacteristicApplications,
      isLoadingAttributes,
      attributeLoadFailed,
      isLoadingCharacteristicApplications,
      characteristicApplicationsLoadFailed,
      closeForm,
      loadData,
      validateCategory,
    ]
  );

  const openEditEnvironment = useCallback((env: EnvironmentNode) => {
    setEditingNode({ id: env.id, type: 'ambiente' });
    setNameInput(env.name);
    setSelectedLinks(env.categories || []);
    setInitialSelectedLinks(env.categories || []);
    setShowModal('ambiente');
  }, []);

  const openEditCategory = useCallback(
    async (cat: CategoryNode) => {
      setEditingNode({ id: cat.id, type: 'categoria' });
      setNameInput(cat.name);
      setSelectedLinks(cat.parents || []);
      setInitialSelectedLinks(cat.parents || []);
      setSelectedAttributes([]);
      setInitialAttributeIds([]);
      setAttributeLoadFailed(false);
      setIsLoadingAttributes(true);
      setShowModal('categoria');
      void loadCharacteristicApplications(cat.id, cat.name);

      try {
        const attrs = await fetchCategoryAttributes(cat.id);
        setSelectedAttributes(attrs);
        setInitialAttributeIds(attrs.map((attr) => attr.id));
      } catch (err) {
        console.error('Erro ao buscar características:', err);
        setAttributeLoadFailed(true);
        toast.error('Não foi possível carregar as características obrigatórias desta categoria.');
      } finally {
        setIsLoadingAttributes(false);
      }
    },
    [loadCharacteristicApplications]
  );

  const openNewEnvironment = useCallback(() => {
    setEditingNode(null);
    setNameInput('');
    setSelectedLinks([]);
    setInitialSelectedLinks([]);
    setSelectedAttributes([]);
    setSelectedCharacteristicApplications([]);
    setShowModal('ambiente');
  }, []);

  const openNewCategory = useCallback(
    (preSelectedEnvId?: string) => {
      setEditingNode(null);
      setNameInput('');
      setSelectedLinks(preSelectedEnvId ? [preSelectedEnvId] : []);
      setInitialSelectedLinks(preSelectedEnvId ? [preSelectedEnvId] : []);
      setSelectedAttributes([]);
      setInitialAttributeIds([]);
      setAttributeLoadFailed(false);
      setIsLoadingAttributes(false);
      setShowModal('categoria');
      void loadCharacteristicApplications();
    },
    [loadCharacteristicApplications]
  );

  const toggleLink = useCallback((id: string) => {
    setSelectedLinks((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const handleViewOrphans = useCallback(() => {
    setActiveView('categoria');
    setCategoryFilter('sem_ambiente');
  }, []);

  const hasAddedRequiredAttributes = selectedAttributes.some(
    (attr) => !initialAttributeIds.includes(attr.id)
  );

  return {
    environments: catalog.environments,
    categories: catalog.categories,
    loading: catalog.loading,
    refreshing: catalog.refreshing,
    isSubmitting,
    showModal,
    editingNode,
    nameInput,
    setNameInput,
    selectedLinks,
    selectedAttributes,
    setSelectedAttributes,
    selectedCharacteristicApplications,
    setSelectedCharacteristicApplications,
    isLoadingCharacteristicApplications,
    characteristicApplicationsLoadFailed,
    isLoadingAttributes,
    attributeLoadFailed,
    hasAddedRequiredAttributes,
    closeForm,
    handleSave,
    handleDelete: catalog.handleDelete,
    handleUnlink: catalog.handleUnlink,
    openEditEnvironment,
    openEditCategory,
    openNewEnvironment,
    openNewCategory,
    toggleLink,
    activeView,
    setActiveView,
    categoryFilter,
    setCategoryFilter,
    searchTerm,
    setSearchTerm,
    handleViewOrphans,
    totalEnvironments: catalog.totalEnvironments,
    totalCategories: catalog.totalCategories,
    totalOrphans: catalog.totalOrphans,
    totalWithEnvironment: catalog.totalWithEnvironment,
  };
}
