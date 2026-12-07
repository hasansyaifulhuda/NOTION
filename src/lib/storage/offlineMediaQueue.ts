import {
  blocksToPlainText,
  parseBlocksFromPage,
  serializeBlocksToDoc,
} from "@/lib/markdownSerializer";
import {
  enqueueMediaOutboxItem,
  getMediaOutboxItem,
  getMediaOutboxItems,
  incrementMediaOutboxRetry,
  removeMediaOutboxItem,
  upsertCachedPage,
} from "@/lib/storage/dexie";
import { uploadMediaViaOAuth } from "@/lib/storage/gdrive";
import type {
  EditorBlock,
  MediaOutboxEntry,
  TiptapDocument,
  WorkspacePage,
} from "@/types/workspace";

export const LOCAL_MEDIA_PREFIX = "local-media://";
export const MEDIA_OUTBOX_EVENT = "cloudnote:media-outbox-changed";

const MAX_IMAGE_DIMENSION = 1600;
const COMPRESS_QUALITY = 0.84;

const objectUrlCache = new Map<string, string>();
let activeFlushPromise: Promise<{ synced: number; failed: number }> | null = null;

export function isLocalMediaUrl(raw?: string | null): boolean {
  return typeof raw === "string" && raw.startsWith(LOCAL_MEDIA_PREFIX);
}

export function extractLocalMediaId(raw?: string | null): string | null {
  if (!isLocalMediaUrl(raw)) return null;
  const id = raw!.slice(LOCAL_MEDIA_PREFIX.length).trim();
  return id || null;
}

export function notifyMediaOutboxChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(MEDIA_OUTBOX_EVENT));
  }
}

export async function compressImageForOutbox(
  file: File
): Promise<{ blob: Blob; mimeType: string; fileName: string }> {
  const originalType = file.type || "image/jpeg";
  if (
    typeof document === "undefined" ||
    typeof createImageBitmap === "undefined" ||
    originalType.includes("svg") ||
    originalType.includes("gif") ||
    file.size <= 120 * 1024
  ) {
    return { blob: file, mimeType: originalType, fileName: file.name };
  }

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
    const scale = Math.min(
      1,
      MAX_IMAGE_DIMENSION / Math.max(1, bitmap.width, bitmap.height)
    );
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return { blob: file, mimeType: originalType, fileName: file.name };
    }
    ctx.drawImage(bitmap, 0, 0, width, height);

    const targetMime =
      originalType === "image/png" ? "image/png" : "image/webp";
    const compressed = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((out) => resolve(out), targetMime, COMPRESS_QUALITY)
    );

    if (compressed && compressed.size < file.size) {
      const ext = targetMime === "image/png" ? "png" : "webp";
      const base = file.name.replace(/\.[^.]+$/, "");
      return {
        blob: compressed,
        mimeType: targetMime,
        fileName: `${base}.${ext}`,
      };
    }
    return { blob: file, mimeType: originalType, fileName: file.name };
  } catch {
    return { blob: file, mimeType: originalType, fileName: file.name };
  } finally {
    bitmap?.close();
  }
}

export async function resolveLocalMediaObjectUrl(
  mediaId: string
): Promise<string | null> {
  const existing = objectUrlCache.get(mediaId);
  if (existing) return existing;

  const entry = await getMediaOutboxItem(mediaId);
  if (!entry) return null;

  const objectUrl = URL.createObjectURL(entry.blob);
  objectUrlCache.set(mediaId, objectUrl);
  return objectUrl;
}

export async function resolveLocalMediaBlob(
  src?: string | null
): Promise<Blob | null> {
  const id = extractLocalMediaId(src);
  if (!id) return null;
  const entry = await getMediaOutboxItem(id);
  return entry?.blob ?? null;
}

export function revokeLocalMediaObjectUrl(mediaId: string): void {
  const existing = objectUrlCache.get(mediaId);
  if (existing) {
    URL.revokeObjectURL(existing);
    objectUrlCache.delete(mediaId);
  }
}

export async function enqueueImageOutbox(params: {
  pageId: string;
  blockId: string;
  file: File;
  fileName: string;
  folderId?: string;
  makePublic: boolean;
}): Promise<{ entry: MediaOutboxEntry; localSrc: string }> {
  const prepared = await compressImageForOutbox(params.file);
  const id = crypto.randomUUID();
  const entry: MediaOutboxEntry = {
    id,
    pageId: params.pageId,
    blockId: params.blockId,
    blob: prepared.blob,
    fileName: params.fileName || prepared.fileName,
    mimeType: prepared.mimeType,
    folderId: params.folderId,
    makePublic: params.makePublic,
    retryCount: 0,
    createdAt: new Date().toISOString(),
  };

  await enqueueMediaOutboxItem(entry);
  const objectUrl = URL.createObjectURL(entry.blob);
  objectUrlCache.set(id, objectUrl);
  notifyMediaOutboxChanged();

  return {
    entry,
    localSrc: `${LOCAL_MEDIA_PREFIX}${id}`,
  };
}

