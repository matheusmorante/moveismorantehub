'use client';

import React, { useMemo } from 'react';
import { ExternalLink } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import type { CategoryRelationship, ProductFormData, StoreCategory } from '../../types';

interface Step2CategoryChecklistProps {
  selectedCategoryIds: string[];
  categories: StoreCategory[];
  categoryRelationships: CategoryRelationship[];
  onOpenCategoriesManager: () => void;
  setFormData: React.Dispatch<React.SetStateAction<ProductFormData>>;
}

/**
 * Multi-select category checklist displaying linked environment names for each catalog category.
 */
export function Step2CategoryChecklist({
  selectedCategoryIds,
  categories,
  categoryRelationships,
  onOpenCategoriesManager,
  setFormData,
}: Step2CategoryChecklistProps) {
  const environmentById = useMemo(() => {
    const map = new Map<string, StoreCategory>();
    for (const item of categories) {
      if (item.type === 'environment') map.set(item.id, item);
    }
    return map;
  }, [categories]);

  const selectableCategories = useMemo(
    () => categories.filter((cat) => cat.type === 'category'),
    [categories]
  );

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-sm font-bold text-gray-700">
          Categoria(s) <span className="text-red-500">*</span>
        </label>
        <button
          type="button"
          onClick={onOpenCategoriesManager}
          className="flex items-center gap-1 text-xs text-primary font-semibold hover:underline transition-colors cursor-pointer"
        >
          <ExternalLink className="h-3 w-3" />
          Gerenciar
        </button>
      </div>
      <div className="mt-2 max-h-[320px] overflow-y-auto rounded-xl border bg-gray-50/50 p-2 custom-scrollbar">
        {selectableCategories.map((cat) => {
          const environmentNames = categoryRelationships
            .filter((rel) => rel.child_id === cat.id)
            .map((rel) => environmentById.get(rel.parent_id)?.name)
            .filter((name): name is string => Boolean(name));

          return (
            <label
              key={cat.id}
              className="flex w-full cursor-pointer items-center gap-3 rounded-lg border border-transparent bg-white/50 p-3 transition-all hover:border-gray-200 hover:bg-white"
            >
              <Checkbox
                checked={selectedCategoryIds.includes(cat.id)}
                onCheckedChange={(checked) => {
                  setFormData((prev) => ({
                    ...prev,
                    category_ids: checked
                      ? [...prev.category_ids, cat.id]
                      : prev.category_ids.filter((id) => id !== cat.id),
                  }));
                }}
              />
              <div className="min-w-0">
                <span className="block text-sm font-medium">{cat.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {environmentNames.length
                    ? `Ambientes: ${environmentNames.join(', ')}`
                    : 'Sem ambiente vinculado'}
                </span>
              </div>
            </label>
          );
        })}
      </div>
    </div>
  );
}
