import { parseAiMarkdownToBlocks } from "@/lib/blocks";
import { getCanonicalLucideName } from "@/lib/lucideCatalog";
import type { EditorBlock } from "@/types/workspace";

export interface ParsedBatchFileItem {
  section: string;
  order: number | null;
  sequenceIndex: number;
  title: string;
  iconName: string;
  color: string | null;
  iconSpec: string;
  contentMarkdown: string;
  blocks: EditorBlock[];
}

export interface ParsedBatchSectionGroup {
  section: string;
  items: ParsedBatchFileItem[];
}

export interface ParsedBatchResult {
  format: "delimiter" | "json" | "none";
  items: ParsedBatchFileItem[];
  sections: ParsedBatchSectionGroup[];
  totalBlocks: number;
}

const COLOR_NAME_MAP: Record<string, string> = {
  blue: "#337ea9",
  biru: "#337ea9",
  green: "#448361",
  hijau: "#448361",
  red: "#d44c47",
  merah: "#d44c47",
  yellow: "#cb912f",
  kuning: "#cb912f",
  amber: "#cb912f",
  purple: "#9065b0",
  ungu: "#9065b0",
  gray: "#787774",
  grey: "#787774",
  abu: "#787774",
  orange: "#d9730d",
  oranye: "#d9730d",
  pink: "#c14c8a",
  brown: "#9f6b53",
  coklat: "#9f6b53",
};

const TOPIC_ICON_RULES: Array<{ pattern: RegExp; icon: string }> = [
  { pattern: /\b(mikrotik|router|routing|ospf|bgp|rip|gateway|winbox)\b/i, icon: "Router" },
  { pattern: /\b(firewall|nat|security|keamanan|vpn|filter|mangle|acl|ddos|ssl|tls)\b/i, icon: "ShieldCheck" },
  { pattern: /\b(ssh|auth|autentikasi|password|sandi|login|user|radius|kunci)\b/i, icon: "KeyRound" },
  { pattern: /\b(linux|bash|cli|terminal|shell|perintah|command|script|skrip)\b/i, icon: "Terminal" },
  { pattern: /\b(vlan|switch|subnet|subnetting|cidr|ip|ipv4|ipv6|topologi|jaringan|lan|wan|ethernet)\b/i, icon: "Network" },
  { pattern: /\b(wifi|wireless|hotspot|wlan|ap|access\s*point|radio)\b/i, icon: "Wifi" },
  { pattern: /\b(server|dns|dhcp|web|http|https|nginx|apache|proxy|ftp|mail|hosting)\b/i, icon: "Server" },
  { pattern: /\b(database|sql|mysql|postgres|mongodb|supabase|query|tabel)\b/i, icon: "Database" },
  { pattern: /\b(monitor|monitoring|queue|bandwidth|trafik|traffic|snmp|ping|traceroute)\b/i, icon: "Activity" },
  { pattern: /\b(troubleshoot|troubleshooting|debug|error|masalah|perbaikan|bug)\b/i, icon: "Bug" },
  { pattern: /\b(osi|layer|lapisan|tcp|udp|protokol|protocol|arsitektur)\b/i, icon: "Layers" },
  { pattern: /\b(python|javascript|typescript|html|css|php|java|code|koding|algoritma)\b/i, icon: "Code2" },
  { pattern: /\b(hardware|cpu|ram|sistem|os|kernel|prosesor)\b/i, icon: "Cpu" },
  { pattern: /\b(lab|praktikum|tugas|latihan|soal|checklist|evaluasi|ujian)\b/i, icon: "ListTodo" },
  { pattern: /\b(pengenalan|pendahuluan|dasar|konsep|teori|pengantar|modul)\b/i, icon: "BookOpen" },
];

