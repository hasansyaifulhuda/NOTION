import { sanitizeEditorBlock } from "@/lib/sanitize";
import {
  buildDriveImageUrls,
  extractDriveFileId,
  normalizeBlockImages,
} from "@/lib/pageHierarchy";
import type {
  ContentBlock,
  EditorBlock,
  EditorBlockType,
  TableScale,
  TiptapDocument,
  WorkspacePage,
} from "@/types/workspace";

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
        platforms: { cisco: "", mikrotik: "", linux: "" },
      };
    case "labStep":
      return { id, type: "labStep", title: "", text: "" };
    case "ipTable":
      return {
        id,
        type: "ipTable",
        ipTableMode: "ipv4",
        rows: [
          ["Perangkat", "Interface", "IPv4 Address", "Subnet Mask / CIDR", "Gateway", "Keterangan"],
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
      return { id, type: "video", url: "", videoOrientation: "landscape", align: "center", caption: "" };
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
        return [block.title ?? "", block.url ?? "", block.description ?? ""]
          .filter(Boolean)
          .join(" ");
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
        if (b.url) sections.push(`[${b.caption || "Video"}](${b.url})`);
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
      result.push({ id: crypto.randomUUID(), type, text: items.join("\n") });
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
      result.push({ id: crypto.randomUUID(), type: "quote", text: collectNestedText(node) });
    } else if (type === "calloutBlock") {
      const iconRaw = (node.attrs as { icon?: string } | undefined)?.icon;
      const icon =
        iconRaw === "info" || iconRaw === "lightbulb" || iconRaw === "alert" || iconRaw === "check"
          ? iconRaw
          : "info";
      result.push({
        id: crypto.randomUUID(),
        type: "callout",
        icon,
        calloutTheme: icon === "alert" ? "warning" : icon === "check" ? "tips" : "info",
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
        ? node.content.map((c) => ((c as { text?: string }).text ?? "")).join("")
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
        align: attrs.align === "left" || attrs.align === "right" ? attrs.align : "center",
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
