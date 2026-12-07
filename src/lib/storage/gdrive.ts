import { getCurrentAuthState } from "@/lib/auth";
import { blocksToMarkdown, parseBlocksFromPage } from "@/lib/blocks";
import {
  isValidSlug,
  sanitizeCoverUrl,
  sanitizeTiptapDocument,
} from "@/lib/sanitize";
import { CURRENT_SCHEMA_VERSION, migratePageSchema } from "@/lib/schemaMigration";
import { isSupabaseConfigured } from "@/lib/storage/supabase";
import type {
  BackupSnapshot,
  DevicePreference,
  ExportScope,
  PageMark,
  TiptapDocument,
  WorkspacePage,
} from "@/types/workspace";

export interface GDriveConfig {
  tokenUrl: string;
  folderId: string;
}

export interface GDriveUploadResult {
  id: string;
  name: string;
  webViewLink?: string;
  previewUrl: string;
}

export interface DriveFolder {
  id: string;
  name: string;
}

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
}

const GDRIVE_TOKEN_STORAGE_KEY = "shanz_gdrive_token";

const MAX_BACKUP_BYTES = 10 * 1024 * 1024;
const DRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{8,128}$/;
const ALLOWED_COVER_PRESETS = new Set([
  "preset:sand",
  "preset:sage",
  "preset:moss",
  "preset:terracotta",
  "preset:stone",
  "preset:olive-mist",
]);

let cachedToken: { token: string; expiresAt: number } | null = null;

function saveStoredToken(token: string, expiresInSec: number): void {
  const safeTtlMs = Math.max(60, expiresInSec - 120) * 1000;
  const expiresAt = Date.now() + safeTtlMs;
  cachedToken = { token, expiresAt };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        GDRIVE_TOKEN_STORAGE_KEY,
        JSON.stringify({ access_token: token, expires_at: expiresAt })
      );
    } catch {
      // Ignore storage quota / privacy mode errors.
    }
  }
}

export function clearGDriveTokenCache(): void {
  cachedToken = null;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(GDRIVE_TOKEN_STORAGE_KEY);
    } catch {
      // Ignore storage access errors.
    }
  }
}

export function getValidDriveToken(): string | null {
  if (cachedToken && Date.now() < cachedToken.expiresAt) {
    return cachedToken.token;
  }
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(GDRIVE_TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      access_token?: string;
      expires_at?: number;
    };
    if (
      typeof parsed.access_token === "string" &&
      typeof parsed.expires_at === "number" &&
      Date.now() < parsed.expires_at
    ) {
      cachedToken = { token: parsed.access_token, expiresAt: parsed.expires_at };
      return parsed.access_token;
    }
    window.localStorage.removeItem(GDRIVE_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore malformed stored token.
  }
  return null;
}

export function hasValidDriveToken(): boolean {
  return Boolean(getValidDriveToken());
}

export function getGDriveConfig(): GDriveConfig {
  return {
    tokenUrl: process.env.NEXT_PUBLIC_GDRIVE_TOKEN_URL ?? "",
    folderId: process.env.NEXT_PUBLIC_GOOGLE_DRIVE_FOLDER_ID ?? "",
  };
}

export function isGDriveConfigured(): boolean {
  const { tokenUrl, folderId } = getGDriveConfig();
  return Boolean(tokenUrl && folderId);
}

function buildTimeoutSignal(ms: number): AbortSignal | undefined {
  return typeof AbortSignal !== "undefined" && "timeout" in AbortSignal
    ? AbortSignal.timeout(ms)
    : undefined;
}

class DriveAuthError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "DriveAuthError";
    this.status = status;
  }
}

function throwDriveHttpError(status: number, fallbackContext: string): never {
  if (status === 401 || status === 403) {
    clearGDriveTokenCache();
    throw new DriveAuthError(
      status,
      status === 401
        ? "Sesi Google Drive kedaluwarsa (HTTP 401). Silakan hubungkan ulang atau coba lagi."
        : "Akses ke folder/file Google Drive ditolak (HTTP 403). Periksa izin akun Google Drive."
    );
  }
  throw new Error(`${fallbackContext} (HTTP ${status}).`);
}

