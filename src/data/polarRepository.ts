import type { Supa } from '@/lib/supabase/types';
import { RepositoryError, unwrap, unwrapMaybe } from '@/data/errors';
import type { PolarInboxSource } from '@/types/db';

/**
 * Polar AccessLink: the inbox of rides fetched from Polar, and the calls to
 * the `polar-accesslink` Edge Function that holds the tokens.
 *
 * Tokens never pass through here — `polar_connections.access_token` is not
 * even selectable by this client (column grants). This module only sees the
 * connection STATUS, through the function.
 */

export interface PolarInboxItem {
  id: string;
  /** Null for an archive ride (no account). */
  user_id: string | null;
  polar_exercise_id: string;
  started_at: string;
  duration_sec: number | null;
  sport: string | null;
  has_hr: boolean;
  suggested_horse_id: string | null;
  /** Where the ride came from: AccessLink, or the archive (Coach / personal export). */
  source: PolarInboxSource;
  watch: string | null;
  /** Archive rides: up to 3 ranked horse suggestions and why. */
  suggested_horse_ids: string[];
  suggestion_reason: string | null;
}

export interface PolarInboxRecord extends PolarInboxItem {
  org_id: string;
  /** AccessLink rides only. */
  tcx: string | null;
  /** Archive rides: the gzipped raw file in the private bucket `polar-archive`. */
  raw_path: string | null;
  status: 'pending' | 'imported' | 'dismissed';
}

export const POLAR_ARCHIVE_BUCKET = 'polar-archive';

export interface PolarConnectionStatus {
  status: 'active' | 'revoked' | 'error';
  connectedAt: string;
  lastSyncedAt: string | null;
  lastError: string | null;
}

export interface PolarStatus {
  /** False until Polar has approved the client and the secrets are set. */
  configured: boolean;
  connection: PolarConnectionStatus | null;
}

const LIST_COLUMNS =
  'id, user_id, polar_exercise_id, started_at, duration_sec, sport, has_hr, suggested_horse_id, source, watch, suggested_horse_ids, suggestion_reason';

/**
 * The gzipped raw file of an archive ride. Staff of the org may read their
 * own org folder (storage policy polar_archive_object_read, 20261223000000).
 */
export async function downloadArchiveRaw(supa: Supa, rawPath: string): Promise<Uint8Array> {
  const { data, error } = await supa.storage.from(POLAR_ARCHIVE_BUCKET).download(rawPath);
  if (error || !data) {
    throw new RepositoryError(`downloadArchiveRaw: ${error?.message ?? 'no data'}`);
  }
  return new Uint8Array(await data.arrayBuffer());
}

/** Rides waiting for a horse, newest first. Never the TCX — it is large. */
export async function listPendingInbox(supa: Supa, limit = 50): Promise<PolarInboxItem[]> {
  return unwrap<PolarInboxItem[]>(
    await supa
      .from('polar_inbox')
      .select(LIST_COLUMNS)
      .eq('status', 'pending')
      .order('started_at', { ascending: false })
      .limit(limit),
    'listPendingInbox',
  );
}

export async function getInboxRecord(supa: Supa, id: string): Promise<PolarInboxRecord | null> {
  return unwrapMaybe<PolarInboxRecord>(
    await supa.from('polar_inbox').select('*').eq('id', id).maybeSingle(),
    'getInboxRecord',
  );
}

export async function setInboxStatus(
  supa: Supa,
  id: string,
  status: 'imported' | 'dismissed',
  sessionId: string | null,
): Promise<void> {
  unwrap(
    await supa
      .from('polar_inbox')
      .update({ status, session_id: sessionId })
      .eq('id', id)
      .select('id'),
    'setInboxStatus',
  );
}

export type PolarAction = 'status' | 'authorize' | 'sync' | 'disconnect';

export interface PolarActionResult extends Partial<PolarStatus> {
  url?: string;
  fetched?: number;
  skipped?: number;
  error?: string;
}

export async function invokePolar(supa: Supa, action: PolarAction): Promise<PolarActionResult> {
  const { data, error } = await supa.functions.invoke<PolarActionResult>('polar-accesslink', {
    body: { action },
  });
  if (error) throw new Error(`polar-accesslink ${action}: ${error.message}`);
  return data ?? {};
}
