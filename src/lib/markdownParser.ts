import { sanitizeImageUrl } from "@/lib/sanitize";
import { extractDriveFileId } from "@/lib/pageHierarchy";
import {
  cloneBlocksWithFreshIds,
  computeAutoFitTableLayout,
  parseBlocksFromPage,
} from "@/lib/markdownSerializer";
import type {
  CalloutTheme,
  EditorBlock,
  EditorBlockType,
  WorkspacePage,
} from "@/types/workspace";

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
    if (kind === "TIP") return { isCallout: true, theme: "tips", icon: "lightbulb", text: body };
    if (kind === "WARNING") return { isCallout: true, theme: "warning", icon: "alert", text: body };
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
 * Converts AI-generated Markdown text into native CLOUDNOTE EditorBlock items.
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

    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ id: crypto.randomUUID(), type: "divider" });
      i += 1;
      continue;
    }

    const imageBlock = parseImageLine(trimmed);
    if (imageBlock) {
      blocks.push(imageBlock);
      i += 1;
      continue;
    }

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

    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isMarkdownTableSeparator(lines[i + 1] ?? "")
    ) {
      const rawTableRows: string[][] = [];
      rawTableRows.push(splitMarkdownTableRow(trimmed));
      i += 2;
      while (i < lines.length) {
        const rowLine = (lines[i] ?? "").trim();
        if (!rowLine || !rowLine.includes("|") || isMarkdownTableSeparator(rowLine)) {
          break;
        }
        rawTableRows.push(splitMarkdownTableRow(rowLine));
        i += 1;
      }
      const colCount = Math.max(1, ...rawTableRows.map((row) => row.length));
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