export async function requestGDriveAccessToken(
  forceRefresh = false
): Promise<string> {
  // Verify active Admin session before requesting a Drive access token.
  if (isSupabaseConfigured()) {
    const auth = await getCurrentAuthState();
    if (auth.role !== "admin") {
      clearGDriveTokenCache();
      throw new Error(
        "Akses Google Drive hanya diizinkan setelah sesi Admin terverifikasi."
      );
    }
  }

  if (forceRefresh) {
    clearGDriveTokenCache();
  } else {
    const stored = getValidDriveToken();
    if (stored) {
      return stored;
    }
  }

  const { tokenUrl } = getGDriveConfig();
  if (!tokenUrl) {
    throw new Error(
      "NEXT_PUBLIC_GDRIVE_TOKEN_URL belum dikonfigurasi pada environment."
    );
  }

  let response: Response;
  try {
    response = await fetch(tokenUrl, {
      method: "POST",
      signal: buildTimeoutSignal(15_000),
    });
  } catch {
    throw new Error(
      "Tidak dapat menghubungi layanan token Google Drive. Periksa koneksi internet Anda."
    );
  }
  const data = (await response.json().catch(() => ({}))) as GoogleTokenResponse;

  if (!response.ok || !data.access_token) {
    if (response.status === 401 || response.status === 403) {
      throwDriveHttpError(response.status, "Gagal memperbarui token Google Drive");
    }
    throw new Error(
      data.error
        ? `Gagal memperbarui token Google Drive (${data.error}).`
        : `Gagal memperbarui token Google Drive (HTTP ${response.status}).`
    );
  }

  saveStoredToken(data.access_token, data.expires_in ?? 3600);
  return data.access_token;
}

export function formatExportSlug(rawTitle: string): string {
  const cleaned = rawTitle
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return cleaned || "Untitled";
}

export function buildExportFilename(
  scope: ExportScope,
  rootTitle?: string
): string {
  const dateStamp = new Date().toISOString().slice(0, 10);
  if (scope === "folder") {
    return `cloudnote-folder-${formatExportSlug(rootTitle || "Folder")}-${dateStamp}.json`;
  }
  if (scope === "file") {
    return `cloudnote-file-${formatExportSlug(rootTitle || "File")}-${dateStamp}.json`;
  }
  return `cloudnote-workspace-${dateStamp}.json`;
}

export function buildJsonBackup(
  pages: WorkspacePage[],
  options?: {
    scope?: ExportScope;
    rootTitle?: string;
    pageMarks?: PageMark[];
    preferences?: DevicePreference[];
  }
): string {
  const scope: ExportScope = options?.scope ?? "workspace";
  const exportedPages = pages.map((page) => {
    const sanitizedDoc = sanitizeTiptapDocument(page.blocks);
    const parsedBlocks = parseBlocksFromPage({ ...page, blocks: sanitizedDoc });
    const fullMarkdown =
      parsedBlocks.length > 0
        ? blocksToMarkdown(page.title, parsedBlocks).trim()
        : (page.content_md ?? "").trim();
    const compactBlocks: TiptapDocument = {
      type: "doc",
      blocks: parsedBlocks,
      ...(sanitizedDoc.meta ? { meta: sanitizedDoc.meta } : {}),
    };

    return {
      id: page.id,
      parent_id: page.parent_id,
      slug: page.slug,
      title: page.title,
      icon: page.icon,
      cover_url: page.cover_url,
      position: page.position,
      is_published: Boolean(page.is_published),
      deleted_at: page.deleted_at,
      created_at: page.created_at,
      updated_at: page.updated_at,
      ...(sanitizedDoc.meta ? { meta: sanitizedDoc.meta } : {}),
      content_md: fullMarkdown,
      blocks: compactBlocks,
    };
  });

  const nowIso = new Date().toISOString();
  const snapshot = {
    version: 1 as const,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    workspace: "cloudnote" as const,
    export_scope: scope,
    root_title: options?.rootTitle ?? "CLOUDNOTE Workspace",
    total_pages: exportedPages.length,
    exported_at: nowIso,
    exportedAt: nowIso,
    pages: exportedPages,
    ...(options?.pageMarks && options.pageMarks.length > 0
      ? { page_marks: options.pageMarks }
      : {}),
    ...(options?.preferences && options.preferences.length > 0
      ? { preferences: options.preferences }
      : {}),
  };
  return JSON.stringify(snapshot, null, 2);
}

