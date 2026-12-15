import { supabase } from '../../../../services/supabaseClient';

export interface MobileOpportunity {
  id: string;
  name: string;
  slug?: string | null;
  image_url?: string | null;
}

export const fetchMobileOpportunities = async (): Promise<MobileOpportunity[]> => {
  try {
    const { data, error } = await supabase
      .from('opportunities')
      .select('id, name, slug, image_url')
      .eq('active', true)
      .order('name', { ascending: true });

    if (error) {
      console.warn('[MobileOpportunityService] Erro ao buscar oportunidades:', error);
      return [];
    }
    return data || [];
  } catch (err) {
    console.error('[MobileOpportunityService] Exceção:', err);
    return [];
  }
};
