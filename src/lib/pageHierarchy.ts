import type {
  AccessRole,
  FolderContentSection,
  ImageBlockItem,
  PageMeta,
  PageVisibilityMode,
  TiptapDocument,
  WorkspacePage,
} from "@/types/workspace";

/** Collects root page IDs plus all descendant IDs via parent_id links (cycle-safe). */
export function collectSubtreeIds(
  allPages: WorkspacePage[],
  rootIds: Iterable<string>
): Set<string> {
  const visited = new Set<string>(rootIds);
  const queue = Array.from(visited);
  while (queue.length > 0) {
    const currentId = queue.shift()!;
    for (const item of allPages) {
      if (item.parent_id === currentId && !visited.has(item.id)) {
        visited.add(item.id);
        queue.push(item.id);
      }
    }
  }
  return visited;
}

/** Collects all nested descendant IDs (sub-folders, sections, files) under rootId, excluding rootId itself. */
export function collectDescendantIds(
  rootId: string,
  allPages: WorkspacePage[]
): Set<string> {
  const ids = collectSubtreeIds(allPages, [rootId]);
  ids.delete(rootId);
  return ids;
}

export function getPageVisibility(page: WorkspacePage): PageVisibilityMode {
  if (!Array.isArray(page.blocks)) {
    const v = page.blocks?.meta?.visibility;
    if (v === "public" || v === "private" || v === "pin") {
      return v;
    }
  }
  return page.is_published ? "public" : "private";
}

/**
 * Checks whether a page can be opened/listed for a given role.
 * Blocks Trashed pages, filter section rows, and (for Guest) Private/PIN pages or children inside non-public folders.
 */
export function isPageAccessibleToRole(
  page: WorkspacePage,
  pagesById: Map<string, WorkspacePage>,
  role: AccessRole
): boolean {
  if (page.deleted_at || isSectionPage(page)) return false;
  if (role !== "admin" && (!page.is_published || getPageVisibility(page) !== "public")) {
    return false;
  }

  const seen = new Set<string>([page.id]);
  let parentId = page.parent_id;
  while (parentId) {
    if (seen.has(parentId)) return false;
    seen.add(parentId);
    const parent = pagesById.get(parentId);
    if (!parent) return role === "admin";
    if (parent.deleted_at || isSectionPage(parent)) return false;
    if (role !== "admin" && (!parent.is_published || getPageVisibility(parent) !== "public")) {
      return false;
    }
    parentId = parent.parent_id;
  }

  return true;
}

export function normalizeBlockImages(block: {
  id: string;
  fileId?: string;
  src?: string;
  alt?: string;
  images?: ImageBlockItem[];
}): ImageBlockItem[] {
  if (Array.isArray(block.images) && block.images.length > 0) {
    return block.images.slice(0, 4);
  }
  if (block.src || block.fileId) {
    return [
      {
        id: block.id,
        fileId: block.fileId,
        src: block.src ?? "",
        alt: block.alt ?? "Gambar",
        caption: "",
        width: "100%",
      },
    ];
  }
  return [];
}

export function isSectionPage(page: WorkspacePage): boolean {
  return !Array.isArray(page.blocks) && page.blocks?.meta?.is_section === true;
}

/** True for root folders (parent_id === null) and nested sub-folders (meta.is_folder === true). */
export function isFolderPage(page: WorkspacePage): boolean {
  if (isSectionPage(page)) return false;
  if (page.parent_id === null) return true;
  return !Array.isArray(page.blocks) && page.blocks?.meta?.is_folder === true;
}

/** Depth from root (0 for root folder, 1 for direct child, 2 for nested sub-folder/file, etc.). */
export function getPageDepth(
  page: WorkspacePage,
  pagesById: Map<string, WorkspacePage>
): number {
  let depth = 0;
  const seen = new Set<string>([page.id]);
  let parentId = page.parent_id;
  while (parentId && !seen.has(parentId)) {
    seen.add(parentId);
    const parent = pagesById.get(parentId);
    if (!parent) break;
    depth += 1;
    parentId = parent.parent_id;
  }
  return depth;
}

/** Ordered ancestor chain from root folder down to immediate parent (excluding page itself). */
export function getAncestorChain(
  page: WorkspacePage,
  pagesById: Map<string, WorkspacePage>
): WorkspacePage[] {
  const chain: WorkspacePage[] = [];
  const seen = new Set<string>([page.id]);
  let parentId = page.parent_id;
  while (parentId && !seen.has(parentId)) {
    seen.add(parentId);
    const parent = pagesById.get(parentId);
    if (!parent) break;
    chain.unshift(parent);
    parentId = parent.parent_id;
  }
  return chain;
}

export function isLegacyMainSection(page: WorkspacePage): boolean {
  return (
    isSectionPage(page) &&
    page.title.trim().toLowerCase() === "materi utama"
  );
}

export function getFolderContentSections(
  page: WorkspacePage
): FolderContentSection[] {
  if (Array.isArray(page.blocks)) return [];
  const raw = page.blocks?.meta?.content_sections;
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (s): s is FolderContentSection =>
      Boolean(s) &&
      typeof s.id === "string" &&
      s.id.trim().length > 0 &&
      typeof s.title === "string" &&
      s.title.trim().length > 0
  );
}

export function getItemGroupSectionId(page: WorkspacePage): string | undefined {
  if (Array.isArray(page.blocks)) return undefined;
  const id = page.blocks?.meta?.group_section_id;
  if (typeof id !== "string") return undefined;
  const trimmed = id.trim();
  return trimmed || undefined;
}

export function mergePageDocMeta(
  blocks: WorkspacePage["blocks"],
  patch: Partial<PageMeta>
): TiptapDocument {
  const base: TiptapDocument =
    blocks && !Array.isArray(blocks) && blocks.type === "doc"
      ? blocks
      : { type: "doc", content: [], blocks: [] };
  const nextMeta: PageMeta = {
    ...(base.meta ?? {}),
    ...patch,
  };
  return {
    ...base,
    meta: nextMeta,
  };
}

export const NOTION_TEXT_COLORS: Array<{ label: string; value: string | null }> = [
  { label: "Default", value: null },
  { label: "Merah", value: "#EB5757" },
  { label: "Biru", value: "#2F80ED" },
  { label: "Hijau", value: "#27AE60" },
  { label: "Kuning / Oranye", value: "#F2994A" },
  { label: "Ungu", value: "#9B51E0" },
  { label: "Abu-abu", value: "#787774" },
];

export function extractDriveFileId(url?: string): string | undefined {
  if (!url) return undefined;
  const byPath = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (byPath?.[1]) return byPath[1];
  const byQuery = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (byQuery?.[1]) return byQuery[1];
  return undefined;
}

export function buildDriveImageUrls(fileId?: string, fallbackSrc?: string): {
  primary: string;
  fallback: string | null;
} {
  if (fallbackSrc?.startsWith("local-media://")) {
    return { primary: fallbackSrc, fallback: null };
  }
  const resolvedId = fileId || extractDriveFileId(fallbackSrc);
  if (fallbackSrc?.startsWith("/api/media/")) {
    return {
      primary: fallbackSrc,
      fallback: resolvedId ? `https://lh3.googleusercontent.com/d/${resolvedId}=w1600` : null,
    };
  }
  if (resolvedId) {
    return {
      primary: `https://lh3.googleusercontent.com/d/${resolvedId}=w1600`,
      fallback: `https://drive.google.com/thumbnail?id=${resolvedId}&sz=w1600`,
    };
  }
  return { primary: fallbackSrc ?? "", fallback: null };
}