export function buildMarkdownBackup(pages: WorkspacePage[]): string {
  return pages
    .map((page) => {
      const status = page.is_published ? "Publik" : "Draf";
      const parsedBlocks = parseBlocksFromPage(page);
      const renderedBody =
        parsedBlocks.length > 0
          ? blocksToMarkdown(page.title, parsedBlocks)
          : `# ${page.title}\n\n${(page.content_md ?? "").trim()}`;
      const metaHeader = `<!-- slug: ${page.slug} | status: ${status} | updated: ${page.updated_at} -->\n\n`;
      return `${metaHeader}${renderedBody.trim()}\n`;
    })
    .join("\n---\n\n");
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function validateRestoredPage(raw: unknown, index: number): WorkspacePage {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error(`Entri halaman ke-${index + 1} pada file backup tidak valid.`);
  }

  const item = raw as Record<string, unknown>;
  const id = typeof item.id === "string" ? item.id.trim() : "";
  const slug = typeof item.slug === "string" ? item.slug.trim() : "";
  const title = typeof item.title === "string" ? item.title.trim() : "";

  if (!id || !title || !isValidSlug(slug)) {
    throw new Error(
      `Halaman ke-${index + 1} memiliki id, judul, atau format slug tidak valid.`
    );
  }

  const now = new Date().toISOString();
  const safeIcon =
    typeof item.icon === "string" && item.icon.length <= 32768 ? item.icon : null;

  const rawBlocks =
    item.blocks && typeof item.blocks === "object" && !Array.isArray(item.blocks)
      ? (item.blocks as Record<string, unknown>)
      : null;
  const mergedRawDoc =
    rawBlocks && !rawBlocks.meta && item.meta && typeof item.meta === "object"
      ? { ...rawBlocks, meta: item.meta }
      : item.blocks;

  return migratePageSchema({
    id,
    parent_id:
      typeof item.parent_id === "string" && item.parent_id.trim()
        ? item.parent_id.trim()
        : null,
    slug,
    title,
    icon: safeIcon,
    cover_url: sanitizeCoverUrl(
      typeof item.cover_url === "string" ? item.cover_url : null,
      ALLOWED_COVER_PRESETS
    ),
    content_md: typeof item.content_md === "string" ? item.content_md : "",
    blocks: sanitizeTiptapDocument(mergedRawDoc),
    position:
      typeof item.position === "number" && Number.isFinite(item.position)
        ? Math.trunc(item.position)
        : index,
    is_published: Boolean(item.is_published),
    deleted_at:
      typeof item.deleted_at === "string" && item.deleted_at.trim()
        ? item.deleted_at
        : null,
    created_at:
      typeof item.created_at === "string" && item.created_at.trim()
        ? item.created_at
        : now,
    updated_at:
      typeof item.updated_at === "string" && item.updated_at.trim()
        ? item.updated_at
        : now,
    content_loaded: true,
  });
}

