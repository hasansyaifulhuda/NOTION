"use client";

import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import {
  Extension,
  Mark,
  markInputRule,
  mergeAttributes,
  Node,
  wrappingInputRule,
} from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { Fragment, Slice, type Node as PmNode } from "@tiptap/pm/model";
import { normalizePastedInlineMath } from "@/components/editor/InlineText";
import CodeBlock from "@tiptap/extension-code-block";
import HorizontalRule from "@tiptap/extension-horizontal-rule";
import Image from "@tiptap/extension-image";
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from "@tiptap/react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  File,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Info,
  Lightbulb,
  Link2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { renderMermaidSvg } from "@/lib/mermaidRender";
import { sanitizeImageUrl, sanitizeSafeUrl } from "@/lib/sanitize";
import { formatFileSize } from "@/lib/storage/gdrive";
import type { WorkspacePage } from "@/types/workspace";
import { PageIcon } from "@/components/PageIcon";

export type CalloutIconKey = "info" | "lightbulb" | "alert" | "check";

const CALLOUT_ICONS: Array<{
  key: CalloutIconKey;
  label: string;
  Icon: typeof Info;
}> = [
  { key: "info", label: "Info", Icon: Info },
  { key: "lightbulb", label: "Ide", Icon: Lightbulb },
  { key: "alert", label: "Peringatan", Icon: AlertTriangle },
  { key: "check", label: "Selesai", Icon: CheckCircle2 },
];

const CODE_LANGUAGES = [
  { value: "", label: "Plain Text" },
  { value: "bash", label: "Bash" },
  { value: "cisco", label: "Cisco" },
  { value: "python", label: "Python" },
  { value: "json", label: "JSON" },
  { value: "typescript", label: "TypeScript" },
  { value: "sql", label: "SQL" },
  { value: "mermaid", label: "Mermaid" },
];

function duplicateCurrentNode({ editor, node, getPos }: Pick<NodeViewProps, "editor" | "node" | "getPos">) {
  if (!editor.isEditable || typeof getPos !== "function") return;
  const pos = getPos();
  if (typeof pos !== "number") return;
  editor
    .chain()
    .focus()
    .insertContentAt(pos + node.nodeSize, node.toJSON())
    .run();
}

function CalloutNodeView({ node, updateAttributes, editor, deleteNode, getPos }: NodeViewProps) {
  const iconKey = (node.attrs.icon as CalloutIconKey) || "lightbulb";
  const currentIndex = CALLOUT_ICONS.findIndex((item) => item.key === iconKey);
  const current = CALLOUT_ICONS[currentIndex >= 0 ? currentIndex : 1]!;
  const IconComp = current.Icon;
  const isEditable = editor.isEditable;

  function cycleIcon() {
    if (!isEditable) return;
    const next = CALLOUT_ICONS[(currentIndex + 1) % CALLOUT_ICONS.length]!;
    updateAttributes({ icon: next.key });
  }

  return (
    <NodeViewWrapper
      as="aside"
      className="group relative my-4 flex items-start gap-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3"
    >
      <button
        type="button"
        onClick={cycleIcon}
        disabled={!isEditable}
        title={isEditable ? "Klik untuk mengganti ikon sorotan" : current.label}
        aria-label={isEditable ? "Ganti ikon kotak sorotan" : current.label}
        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[var(--accent)] hover:bg-[var(--bg-hover)] disabled:cursor-default disabled:hover:bg-transparent"
      >
        <IconComp className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      </button>
      <div className="min-w-0 flex-1">
        <NodeViewContent className="outline-none" />
      </div>
      {isEditable && (
        <div
          contentEditable={false}
          className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"
        >
          <button
            type="button"
            onClick={() => duplicateCurrentNode({ editor, node, getPos })}
            aria-label="Duplikat kotak sorotan"
            title="Duplikat"
            className="flex h-7 w-7 items-center justify-center rounded-[5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => deleteNode()}
            aria-label="Hapus kotak sorotan"
            title="Hapus blok"
            className="flex h-7 w-7 items-center justify-center rounded-[5px] text-[var(--text-secondary)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
          >
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      )}
    </NodeViewWrapper>
  );
}

