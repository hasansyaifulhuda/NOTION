import crypto from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import type { SupabaseClient } from "@supabase/supabase-js";
import { collectSubtreeIds, getPageDepth } from "@/lib/pageHierarchy";
import { sanitizeTiptapDocument } from "@/lib/sanitize";
import {
  CURRENT_SCHEMA_VERSION,
  isExpiredTrashTimestamp,
  MAX_VERSION_SNAPSHOTS_PER_PAGE,
  migratePageSchema,
} from "@/lib/schemaMigration";
import {
  createServerServiceClient,
  createServerSupabaseClient,
} from "@/lib/server/session";
import type { BackupSnapshot, TiptapDocument, WorkspacePage } from "@/types/workspace";

const BACKUP_SUBFOLDER_NAME = "_CLOUDNOTE_BACKUPS";
const MAX_DRIVE_BACKUPS = 12;
const BACKUP_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;
const DRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{8,128}$/;

const PAGE_FULL_COLUMNS =
  "id, parent_id, slug, title, icon, cover_url, content_md, blocks, position, is_published, deleted_at, created_at, updated_at";

export interface DriveBackupItem {
  id: string;
  name: string;
  size: number;
  createdTime: string;
  modifiedTime: string;
  mimeType: string;
}

export interface BackupGcSummary {
  trashedPurged: number;
  versionsPruned: number;
}

export interface AutoBackupRunResult {
  pinged: boolean;
  backupCreated: boolean;
  reason: string;
  backup?: DriveBackupItem;
  latestBackup?: DriveBackupItem;
  totalPages?: number;
  rotatedDeleted: number;
  totalBackups: number;
  gc: BackupGcSummary;
}

export function verifyCronBearerToken(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim() ?? "";
  if (!secret) return false;

  const authHeader = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match?.[1]) return false;

  const suppliedToken = match[1].trim();
  const expectedDigest = crypto.createHash("sha256").update(secret).digest();
  const suppliedDigest = crypto.createHash("sha256").update(suppliedToken).digest();
  return crypto.timingSafeEqual(expectedDigest, suppliedDigest);
}

function getDriveRootFolderId(): string {
  const id = (
    process.env.GOOGLE_DRIVE_FOLDER_ID ||
    process.env.NEXT_PUBLIC_GOOGLE_DRIVE_FOLDER_ID ||
    ""
  ).trim();
  if (!id || !DRIVE_ID_REGEX.test(id)) {
    throw new Error("ID folder Google Drive root belum dikonfigurasi.");
  }
  return id;
}

export async function mintServerDriveToken(): Promise<string> {
  const tokenUrl = process.env.NEXT_PUBLIC_GDRIVE_TOKEN_URL?.trim();
  if (!tokenUrl) {
    throw new Error("NEXT_PUBLIC_GDRIVE_TOKEN_URL belum dikonfigurasi.");
  }
  const res = await fetch(tokenUrl, {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
  });
  const payload = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    error?: string;
  };
  if (!res.ok || !payload.access_token) {
    throw new Error(
      payload.error
        ? `Gagal mendapatkan token Drive: ${payload.error}`
        : `Gagal mendapatkan token Drive (HTTP ${res.status}).`
    );
  }
  return payload.access_token;
}

export async function ensureBackupSubfolder(
  token: string,
  rootFolderId = getDriveRootFolderId()
): Promise<string> {
  const query = [
    `mimeType = 'application/vnd.google-apps.folder'`,
    `name = '${BACKUP_SUBFOLDER_NAME}'`,
    `'${rootFolderId}' in parents`,
    `trashed = false`,
  ].join(" and ");

  const listUrl = new URL("https://www.googleapis.com/drive/v3/files");
  listUrl.searchParams.set("q", query);
  listUrl.searchParams.set("fields", "files(id, name)");
  listUrl.searchParams.set("pageSize", "1");

  const listRes = await fetch(listUrl.toString(), {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!listRes.ok) {
    throw new Error(`Gagal memeriksa folder backup Drive (HTTP ${listRes.status}).`);
  }
  const listData = (await listRes.json()) as { files?: Array<{ id: string }> };
  if (listData.files?.[0]?.id) {
    return listData.files[0].id;
  }

  const createRes = await fetch(
    "https://www.googleapis.com/drive/v3/files?fields=id,name",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        name: BACKUP_SUBFOLDER_NAME,
        mimeType: "application/vnd.google-apps.folder",
        parents: [rootFolderId],
      }),
    }
  );
  if (!createRes.ok) {
    throw new Error(`Gagal membuat folder ${BACKUP_SUBFOLDER_NAME} di Drive (HTTP ${createRes.status}).`);
  }
  const created = (await createRes.json()) as { id?: string };
  if (!created.id) {
    throw new Error("Respons pembuatan folder backup Drive tidak memiliki ID.");
  }
  return created.id;
}

