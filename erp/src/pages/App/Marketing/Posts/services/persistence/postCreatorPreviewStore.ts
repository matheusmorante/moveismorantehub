import { supabase } from '@/pages/utils/supabaseConfig';
import type { PostPreviewCache } from '../../types/postCreator';
import { localPostCreator, writeLocal } from '../postCreatorLocalStore';
import { previewIdsToPrune, previewsForContext } from '../previewHistory';

const now = () => new Date().toISOString();

function previewFromRow(row: any): PostPreviewCache {
  return {
    id: row.id,
    campaignId: row.campaign_id,
    productId: row.product_id,
    format: row.format,
    inputHash: row.input_hash,
    imageUrl: row.image_url,
    status: row.status || 'UPDATED',
    accepted: row.accepted === true,
    pinned: row.pinned === true,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalizePreview(preview: PostPreviewCache): PostPreviewCache {
  return { ...preview, accepted: preview.accepted === true, pinned: preview.pinned === true };
}

function storePreviews(previews: PostPreviewCache[]) {
  try {
    writeLocal('previews', previews);
  } catch {
    /* O banco continua sendo a fonte persistente se o limite do navegador for atingido. */
  }
}

export const postCreatorPreviewMethods = {
  async previewHistory(
    campaignId: string,
    productId: string,
    format: PostPreviewCache['format']
  ): Promise<PostPreviewCache[]> {
    try {
      const { data, error } = await supabase
        .from('post_creator_previews')
        .select('*')
        .eq('campaign_id', campaignId)
        .eq('product_id', productId)
        .eq('format', format)
        .order('created_at', { ascending: false });
      if (!error && data) {
        const history = data.map(previewFromRow);
        const others = localPostCreator
          .previews()
          .map(normalizePreview)
          .filter(
            (item) =>
              item.campaignId !== campaignId ||
              item.productId !== productId ||
              item.format !== format
          );
        storePreviews([...history, ...others]);
        return history;
      }
    } catch {
      /* fallback local */
    }
    return previewsForContext(
      localPostCreator.previews().map(normalizePreview),
      campaignId,
      productId,
      format
    );
  },
  async preview(
    inputHash: string,
    campaignId?: string,
    productId?: string,
    format?: PostPreviewCache['format']
  ): Promise<PostPreviewCache | undefined> {
    const values =
      campaignId && productId && format
        ? await this.previewHistory(campaignId, productId, format)
        : localPostCreator.previews().map(normalizePreview);
    return values.find(
      (preview) => preview.inputHash === inputHash && preview.status === 'UPDATED'
    );
  },
  async savePreview(preview: PostPreviewCache): Promise<void> {
    const normalized = normalizePreview(preview);
    storePreviews([
      normalized,
      ...localPostCreator
        .previews()
        .map(normalizePreview)
        .filter((item) => item.id !== normalized.id),
    ]);
    const { error } = await supabase.from('post_creator_previews').upsert({
      id: normalized.id,
      campaign_id: normalized.campaignId,
      product_id: normalized.productId,
      format: normalized.format,
      input_hash: normalized.inputHash,
      image_url: normalized.imageUrl,
      status: normalized.status,
      accepted: normalized.accepted,
      pinned: normalized.pinned,
      created_at: normalized.createdAt,
      updated_at: normalized.updatedAt,
    });
    if (error) throw error;
    await this.prunePreviewHistory(normalized.campaignId, normalized.productId, normalized.format);
  },
  async acceptPreview(preview: PostPreviewCache): Promise<void> {
    const changedAt = now();
    const values = localPostCreator
      .previews()
      .map(normalizePreview)
      .map((item) =>
        item.campaignId === preview.campaignId &&
        item.productId === preview.productId &&
        item.format === preview.format
          ? { ...item, accepted: item.id === preview.id, updatedAt: changedAt }
          : item
      );
    storePreviews(values);
    const context = supabase
      .from('post_creator_previews')
      .update({ accepted: false, updated_at: changedAt })
      .eq('campaign_id', preview.campaignId)
      .eq('product_id', preview.productId)
      .eq('format', preview.format);
    const { error: clearError } = await context;
    if (clearError) throw clearError;
    const { error } = await supabase
      .from('post_creator_previews')
      .update({ accepted: true, updated_at: changedAt })
      .eq('id', preview.id);
    if (error) throw error;
  },
  async pinPreview(preview: PostPreviewCache, pinned: boolean): Promise<void> {
    const changedAt = now();
    storePreviews(
      localPostCreator
        .previews()
        .map(normalizePreview)
        .map((item) => (item.id === preview.id ? { ...item, pinned, updatedAt: changedAt } : item))
    );
    const { error } = await supabase
      .from('post_creator_previews')
      .update({ pinned, updated_at: changedAt })
      .eq('id', preview.id);
    if (error) throw error;
  },
  async removePreview(preview: PostPreviewCache): Promise<void> {
    storePreviews(localPostCreator.previews().filter((item) => item.id !== preview.id));
    const { error } = await supabase.from('post_creator_previews').delete().eq('id', preview.id);
    if (error) throw error;
  },
  async prunePreviewHistory(
    campaignId: string,
    productId: string,
    format: PostPreviewCache['format']
  ): Promise<void> {
    const history = previewsForContext(
      localPostCreator.previews().map(normalizePreview),
      campaignId,
      productId,
      format
    );
    const ids = previewIdsToPrune(history);
    if (!ids.length) return;
    storePreviews(localPostCreator.previews().filter((item) => !ids.includes(item.id)));
    const { error } = await supabase.from('post_creator_previews').delete().in('id', ids);
    if (error) throw error;
  },
};