export const CalloutBlock = Node.create({
  name: "calloutBlock",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      icon: {
        default: "lightbulb",
        parseHTML: (el) => el.getAttribute("data-callout-icon") || "lightbulb",
        renderHTML: (attrs) => ({ "data-callout-icon": attrs.icon }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'aside[data-type="callout-block"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "aside",
      mergeAttributes(HTMLAttributes, { "data-type": "callout-block" }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutNodeView);
  },
});

function ToggleNodeView({ node, updateAttributes, editor, deleteNode, getPos }: NodeViewProps) {
  const [localOpen, setLocalOpen] = useState<boolean>(Boolean(node.attrs.open));
  const summary = (node.attrs.summary as string) ?? "";
  const isEditable = editor.isEditable;

  function toggleOpen() {
    const next = !localOpen;
    setLocalOpen(next);
    if (isEditable) {
      updateAttributes({ open: next });
    }
  }

  return (
    <NodeViewWrapper className="group my-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggleOpen}
          aria-expanded={localOpen}
          aria-label={localOpen ? "Tutup daftar lipat" : "Buka daftar lipat"}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          {localOpen ? (
            <ChevronDown className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>

        {isEditable ? (
          <input
            name="toggle-block-summary"
            type="text"
            autoComplete="off"
            value={summary}
            onChange={(event) => updateAttributes({ summary: event.target.value })}
            placeholder="Judul daftar lipat..."
            aria-label="Judul daftar lipat"
            className="min-w-0 flex-1 bg-transparent text-sm font-medium text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={toggleOpen}
            className="min-w-0 flex-1 text-left text-sm font-medium text-[var(--text-primary)]"
          >
            {summary || "Detail"}
          </button>
        )}

        {isEditable && (
          <div
            contentEditable={false}
            className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"
          >
            <button
              type="button"
              onClick={() => duplicateCurrentNode({ editor, node, getPos })}
              aria-label="Duplikat daftar lipat"
              title="Duplikat"
              className="flex h-7 w-7 items-center justify-center rounded-[5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => deleteNode()}
              aria-label="Hapus daftar lipat"
              title="Hapus blok"
              className="flex h-7 w-7 items-center justify-center rounded-[5px] text-[var(--text-secondary)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {localOpen && (
        <div className="mt-2 border-l border-[var(--border-subtle)] pl-7">
          <NodeViewContent className="outline-none" />
        </div>
      )}
    </NodeViewWrapper>
  );
}

export const ToggleBlock = Node.create({
  name: "toggleBlock",
  group: "block",
  content: "block+",
  defining: true,

  addAttributes() {
    return {
      summary: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-summary") || "",
        renderHTML: (attrs) => ({ "data-summary": attrs.summary }),
      },
      open: {
        default: true,
        parseHTML: (el) => el.getAttribute("data-open") !== "false",
        renderHTML: (attrs) => ({ "data-open": String(attrs.open) }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="toggle-block"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-type": "toggle-block" }),
      0,
    ];
  },

  addInputRules() {
    return [
      wrappingInputRule({
        find: /^>\s$/,
        type: this.type,
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ToggleNodeView);
  },
});

function MermaidDiagramPreview({ code }: { code: string }) {
  const uniqueId = useId().replace(/:/g, "");
  const containerRef = useRef<HTMLDivElement>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const source = code.trim();
    if (!source) {
      if (containerRef.current) containerRef.current.innerHTML = "";
      setErrorText(null);
      return;
    }

    async function renderDiagram() {
      try {
        const svg = await renderMermaidSvg(
          `mmd-${uniqueId}-${Date.now()}`,
          source
        );
        if (!cancelled && containerRef.current) {
          containerRef.current.innerHTML = svg;
          setErrorText(null);
        }
      } catch (error) {
        if (!cancelled) {
          setErrorText(
            error instanceof Error ? error.message : "Sintaks diagram Mermaid belum valid."
          );
        }
      }
    }

    const timer = window.setTimeout(() => {
      void renderDiagram();
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [code, uniqueId]);

  return (
    <div
      contentEditable={false}
      className="flex min-h-[240px] items-center overflow-x-auto bg-[#18181b] p-6 text-[#f3f4f6]"
    >
      {errorText ? (
        <p className="mx-auto font-code text-xs text-rose-400">{errorText}</p>
      ) : (
        <div
          ref={containerRef}
          className="shanz-mermaid mx-auto min-w-fit [&_svg]:h-auto [&_svg]:max-w-none"
        />
      )}
    </div>
  );
}

function CodeBlockNodeView({ node, updateAttributes, editor, deleteNode, getPos }: NodeViewProps) {
  const [copied, setCopied] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const currentLang = (node.attrs.language as string) || "";
  const isMermaid = currentLang.toLowerCase() === "mermaid";
  const isEditable = editor.isEditable;
  const codeText = node.textContent;

  async function handleCopy() {
    if (!codeText) return;
    try {
      await navigator.clipboard?.writeText(codeText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be blocked on insecure origins.
    }
  }

  return (
    <NodeViewWrapper className="group relative my-4 overflow-hidden rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div
        contentEditable={false}
        className="flex items-center justify-between gap-2 px-3 pt-1.5 text-[11px] text-[var(--text-secondary)]"
      >
        <div className="flex items-center gap-2">
          {isEditable ? (
            <select
              name="code-block-language"
              aria-label="Bahasa kode"
              value={currentLang}
              onChange={(e) => updateAttributes({ language: e.target.value })}
              className="rounded-[4px] bg-transparent py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus:outline-none"
            >
              {CODE_LANGUAGES.map((lang) => (
                <option key={lang.value} value={lang.value}>
                  {lang.label}
                </option>
              ))}
            </select>
          ) : (
            <span className="font-code text-[11px] text-[var(--text-secondary)]">
              {CODE_LANGUAGES.find((l) => l.value === currentLang)?.label ??
                (currentLang || "Plain Text")}
            </span>
          )}

          {isMermaid && !isEditable && (
            <button
              type="button"
              onClick={() => setShowSource((prev) => !prev)}
              className="rounded-[4px] px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              {showSource ? "Diagram" : "Kode"}
            </button>
          )}
        </div>

        <div className="flex items-center gap-0.5 opacity-90 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100">
          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label="Salin kode"
            title={copied ? "Tersalin" : "Salin kode"}
            className="flex h-6 items-center gap-1 rounded-[4px] px-1.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>

          {isEditable && (
            <>
              <button
                type="button"
                onClick={() => duplicateCurrentNode({ editor, node, getPos })}
                aria-label="Duplikat blok kode"
                title="Duplikat blok"
                className="flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <Copy className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => deleteNode()}
                aria-label="Hapus blok kode"
                title="Hapus blok"
                className="flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--text-secondary)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
              >
                <Trash2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>

      {isMermaid && <MermaidDiagramPreview code={codeText} />}

      <pre
        className={`px-4 pb-3.5 pt-2 text-sm ${
          isMermaid && !isEditable && !showSource ? "hidden" : "block"
        } ${isMermaid && isEditable ? "border-t border-[var(--border-subtle)]" : ""}`}
      >
        <NodeViewContent as="div" />
      </pre>
    </NodeViewWrapper>
  );
}

export const CodeBlockWithCopy = CodeBlock.extend({
  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockNodeView);
  },
});

function ResizableImageNodeView({
  node,
  updateAttributes,
  editor,
  deleteNode,
  getPos,
}: NodeViewProps) {
  const isEditable = editor.isEditable;
  const rawSrc = (node.attrs.src as string) || "";
  const safeSrc = sanitizeImageUrl(rawSrc);
  const alt = (node.attrs.alt as string) || "Gambar catatan";
  const persistedWidth = (node.attrs.width as string) || "100%";
  const align = (node.attrs.align as "left" | "center" | "right") || "center";

  const wrapperRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [liveWidth, setLiveWidth] = useState<string | null>(null);

  const displayWidth = liveWidth ?? persistedWidth;

  function startResize(side: "left" | "right", event: React.MouseEvent) {
    if (!isEditable) return;
    event.preventDefault();
    event.stopPropagation();

    const containerWidth = wrapperRef.current?.clientWidth ?? 0;
    const initialPx = frameRef.current?.clientWidth ?? containerWidth;
    if (containerWidth <= 0) return;

    const startX = event.clientX;
    let latestPct = Math.round((initialPx / containerWidth) * 100);

    function handleMove(moveEvent: MouseEvent) {
      const delta =
        side === "right"
          ? moveEvent.clientX - startX
          : startX - moveEvent.clientX;
      // Centered images grow symmetrically on both sides when dragging one handle.
      const factor = align === "center" ? 2 : 1;
      const nextPx = initialPx + delta * factor;
      latestPct = Math.max(20, Math.min(100, Math.round((nextPx / containerWidth) * 100)));
      setLiveWidth(`${latestPct}%`);
    }

    function handleUp() {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      setLiveWidth(null);
      updateAttributes({ width: `${latestPct}%` });
    }

    document.body.style.cursor = "ew-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);
  }

  function handleReplaceImage() {
    if (!isEditable || typeof getPos !== "function") return;
    const pos = getPos();
    if (typeof pos !== "number") return;
    window.dispatchEvent(
      new CustomEvent("shanz:open-drive-upload", {
        detail: { mode: "image", replacePos: pos },
      })
    );
  }

  if (!safeSrc) return null;

  const justifyClass =
    align === "left"
      ? "justify-start"
      : align === "right"
        ? "justify-end"
        : "justify-center";

  return (
    <NodeViewWrapper
      ref={wrapperRef}
      contentEditable={false}
      className={`my-4 flex w-full ${justifyClass}`}
    >
      <div
        ref={frameRef}
        style={{ width: displayWidth }}
        className="group relative max-w-full"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={safeSrc}
          alt={alt}
          draggable={false}
          className="!m-0 block h-auto w-full rounded-[8px] border border-[var(--border-subtle)]"
        />

        {isEditable && (
          <>
            <button
              type="button"
              onMouseDown={(e) => startResize("left", e)}
              aria-label="Tarik sisi kiri untuk mengubah lebar gambar"
              title="Tarik untuk ubah lebar"
              className="absolute left-1.5 top-1/2 h-12 w-2 -translate-y-1/2 cursor-ew-resize rounded-full border border-[var(--border-control)] bg-[var(--bg-canvas)]/90 opacity-0 shadow-sm transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
            />
            <button
              type="button"
              onMouseDown={(e) => startResize("right", e)}
              aria-label="Tarik sisi kanan untuk mengubah lebar gambar"
              title="Tarik untuk ubah lebar"
              className="absolute right-1.5 top-1/2 h-12 w-2 -translate-y-1/2 cursor-ew-resize rounded-full border border-[var(--border-control)] bg-[var(--bg-canvas)]/90 opacity-0 shadow-sm transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
            />

            <div className="absolute right-2 top-2 flex items-center gap-1 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 p-1 opacity-0 shadow-sm transition-opacity group-hover:opacity-100 focus-within:opacity-100">
              <button
                type="button"
                onClick={handleReplaceImage}
                aria-label="Ganti gambar"
                title="Ganti gambar"
                className="flex h-7 w-7 items-center justify-center rounded-[4px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => duplicateCurrentNode({ editor, node, getPos })}
                aria-label="Duplikat gambar"
                title="Duplikat gambar"
                className="flex h-7 w-7 items-center justify-center rounded-[4px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => deleteNode()}
                aria-label="Hapus gambar"
                title="Hapus gambar"
                className="flex h-7 w-7 items-center justify-center rounded-[4px] text-[var(--danger)] hover:bg-[var(--danger-bg)]"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          </>
        )}
      </div>
    </NodeViewWrapper>
  );
}

export const ResizableImageNode = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: "100%",
        parseHTML: (el) => el.getAttribute("data-width") || "100%",
        renderHTML: (attrs) => ({ "data-width": attrs.width }),
      },
      align: {
        default: "center",
        parseHTML: (el) => el.getAttribute("data-align") || "center",
        renderHTML: (attrs) => ({ "data-align": attrs.align }),
      },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(ResizableImageNodeView);
  },
});

function HorizontalRuleNodeView({ editor, deleteNode }: NodeViewProps) {
  const isEditable = editor.isEditable;
  return (
    <NodeViewWrapper contentEditable={false} className="group relative my-6 py-1">
      <hr className="!my-0 border-t border-[var(--border-subtle)]" />
      {isEditable && (
        <button
          type="button"
          onClick={() => deleteNode()}
          aria-label="Hapus garis pemisah"
          title="Hapus garis pemisah"
          className="absolute right-0 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--danger)] opacity-0 shadow-sm transition-opacity hover:bg-[var(--danger-bg)] group-hover:opacity-100 focus-visible:opacity-100"
        >
          <Trash2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}
    </NodeViewWrapper>
  );
}

export const HorizontalRuleBlock = HorizontalRule.extend({
  addNodeView() {
    return ReactNodeViewRenderer(HorizontalRuleNodeView);
  },
});

function pickAttachmentIcon(name: string, mimeType: string) {
  const lower = name.toLowerCase();
  if (
    /\.(zip|rar|7z|tar|gz)$/.test(lower) ||
    mimeType.includes("zip") ||
    mimeType.includes("compressed")
  ) {
    return FileArchive;
  }
  if (/\.(xls|xlsx|csv)$/.test(lower) || mimeType.includes("spreadsheet")) {
    return FileSpreadsheet;
  }
  if (/\.(pdf|doc|docx|txt|md)$/.test(lower) || mimeType.includes("pdf") || mimeType.includes("text")) {
    return FileText;
  }
  return File;
}

function extractDrivePreviewUrl(rawUrl: string, name: string, mimeType: string): string | null {
  const isPreviewable =
    /\.(pdf|ppt|pptx)$/i.test(name) ||
    mimeType.includes("pdf") ||
    mimeType.includes("presentation");
  if (!isPreviewable) return null;

  const match = rawUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (!match?.[1]) return null;
  return `https://drive.google.com/file/d/${match[1]}/preview`;
}

function FileAttachmentNodeView({ node, editor, deleteNode, getPos }: NodeViewProps) {
  const isEditable = editor.isEditable;
  const name = (node.attrs.name as string) || "Lampiran";
  const size = Number(node.attrs.size) || 0;
  const mimeType = (node.attrs.mimeType as string) || "";
  const rawUrl = (node.attrs.url as string) || "";
  const safeUrl = sanitizeSafeUrl(rawUrl);
  const previewUrl = safeUrl ? extractDrivePreviewUrl(safeUrl, name, mimeType) : null;
  const [previewOpen, setPreviewOpen] = useState(Boolean(previewUrl));
  const IconComp = pickAttachmentIcon(name, mimeType);

  function handleReplaceFile() {
    if (!isEditable || typeof getPos !== "function") return;
    const pos = getPos();
    if (typeof pos !== "number") return;
    window.dispatchEvent(
      new CustomEvent("shanz:open-drive-upload", {
        detail: { mode: "all", replacePos: pos },
      })
    );
  }

  return (
    <NodeViewWrapper
      contentEditable={false}
      className="group my-4 overflow-hidden rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--accent)]">
            <IconComp className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-[var(--text-primary)]">
              {name}
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              {formatFileSize(size)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {previewUrl && (
            <button
              type="button"
              onClick={() => setPreviewOpen((prev) => !prev)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              {previewOpen ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Tutup Pratinjau</span>
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Pratinjau</span>
                </>
              )}
            </button>
          )}
          {safeUrl && (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--text-primary)] no-underline hover:bg-[var(--bg-hover)]"
            >
              <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Buka / Unduh</span>
            </a>
          )}
          {isEditable && (
            <>
              <button
                type="button"
                onClick={handleReplaceFile}
                aria-label="Ganti file lampiran"
                title="Ganti file"
                className="flex h-9 w-9 items-center justify-center rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => duplicateCurrentNode({ editor, node, getPos })}
                aria-label="Duplikat lampiran"
                title="Duplikat"
                className="flex h-9 w-9 items-center justify-center rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => deleteNode()}
                aria-label="Hapus lampiran"
                title="Hapus blok"
                className="flex h-9 w-9 items-center justify-center rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--danger)] hover:bg-[var(--danger-bg)]"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>

      {previewUrl && previewOpen && (
        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
          <iframe
            src={previewUrl}
            title={`Pratinjau ${name}`}
            className="aspect-[16/10] w-full border-0"
            allow="autoplay"
          />
        </div>
      )}
    </NodeViewWrapper>
  );
}

export const FileAttachmentBlock = Node.create({
  name: "fileAttachment",
  group: "block",
  atom: true,

  addAttributes() {
    return {
      name: { default: "Lampiran" },
      size: { default: 0 },
      mimeType: { default: "" },
      url: { default: "" },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="file-attachment"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-type": "file-attachment" }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(FileAttachmentNodeView);
  },
});

export const BacklinksContext = createContext<{
  backlinks: WorkspacePage[];
  onSelectPageById: (pageId: string) => void;
}>({
  backlinks: [],
  onSelectPageById: () => {},
});

function BacklinksNodeView({ editor, deleteNode }: NodeViewProps) {
  const { backlinks, onSelectPageById } = useContext(BacklinksContext);
  const isEditable = editor.isEditable;

  return (
    <NodeViewWrapper
      as="section"
      contentEditable={false}
      aria-label="Terhubung ke halaman ini"
      className="group relative my-4 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
          <Link2
            className="h-4 w-4 text-[var(--accent)]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span>Terhubung ke Halaman Ini ({backlinks.length})</span>
        </h3>
        {isEditable && (
          <button
            type="button"
            onClick={() => deleteNode()}
            aria-label="Hapus blok halaman terhubung"
            title="Hapus blok"
            className="flex h-7 w-7 items-center justify-center rounded-[5px] text-[var(--danger)] opacity-90 transition-opacity hover:bg-[var(--danger-bg)] md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
          >
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        )}
      </div>

      {backlinks.length === 0 ? (
        <p className="mt-2 text-xs text-[var(--text-secondary)]">
          Belum ada halaman lain yang menautkan halaman ini.
        </p>
      ) : (
        <ul className="mt-2.5 space-y-1">
          {backlinks.map((source) => (
            <li key={source.id}>
              <button
                type="button"
                onClick={() => onSelectPageById(source.id)}
                className="flex min-h-[36px] w-full items-center gap-2 rounded-[6px] px-2.5 text-left text-sm text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <PageIcon icon={source.icon} />
                <span className="truncate font-medium">{source.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </NodeViewWrapper>
  );
}

export const BacklinksBlock = Node.create({
  name: "backlinksBlock",
  group: "block",
  atom: true,

  parseHTML() {
    return [{ tag: 'section[data-type="backlinks-block"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "section",
      mergeAttributes(HTMLAttributes, { "data-type": "backlinks-block" }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(BacklinksNodeView);
  },
});

export const SuperscriptMark = Mark.create({
  name: "superscript",

  parseHTML() {
    return [{ tag: "sup" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["sup", mergeAttributes(HTMLAttributes, { class: "shanz-sup" }), 0];
  },

  addKeyboardShortcuts() {
    return {
      "Mod-.": () => this.editor.commands.toggleMark(this.name),
    };
  },

  addInputRules() {
    return [
      markInputRule({
        find: /\^([+-]?[0-9a-zA-Z]+)\^$/,
        type: this.type,
      }),
    ];
  },
});

// Converts pasted inline math ($ ... $) and Markdown (**bold**, `code`, <sup>) into native Tiptap marks.
export const InlineMathAndMarkdownPaste = Extension.create({
  name: "inlineMathAndMarkdownPaste",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handlePaste(view, event) {
            if (event.clipboardData?.files && event.clipboardData.files.length > 0) {
              return false;
            }
            const plain = event.clipboardData?.getData("text/plain");
            if (!plain) return false;

            const mathConverted = normalizePastedInlineMath(plain);
            const hasRichTokens =
              mathConverted !== plain ||
              /\*\*[^*\n]+\*\*|`[^`\n]+`|<sup>[^<>]+<\/sup>/.test(mathConverted);
            if (!hasRichTokens) return false;

            const { schema } = view.state;
            const boldMark = schema.marks.bold;
            const codeMark = schema.marks.code;
            const supMark = schema.marks.superscript;
            const tokenRe =
              /(`[^`\n]+`|\*\*[^*\n]+\*\*|<sup>[^<>]+<\/sup>)/g;

            const lines = mathConverted.split(/\r?\n/);
            const nodes: PmNode[] = [];

            lines.forEach((line, lineIdx) => {
              if (lineIdx > 0 && schema.nodes.hardBreak) {
                nodes.push(schema.nodes.hardBreak.create());
              }
              let lastIdx = 0;
              let m: RegExpExecArray | null;
              const re = new RegExp(tokenRe.source, "g");
              while ((m = re.exec(line)) !== null) {
                if (m.index > lastIdx) {
                  nodes.push(schema.text(line.slice(lastIdx, m.index)));
                }
                const tok = m[0];
                if (tok.startsWith("`") && tok.endsWith("`") && codeMark) {
                  const inner = tok.slice(1, -1);
                  if (inner) nodes.push(schema.text(inner, [codeMark.create()]));
                } else if (tok.startsWith("**") && tok.endsWith("**") && boldMark) {
                  const inner = tok.slice(2, -2);
                  if (inner) nodes.push(schema.text(inner, [boldMark.create()]));
                } else if (tok.startsWith("<sup>") && tok.endsWith("</sup>") && supMark) {
                  const inner = tok.slice(5, -6);
                  if (inner) nodes.push(schema.text(inner, [supMark.create()]));
                } else {
                  nodes.push(schema.text(tok));
                }
                lastIdx = m.index + tok.length;
              }
              if (lastIdx < line.length) {
                nodes.push(schema.text(line.slice(lastIdx)));
              }
            });

            if (nodes.length === 0) return false;
            const slice = new Slice(Fragment.fromArray(nodes), 0, 0);
            view.dispatch(view.state.tr.replaceSelection(slice).scrollIntoView());
            return true;
          },
        },
      }),
    ];
  },
});