export async function listDriveBackups(
  token: string,
  backupFolderId: string
): Promise<DriveBackupItem[]> {
  const query = [
    `'${backupFolderId}' in parents`,
    `trashed = false`,
    `mimeType != 'application/vnd.google-apps.folder'`,
  ].join(" and ");

  const url = new URL("https://www.googleapis.com/drive/v3/files");
  url.searchParams.set("q", query);
  url.searchParams.set(
    "fields",
    "files(id, name, size, createdTime, modifiedTime, mimeType)"
  );
  url.searchParams.set("orderBy", "createdTime desc");
  url.searchParams.set("pageSize", "30");

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error(`Gagal membaca daftar backup Drive (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as {
    files?: Array<{
      id: string;
      name: string;
      size?: string;
      createdTime?: string;
      modifiedTime?: string;
      mimeType?: string;
    }>;
  };

  return (data.files ?? [])
    .filter((f) => /\.json(?:\.gz)?$/i.test(f.name))
    .map((f) => ({
      id: f.id,
      name: f.name,
      size: Number(f.size ?? 0) || 0,
      createdTime: f.createdTime || f.modifiedTime || "",
      modifiedTime: f.modifiedTime || f.createdTime || "",
      mimeType: f.mimeType || "application/gzip",
    }));
}

async function uploadPrivateGzipBackup(
  token: string,
  backupFolderId: string,
  fileName: string,
  gzBytes: Uint8Array
): Promise<DriveBackupItem> {
  const metadata = {
    name: fileName,
    mimeType: "application/gzip",
    parents: [backupFolderId],
  };

  const boundary = `cloudnote_backup_${crypto.randomUUID().replace(/-/g, "")}`;
  const encoder = new TextEncoder();
  const part1 = encoder.encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(
      metadata
    )}\r\n--${boundary}\r\nContent-Type: application/gzip\r\n\r\n`
  );
  const part2 = encoder.encode(`\r\n--${boundary}--`);

  const body = new Uint8Array(part1.length + gzBytes.length + part2.length);
  body.set(part1, 0);
  body.set(gzBytes, part1.length);
  body.set(part2, part1.length + gzBytes.length);

  const res = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,createdTime,modifiedTime,mimeType",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      signal: AbortSignal.timeout(45_000),
      body: Uint8Array.from(body).buffer,
    }
  );
  if (!res.ok) {
    throw new Error(`Gagal mengunggah backup Drive (HTTP ${res.status}).`);
  }
  const created = (await res.json()) as {
    id: string;
    name: string;
    size?: string;
    createdTime?: string;
    modifiedTime?: string;
    mimeType?: string;
  };
  return {
    id: created.id,
    name: created.name,
    size: Number(created.size ?? gzBytes.length) || gzBytes.length,
    createdTime: created.createdTime || new Date().toISOString(),
    modifiedTime: created.modifiedTime || new Date().toISOString(),
    mimeType: created.mimeType || "application/gzip",
  };
}

