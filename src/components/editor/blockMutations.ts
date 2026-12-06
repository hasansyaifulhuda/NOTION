import { AlertTriangle, CheckCircle2, Info, Lightbulb } from "lucide-react";
import { createNewBlock } from "@/lib/blocks";
import type { EditorBlock } from "@/types/workspace";
import type { BlockCatalogActionId } from "@/components/editor/BlockCatalog";

export const CALLOUT_THEMES: Array<{
  key: "info" | "tips" | "warning" | "important";
  label: string;
  color: string;
  boxClass: string;
  Icon: typeof Info;
}> = [
  {
    key: "info",
    label: "Info",
    color: "#2F80ED",
    boxClass: "border-[#2F80ED]/35 bg-[#2F80ED]/[0.07]",
    Icon: Info,
  },
  {
    key: "tips",
    label: "Tips",
    color: "#27AE60",
    boxClass: "border-[#27AE60]/35 bg-[#27AE60]/[0.07]",
    Icon: Lightbulb,
  },
  {
    key: "warning",
    label: "Peringatan",
    color: "#F2994A",
    boxClass: "border-[#F2994A]/40 bg-[#F2994A]/[0.08]",
    Icon: AlertTriangle,
  },
  {
    key: "important",
    label: "Penting",
    color: "#EB5757",
    boxClass: "border-[#EB5757]/40 bg-[#EB5757]/[0.08]",
    Icon: CheckCircle2,
  },
];

export const TEXT_BLOCK_STYLE: Record<string, string> = {
  heading1: "font-editorial pt-3 text-[1.75rem] font-medium leading-[1.25] tracking-tight",
  heading2: "font-editorial pt-2 text-[1.375rem] font-medium leading-[1.3] tracking-tight",
  heading3: "pt-1 text-[1.125rem] font-semibold leading-[1.35]",
  paragraph: "leading-[1.75]",
  quote: "leading-[1.7] text-[var(--text-secondary)]",
  callout: "leading-[1.7]",
  bulletList: "leading-[1.7]",
  orderedList: "leading-[1.7]",
};

export const TEXT_BLOCK_PLACEHOLDER: Record<string, string> = {
  heading1: "Heading 1",
  heading2: "Heading 2",
  heading3: "Heading 3",
  paragraph: "Tulis paragraf...",
  quote: "Tulis kutipan...",
  callout: "Tulis catatan penting...",
  bulletList: "Tulis poin (Enter untuk poin baru)...",
  orderedList: "Tulis langkah (Enter untuk baris baru)...",
};

export function buildBlockFromCatalog(actionId: BlockCatalogActionId): EditorBlock {
  if (actionId === "mermaid") {
    return {
      id: crypto.randomUUID(),
      type: "codeBlock",
      language: "mermaid",
      code: "graph TD\n  A[Mulai] --> B[Proses]\n  B --> C[Selesai]",
    };
  }
  if (actionId === "codeCisco") {
    return { id: crypto.randomUUID(), type: "codeBlock", language: "cisco", code: "" };
  }
  if (actionId === "codeLinux") {
    return {
      id: crypto.randomUUID(),
      type: "codeBlock",
      language: "linux",
      code: [
        "# Cek informasi antarmuka jaringan sebagai user biasa",
        "user$ ip addr show",
        "user$ ping -c 4 8.8.8.8",
        "",
        "# Konfigurasi sistem & paket sebagai root",
        "root# apt update && apt upgrade -y",
        "root# systemctl status networking",
      ].join("\n"),
    };
  }
  if (actionId === "codeMikrotik") {
    return { id: crypto.randomUUID(), type: "codeBlock", language: "mikrotik", code: "" };
  }
  if (actionId === "terminalOutput") {
    return { id: crypto.randomUUID(), type: "codeBlock", language: "output", code: "" };
  }
  return createNewBlock(actionId);
}

export function duplicateBlockWithFreshIds(source: EditorBlock): EditorBlock {
  return {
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
  };
}

export function applyColorToTextRange(
  text: string,
  start: number,
  end: number,
  hex: string | null
): string | null {
  let adjStart = start;
  let adjEnd = end;
  let selected = text.slice(adjStart, adjEnd);
  if (!selected) return null;

  const before = text.slice(0, adjStart);
  const after = text.slice(adjEnd);
  const openMatch = /\[color:#[0-9a-fA-F]{3,8}\]$/.exec(before);
  if (openMatch && after.startsWith("[/color]")) {
    adjStart -= openMatch[0].length;
    adjEnd += "[/color]".length;
    selected = text.slice(adjStart, adjEnd);
  }

  const stripped = selected
    .replace(/\[color:#[0-9a-fA-F]{3,8}\]/g, "")
    .replace(/\[\/color\]/g, "");
  const replacement = hex ? `[color:${hex}]${stripped}[/color]` : stripped;
  return `${text.slice(0, adjStart)}${replacement}${text.slice(adjEnd)}`;
}
