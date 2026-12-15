'use client';

import React from 'react';
import { Input } from '@/components/ui/input';
import type { ProductFormData } from '../../types';
import { generateSlug } from '../../utils/slugAndSkuUtils';

interface Step2NameSlugFieldsProps {
  name: string;
  slug: string;
  autoSlug: boolean;
  setAutoSlug: React.Dispatch<React.SetStateAction<boolean>>;
  setFormData: React.Dispatch<React.SetStateAction<ProductFormData>>;
}

/**
 * Product name and URL slug fields with automatic/manual slug generation toggle.
 */
export function Step2NameSlugFields({
  name,
  slug,
  autoSlug,
  setAutoSlug,
  setFormData,
}: Step2NameSlugFieldsProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div className="space-y-2">
        <label className="text-sm font-bold text-gray-700">
          Nome do Produto <span className="text-red-500">*</span>
        </label>
        <Input
          placeholder="Nome do produto"
          value={name}
          onChange={(event) => {
            const nextName = event.target.value;
            setFormData((prev) => ({
              ...prev,
              name: nextName,
              slug: autoSlug ? generateSlug(nextName) : prev.slug,
            }));
          }}
          className="h-12 text-lg"
          required
        />
      </div>

      <div className="space-y-2">
        <div className="flex justify-between items-center">
          <label className="text-sm font-bold text-gray-700">
            Slug (URL) <span className="text-red-500">*</span>
          </label>
          <button
            type="button"
            onClick={() => setAutoSlug((prev) => !prev)}
            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition-colors ${
              autoSlug
                ? 'bg-green-100 text-green-700 border-green-200'
                : 'bg-gray-100 text-gray-500 border-gray-200'
            }`}
          >
            {autoSlug ? 'Automático' : 'Manual'}
          </button>
        </div>
        <Input
          placeholder="slug-do-produto"
          value={slug}
          onChange={(event) => {
            const formattedSlug = event.target.value.toLowerCase().replace(/ /g, '-');
            setFormData((prev) => ({
              ...prev,
              slug: formattedSlug,
            }));
          }}
          className="h-12"
          readOnly={autoSlug}
          required
        />
      </div>
    </div>
  );
}
