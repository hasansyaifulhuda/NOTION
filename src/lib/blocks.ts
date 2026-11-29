import { sanitizeEditorBlock } from "@/lib/sanitize";
import type {
  AccessRole,
  ContentBlock,
  EditorBlock,
  EditorBlockType,
  FolderContentSection,
  ImageBlockItem,
  PageMeta,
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

/**
 * Checks whether a page can be opened/listed for a given role.
 * Blocks Trashed pages, filter section rows, and (for Guest) Private pages or files inside Private folders.
 */
export function isPageAccessibleToRole(
  page: WorkspacePage,
  pagesById: Map<string, WorkspacePage>,
  role: AccessRole
): boolean {
  if (page.deleted_at || isSectionPage(page)) return false;
  if (role !== "admin" && !page.is_published) return false;

  const seen = new Set<string>([page.id]);
  let parentId = page.parent_id;
  while (parentId) {
    if (seen.has(parentId)) return false;
    seen.add(parentId);
    const parent = pagesById.get(parentId);
    if (!parent) return role === "admin";
    if (parent.deleted_at || isSectionPage(parent)) return false;
    if (role !== "admin" && !parent.is_published) return false;
    parentId = parent.parent_id;
  }

  return true;
}

export function normalizeBlockImages(block: EditorBlock): ImageBlockItem[] {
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
  const resolvedId = fileId || extractDriveFileId(fallbackSrc);
  if (resolvedId) {
    return {
      primary: `https://lh3.googleusercontent.com/d/${resolvedId}=w1600`,
      fallback: `https://drive.google.com/thumbnail?id=${resolvedId}&sz=w1600`,
    };
  }
  return { primary: fallbackSrc ?? "", fallback: null };
}

export function createNewBlock(type: EditorBlockType): EditorBlock {
  const id = crypto.randomUUID();
  switch (type) {
    case "heading1":
    case "heading2":
    case "heading3":
    case "paragraph":
    case "quote":
    case "bulletList":
    case "orderedList":
      return { id, type, text: "" };
    case "todo":
      return {
        id,
        type: "todo",
        items: [{ id: crypto.randomUUID(), text: "", checked: false }],
      };
    case "callout":
      return { id, type: "callout", icon: "info", calloutTheme: "info", text: "" };
    case "toggle":
      return { id, type: "toggle", summary: "", text: "", open: true };
    case "codeBlock":
      return { id, type: "codeBlock", language: "python", code: "" };
    case "multiPlatformConfig":
      return {
        id,
        type: "multiPlatformConfig",
        platforms: {
          cisco: "",
          mikrotik: "",
          linux: "",
        },
      };
    case "labStep":
      return { id, type: "labStep", title: "", text: "" };
    case "ipTable":
      return {
        id,
        type: "ipTable",
        ipTableMode: "ipv4",
        rows: [
          [
            "Perangkat",
            "Interface",
            "IPv4 Address",
            "Subnet Mask / CIDR",
            "Gateway",
            "Keterangan",
          ],
          ["Router-1", "Gi0/0", "192.168.10.1", "255.255.255.0 (/24)", "-", "LAN Gateway"],
          ["PC-1", "eth0", "192.168.10.10", "255.255.255.0 (/24)", "192.168.10.1", "Client"],
        ],
        colWidths: [120, 105, 145, 165, 130, 140],
      };
    case "diffComparison":
      return {
        id,
        type: "diffComparison",
        diffData: {
          syntax: "cisco",
          wrongTitle: "Konfigurasi Salah / Error",
          wrongCode: "",
          wrongNote: "",
          rightTitle: "Konfigurasi Benar / Solusi",
          rightCode: "",
          rightNote: "",
        },
      };
    case "diagnosticChecklist":
      return {
        id,
        type: "diagnosticChecklist",
        diagnosticTitle: "Checklist Troubleshooting Jaringan",
        diagnosticSteps: [
          {
            id: crypto.randomUUID(),
            layer: "Layer 1 Fisik",
            title: "Pastikan kabel UTP/fiber terpasang dan lampu indikator link menyala",
            command: "show interfaces status",
          },
          {
            id: crypto.randomUUID(),
            layer: "Layer 2 VLAN",
            title: "Periksa alokasi port access/trunk dan ID VLAN pada switch",
            command: "show vlan brief",
          },
          {
            id: crypto.randomUUID(),
            layer: "Layer 3 IP/Gateway",
            title: "Verifikasi IP address, subnet mask, dan ping ke default gateway",
            command: "ping 192.168.10.1",
          },
          {
            id: crypto.randomUUID(),
            layer: "Firewall / ACL",
            title: "Cek aturan firewall/NAT yang mungkin memblokir paket",
            command: "show access-lists",
          },
        ],
      };
    case "video":
      return {
        id,
        type: "video",
        url: "",
        videoOrientation: "landscape",
        align: "center",
        caption: "",
      };
    case "asciiArt":
      return {
        id,
        type: "asciiArt",
        asciiData: {
          title: "Banner / ASCII Art",
          mode: "banner",
          size: "md",
          align: "left",
          content: "",
        },
      };
    case "table":
      return {
        id,
        type: "table",
        rows: [
          ["Kolom 1", "Kolom 2", "Kolom 3"],
          ["", "", ""],
          ["", "", ""],
        ],
        colWidths: [180, 180, 180],
      };
    case "divider":
      return { id, type: "divider" };
    case "backlinks":
      return { id, type: "backlinks" };
    case "image":
      return {
        id,
        type: "image",
        src: "",
        alt: "Gambar",
        caption: "",
        width: "100%",
        align: "center",
      };
    case "driveAttachment":
      return { id, type: "driveAttachment", name: "Lampiran", size: 0, mimeType: "", url: "" };
    case "bookmark":
      return { id, type: "bookmark", url: "", title: "", description: "" };
  }
}

export function serializeBlocksToDoc(
  blocks: EditorBlock[],
  existingMeta?: TiptapDocument["meta"]
): TiptapDocument {
  return {
    type: "doc",
    content: [],
    blocks,
    ...(existingMeta ? { meta: existingMeta } : {}),
  };
}

export function blocksToPlainText(blocks: EditorBlock[]): string {
  return blocks
    .map((block) => {
      if (block.type === "todo") {
        return (block.items ?? []).map((item) => item.text).join("\n");
      }
      if (block.type === "toggle") {
        return [block.summary ?? "", block.text ?? ""].filter(Boolean).join("\n");
      }
      if (block.type === "table") {
        return (block.rows ?? []).map((row) => row.join(" | ")).join("\n");
      }
      if (block.type === "codeBlock") {
        return [block.title ?? "", block.code ?? ""].filter(Boolean).join("\n");
      }
      if (block.type === "multiPlatformConfig") {
        return [
          block.platforms?.cisco ?? "",
          block.platforms?.mikrotik ?? "",
          block.platforms?.linux ?? "",
        ]
          .filter(Boolean)
          .join("\n");
      }
      if (block.type === "labStep") {
        return [block.title ?? "", block.text ?? ""].filter(Boolean).join("\n");
      }
      if (block.type === "ipTable") {
        return (block.rows ?? []).map((row) => row.join(" | ")).join("\n");
      }
      if (block.type === "diffComparison") {
        const d = block.diffData;
        return [
          d?.wrongTitle ?? "",
          d?.wrongCode ?? "",
          d?.wrongNote ?? "",
          d?.rightTitle ?? "",
          d?.rightCode ?? "",
          d?.rightNote ?? "",
        ]
          .filter(Boolean)
          .join("\n");
      }
      if (block.type === "diagnosticChecklist") {
        return [
          block.diagnosticTitle ?? "",
          ...(block.diagnosticSteps ?? []).map((s) =>
            [s.layer, s.title, s.command].filter(Boolean).join(" ")
          ),
        ]
          .filter(Boolean)
          .join("\n");
      }
      if (block.type === "video") {
        return [block.caption ?? "", block.url ?? ""].filter(Boolean).join(" ");
      }
      if (block.type === "asciiArt") {
        return [block.asciiData?.title ?? "", block.asciiData?.content ?? ""]
          .filter(Boolean)
          .join("\n");
      }
      if (block.type === "image") {
        const imgs = normalizeBlockImages(block);
        return [
          ...imgs.flatMap((img) => [img.alt ?? "", img.caption ?? ""]),
          block.caption ?? "",
        ]
          .filter(Boolean)
          .join(" ");
      }
      if (block.type === "driveAttachment") return block.name ?? "";
      if (block.type === "bookmark") {
        return [block.title ?? "", block.url ?? "", block.description ?? ""].filter(Boolean).join(" ");
      }
      return block.text ?? "";
    })
    .filter((chunk) => chunk.trim().length > 0)
    .join("\n");
}

export function blocksToMarkdown(title: string, blocks: EditorBlock[]): string {
  const sections: string[] = [`# ${title}`];
  for (const b of blocks) {
    switch (b.type) {
      case "heading1":
        sections.push(`# ${b.text ?? ""}`);
        break;
      case "heading2":
        sections.push(`## ${b.text ?? ""}`);
        break;
      case "heading3":
        sections.push(`### ${b.text ?? ""}`);
        break;
      case "paragraph":
        sections.push(b.text ?? "");
        break;
      case "quote":
        sections.push((b.text ?? "").split("\n").map((l) => `> ${l}`).join("\n"));
        break;
      case "callout":
        sections.push(`> **Catatan:** ${b.text ?? ""}`);
        break;
      case "toggle":
        sections.push(`<details>\n<summary>${b.summary || "Detail"}</summary>\n\n${b.text ?? ""}\n</details>`);
        break;
      case "bulletList":
        sections.push((b.text ?? "").split("\n").map((l) => `- ${l}`).join("\n"));
        break;
      case "orderedList":
        sections.push((b.text ?? "").split("\n").map((l, i) => `${i + 1}. ${l}`).join("\n"));
        break;
      case "todo":
        sections.push((b.items ?? []).map((it) => `- [${it.checked ? "x" : " "}] ${it.text}`).join("\n"));
        break;
      case "codeBlock":
        sections.push(`\`\`\`${b.language ?? ""}\n${b.code ?? ""}\n\`\`\``);
        break;
      case "multiPlatformConfig": {
        const parts: string[] = [];
        if (b.platforms?.cisco?.trim()) {
          parts.push(`**Cisco:**\n\`\`\`cisco\n${b.platforms.cisco}\n\`\`\``);
        }
        if (b.platforms?.mikrotik?.trim()) {
          parts.push(`**MikroTik RouterOS:**\n\`\`\`mikrotik\n${b.platforms.mikrotik}\n\`\`\``);
        }
        if (b.platforms?.linux?.trim()) {
          parts.push(`**Linux Bash:**\n\`\`\`linux\n${b.platforms.linux}\n\`\`\``);
        }
        if (parts.length > 0) sections.push(parts.join("\n\n"));
        break;
      }
      case "labStep":
        sections.push(`### ${b.title || "Langkah Praktikum"}\n\n${b.text ?? ""}`);
        break;
      case "ipTable": {
        const rows = b.rows ?? [];
        if (rows.length > 0) {
          const header = `| ${rows[0]!.join(" | ")} |`;
          const sep = `| ${rows[0]!.map(() => "---").join(" | ")} |`;
          const body = rows.slice(1).map((r) => `| ${r.join(" | ")} |`);
          sections.push([header, sep, ...body].join("\n"));
        }
        break;
      }
      case "diffComparison": {
        const d = b.diffData;
        if (d) {
          sections.push(
            `#### ${d.wrongTitle}\n\`\`\`${d.syntax}\n${d.wrongCode}\n\`\`\`\n${d.wrongNote}\n\n#### ${d.rightTitle}\n\`\`\`${d.syntax}\n${d.rightCode}\n\`\`\`\n${d.rightNote}`
          );
        }
        break;
      }
      case "diagnosticChecklist": {
        const lines = (b.diagnosticSteps ?? []).map(
          (s) =>
            `- [ ] ${s.layer ? `**${s.layer}**: ` : ""}${s.title}${s.command ? ` (\`${s.command}\`)` : ""}`
        );
        sections.push(`### ${b.diagnosticTitle || "Checklist Troubleshooting"}\n\n${lines.join("\n")}`);
        break;
      }
      case "video":
        if (b.url) {
          sections.push(`[${b.caption || "Video"}](${b.url})`);
        }
        break;
      case "asciiArt":
        if (b.asciiData?.content) {
          sections.push(`\`\`\`text\n${b.asciiData.content}\n\`\`\``);
        }
        break;
      case "table": {
        const rows = b.rows ?? [];
        if (rows.length > 0) {
          const header = `| ${rows[0]!.join(" | ")} |`;
          const sep = `| ${rows[0]!.map(() => "---").join(" | ")} |`;
          const body = rows.slice(1).map((r) => `| ${r.join(" | ")} |`);
          sections.push([header, sep, ...body].join("\n"));
        }
        break;
      }
      case "image": {
        const imgs = normalizeBlockImages(b);
        const lines = imgs.map((img) => {
          const { primary } = buildDriveImageUrls(img.fileId, img.src);
          const cap = img.caption ? `\n*${img.caption}*` : "";
          return `![${img.alt || "Gambar"}](${primary})${cap}`;
        });
        if (b.caption) lines.push(`*${b.caption}*`);
        if (lines.length > 0) sections.push(lines.join("\n\n"));
        break;
      }
      case "driveAttachment":
        sections.push(`[${b.name || "Lampiran"}](${b.url ?? ""})`);
        break;
      case "bookmark":
        sections.push(`[${b.title || b.url || "Tautan"}](${b.url ?? ""})`);
        break;
      case "divider":
        sections.push("---");
        break;
      case "backlinks":
        break;
    }
  }
  return sections.filter((s) => s.trim().length > 0).join("\n\n") + "\n";
}

function inlineNodesToMarkup(nodes: unknown): string {
  if (!Array.isArray(nodes)) return "";
  return nodes
    .map((raw) => {
      if (!raw || typeof raw !== "object") return "";
      const node = raw as {
        type?: string;
        text?: string;
        marks?: Array<{ type?: string; attrs?: Record<string, unknown> }>;
      };
      if (node.type === "hardBreak") return "\n";
      if (node.type !== "text" || typeof node.text !== "string") return "";

      let out = node.text;
      for (const mark of node.marks ?? []) {
        if (mark.type === "code") out = `\`${out}\``;
        else if (mark.type === "bold") out = `**${out}**`;
        else if (mark.type === "italic") out = `*${out}*`;
        else if (mark.type === "underline") out = `__${out}__`;
        else if (mark.type === "strike") out = `~~${out}~~`;
        else if (mark.type === "textStyle" && typeof mark.attrs?.color === "string") {
          out = `[color:${mark.attrs.color}]${out}[/color]`;
        } else if (mark.type === "link" && typeof mark.attrs?.href === "string") {
          out = `[${out}](${mark.attrs.href})`;
        }
      }
      return out;
    })
    .join("");
}

function collectNestedText(node: Record<string, unknown>): string {
  if (!Array.isArray(node.content)) return "";
  return node.content
    .map((child) => {
      if (!child || typeof child !== "object") return "";
      const c = child as Record<string, unknown>;
      if (c.type === "paragraph" || c.type === "heading") {
        return inlineNodesToMarkup(c.content);
      }
      return collectNestedText(c);
    })
    .filter(Boolean)
    .join("\n");
}

function migrateTiptapNodes(nodes: Array<Record<string, unknown>>): EditorBlock[] {
  const result: EditorBlock[] = [];

  for (const node of nodes) {
    const type = node.type;
    if (type === "paragraph") {
      const text = inlineNodesToMarkup(node.content);
      if (text.trim().length > 0) {
        result.push({ id: crypto.randomUUID(), type: "paragraph", text });
      }
    } else if (type === "heading") {
      const level = (node.attrs as { level?: number } | undefined)?.level;
      const hType: EditorBlockType =
        level === 2 ? "heading2" : level === 3 ? "heading3" : "heading1";
      result.push({
        id: crypto.randomUUID(),
        type: hType,
        text: inlineNodesToMarkup(node.content),
      });
    } else if (type === "bulletList" || type === "orderedList") {
      const items = Array.isArray(node.content)
        ? node.content.map((li) => collectNestedText(li as Record<string, unknown>))
        : [];
      result.push({
        id: crypto.randomUUID(),
        type,
        text: items.join("\n"),
      });
    } else if (type === "taskList") {
      const items = Array.isArray(node.content)
        ? node.content.map((li) => {
            const rec = li as Record<string, unknown>;
            return {
              id: crypto.randomUUID(),
              text: collectNestedText(rec),
              checked: Boolean((rec.attrs as { checked?: boolean } | undefined)?.checked),
            };
          })
        : [];
      result.push({ id: crypto.randomUUID(), type: "todo", items });
    } else if (type === "blockquote") {
      result.push({
        id: crypto.randomUUID(),
        type: "quote",
        text: collectNestedText(node),
      });
    } else if (type === "calloutBlock") {
      const iconRaw = (node.attrs as { icon?: string } | undefined)?.icon;
      const icon =
        iconRaw === "info" ||
        iconRaw === "lightbulb" ||
        iconRaw === "alert" ||
        iconRaw === "check"
          ? iconRaw
          : "info";
      result.push({
        id: crypto.randomUUID(),
        type: "callout",
        icon,
        calloutTheme:
          icon === "alert" ? "warning" : icon === "check" ? "tips" : "info",
        text: collectNestedText(node),
      });
    } else if (type === "toggleBlock") {
      const attrs = (node.attrs ?? {}) as { summary?: string; open?: boolean };
      result.push({
        id: crypto.randomUUID(),
        type: "toggle",
        summary: attrs.summary ?? "",
        open: attrs.open !== false,
        text: collectNestedText(node),
      });
    } else if (type === "codeBlock") {
      const lang = (node.attrs as { language?: string } | undefined)?.language ?? "";
      const code = Array.isArray(node.content)
        ? node.content
            .map((c) => ((c as { text?: string }).text ?? ""))
            .join("")
        : "";
      result.push({ id: crypto.randomUUID(), type: "codeBlock", language: lang, code });
    } else if (type === "image") {
      const attrs = (node.attrs ?? {}) as Record<string, unknown>;
      const src = typeof attrs.src === "string" ? attrs.src : "";
      const fileId =
        (typeof attrs.fileId === "string" ? attrs.fileId : undefined) ??
        extractDriveFileId(src);
      result.push({
        id: crypto.randomUUID(),
        type: "image",
        fileId,
        src,
        alt: typeof attrs.alt === "string" ? attrs.alt : "Gambar",
        width: typeof attrs.width === "string" ? attrs.width : "100%",
        align:
          attrs.align === "left" || attrs.align === "right" ? attrs.align : "center",
      });
    } else if (type === "table") {
      const rawRows = Array.isArray(node.content) ? node.content : [];
      const rows = rawRows.map((row) => {
        const cells = Array.isArray((row as { content?: unknown[] }).content)
          ? ((row as { content?: unknown[] }).content as Array<Record<string, unknown>>)
          : [];
        return cells.map((cell) => collectNestedText(cell));
      });
      const colCount = Math.max(1, rows[0]?.length ?? 3);
      result.push({
        id: crypto.randomUUID(),
        type: "table",
        rows: rows.length > 0 ? rows : [["", "", ""]],
        colWidths: Array.from({ length: colCount }, () => 180),
      });
    } else if (type === "fileAttachment") {
      const attrs = (node.attrs ?? {}) as Record<string, unknown>;
      const url = typeof attrs.url === "string" ? attrs.url : "";
      result.push({
        id: crypto.randomUUID(),
        type: "driveAttachment",
        fileId: extractDriveFileId(url),
        name: typeof attrs.name === "string" ? attrs.name : "Lampiran",
        size: Number(attrs.size) || 0,
        mimeType: typeof attrs.mimeType === "string" ? attrs.mimeType : "",
        url,
      });
    } else if (type === "horizontalRule") {
      result.push({ id: crypto.randomUUID(), type: "divider" });
    } else if (type === "backlinksBlock") {
      result.push({ id: crypto.randomUUID(), type: "backlinks" });
    }
  }

  return result;
}

function migrateLegacyContentBlocks(items: ContentBlock[]): EditorBlock[] {
  const result: EditorBlock[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const raw = items[i];
    if (!raw || typeof raw !== "object") continue;
    const id = typeof raw.id === "string" && raw.id ? raw.id : `legacy-${i}`;
    const text = typeof raw.text === "string" ? raw.text : "";
    if (raw.type === "heading") {
      const hType: EditorBlockType =
        raw.level === 2 ? "heading2" : raw.level === 3 ? "heading3" : "heading1";
      result.push({ id, type: hType, text });
    } else if (raw.type === "quote") {
      result.push({ id, type: "quote", text });
    } else if (raw.type === "code") {
      result.push({ id, type: "codeBlock", language: "", code: text, wrap: false });
    } else if (raw.type === "todo") {
      result.push({
        id,
        type: "todo",
        items: [{ id: `${id}-item`, text, checked: Boolean(raw.checked) }],
      });
    } else if (raw.type === "image" && typeof raw.mediaUrl === "string" && raw.mediaUrl) {
      const sanitized = sanitizeEditorBlock({
        id,
        type: "image",
        fileId: extractDriveFileId(raw.mediaUrl),
        src: raw.mediaUrl,
        alt: text || "Gambar",
        width: "100%",
        align: "center",
      });
      if (sanitized) result.push(sanitized);
    } else {
      result.push({ id, type: "paragraph", text });
    }
  }
  return result;
}

export function parseBlocksFromPage(page: WorkspacePage): EditorBlock[] {
  const raw = page.blocks;
  if (raw && !Array.isArray(raw) && raw.type === "doc") {
    if (Array.isArray(raw.blocks)) {
      return raw.blocks
        .map((block) => sanitizeEditorBlock(block))
        .filter((block): block is EditorBlock => block !== null);
    }
    if (Array.isArray(raw.content) && raw.content.length > 0) {
      return migrateTiptapNodes(raw.content)
        .map((block) => sanitizeEditorBlock(block))
        .filter((block): block is EditorBlock => block !== null);
    }
  }

  if (Array.isArray(raw) && raw.length > 0) {
    return migrateLegacyContentBlocks(raw);
  }

  const safeContentMd = typeof page.content_md === "string" ? page.content_md : "";
  if (safeContentMd.trim()) {
    return safeContentMd
      .split(/\n{2,}/)
      .filter((p) => p.trim().length > 0)
      .map((text, idx) => ({
        id: `${page.id}-p-${idx}`,
        type: "paragraph",
        text,
      }));
  }

  return [];
}