export function parseBackupSnapshotFull(rawJson: string): {
  scope?: ExportScope;
  rootTitle?: string;
  pages: WorkspacePage[];
  pageMarks: PageMark[];
  preferences: DevicePreference[];
} {
  if (rawJson.length > MAX_BACKUP_BYTES) {
    throw new Error("Ukuran file backup melebihi batas aman (maksimal 10 MB).");
  }

  let parsed: Partial<BackupSnapshot>;
  try {
    parsed = JSON.parse(rawJson) as Partial<BackupSnapshot>;
  } catch {
    throw new Error("File bukan JSON yang valid.");
  }

  if (
    !parsed ||
    (parsed.workspace !== "cloudnote" && parsed.workspace !== "shanz-workspace") ||
    parsed.version !== 1 ||
    !Array.isArray(parsed.pages)
  ) {
    throw new Error("Format file backup JSON tidak valid untuk CLOUDNOTE.");
  }

  const scope: ExportScope | undefined =
    parsed.export_scope === "workspace" ||
    parsed.export_scope === "folder" ||
    parsed.export_scope === "file"
      ? parsed.export_scope
      : undefined;

  const pageMarks: PageMark[] = Array.isArray(parsed.page_marks)
    ? parsed.page_marks.filter(
        (m): m is PageMark =>
          Boolean(m) && typeof m === "object" && typeof m.page_id === "string" && Boolean(m.page_id)
      )
    : [];

  const preferences: DevicePreference[] = Array.isArray(parsed.preferences)
    ? parsed.preferences.filter(
        (pref): pref is DevicePreference =>
          Boolean(pref) &&
          typeof pref === "object" &&
          typeof pref.key === "string" &&
          typeof pref.value === "string"
      )
    : [];

  return {
    scope,
    rootTitle:
      typeof parsed.root_title === "string" && parsed.root_title.trim()
        ? parsed.root_title.trim()
        : undefined,
    pages: parsed.pages.map((entry, index) => validateRestoredPage(entry, index)),
    pageMarks,
    preferences,
  };
}

export function parseBackupSnapshot(rawJson: string): WorkspacePage[] {
  return parseBackupSnapshotFull(rawJson).pages;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function listDriveSubfolders(
  parentFolderId?: string
): Promise<DriveFolder[]> {
  const { folderId } = getGDriveConfig();
  const targetParent = (parentFolderId || folderId).trim();
  if (!targetParent) {
    throw new Error("Folder Google Drive belum dikonfigurasi pada environment.");
  }
  if (!DRIVE_ID_REGEX.test(targetParent)) {
    throw new Error("ID folder Google Drive tidak valid.");
  }

  const runList = async (forceRefresh: boolean): Promise<DriveFolder[]> => {
    const token = await requestGDriveAccessToken(forceRefresh);
    const q = `'${targetParent}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    const params = new URLSearchParams({
      q,
      orderBy: "name asc",
      fields: "files(id,name)",
      pageSize: "100",
    });

    const response = await fetch(
      `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        signal: buildTimeoutSignal(15_000),
      }
    );

    if (!response.ok) {
      throwDriveHttpError(response.status, "Gagal memuat daftar folder Drive");
    }

    const data = (await response.json()) as { files?: DriveFolder[] };
    return data.files ?? [];
  };

  try {
    return await runList(false);
  } catch (error) {
    if (error instanceof DriveAuthError && error.status === 401) {
      return runList(true);
    }
    throw error;
  }
}

export async function createDriveSubfolder(
  name: string,
  parentFolderId?: string
): Promise<DriveFolder> {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error("Nama folder tidak boleh kosong.");
  }

  const { folderId } = getGDriveConfig();
  const targetParent = (parentFolderId || folderId).trim();
  if (!targetParent) {
    throw new Error("Folder Google Drive belum dikonfigurasi pada environment.");
  }
  if (!DRIVE_ID_REGEX.test(targetParent)) {
    throw new Error("ID folder Google Drive tidak valid.");
  }

  const runCreate = async (forceRefresh: boolean): Promise<DriveFolder> => {
    const token = await requestGDriveAccessToken(forceRefresh);
    const response = await fetch(
      "https://www.googleapis.com/drive/v3/files?fields=id,name",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        signal: buildTimeoutSignal(15_000),
        body: JSON.stringify({
          name: trimmed,
          mimeType: "application/vnd.google-apps.folder",
          parents: [targetParent],
        }),
      }
    );

    if (!response.ok) {
      throwDriveHttpError(response.status, "Gagal membuat folder baru");
    }

    return (await response.json()) as DriveFolder;
  };

  try {
    return await runCreate(false);
  } catch (error) {
    if (error instanceof DriveAuthError && error.status === 401) {
      return runCreate(true);
    }
    throw error;
  }
}

