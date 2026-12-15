'use client';

import React from 'react';
import { ExternalLink } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { resolveOpportunityVisualMeta } from '@/features/products/utils/opportunityDisplay';
import type { Opportunity, ProductFormData } from '../../types';

interface Step2OpportunityFieldProps {
  opportunityId: string | null;
  opportunities: Opportunity[];
  setFormData: React.Dispatch<React.SetStateAction<ProductFormData>>;
}

/**
 * Selects the merchandising opportunity for the catalog product and previews its official seal.
 */
export function Step2OpportunityField({
  opportunityId,
  opportunities,
  setFormData,
}: Step2OpportunityFieldProps) {
  const selectedOpportunity = opportunities.find((item) => item.id === opportunityId);
  const selectedVisual = resolveOpportunityVisualMeta(selectedOpportunity);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-sm font-bold text-gray-700">Oportunidade</label>
        <a
          href="/admin/opportunities"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-xs text-primary font-semibold hover:underline transition-colors"
        >
          <ExternalLink className="h-3 w-3" />
          Gerenciar
        </a>
      </div>
      <Select
        value={opportunityId || 'none'}
        onValueChange={(value) => {
          const nextOppId = value === 'none' ? null : value;
          const nextOpp = opportunities.find((item) => item.id === nextOppId);
          const isOppSalvado = resolveOpportunityVisualMeta(nextOpp)?.kind === 'salvados';
          setFormData((prev) => ({
            ...prev,
            opportunity_id: nextOppId,
            is_salvado: isOppSalvado,
          }));
        }}
      >
        <SelectTrigger className="h-12 border-2 rounded-xl bg-white">
          <SelectValue placeholder="Selecione..." />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">Nenhuma (Produto Normal)</SelectItem>
          {opportunities.map((opp) => (
            <SelectItem key={opp.id} value={opp.id}>
              <div className="flex items-center gap-2">
                <div className={`h-2.5 w-2.5 rounded-full ${opp.badge_color}`} />
                {opp.name}
              </div>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {selectedOpportunity && selectedVisual?.badgeImage && (
        <div
          data-testid="catalog-admin-opportunity-seal-preview"
          className="mt-1.5 flex items-center gap-2.5 rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5"
        >
          <img
            src={selectedVisual.badgeImage.src}
            alt={`Selo ${selectedVisual.badgeImage.alt}`}
            className="h-8 w-auto max-w-[120px] object-contain"
          />
          <span className="text-xs font-semibold text-gray-600">
            Selo vinculado: {selectedOpportunity.name}
          </span>
        </div>
      )}
    </div>
  );
}
