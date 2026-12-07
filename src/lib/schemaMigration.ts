import type {
  ContentBlock,
  EditorBlock,
  PageMeta,
  TiptapDocument,
  WorkspacePage,
} from "@/types/workspace";

export const CURRENT_SCHEMA_VERSION = 1;
export const TRASH_RETENTION_DAYS = 30;
export const MAX_VERSION_SNAPSHOTS_PER_PAGE = 10;

function legacyContentBlockToEditor(raw: ContentBlock, idx: number): EditorBlock {
  const id = raw.id || `legacy-${idx}`;
  switch (raw.type) {
    case "heading": {
      const levelType =
        raw.level === 2 ? "heading2" : raw.level === 3 ? "heading3" : "heading1";
      return { id, type: levelType, text: raw.text ?? "" };
    }
    case "quote":
      return { id, type: "quote", text: raw.text ?? "" };
    case "code":
      return { id, type: "codeBlock", code: raw.text ?? "", language: "text" };
    case "todo":
      return {
        id,
        type: "todo",
        items: [
          { id: `${id}-item`, text: raw.text ?? "", checked: Boolean(raw.checked) },
        ],
      };
    case "image":
      return { id, type: "image", src: raw.mediaUrl ?? "", alt: raw.text ?? "" };
    default:
      return { id, type: "paragraph", text: raw.text ?? "" };
  }
}

function normalizeDocBlocks(
  rawBlocks: WorkspacePage["blocks"] | null | undefined,
  extraMeta?: PageMeta
): TiptapDocument {
  if (Array.isArray(rawBlocks)) {
    const blocks = rawBlocks.map((b, i) => legacyContentBlockToEditor(b, i));
    return {
      type: "doc",
      content: [],
      blocks,
      meta: { ...(extraMeta ?? {}), schema_version: CURRENT_SCHEMA_VERSION },
    };
  }

  if (rawBlocks && typeof rawBlocks === "object") {
    const baseMeta =
      rawBlocks.meta && typeof rawBlocks.meta === "object" && !Array.isArray(rawBlocks.meta)
        ? rawBlocks.meta
        : extraMeta;
    const normalizedBlocks = Array.isArray(rawBlocks.blocks)
      ? rawBlocks.blocks.map((block, idx) => ({
          ...block,
          id:
            typeof block.id === "string" && block.id.trim()
              ? block.id
              : `migrated-${idx}`,
        }))
      : rawBlocks.blocks;

    return {
      ...rawBlocks,
      type: "doc",
      ...(normalizedBlocks !== undefined ? { blocks: normalizedBlocks } : {}),
      meta: {
        ...(baseMeta ?? {}),
        schema_version: CURRENT_SCHEMA_VERSION,
      },
    };
  }

  return {
    type: "doc",
    content: [],
    blocks: [],
    meta: { ...(extraMeta ?? {}), schema_version: CURRENT_SCHEMA_VERSION },
  };
}

/**
 * Normalizes legacy page records (including pre-versioned exports and old ContentBlock arrays)
 * forward to CURRENT_SCHEMA_VERSION without mutating input objects.
 */
export function migratePageSchema(page: WorkspacePage): WorkspacePage {
  const pageWithMeta = page as WorkspacePage & { meta?: PageMeta };
  const doc = normalizeDocBlocks(page.blocks, pageWithMeta.meta);
  return {
    ...page,
    content_md: typeof page.content_md === "string" ? page.content_md : "",
    position:
      typeof page.position === "number" && Number.isFinite(page.position)
        ? Math.trunc(page.position)
        : 0,
    is_published: Boolean(page.is_published),
    deleted_at:
      typeof page.deleted_at === "string" && page.deleted_at.trim()
        ? page.deleted_at
        : null,
    blocks: doc,
    schemaVersion: CURRENT_SCHEMA_VERSION,
  };
}

export function isExpiredTrashTimestamp(
  deletedAt: string | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!deletedAt) return false;
  const parsed = Date.parse(deletedAt);
  if (!Number.isFinite(parsed)) return false;
  return nowMs - parsed > TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;
}
