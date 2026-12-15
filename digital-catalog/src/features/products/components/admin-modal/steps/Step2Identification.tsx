'use client';

import React from 'react';
import { Layers } from 'lucide-react';
import type { CategoryRelationship, Opportunity, ProductFormData, StoreCategory } from '../types';
import { Step2NameSlugFields } from './identification/Step2NameSlugFields';
import { Step2PricingFields } from './identification/Step2PricingFields';
import { Step2OpportunityField } from './identification/Step2OpportunityField';
import { Step2CategoryChecklist } from './identification/Step2CategoryChecklist';

interface Step2IdentificationProps {
  formData: ProductFormData;
  setFormData: React.Dispatch<React.SetStateAction<ProductFormData>>;
  autoSlug: boolean;
  setAutoSlug: React.Dispatch<React.SetStateAction<boolean>>;
  discountPercent: string;
  setDiscountPercent: React.Dispatch<React.SetStateAction<string>>;
  discountFixed: string;
  setDiscountFixed: React.Dispatch<React.SetStateAction<string>>;
  opportunities: Opportunity[];
  categories: StoreCategory[];
  categoryRelationships: CategoryRelationship[];
  onOpenCategoriesManager: () => void;
}

/**
 * Step 2 of the catalog admin product modal: identification, pricing, opportunity seal, and categories.
 */
export function Step2Identification({
  formData,
  setFormData,
  autoSlug,
  setAutoSlug,
  discountPercent,
  setDiscountPercent,
  discountFixed,
  setDiscountFixed,
  opportunities,
  categories,
  categoryRelationships,
  onOpenCategoriesManager,
}: Step2IdentificationProps) {
  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex items-center gap-2 text-primary font-bold border-b pb-2">
        <Layers className="h-5 w-5" />
        <span>Identificação & Preço</span>
      </div>

      <Step2NameSlugFields
        name={formData.name}
        slug={formData.slug}
        autoSlug={autoSlug}
        setAutoSlug={setAutoSlug}
        setFormData={setFormData}
      />

      <Step2PricingFields
        price={formData.price}
        promoPrice={formData.promo_price}
        discountPercent={discountPercent}
        setDiscountPercent={setDiscountPercent}
        discountFixed={discountFixed}
        setDiscountFixed={setDiscountFixed}
        setFormData={setFormData}
        opportunityField={
          <Step2OpportunityField
            opportunityId={formData.opportunity_id}
            opportunities={opportunities}
            setFormData={setFormData}
          />
        }
      />

      <Step2CategoryChecklist
        selectedCategoryIds={formData.category_ids}
        categories={categories}
        categoryRelationships={categoryRelationships}
        onOpenCategoriesManager={onOpenCategoriesManager}
        setFormData={setFormData}
      />
    </div>
  );
}