function replaceLocalMediaInBlocks(
  blocks: EditorBlock[],
  localSrc: string,
  driveFileId: string,
  remoteUrl: string
): { blocks: EditorBlock[]; replaced: boolean } {
  let replaced = false;
  const next = blocks.map((block) => {
    if (block.type !== "image") return block;
    let blockChanged = false;
    let nextImages = block.images;

    if (Array.isArray(block.images) && block.images.length > 0) {
      nextImages = block.images.map((item) => {
        if (item.src !== localSrc) return item;
        blockChanged = true;
        return { ...item, fileId: driveFileId, src: remoteUrl };
      });
    }

    const matchesPrimary = block.src === localSrc;
    if (matchesPrimary) blockChanged = true;
    if (!blockChanged) return block;

    replaced = true;
    return {
      ...block,
      ...(matchesPrimary ? { fileId: driveFileId, src: remoteUrl } : {}),
      ...(nextImages ? { images: nextImages } : {}),
    };
  });

  return { blocks: next, replaced };
}

export async function processMediaOutboxQueue(options: {
  getPageById: (pageId: string) => WorkspacePage | null;
  hydratePage?: (pageId: string) => Promise<WorkspacePage | null>;
  onPageMediaSynced: (
    pageId: string,
    nextDoc: TiptapDocument,
    plainText: string
  ) => void;
}): Promise<{ synced: number; failed: number }> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { synced: 0, failed: 0 };
  }
  if (activeFlushPromise) {
    return activeFlushPromise;
  }

  activeFlushPromise = (async () => {
    const items = await getMediaOutboxItems();
    if (items.length === 0) return { synced: 0, failed: 0 };

    let synced = 0;
    let failed = 0;

    for (const entry of items) {
      if (typeof navigator !== "undefined" && !navigator.onLine) break;
      try {
        const uploadFile = new File([entry.blob], entry.fileName, {
          type: entry.mimeType || "image/webp",
        });
        const uploaded = await uploadMediaViaOAuth(
          uploadFile,
          entry.folderId,
          entry.fileName,
          { makePublic: entry.makePublic }
        );

        const localSrc = `${LOCAL_MEDIA_PREFIX}${entry.id}`;
        const remoteSrc = uploaded.previewUrl;
        let page = options.getPageById(entry.pageId);
        if (page && page.content_loaded === false && options.hydratePage) {
          page = (await options.hydratePage(entry.pageId)) ?? page;
        }

        if (page) {
          const parsedBlocks = parseBlocksFromPage(page);
          const { blocks: updatedBlocks, replaced } =
            replaceLocalMediaInBlocks(
              parsedBlocks,
              localSrc,
              uploaded.id,
              remoteSrc
            );
          if (replaced) {
            const existingMeta = !Array.isArray(page.blocks)
              ? page.blocks?.meta
              : undefined;
            const nextDoc = serializeBlocksToDoc(updatedBlocks, existingMeta);
            const plainText = blocksToPlainText(updatedBlocks);
            const updatedPage: WorkspacePage = {
              ...page,
              blocks: nextDoc,
              content_md: plainText,
              updated_at: new Date().toISOString(),
            };
            await upsertCachedPage(updatedPage, { force: true });
            options.onPageMediaSynced(page.id, nextDoc, plainText);
            if (typeof window !== "undefined") {
              window.dispatchEvent(
                new CustomEvent("cloudnote:media-synced", {
                  detail: {
                    pageId: page.id,
                    replacements: [
                      { localSrc, fileId: uploaded.id, src: remoteSrc },
                    ],
                  },
                })
              );
            }
          }
        }

        await removeMediaOutboxItem(entry.id);
        revokeLocalMediaObjectUrl(entry.id);
        synced += 1;
      } catch {
        failed += 1;
        await incrementMediaOutboxRetry(entry.id);
      }
    }

    notifyMediaOutboxChanged();
    return { synced, failed };
  })();

  try {
    return await activeFlushPromise;
  } finally {
    activeFlushPromise = null;
  }
}