async function rotateOldBackups(
  token: string,
  backupFolderId: string,
  maxKeep = MAX_DRIVE_BACKUPS
): Promise<{ total: number; deleted: number }> {
  const backups = await listDriveBackups(token, backupFolderId);
  if (backups.length <= maxKeep) {
    return { total: backups.length, deleted: 0 };
  }

  let deleted = 0;
  for (const stale of backups.slice(maxKeep)) {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(stale.id)}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15_000),
      }
    );
    if (res.ok || res.status === 404) {
      deleted += 1;
    }
  }
  return { total: backups.length - deleted, deleted };
}

async function runDatabaseGarbageCollection(
  supabase: SupabaseClient
): Promise<BackupGcSummary> {
  let trashedPurged = 0;
  let versionsPruned = 0;

  try {
    const { data: trashRows } = await supabase
      .from("pages")
      .select("id, parent_id, deleted_at, created_at, updated_at, position, title, slug, is_published, icon, cover_url, content_md, blocks")
      .not("deleted_at", "is", null);

    const allTrash = (trashRows ?? []) as WorkspacePage[];
    const expiredRoots = allTrash.filter((p) =>
      isExpiredTrashTimestamp(p.deleted_at)
    );
    if (expiredRoots.length > 0) {
      const targetIds = collectSubtreeIds(
        allTrash,
        expiredRoots.map((p) => p.id)
      );
      const mapById = new Map(allTrash.map((p) => [p.id, p]));
      const ordered = allTrash
        .filter((p) => targetIds.has(p.id))
        .sort((a, b) => getPageDepth(b, mapById) - getPageDepth(a, mapById));

      for (const item of ordered) {
        const { error } = await supabase.from("pages").delete().eq("id", item.id);
        if (!error) trashedPurged += 1;
      }
    }
  } catch {
    // Keep going even if trash GC is partial.
  }

  // Optional cleanup when a server version_history table is present.
  try {
    const { data: versions, error } = await supabase
      .from("version_history")
      .select("id, page_id, created_at")
      .order("created_at", { ascending: false })
      .limit(2000);

    if (!error && Array.isArray(versions)) {
      const grouped = new Map<string, string[]>();
      for (const row of versions as Array<{ id: string; page_id: string }>) {
        const list = grouped.get(row.page_id);
        if (list) list.push(row.id);
        else grouped.set(row.page_id, [row.id]);
      }
      const overflowIds: string[] = [];
      for (const ids of grouped.values()) {
        if (ids.length > MAX_VERSION_SNAPSHOTS_PER_PAGE) {
          overflowIds.push(...ids.slice(MAX_VERSION_SNAPSHOTS_PER_PAGE));
        }
      }
      if (overflowIds.length > 0) {
        const { error: delErr } = await supabase
          .from("version_history")
          .delete()
          .in("id", overflowIds);
        if (!delErr) versionsPruned = overflowIds.length;
      }
    }
  } catch {
    // version_history table is optional because snapshots also live in Dexie.
  }

  return { trashedPurged, versionsPruned };
}

function buildFullBackupPayload(pages: WorkspacePage[]): string {
  const migratedPages = pages.map((raw) => {
    const page = migratePageSchema(raw);
    const doc = sanitizeTiptapDocument(page.blocks);
    const compactDoc: TiptapDocument = {
      type: "doc",
      ...(Array.isArray(doc.blocks) ? { blocks: doc.blocks } : { content: doc.content ?? [] }),
      ...(doc.meta ? { meta: doc.meta } : {}),
    };
    return {
      ...page,
      blocks: compactDoc,
    };
  });

  const nowIso = new Date().toISOString();
  const payload: BackupSnapshot = {
    version: 1,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    workspace: "cloudnote",
    export_scope: "workspace",
    root_title: "CLOUDNOTE Auto Backup",
    total_pages: migratedPages.length,
    exported_at: nowIso,
    exportedAt: nowIso,
    pages: migratedPages,
  };
  return JSON.stringify(payload);
}