async function setDriveFilePublicReader(
  accessToken: string,
  fileId: string
): Promise<void> {
  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      signal: buildTimeoutSignal(15_000),
      body: JSON.stringify({
        role: "reader",
        type: "anyone",
      }),
    }
  );

  if (!response.ok) {
    throwDriveHttpError(
      response.status,
      "File terunggah, tetapi gagal mengatur izin baca publik"
    );
  }
}

async function ensureDriveFilePublicWithRetry(
  initialToken: string,
  fileId: string
): Promise<void> {
  let token = initialToken;
  const delays = [500, 1000];
  for (let attempt = 0; attempt <= delays.length; attempt += 1) {
    try {
      await setDriveFilePublicReader(token, fileId);
      return;
    } catch (error) {
      if (error instanceof DriveAuthError && error.status === 401 && attempt < delays.length) {
        token = await requestGDriveAccessToken(true);
        continue;
      }
      if (
        error instanceof DriveAuthError &&
        error.status === 403
      ) {
        throw error;
      }
      const delay = delays[attempt];
      if (delay === undefined) {
        throw error;
      }
      await new Promise((resolve) => globalThis.setTimeout(resolve, delay));
    }
  }
}

async function uploadDriveFileCore(
  accessToken: string,
  fileName: string,
  mimeType: string,
  content: Blob | string,
  targetFolderId?: string
): Promise<{ id: string; name: string; webViewLink?: string }> {
  const { folderId } = getGDriveConfig();
  const destinationFolder = targetFolderId || folderId;
  if (!destinationFolder) {
    throw new Error("Folder Google Drive belum dikonfigurasi pada environment.");
  }

  const metadata = {
    name: fileName,
    parents: [destinationFolder],
  };

  const form = new FormData();
  form.append(
    "metadata",
    new Blob([JSON.stringify(metadata)], { type: "application/json" })
  );
  form.append(
    "file",
    typeof content === "string" ? new Blob([content], { type: mimeType }) : content
  );

  let response: Response;
  try {
    response = await fetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        signal: buildTimeoutSignal(30_000),
        body: form,
      }
    );
  } catch {
    throw new Error(
      "Unggahan ke Google Drive terputus atau waktu habis. Silakan coba lagi."
    );
  }

  if (!response.ok) {
    throwDriveHttpError(response.status, "Unggahan Google Drive gagal");
  }

  return (await response.json()) as {
    id: string;
    name: string;
    webViewLink?: string;
  };
}

// Multipart upload to Drive v3 keeping files private by default; only marks anyone-reader when explicitly requested for public pages.
export async function uploadFileToGDrive(
  accessToken: string,
  fileName: string,
  mimeType: string,
  content: Blob | string,
  targetFolderId?: string,
  makePublic = false
): Promise<GDriveUploadResult> {
  const data = await uploadDriveFileCore(
    accessToken,
    fileName,
    mimeType,
    content,
    targetFolderId
  );

  if (makePublic) {
    await ensureDriveFilePublicWithRetry(accessToken, data.id);
    return {
      id: data.id,
      name: data.name,
      webViewLink:
        data.webViewLink ?? `https://drive.google.com/file/d/${data.id}/view`,
      previewUrl: `https://lh3.googleusercontent.com/d/${data.id}=w1600`,
    };
  }

  return {
    id: data.id,
    name: data.name,
    webViewLink: `/api/media/${encodeURIComponent(data.id)}?download=1`,
    previewUrl: `/api/media/${encodeURIComponent(data.id)}`,
  };
}

export async function uploadMediaViaOAuth(
  file: File,
  targetFolderId?: string,
  customFileName?: string,
  options?: { makePublic?: boolean }
): Promise<GDriveUploadResult> {
  const finalName = customFileName?.trim() || file.name;
  const makePublic = Boolean(options?.makePublic);
  const runUpload = async (forceRefresh: boolean) => {
    const token = await requestGDriveAccessToken(forceRefresh);
    return uploadFileToGDrive(
      token,
      finalName,
      file.type || "application/octet-stream",
      file,
      targetFolderId,
      makePublic
    );
  };

  try {
    return await runUpload(false);
  } catch (error) {
    if (error instanceof DriveAuthError && error.status === 401) {
      return runUpload(true);
    }
    throw error;
  }
}
