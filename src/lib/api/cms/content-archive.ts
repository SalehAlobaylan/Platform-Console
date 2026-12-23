import { cmsClient } from '@/lib/api/client';

export interface ArchivePreviewRequest {
  ids: string[];
  cascade_children?: boolean;
}

export interface ArchivePreviewResponse {
  selected_count: number;
  child_count: number;
  total_count: number;
  total_bytes: number;
  parent_bytes: number;
  child_bytes: number;
  parent_media_count: number;
  child_media_count: number;
  available_child_count: number;
  available_child_bytes: number;
  media_item_count: number;
  already_archived_count: number;
  active_stage_count: number;
  active_stage_item_ids: string[];
}

export type ArchiveMode = 'archive_all' | 'reclaim_parent_media_only';

export interface ArchiveAndPurgeRequest {
  ids: string[];
  mode?: ArchiveMode;
  cascade_children?: boolean;
  purge_media?: boolean;
  preserve_thumbnails?: boolean;
}

export interface ArchiveAndPurgeResponse {
  archived_count: number;
  cascaded_children_count: number;
  cancelled_stages_count: number;
  purged_count: number;
  deleted_objects: number;
  freed_bytes: number;
  message: string;
}

export async function previewArchiveContent(
  req: ArchivePreviewRequest,
): Promise<ArchivePreviewResponse> {
  return cmsClient.post<ArchivePreviewResponse>(
    '/admin/content/archive-preview',
    req,
  );
}

export async function archiveAndPurgeContent(
  req: ArchiveAndPurgeRequest,
): Promise<ArchiveAndPurgeResponse> {
  return cmsClient.post<ArchiveAndPurgeResponse>(
    '/admin/content/archive-and-purge',
    req,
  );
}
