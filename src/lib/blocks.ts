import { sanitizeEditorBlock, sanitizeImageUrl } from "@/lib/sanitize";
import type {
  AccessRole,
  CalloutTheme,
  ContentBlock,
  EditorBlock,
  EditorBlockType,
  FolderContentSection,
  ImageBlockItem,
  PageMeta,
  PageVisibilityMode,
  TableScale,
  TiptapDocument,
  WorkspacePage,
} from "@/types/workspace";

export function getPageVisibility(page: WorkspacePage): PageVisibilityMode {
  if (!Array.isArray(page.blocks)) {
    const v = page.blocks?.meta?.visibility;
    if (v === "public" || v === "private" || v === "pin") {
      return v;
    }
  }
  return page.is_published ? "public" : "private";
}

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
    case "mikrotikWinbox":
      return {
        id,
        type: "mikrotikWinbox",
        mikrotikData: {
          title: "Konfigurasi NAT Masquerade",
          winboxPath: "IP -> Firewall -> NAT -> (+) Add New",
          params: [
            { id: crypto.randomUUID(), tab: "General", field: "Chain", value: "srcnat" },
            { id: crypto.randomUUID(), tab: "General", field: "Out. Interface", value: "ether1" },
            { id: crypto.randomUUID(), tab: "Action", field: "Action", value: "masquerade" },
          ],
          cliCommand:
            "/ip firewall nat add chain=srcnat out-interface=ether1 action=masquerade",
        },
      };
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