export async function runFullDatabaseBackupToDrive(options?: {
  force?: boolean;
  supabaseClient?: SupabaseClient;
}): Promise<AutoBackupRunResult> {
  const supabase =
    options?.supabaseClient ??
    createServerServiceClient() ??
    createServerSupabaseClient();

  // Step A: Lightweight keep-alive ping on Supabase.
  const ping = await supabase.from("pages").select("id").limit(1);
  if (ping.error) {
    throw new Error(`Database keep-alive query gagal: ${ping.error.message}`);
  }

  // Step B: Run 30-day trash & version GC.
  const gc = await runDatabaseGarbageCollection(supabase);

  const token = await mintServerDriveToken();
  const backupFolderId = await ensureBackupSubfolder(token);
  const existing = await listDriveBackups(token, backupFolderId);
  const latest = existing[0];

  if (!options?.force && latest?.createdTime) {
    const createdMs = Date.parse(latest.createdTime);
    if (Number.isFinite(createdMs) && Date.now() - createdMs < BACKUP_INTERVAL_MS) {
      return {
        pinged: true,
        backupCreated: false,
        reason: "Backup terbaru masih berusia < 7 hari.",
        latestBackup: latest,
        rotatedDeleted: 0,
        totalBackups: existing.length,
        gc,
      };
    }
  }

  // Step C: Fetch full workspace pages (use service role or admin RLS client).
  const fullQuery = await supabase
    .from("pages")
    .select(PAGE_FULL_COLUMNS)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });

  if (fullQuery.error) {
    throw new Error(`Gagal menarik data penuh dari Supabase: ${fullQuery.error.message}`);
  }

  const allPages = (fullQuery.data ?? []) as WorkspacePage[];
  const jsonString = buildFullBackupPayload(allPages);
  const gzBytes = new Uint8Array(gzipSync(Buffer.from(jsonString, "utf8")));
  const dateStamp = new Date().toISOString().slice(0, 10);
  const suffix = options?.force
    ? `-${new Date().toISOString().slice(11, 16).replace(":", "")}`
    : "";
  const fileName = `cloudnote-full-backup-${dateStamp}${suffix}.json.gz`;

  const uploaded = await uploadPrivateGzipBackup(
    token,
    backupFolderId,
    fileName,
    gzBytes
  );
  const rotation = await rotateOldBackups(token, backupFolderId, MAX_DRIVE_BACKUPS);

  return {
    pinged: true,
    backupCreated: true,
    reason: options?.force
      ? "Backup manual penuh berhasil dibuat."
      : "Backup mingguan otomatis berhasil dibuat.",
    backup: uploaded,
    totalPages: allPages.length,
    rotatedDeleted: rotation.deleted,
    totalBackups: rotation.total,
    gc,
  };
}

export async function listServerDriveBackups(): Promise<DriveBackupItem[]> {
  const token = await mintServerDriveToken();
  const backupFolderId = await ensureBackupSubfolder(token);
  return listDriveBackups(token, backupFolderId);
}

export async function downloadDriveBackupRawJson(fileId: string): Promise<string> {
  if (!DRIVE_ID_REGEX.test(fileId)) {
    throw new Error("ID file backup tidak valid.");
  }

  const token = await mintServerDriveToken();
  const backupFolderId = await ensureBackupSubfolder(token);

  const metaRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,parents,trashed`,
    {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15_000),
    }
  );
  if (!metaRes.ok) {
    throw new Error("File backup tidak ditemukan di Google Drive.");
  }
  const meta = (await metaRes.json()) as {
    id?: string;
    name?: string;
    parents?: string[];
    trashed?: boolean;
  };
  if (
    meta.trashed ||
    !Array.isArray(meta.parents) ||
    !meta.parents.includes(backupFolderId)
  ) {
    throw new Error("File tidak berada dalam folder _CLOUDNOTE_BACKUPS.");
  }

  const dlRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(45_000),
    }
  );
  if (!dlRes.ok) {
    throw new Error(`Gagal mengunduh file backup (HTTP ${dlRes.status}).`);
  }

  const rawBuf = Buffer.from(await dlRes.arrayBuffer());
  const isGzip = rawBuf.length >= 2 && rawBuf[0] === 0x1f && rawBuf[1] === 0x8b;
  const jsonBuf = isGzip ? gunzipSync(rawBuf) : rawBuf;
  return jsonBuf.toString("utf8");
}