function stripOuterFence(raw: string): string {
  const trimmed = raw.trim();
  const match = /^(`{3,})[a-zA-Z0-9_-]*\r?\n([\s\S]*?)\r?\n\1\s*$/.exec(trimmed);
  if (!match) return raw;
  const inner = match[2] ?? "";
  // Only strip if the outer fence wraps a batch payload (delimiter or JSON).
  if (/^\s*={3,}\s*FILE\s*={3,}/im.test(inner) || /^\s*[\[{]/.test(inner)) {
    return inner;
  }
  return raw;
}

function cleanHeaderValue(raw: string): string {
  let value = raw.trim();
  if (
    (value.startsWith("`") && value.endsWith("`")) ||
    (value.startsWith("\"") && value.endsWith("\"")) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }
  return value;
}

function parseOrderValue(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return raw;
  }
  if (typeof raw === "string") {
    const cleaned = cleanHeaderValue(raw);
    if (!cleaned) return null;
    const match = /-?\d+(\.\d+)?/.exec(cleaned);
    if (!match) return null;
    const parsed = Number(match[0]);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function resolveBatchColor(rawColor: string | null | undefined): string | null {
  if (!rawColor) return null;
  const cleaned = cleanHeaderValue(rawColor);
  if (!cleaned) return null;
  const hexMatch = /#[0-9a-fA-F]{6}\b/.exec(cleaned);
  if (hexMatch) return hexMatch[0].toLowerCase();
  const named = COLOR_NAME_MAP[cleaned.toLowerCase()];
  return named ?? null;
}

function resolveBatchIcon(
  rawIcon: string | null | undefined,
  title: string,
  section: string
): { iconName: string; embeddedColor: string | null } {
  let embeddedColor: string | null = null;
  if (rawIcon) {
    let cleaned = cleanHeaderValue(rawIcon);
    if (cleaned.toLowerCase().startsWith("lucide:")) {
      cleaned = cleaned.slice(7);
    }
    if (cleaned.includes("|")) {
      const [namePart, colorPart] = cleaned.split("|");
      cleaned = (namePart ?? "").trim();
      embeddedColor = resolveBatchColor(colorPart);
    }
    const canonical = getCanonicalLucideName(cleaned);
    if (canonical) {
      return { iconName: canonical, embeddedColor };
    }
  }

  const combined = `${title} ${section}`;
  for (const rule of TOPIC_ICON_RULES) {
    if (rule.pattern.test(combined)) {
      const canonical = getCanonicalLucideName(rule.icon) ?? rule.icon;
      return { iconName: canonical, embeddedColor };
    }
  }

  return { iconName: "FileText", embeddedColor };
}

function stripDuplicateLeadingTitle(markdown: string, title: string): string {
  const normalizedTitle = title.trim().toLowerCase().replace(/\s+/g, " ");
  if (!normalizedTitle) return markdown.trim();

  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let firstIdx = 0;
  while (firstIdx < lines.length && lines[firstIdx]!.trim() === "") {
    firstIdx += 1;
  }
  if (firstIdx >= lines.length) return "";

  const firstLine = lines[firstIdx]!.trim();
  const h1Match = /^#\s+(.+?)\s*#*\s*$/.exec(firstLine);
  if (h1Match) {
    const headingText = h1Match[1]!.trim().toLowerCase().replace(/\s+/g, " ");
    if (headingText === normalizedTitle) {
      return lines.slice(firstIdx + 1).join("\n").trim();
    }
  }

  return lines.slice(firstIdx).join("\n").trim();
}

function buildBatchItem(params: {
  section: string;
  order: number | null;
  sequenceIndex: number;
  title: string;
  rawIcon?: string | null;
  rawColor?: string | null;
  rawContent: string;
  prebuiltBlocks?: EditorBlock[];
}): ParsedBatchFileItem | null {
  const section = cleanHeaderValue(params.section);
  let title = cleanHeaderValue(params.title);
  let contentMarkdown = params.rawContent.replace(/\r\n/g, "\n").trim();

  if (!title && contentMarkdown) {
    const h1 = /^#\s+(.+)$/m.exec(contentMarkdown);
    if (h1?.[1]) {
      title = h1[1].trim();
    }
  }

  if (!title && !contentMarkdown && (!params.prebuiltBlocks || params.prebuiltBlocks.length === 0)) {
    return null;
  }
  if (!title) {
    title = `Materi ${params.sequenceIndex + 1}`;
  }

  contentMarkdown = stripDuplicateLeadingTitle(contentMarkdown, title);

  const { iconName, embeddedColor } = resolveBatchIcon(params.rawIcon, title, section);
  const color = resolveBatchColor(params.rawColor) ?? embeddedColor;
  const iconSpec = color ? `lucide:${iconName}|${color}` : `lucide:${iconName}`;

  const blocks =
    params.prebuiltBlocks && params.prebuiltBlocks.length > 0
      ? params.prebuiltBlocks
      : contentMarkdown.length > 0
        ? parseAiMarkdownToBlocks(contentMarkdown)
        : [];

  return {
    section,
    order: params.order,
    sequenceIndex: params.sequenceIndex,
    title,
    iconName,
    color,
    iconSpec,
    contentMarkdown,
    blocks,
  };
}

function finalizeBatchResult(
  format: "delimiter" | "json",
  rawItems: ParsedBatchFileItem[]
): ParsedBatchResult {
  if (rawItems.length === 0) {
    return { format: "none", items: [], sections: [], totalBlocks: 0 };
  }

  const groupOrder: string[] = [];
  const groupDisplayNames = new Map<string, string>();
  const groupedItems = new Map<string, ParsedBatchFileItem[]>();

  for (const item of rawItems) {
    const key = item.section.trim().toLowerCase();
    if (!groupedItems.has(key)) {
      groupOrder.push(key);
      groupDisplayNames.set(key, item.section.trim());
      groupedItems.set(key, []);
    }
    groupedItems.get(key)!.push(item);
  }

  const sections: ParsedBatchSectionGroup[] = [];
  const orderedFlatItems: ParsedBatchFileItem[] = [];
  let totalBlocks = 0;

  for (const key of groupOrder) {
    const list = groupedItems.get(key) ?? [];
    list.sort((a, b) => {
      if (a.order !== null && b.order !== null && a.order !== b.order) {
        return a.order - b.order;
      }
      if (a.order !== null && b.order === null) return -1;
      if (a.order === null && b.order !== null) return 1;
      return a.sequenceIndex - b.sequenceIndex;
    });

    const sectionTitle = groupDisplayNames.get(key) ?? "";
    const normalizedList = list.map((item) => ({
      ...item,
      section: sectionTitle,
    }));

    sections.push({ section: sectionTitle, items: normalizedList });
    for (const item of normalizedList) {
      orderedFlatItems.push(item);
      totalBlocks += item.blocks.length;
    }
  }

  return {
    format,
    items: orderedFlatItems,
    sections,
    totalBlocks,
  };
}

function parseDelimiterBatch(source: string): ParsedBatchFileItem[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const items: ParsedBatchFileItem[] = [];

  const fileStartRe = /^\s*={3,}\s*FILE\s*={3,}\s*$/i;
  const fileEndRe = /^\s*={3,}\s*END\s+FILE\s*={3,}\s*$/i;
  const contentSepRe = /^\s*-{3,}\s*CONTENT\s*-{3,}\s*$/i;
  const headerLineRe = /^(section|order|title|icon|color)\s*:\s*(.*)$/i;

  let inFile = false;
  let inContent = false;
  let meta: Record<string, string> = {};
  let contentLines: string[] = [];

  const flushCurrent = () => {
    if (!inFile) return;
    const built = buildBatchItem({
      section: meta.section ?? "",
      order: parseOrderValue(meta.order),
      sequenceIndex: items.length,
      title: meta.title ?? "",
      rawIcon: meta.icon ?? null,
      rawColor: meta.color ?? null,
      rawContent: contentLines.join("\n"),
    });
    if (built) {
      items.push(built);
    }
    inFile = false;
    inContent = false;
    meta = {};
    contentLines = [];
  };

  for (const line of lines) {
    if (fileStartRe.test(line)) {
      if (inFile) flushCurrent();
      inFile = true;
      inContent = false;
      meta = {};
      contentLines = [];
      continue;
    }

    if (!inFile) continue;

    if (fileEndRe.test(line)) {
      flushCurrent();
      continue;
    }

    if (!inContent) {
      if (contentSepRe.test(line)) {
        inContent = true;
        continue;
      }
      const trimmed = line.trim();
      if (!trimmed) continue;
      const headerMatch = headerLineRe.exec(trimmed);
      if (headerMatch) {
        const key = headerMatch[1]!.toLowerCase();
        meta[key] = headerMatch[2]!.trim();
      } else {
        // Fallback: if AI skipped ---CONTENT--- and went straight into markdown body.
        inContent = true;
        contentLines.push(line);
      }
      continue;
    }

    contentLines.push(line);
  }

  if (inFile) {
    flushCurrent();
  }

  return items;
}

function parseJsonBatch(source: string): ParsedBatchFileItem[] {
  const trimmed = source.trim();
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return [];
  }

  let rawArray: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    rawArray = parsed;
  } else if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.items)) {
      rawArray = obj.items;
    } else if (Array.isArray(obj.files)) {
      rawArray = obj.files;
    }
  }

  if (!rawArray || rawArray.length === 0) return [];

  const items: ParsedBatchFileItem[] = [];
  for (const entry of rawArray) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;
    const rawContent =
      typeof rec.content === "string"
        ? rec.content
        : typeof rec.content_md === "string"
          ? rec.content_md
          : typeof rec.markdown === "string"
            ? rec.markdown
            : "";
    const prebuiltBlocks =
      Array.isArray(rec.blocks) &&
      rec.blocks.every(
        (b) => b && typeof b === "object" && typeof (b as EditorBlock).type === "string"
      )
        ? (rec.blocks as EditorBlock[]).map((b) => ({
            ...b,
            id: typeof b.id === "string" && b.id ? b.id : crypto.randomUUID(),
          }))
        : undefined;

    const built = buildBatchItem({
      section: typeof rec.section === "string" ? rec.section : "",
      order: parseOrderValue(rec.order),
      sequenceIndex: items.length,
      title: typeof rec.title === "string" ? rec.title : "",
      rawIcon: typeof rec.icon === "string" ? rec.icon : null,
      rawColor: typeof rec.color === "string" ? rec.color : null,
      rawContent,
      prebuiltBlocks,
    });
    if (built) {
      items.push(built);
    }
  }

  return items;
}

/**
 * Parses multi-section / multi-file AI batch notes from either the `=== FILE ===`
 * delimiter syntax or a fallback JSON payload (`{ "items": [...] }`).
 */
export function parseAiFolderBatch(rawText: string): ParsedBatchResult {
  if (!rawText.trim()) {
    return { format: "none", items: [], sections: [], totalBlocks: 0 };
  }

  const unwrapped = stripOuterFence(rawText);
  const delimiterItems = parseDelimiterBatch(unwrapped);
  if (delimiterItems.length > 0) {
    return finalizeBatchResult("delimiter", delimiterItems);
  }

  const jsonItems = parseJsonBatch(unwrapped);
  if (jsonItems.length > 0) {
    return finalizeBatchResult("json", jsonItems);
  }

  return { format: "none", items: [], sections: [], totalBlocks: 0 };
}