export function cloneBlocksWithFreshIds(blocks: EditorBlock[]): EditorBlock[] {
  return blocks.map((source) => ({
    ...source,
    id: crypto.randomUUID(),
    items: source.items?.map((item) => ({ ...item, id: crypto.randomUUID() })),
    images: source.images?.map((img) => ({ ...img, id: crypto.randomUUID() })),
    rows: source.rows?.map((row) => [...row]),
    colWidths: source.colWidths ? [...source.colWidths] : undefined,
    platforms: source.platforms ? { ...source.platforms } : undefined,
    diffData: source.diffData ? { ...source.diffData } : undefined,
    asciiData: source.asciiData ? { ...source.asciiData } : undefined,
    diagnosticSteps: source.diagnosticSteps?.map((s) => ({
      ...s,
      id: crypto.randomUUID(),
    })),
    mikrotikData: source.mikrotikData
      ? {
          ...source.mikrotikData,
          params: source.mikrotikData.params.map((p) => ({
            ...p,
            id: crypto.randomUUID(),
          })),
        }
      : undefined,
  }));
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
      if (block.type === "mikrotikWinbox") {
        const mk = block.mikrotikData;
        return [
          mk?.title ?? "",
          mk?.winboxPath ?? "",
          ...(mk?.params ?? []).map((p) =>
            [p.tab, p.field, p.value].filter(Boolean).join(" ")
          ),
          mk?.cliCommand ?? "",
        ]
          .filter(Boolean)
          .join("\n");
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
      case "callout": {
        const tag =
          b.calloutTheme === "tips"
            ? "[!TIP]"
            : b.calloutTheme === "warning"
              ? "[!WARNING]"
              : b.calloutTheme === "important"
                ? "[!IMPORTANT]"
                : "[!NOTE]";
        const bodyLines = (b.text ?? "").split("\n").map((l) => `> ${l}`);
        sections.push([`> ${tag}`, ...bodyLines].join("\n"));
        break;
      }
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
      case "mikrotikWinbox": {
        const mk = b.mikrotikData;
        if (mk) {
          const outLines: string[] = [];
          if (mk.title.trim()) outLines.push(`Title: ${mk.title.trim()}`);
          if (mk.winboxPath.trim()) outLines.push(`Path: ${mk.winboxPath.trim()}`);
          for (const row of mk.params) {
            if (!row.field.trim() && !row.value.trim()) continue;
            const prefix = row.tab?.trim() ? `${row.tab.trim()} | ` : "";
            outLines.push(`${prefix}${row.field.trim()}: ${row.value.trim()}`);
          }
          if (mk.cliCommand.trim()) {
            const cli = mk.cliCommand.trim();
            if (cli.includes("\n")) {
              outLines.push("CLI:");
              outLines.push(cli);
            } else {
              outLines.push(`CLI: ${cli}`);
            }
          }
          if (outLines.length > 0) {
            sections.push(`\`\`\`mikrotik-winbox\n${outLines.join("\n")}\n\`\`\``);
          }
        }
        break;
      }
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
            `### ${d.wrongTitle}\n\`\`\`${d.syntax}\n${d.wrongCode}\n\`\`\`\n${d.wrongNote}\n\n### ${d.rightTitle}\n\`\`\`${d.syntax}\n${d.rightCode}\n\`\`\`\n${d.rightNote}`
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
        if (imgs.length === 0) {
          const placeholder = (b.caption || b.alt || "").trim();
          if (placeholder) sections.push(`[GAMBAR: ${placeholder}]`);
          break;
        }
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

const MIKROTIK_CODE_LANGS = new Set(["mikrotik", "routeros", "rsc"]);

export function extractMikrotikCliCommands(blocks: EditorBlock[]): string[] {
  const commands: string[] = [];
  for (const b of blocks) {
    if (b.type === "mikrotikWinbox") {
      const cli = b.mikrotikData?.cliCommand?.trim();
      if (cli) commands.push(cli);
      continue;
    }
    if (
      b.type === "codeBlock" &&
      MIKROTIK_CODE_LANGS.has((b.language ?? "").trim().toLowerCase())
    ) {
      const code = (b.code ?? "").trim();
      if (code) commands.push(code);
      continue;
    }
    if (b.type === "multiPlatformConfig") {
      const mk = b.platforms?.mikrotik?.trim();
      if (mk) commands.push(mk);
    }
  }
  return commands;
}

export function blocksToMikrotikRsc(
  title: string,
  blocks: EditorBlock[],
  exportedAt = new Date()
): string {
  const commands = extractMikrotikCliCommands(blocks);
  if (commands.length === 0) return "";
  const cleanTitle = title.replace(/[\r\n]+/g, " ").trim() || "CLOUDNOTE";
  const stamp = exportedAt.toISOString();
  const header = [
    "# CLOUDNOTE MikroTik RouterOS Script",
    `# Materi: ${cleanTitle}`,
    `# Diekspor: ${stamp}`,
    "",
  ].join("\n");
  return `${header}${commands.join("\n\n")}\n`;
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

export function stripInlineMarkup(raw: string): string {
  return raw
    .replace(/\[color:#[0-9a-fA-F]{3,8}\]/g, "")
    .replace(/\[\/color\]/g, "")
    .replace(/<\/?sup>/g, "")
    .replace(/\[\[(?:[^|\]]+\|)?([^\]]+)\]\]/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/(\*\*|__|~~|\*|`|\$)/g, "")
    .replace(/\^\{([^}]+)\}/g, "$1")
    .replace(/\^/g, "")
    .trim();
}

export function normalizeColumnWeights(weights: number[], colCount: number): number[] {
  const safe = Array.from({ length: colCount }, (_, i) => {
    const val = weights[i];
    return typeof val === "number" && Number.isFinite(val) && val > 0 ? val : 1;
  });
  const total = safe.reduce((sum, w) => sum + w, 0);
  return safe.map((w) => (w / total) * 100);
}

export function computeAutoFitTableLayout(
  rows: string[][],
  currentScale?: TableScale
): { colWidths: number[]; tableScale: TableScale; tableLayoutMode: "autoFit" } {
  const colCount = Math.max(1, rows[0]?.length ?? 1);
  const rawWeights = Array.from({ length: colCount }, (_, cIdx) => {
    let maxLineLen = 2;
    for (const row of rows) {
      const cellText = stripInlineMarkup(row[cIdx] ?? "");
      for (const line of cellText.split("\n")) {
        const len = line.trim().length;
        if (len > maxLineLen) maxLineLen = len;
      }
    }
    const clamped = Math.min(34, Math.max(3, maxLineLen));
    return Math.pow(clamped, 0.78);
  });

  const minFloorPct = Math.min(8, Math.floor(65 / colCount));
  const percents = normalizeColumnWeights(rawWeights, colCount).map((p) =>
    Math.max(minFloorPct, p)
  );
  const colWidths = normalizeColumnWeights(percents, colCount).map(
    (p) => Math.round(p * 10) / 10
  );
  const tableScale: TableScale =
    colCount >= 9 ? 75 : colCount >= 7 ? 85 : currentScale ?? 100;
  return {
    colWidths,
    tableScale,
    tableLayoutMode: "autoFit",
  };
}

const AI_MATH_SIGNAL_REGEX = /[=+\-*/^×÷≤≥≠≈±<>_\\()]/;

function isAiMathToken(rawInner: string): boolean {
  const trimmed = rawInner.trim();
  if (!trimmed) return false;
  if (AI_MATH_SIGNAL_REGEX.test(trimmed)) return true;
  return rawInner === trimmed && !/\s/.test(trimmed) && /^[A-Za-z0-9.,:/]+$/.test(trimmed);
}

function formatAiMathOps(expr: string): string {
  return expr
    .replace(/\\text\{([^{}]+)\}/g, "$1")
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "$1/$2")
    .replace(/\\times\b/g, "×")
    .replace(/\\cdot\b/g, "·")
    .replace(/\\div\b/g, "÷")
    .replace(/\\pm\b/g, "±")
    .replace(/\\leq?\b/g, "≤")
    .replace(/\\geq?\b/g, "≥")
    .replace(/\\neq?\b/g, "≠")
    .replace(/\\approx\b/g, "≈")
    .replace(/\\(?:rightarrow|to)\b/g, "→")
    .replace(/\\leftarrow\b/g, "←")
    .replace(/\\infty\b/g, "∞");
}

function convertAiExponents(segment: string): string {
  return segment
    .replace(/\^\{([^}\n]+)\}/g, "<sup>$1</sup>")
    .replace(
      /([A-Za-z0-9)\]])\^([+-]?\d+|[A-Za-z])(?![A-Za-z0-9_])/g,
      "$1<sup>$2</sup>"
    );
}

export function normalizeAiInlineText(input: string): string {
  if (!input) return "";
  const codeSpanRegex = /(`[^`\n]+`)/g;
  return input
    .split(codeSpanRegex)
    .map((segment) => {
      if (segment.startsWith("`") && segment.endsWith("`")) return segment;
      const withMath = segment.replace(
        /\$\$([^$\n]+?)\$\$|\$([^$\n]+?)\$/g,
        (full, blockMath: string | undefined, inlineMath: string | undefined) => {
          const inner = blockMath ?? inlineMath ?? "";
          if (!isAiMathToken(inner)) return full;
          return convertAiExponents(formatAiMathOps(inner.trim()));
        }
      );
      const withExp = convertAiExponents(withMath);
      return withExp.replace(
        /(?<![A-Za-z0-9_])_([^_\n]+)_(?![A-Za-z0-9_])/g,
        "*$1*"
      );
    })
    .join("");
}

function mapAiCodeLanguage(rawLang: string): string {
  const lower = rawLang.trim().toLowerCase();
  if (!lower || lower === "text" || lower === "txt" || lower === "plain" || lower === "plaintext") {
    return "";
  }
  if (lower === "cisco" || lower === "ios") return "cisco";
  if (lower === "mikrotik" || lower === "routeros" || lower === "rsc") return "mikrotik";
  if (
    lower === "bash" ||
    lower === "sh" ||
    lower === "shell" ||
    lower === "zsh" ||
    lower === "linux" ||
    lower === "console" ||
    lower === "terminal"
  ) {
    return "bash";
  }
  if (lower === "py") return "python";
  if (lower === "js") return "javascript";
  if (lower === "ts") return "typescript";
  if (lower === "c++" || lower === "cxx") return "cpp";
  if (lower === "yml") return "yaml";
  if (lower === "htm") return "html";
  if (lower === "output") return "output";
  if (lower === "mermaid") return "mermaid";
  return lower;
}

function splitMarkdownTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
  // Respect escaped pipes \| inside cells.
  const cells: string[] = [];
  let current = "";
  for (let i = 0; i < trimmed.length; i += 1) {
    if (trimmed[i] === "\\" && trimmed[i + 1] === "|") {
      current += "|";
      i += 1;
    } else if (trimmed[i] === "|") {
      cells.push(current.trim());
      current = "";
    } else {
      current += trimmed[i];
    }
  }
  cells.push(current.trim());
  return cells;
}

function isMarkdownTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("-") || !trimmed.includes("|")) return false;
  const cells = splitMarkdownTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function resolveCalloutFromQuoteLines(
  lines: string[]
): { isCallout: boolean; theme: CalloutTheme; icon: EditorBlock["icon"]; text: string } {
  const first = (lines[0] ?? "").trim();
  const rest = lines.slice(1);

  const admonitionMatch = first.match(
    /^\[!(NOTE|INFO|TIP|WARNING|IMPORTANT|CAUTION)\]\s*(.*)$/i
  );
  if (admonitionMatch) {
    const kind = admonitionMatch[1]!.toUpperCase();
    const firstRemainder = admonitionMatch[2]?.trim() ?? "";
    const body = [firstRemainder, ...rest]
      .filter((l) => l.trim().length > 0)
      .map((l) => normalizeAiInlineText(l))
      .join("\n");
    if (kind === "TIP") {
      return { isCallout: true, theme: "tips", icon: "lightbulb", text: body };
    }
    if (kind === "WARNING") {
      return { isCallout: true, theme: "warning", icon: "alert", text: body };
    }
    if (kind === "IMPORTANT" || kind === "CAUTION") {
      return { isCallout: true, theme: "important", icon: "check", text: body };
    }
    return { isCallout: true, theme: "info", icon: "info", text: body };
  }

  const labelCallout = first.match(
    /^(?:(\*\*|)?(Catatan|Info|Tips|Peringatan|Perhatian|Penting)(?:\*\*)?\s*:?\s*|([💡⚠️❗🔴📌ℹ️])\s*)(.*)$/i
  );
  if (labelCallout && (labelCallout[2] || labelCallout[3])) {
    const keyword = (labelCallout[2] ?? "").toLowerCase();
    const emoji = labelCallout[3] ?? "";
    const remainder = labelCallout[4]?.trim() ?? "";
    let theme: CalloutTheme = "info";
    let icon: EditorBlock["icon"] = "info";
    if (keyword === "tips" || emoji === "💡") {
      theme = "tips";
      icon = "lightbulb";
    } else if (keyword === "peringatan" || keyword === "perhatian" || emoji === "⚠️") {
      theme = "warning";
      icon = "alert";
    } else if (keyword === "penting" || emoji === "❗" || emoji === "🔴") {
      theme = "important";
      icon = "check";
    }
    const prefix = labelCallout[2] ? `**${labelCallout[2]}:** ` : "";
    const firstBody = `${prefix}${remainder}`.trim();
    const body = [firstBody, ...rest]
      .filter((l) => l.trim().length > 0)
      .map((l) => normalizeAiInlineText(l))
      .join("\n");
    return { isCallout: true, theme, icon, text: body };
  }

  return {
    isCallout: false,
    theme: "info",
    icon: "info",
    text: lines.map((l) => normalizeAiInlineText(l)).join("\n"),
  };
}

function parseImageLine(trimmed: string): EditorBlock | null {
  const slotMatch = trimmed.match(/^\[(?:GAMBAR|IMAGE|FOTO)\s*(?::\s*(.+?))?\]$/i);
  if (slotMatch) {
    const desc = (slotMatch[1] ?? "").trim() || "Sisipkan gambar";
    return {
      id: crypto.randomUUID(),
      type: "image",
      src: "",
      alt: desc,
      caption: desc,
      width: "100%",
      align: "center",
    };
  }

  const mdImgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
  if (mdImgMatch) {
    const alt = mdImgMatch[1]?.trim() || "Gambar";
    const rawUrl = mdImgMatch[2]?.trim() ?? "";
    const safeUrl = sanitizeImageUrl(rawUrl);
    if (safeUrl) {
      const fileId = extractDriveFileId(safeUrl);
      return {
        id: crypto.randomUUID(),
        type: "image",
        fileId,
        src: safeUrl,
        alt,
        caption: "",
        width: "100%",
        align: "center",
        images: [
          {
            id: crypto.randomUUID(),
            fileId,
            src: safeUrl,
            alt,
            caption: "",
            width: "100%",
          },
        ],
      };
    }
    return {
      id: crypto.randomUUID(),
      type: "image",
      src: "",
      alt,
      caption: alt,
      width: "100%",
      align: "center",
    };
  }

  return null;
}

function parseMikrotikWinboxLines(
  rawLines: string[],
  initialTitle = ""
): EditorBlock {
  let title = initialTitle.trim();
  let winboxPath = "";
  const params: Array<{ id: string; field: string; value: string; tab?: string }> = [];
  const cliLines: string[] = [];
  let inCliSection = false;

  for (const raw of rawLines) {
    const trimmed = raw.trim();
    if (!trimmed) {
      if (inCliSection && cliLines.length > 0) cliLines.push("");
      continue;
    }

    const cliHeader = trimmed.match(
      /^(?:[-*+]\s+)?(?:CLI|Command|Perintah|Terminal|RouterOS(?:\s+CLI)?)\s*:\s*(.*)$/i
    );
    if (cliHeader) {
      inCliSection = true;
      const inlineCmd = cliHeader[1]?.trim().replace(/^`|`$/g, "") ?? "";
      if (inlineCmd) cliLines.push(inlineCmd);
      continue;
    }

    if (inCliSection) {
      cliLines.push(raw.replace(/^\s{0,2}/, ""));
      continue;
    }

    const clean = trimmed.replace(/^[-*+]\s+/, "");
    const titleMatch = clean.match(/^(?:Title|Judul)\s*:\s*(.+)$/i);
    if (titleMatch && !title) {
      title = titleMatch[1]!.trim();
      continue;
    }

    const pathMatch = clean.match(/^(?:Path|Menu|WinBox(?:\s+Path)?|Jalur(?:\s+Menu)?)\s*:\s*(.+)$/i);
    if (pathMatch) {
      winboxPath = pathMatch[1]!.trim();
      continue;
    }

    if (/^(?:Params?|Parameters?)\s*:?\s*$/i.test(clean)) {
      continue;
    }

    if (clean.startsWith("/")) {
      inCliSection = true;
      cliLines.push(clean);
      continue;
    }

    const tabFieldMatch = clean.match(/^([^|:]+)\|\s*([^:]+)\s*:\s*(.*)$/);
    if (tabFieldMatch) {
      const tab = tabFieldMatch[1]!.trim();
      const field = tabFieldMatch[2]!.trim();
      const value = tabFieldMatch[3]!.trim();
      if (field || value) {
        params.push({
          id: crypto.randomUUID(),
          ...(tab ? { tab } : {}),
          field,
          value,
        });
      }
      continue;
    }

    const kvMatch = clean.match(/^([^:]{1,48})\s*:\s*(.+)$/);
    if (kvMatch) {
      params.push({
        id: crypto.randomUUID(),
        field: kvMatch[1]!.trim(),
        value: kvMatch[2]!.trim(),
      });
    }
  }

  return {
    id: crypto.randomUUID(),
    type: "mikrotikWinbox",
    mikrotikData: {
      title,
      winboxPath,
      params,
      cliCommand: cliLines.join("\n").trim(),
    },
  };
}

/**
 * Converts AI-generated Markdown text into native CLOUDNOTE EditorBlock items
 * (headings, paragraphs with bold/italic/code/superscript, lists, callouts,
 * syntax-highlighted code blocks, dividers, Auto-Fit tables, and [GAMBAR: ...] slots).
 */
export function parseAiMarkdownToBlocks(rawMarkdown: string): EditorBlock[] {
  const lines = rawMarkdown.replace(/\r\n?/g, "\n").split("\n");
  const blocks: EditorBlock[] = [];
  let i = 0;

  const isBlockBoundary = (line: string): boolean => {
    const t = line.trim();
    if (!t) return true;
    if (/^(?:```|~~~)/.test(t)) return true;
    if (/^#{1,6}\s+/.test(t)) return true;
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(t)) return true;
    if (/^>/.test(t)) return true;
    if (/^(?:[-*+•]\s+|\d+[.)]\s+)/.test(t)) return true;
    if (/^\[(?:GAMBAR|IMAGE|FOTO)(?:\s*:[^\]]*)?\]$/i.test(t)) return true;
    if (/^!\[[^\]]*\]\([^)]+\)$/.test(t)) return true;
    return false;
  };

  while (i < lines.length) {
    const rawLine = lines[i] ?? "";
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // 1. Fenced code block (```lang or ~~~lang), including ```mikrotik-winbox
    const fenceMatch = trimmed.match(/^(```+|~~~+)\s*([A-Za-z0-9_+#-]*)/);
    if (fenceMatch) {
      const fenceChar = fenceMatch[1]![0]!;
      const fenceLen = fenceMatch[1]!.length;
      const rawLang = (fenceMatch[2] ?? "").trim().toLowerCase();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length) {
        const cur = lines[i] ?? "";
        const closeRe = new RegExp(`^${fenceChar}{${fenceLen},}\\s*$`);
        if (closeRe.test(cur.trim())) {
          i += 1;
          break;
        }
        codeLines.push(cur);
        i += 1;
      }
      if (rawLang === "mikrotik-winbox" || rawLang === "winbox") {
        blocks.push(parseMikrotikWinboxLines(codeLines));
      } else {
        blocks.push({
          id: crypto.randomUUID(),
          type: "codeBlock",
          language: mapAiCodeLanguage(rawLang),
          code: codeLines.join("\n"),
          wrap: false,
        });
      }
      continue;
    }

    // 2. Divider
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ id: crypto.randomUUID(), type: "divider" });
      i += 1;
      continue;
    }

    // 3. [GAMBAR: ...] slot or ![alt](url)
    const imageBlock = parseImageLine(trimmed);
    if (imageBlock) {
      blocks.push(imageBlock);
      i += 1;
      continue;
    }

    // 4. Headings (# to ###, ####+ mapped to heading3)
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1]!.length;
      const hType: EditorBlockType =
        level === 1 ? "heading1" : level === 2 ? "heading2" : "heading3";
      blocks.push({
        id: crypto.randomUUID(),
        type: hType,
        text: normalizeAiInlineText(headingMatch[2]!.trim()),
      });
      i += 1;
      continue;
    }

    // 5. Markdown Table (header |...| + separator |---| + rows)
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isMarkdownTableSeparator(lines[i + 1] ?? "")
    ) {
      const rawTableRows: string[][] = [];
      rawTableRows.push(splitMarkdownTableRow(trimmed));
      i += 2; // Skip separator row
      while (i < lines.length) {
        const rowLine = (lines[i] ?? "").trim();
        if (!rowLine || !rowLine.includes("|") || isMarkdownTableSeparator(rowLine)) {
          break;
        }
        rawTableRows.push(splitMarkdownTableRow(rowLine));
        i += 1;
      }
      const colCount = Math.max(
        1,
        ...rawTableRows.map((row) => row.length)
      );
      const normalizedRows = rawTableRows.map((row) =>
        Array.from({ length: colCount }, (_, cIdx) =>
          normalizeAiInlineText(row[cIdx] ?? "")
        )
      );
      const layout = computeAutoFitTableLayout(normalizedRows);
      blocks.push({
        id: crypto.randomUUID(),
        type: "table",
        rows: normalizedRows,
        colWidths: layout.colWidths,
        tableScale: layout.tableScale,
        tableLayoutMode: layout.tableLayoutMode,
      });
      continue;
    }

    // 6. Blockquote, Callout, & MikroTik WinBox Admonition (> ...)
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length) {
        const qt = (lines[i] ?? "").trim();
        if (!qt.startsWith(">")) break;
        quoteLines.push(qt.replace(/^>\s?/, ""));
        i += 1;
      }
      const mkAdmonition = (quoteLines[0] ?? "").trim().match(/^\[!MIKROTIK\]\s*(.*)$/i);
      if (mkAdmonition) {
        blocks.push(
          parseMikrotikWinboxLines(quoteLines.slice(1), mkAdmonition[1] ?? "")
        );
        continue;
      }
      const resolved = resolveCalloutFromQuoteLines(quoteLines);
      if (resolved.isCallout) {
        blocks.push({
          id: crypto.randomUUID(),
          type: "callout",
          icon: resolved.icon,
          calloutTheme: resolved.theme,
          text: resolved.text,
        });
      } else {
        blocks.push({
          id: crypto.randomUUID(),
          type: "quote",
          text: resolved.text,
        });
      }
      continue;
    }

    // 7. To-do checklist (- [ ] / - [x])
    if (/^[-*+]\s+\[[ xX]\]\s+/.test(trimmed)) {
      const items: Array<{ id: string; text: string; checked: boolean }> = [];
      while (i < lines.length) {
        const lt = (lines[i] ?? "").trim();
        const taskMatch = lt.match(/^[-*+]\s+\[([ xX])\]\s+(.*)$/);
        if (!taskMatch) break;
        items.push({
          id: crypto.randomUUID(),
          checked: taskMatch[1]!.toLowerCase() === "x",
          text: normalizeAiInlineText(taskMatch[2]!.trim()),
        });
        i += 1;
      }
      if (items.length > 0) {
        blocks.push({ id: crypto.randomUUID(), type: "todo", items });
      }
      continue;
    }

    // 8. Bullet List (- / * / + / •)
    if (/^[-*+•]\s+/.test(trimmed)) {
      const bulletItems: string[] = [];
      while (i < lines.length) {
        const lt = (lines[i] ?? "").trim();
        if (/^[-*+]\s+\[[ xX]\]\s+/.test(lt)) break;
        const bMatch = lt.match(/^[-*+•]\s+(.*)$/);
        if (!bMatch) break;
        bulletItems.push(normalizeAiInlineText(bMatch[1]!.trim()));
        i += 1;
      }
      if (bulletItems.length > 0) {
        blocks.push({
          id: crypto.randomUUID(),
          type: "bulletList",
          text: bulletItems.join("\n"),
        });
      }
      continue;
    }

    // 9. Numbered List (1. / 1) )
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const orderedItems: string[] = [];
      while (i < lines.length) {
        const lt = (lines[i] ?? "").trim();
        const oMatch = lt.match(/^\d+[.)]\s+(.*)$/);
        if (!oMatch) break;
        orderedItems.push(normalizeAiInlineText(oMatch[1]!.trim()));
        i += 1;
      }
      if (orderedItems.length > 0) {
        blocks.push({
          id: crypto.randomUUID(),
          type: "orderedList",
          text: orderedItems.join("\n"),
        });
      }
      continue;
    }

    // 10. Paragraph (collect contiguous lines until blank or next block element)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const curRaw = lines[i] ?? "";
      const curTrimmed = curRaw.trim();
      if (!curTrimmed) break;
      if (paraLines.length > 0) {
        if (isBlockBoundary(curRaw)) break;
        if (
          curTrimmed.includes("|") &&
          i + 1 < lines.length &&
          isMarkdownTableSeparator(lines[i + 1] ?? "")
        ) {
          break;
        }
      }
      paraLines.push(normalizeAiInlineText(curTrimmed));
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({
        id: crypto.randomUUID(),
        type: "paragraph",
        text: paraLines.join("\n"),
      });
    }
  }

  return blocks;
}

/**
 * Auto-detects pasted CLOUDNOTE JSON exports (workspace, folder, or single file)
 * and extracts sanitized EditorBlock items with fresh IDs for AiNotesModal.
 * Returns null if the input is not a CLOUDNOTE JSON payload.
 */
export function extractBlocksFromCloudnoteJson(rawText: string): EditorBlock[] | null {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const root = parsed as Record<string, unknown>;

  const isCloudnoteWrapper =
    root.workspace === "cloudnote" ||
    root.workspace === "shanz-workspace" ||
    Array.isArray(root.pages);
  const isSinglePageObj =
    typeof root.blocks === "object" &&
    root.blocks !== null &&
    !Array.isArray(root.blocks) &&
    (root.blocks as Record<string, unknown>).type === "doc";

  if (!isCloudnoteWrapper && !isSinglePageObj) return null;

  const rawPages: Array<Record<string, unknown>> = Array.isArray(root.pages)
    ? root.pages.filter(
        (p): p is Record<string, unknown> =>
          Boolean(p) && typeof p === "object" && !Array.isArray(p)
      )
    : [root];

  const extractedPerPage: Array<{ title: string; blocks: EditorBlock[] }> = [];

  for (const entry of rawPages) {
    if (typeof entry.deleted_at === "string" && entry.deleted_at.trim()) continue;
    const title = typeof entry.title === "string" ? entry.title.trim() : "";
    const contentMd = typeof entry.content_md === "string" ? entry.content_md : "";
    const pseudoPage = {
      id: typeof entry.id === "string" ? entry.id : "imported",
      parent_id: null,
      slug: "imported",
      title,
      icon: null,
      cover_url: null,
      content_md: contentMd,
      blocks:
        entry.blocks && typeof entry.blocks === "object"
          ? (entry.blocks as WorkspacePage["blocks"])
          : { type: "doc" as const, blocks: [] },
      position: 0,
      is_published: false,
      deleted_at: null,
      created_at: "",
      updated_at: "",
    };

    let pageBlocks = parseBlocksFromPage(pseudoPage);
    if (pageBlocks.length === 0 && contentMd.trim()) {
      pageBlocks = parseAiMarkdownToBlocks(contentMd);
    }
    if (pageBlocks.length > 0) {
      extractedPerPage.push({
        title,
        blocks: cloneBlocksWithFreshIds(pageBlocks),
      });
    }
  }

  if (extractedPerPage.length === 0) return [];
  if (extractedPerPage.length === 1) return extractedPerPage[0]!.blocks;

  const combined: EditorBlock[] = [];
  extractedPerPage.forEach((item, idx) => {
    if (idx > 0) {
      combined.push({ id: crypto.randomUUID(), type: "divider" });
    }
    const firstIsTitleHeading =
      item.blocks[0]?.type === "heading1" &&
      (item.blocks[0]?.text ?? "").trim().toLowerCase() === item.title.toLowerCase();
    if (item.title && !firstIsTitleHeading) {
      combined.push({
        id: crypto.randomUUID(),
        type: "heading1",
        text: item.title,
      });
    }
    combined.push(...item.blocks);
  });

  return combined;
}
