"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  Code2,
  Columns2,
  Copy,
  ExternalLink,
  Eye,
  GitBranch,
  LayoutGrid,
  Link2,
  Maximize2,
  Monitor,
  Smartphone,
  Sparkles,
  Upload,
  Video,
  X,
} from "lucide-react";
import { renderMermaidSvg } from "@/lib/mermaidRender";
import { parseVideoSource, type VideoOrientation } from "@/lib/videoEmbed";
import type { AsciiArtData, EditorBlock } from "@/types/workspace";

// Universal video player block (YouTube, Shorts, TikTok, IG, Vimeo, Drive, MP4).

export function VideoBlockView({
  block,
  isAdmin,
  onChange,
  onUploadVideo,
}: {
  block: EditorBlock;
  isAdmin: boolean;
  onChange: (patch: Partial<EditorBlock>) => void;
  onUploadVideo: () => void;
}) {
  const parsed = useMemo(() => parseVideoSource(block.url ?? ""), [block.url]);
  const [urlFormOpen, setUrlFormOpen] = useState(!parsed && isAdmin);
  const [draftUrl, setDraftUrl] = useState(block.url ?? "");
  const [urlError, setUrlError] = useState<string | null>(null);

  const orientation: VideoOrientation =
    block.videoOrientation ?? parsed?.defaultOrientation ?? "landscape";
  const align = block.align ?? "center";

  const alignClass =
    align === "left"
      ? "items-start"
      : align === "right"
        ? "items-end"
        : "items-center";

  function handleSaveUrl(e: React.FormEvent) {
    e.preventDefault();
    const res = parseVideoSource(draftUrl);
    if (!res) {
      setUrlError(
        "Tautan video belum dikenali. Gunakan link YouTube, Shorts, TikTok, Instagram, Vimeo, Google Drive, atau file .mp4/.webm/.mov."
      );
      return;
    }
    setUrlError(null);
    onChange({
      url: res.originalUrl,
      videoOrientation: res.defaultOrientation,
    });
    setUrlFormOpen(false);
  }

  const maxWidthClass =
    orientation === "portrait"
      ? parsed?.provider === "TikTok"
        ? "max-w-[360px]"
        : "max-w-[380px]"
      : "max-w-full";

  return (
    <figure className={`my-3 flex w-full flex-col ${alignClass}`}>
      {isAdmin && (
        <div
          role="toolbar"
          aria-label="Kontrol blok video"
          className="mb-1.5 flex flex-wrap items-center gap-1 rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 px-1.5 py-1 text-[11px] shadow-sm"
        >
          <button
            type="button"
            onClick={() => {
              setDraftUrl(block.url ?? "");
              setUrlError(null);
              setUrlFormOpen((prev) => !prev);
            }}
            className="inline-flex h-6 items-center gap-1 rounded-[4px] px-1.5 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Link2 className="h-3 w-3 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
            <span>Tempel URL</span>
          </button>
          <button
            type="button"
            onClick={onUploadVideo}
            className="inline-flex h-6 items-center gap-1 rounded-[4px] px-1.5 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Upload className="h-3 w-3 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
            <span>Unggah Drive</span>
          </button>

          <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-[var(--border-subtle)]" />

          <button
            type="button"
            aria-pressed={orientation === "landscape"}
            onClick={() => onChange({ videoOrientation: "landscape" })}
            className={`inline-flex h-6 items-center gap-1 rounded-[4px] px-1.5 font-medium ${
              orientation === "landscape"
                ? "bg-[var(--bg-active)] text-[var(--accent)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            <Monitor className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
            <span>Landscape 16:9</span>
          </button>
          <button
            type="button"
            aria-pressed={orientation === "portrait"}
            onClick={() => onChange({ videoOrientation: "portrait" })}
            className={`inline-flex h-6 items-center gap-1 rounded-[4px] px-1.5 font-medium ${
              orientation === "portrait"
                ? "bg-[var(--bg-active)] text-[var(--accent)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            <Smartphone className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
            <span>Portrait 9:16</span>
          </button>

          <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-[var(--border-subtle)]" />

          <button
            type="button"
            aria-label="Rata kiri"
            aria-pressed={align === "left"}
            onClick={() => onChange({ align: "left" })}
            className={`flex h-6 w-6 items-center justify-center rounded-[4px] ${
              align === "left"
                ? "bg-[var(--bg-active)] text-[var(--accent)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            <AlignLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Rata tengah"
            aria-pressed={align === "center"}
            onClick={() => onChange({ align: "center" })}
            className={`flex h-6 w-6 items-center justify-center rounded-[4px] ${
              align === "center"
                ? "bg-[var(--bg-active)] text-[var(--accent)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            <AlignCenter className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Rata kanan"
            aria-pressed={align === "right"}
            onClick={() => onChange({ align: "right" })}
            className={`flex h-6 w-6 items-center justify-center rounded-[4px] ${
              align === "right"
                ? "bg-[var(--bg-active)] text-[var(--accent)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            <AlignRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      )}

      {isAdmin && urlFormOpen && (
        <form
          onSubmit={handleSaveUrl}
          className="mb-2 w-full space-y-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            <Video className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
            <input
              id={`video-url-${block.id}`}
              name={`video-url-${block.id}`}
              type="url"
              autoComplete="off"
              autoFocus
              value={draftUrl}
              onChange={(e) => setDraftUrl(e.target.value)}
              placeholder="Tempel link YouTube, Shorts, TikTok, Instagram Reels, Vimeo, Drive, atau .mp4..."
              aria-label="Tautan video"
              className="min-h-[36px] min-w-[200px] flex-1 rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-xs text-[var(--text-primary)]"
            />
            <button
              type="submit"
              className="min-h-[36px] rounded-[6px] bg-[var(--accent)] px-3 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
            >
              Sematkan Video
            </button>
          </div>
          {urlError && (
            <p className="text-[11px] text-[var(--danger)]">{urlError}</p>
          )}
        </form>
      )}

      {parsed ? (
        <div className={`w-full ${maxWidthClass}`}>
          <div
            className={`relative overflow-hidden rounded-[10px] border border-[var(--border-subtle)] bg-black shadow-sm ${
              orientation === "portrait" ? "aspect-[9/16]" : "aspect-video"
            }`}
          >
            {parsed.kind === "video" ? (
              <video
                src={parsed.embedUrl}
                controls
                playsInline
                preload="metadata"
                className="h-full w-full object-contain"
              />
            ) : (
              <iframe
                src={parsed.embedUrl}
                title={block.caption || `Video ${parsed.provider}`}
                loading="lazy"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                className="h-full w-full border-0"
              />
            )}
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-2">
            {isAdmin ? (
              <input
                id={`video-caption-${block.id}`}
                name={`video-caption-${block.id}`}
                type="text"
                autoComplete="off"
                value={block.caption ?? ""}
                onChange={(e) => onChange({ caption: e.target.value })}
                placeholder="Tambah caption video (opsional)..."
                aria-label="Caption video"
                className="min-w-0 flex-1 bg-transparent text-xs text-[var(--text-secondary)] placeholder:text-[var(--text-secondary)]/55 focus:outline-none"
              />
            ) : (
              <figcaption className="min-w-0 flex-1 text-xs text-[var(--text-secondary)]">
                {block.caption || `${parsed.provider} Video`}
              </figcaption>
            )}
            <a
              href={parsed.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--accent)]"
            >
              <span>{parsed.provider}</span>
              <ExternalLink className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
            </a>
          </div>
        </div>
      ) : (
        !isAdmin && (
          <p className="w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-6 text-center text-xs text-[var(--text-secondary)]">
            Video belum ditautkan.
          </p>
        )
      )}
    </figure>
  );
}

// 2. Special Symbol & ASCII Art Block

const QUICK_SYMBOLS = [
  "→",
  "⇄",
  "✓",
  "✗",
  "⚠",
  "⚡",
  "⌘",
  "├──",
  "└──",
  "┌──┐",
  "★",
  "•",
];

const ASCII_SIZE_CLASS: Record<AsciiArtData["size"], string> = {
  sm: "text-[11px]",
  md: "text-[13px]",
  lg: "text-[15px]",
};

function parseSymbolEntries(content: string): Array<{ symbol: string; label: string }> {
  const lines = content
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const out: Array<{ symbol: string; label: string }> = [];
  for (const line of lines) {
    if (line.includes("|")) {
      const [sym, ...rest] = line.split("|");
      const symbol = sym?.trim() ?? "";
      if (symbol) out.push({ symbol, label: rest.join("|").trim() });
    } else {
      const tokens = line.split(/\s+/).filter(Boolean);
      if (tokens.length > 2 && tokens.every((t) => t.length <= 6)) {
        for (const t of tokens) out.push({ symbol: t, label: "" });
      } else {
        out.push({ symbol: line, label: "" });
      }
    }
  }
  return out;
}

export function AsciiSymbolBlockView({
  block,
  isAdmin,
  onChange,
}: {
  block: EditorBlock;
  isAdmin: boolean;
  onChange: (patch: Partial<EditorBlock>) => void;
}) {
  const data: AsciiArtData = {
    title: block.asciiData?.title ?? "Banner / ASCII Art",
    mode: block.asciiData?.mode ?? "banner",
    size: block.asciiData?.size ?? "md",
    align: block.asciiData?.align ?? "left",
    content: block.asciiData?.content ?? "",
  };

  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedSymbolIdx, setCopiedSymbolIdx] = useState<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const copyAllTimerRef = useRef<number | null>(null);
  const copySymTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyAllTimerRef.current !== null) window.clearTimeout(copyAllTimerRef.current);
      if (copySymTimerRef.current !== null) window.clearTimeout(copySymTimerRef.current);
    };
  }, []);

  function updateAscii(patch: Partial<AsciiArtData>) {
    onChange({ asciiData: { ...data, ...patch } });
  }

  function insertSymbolAtCursor(sym: string) {
    const el = textareaRef.current;
    if (!el) {
      updateAscii({ content: `${data.content}${sym}` });
      return;
    }
    const start = el.selectionStart ?? data.content.length;
    const end = el.selectionEnd ?? data.content.length;
    const next = `${data.content.slice(0, start)}${sym}${data.content.slice(end)}`;
    updateAscii({ content: next });
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + sym.length, start + sym.length);
    });
  }

  async function handleCopyAll() {
    if (!data.content) return;
    try {
      await navigator.clipboard?.writeText(data.content);
      setCopiedAll(true);
      if (copyAllTimerRef.current !== null) window.clearTimeout(copyAllTimerRef.current);
      copyAllTimerRef.current = window.setTimeout(() => {
        setCopiedAll(false);
        copyAllTimerRef.current = null;
      }, 1500);
    } catch {
      // Ignore clipboard denials.
    }
  }

  async function handleCopySymbol(idx: number, value: string) {
    try {
      await navigator.clipboard?.writeText(value);
      setCopiedSymbolIdx(idx);
      if (copySymTimerRef.current !== null) window.clearTimeout(copySymTimerRef.current);
      copySymTimerRef.current = window.setTimeout(() => {
        setCopiedSymbolIdx((prev) => (prev === idx ? null : prev));
        copySymTimerRef.current = null;
      }, 1400);
    } catch {
      // Ignore clipboard denials.
    }
  }

  const symbolCards = useMemo(
    () => (data.mode === "grid" ? parseSymbolEntries(data.content) : []),
    [data.mode, data.content]
  );

  return (
    <div className="my-2 overflow-hidden rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
          {isAdmin ? (
            <input
              id={`ascii-title-${block.id}`}
              name={`ascii-title-${block.id}`}
              type="text"
              autoComplete="off"
              value={data.title}
              onChange={(e) => updateAscii({ title: e.target.value })}
              placeholder="Judul blok ASCII / Simbol..."
              aria-label="Judul blok ASCII atau simbol"
              className="min-w-[120px] flex-1 bg-transparent text-xs font-semibold text-[var(--text-primary)] focus:outline-none"
            />
          ) : (
            <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
              {data.title || "ASCII / Simbol"}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {isAdmin && (
            <>
              <div className="inline-flex rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => updateAscii({ mode: "banner" })}
                  className={`inline-flex items-center gap-1 rounded-[4px] px-2 py-0.5 font-medium ${
                    data.mode === "banner"
                      ? "bg-[var(--bg-canvas)] text-[var(--accent)] shadow-xs"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  <Code2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                  <span>Banner</span>
                </button>
                <button
                  type="button"
                  onClick={() => updateAscii({ mode: "grid" })}
                  className={`inline-flex items-center gap-1 rounded-[4px] px-2 py-0.5 font-medium ${
                    data.mode === "grid"
                      ? "bg-[var(--bg-canvas)] text-[var(--accent)] shadow-xs"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  <LayoutGrid className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                  <span>Kartu Simbol</span>
                </button>
              </div>

              {data.mode === "banner" && (
                <>
                  <div className="inline-flex rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-[10px]">
                    {(["sm", "md", "lg"] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => updateAscii({ size: sz })}
                        className={`rounded-[3px] px-1.5 py-0.5 font-semibold uppercase ${
                          data.size === sz
                            ? "bg-[var(--bg-canvas)] text-[var(--accent)]"
                            : "text-[var(--text-secondary)]"
                        }`}
                      >
                        {sz === "sm" ? "S" : sz === "md" ? "M" : "L"}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    aria-label="Rata kiri banner"
                    onClick={() => updateAscii({ align: "left" })}
                    className={`flex h-6 w-6 items-center justify-center rounded-[4px] ${
                      data.align === "left"
                        ? "bg-[var(--bg-active)] text-[var(--accent)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                    }`}
                  >
                    <AlignLeft className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Rata tengah banner"
                    onClick={() => updateAscii({ align: "center" })}
                    className={`flex h-6 w-6 items-center justify-center rounded-[4px] ${
                      data.align === "center"
                        ? "bg-[var(--bg-active)] text-[var(--accent)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                    }`}
                  >
                    <AlignCenter className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => void handleCopyAll()}
            className="inline-flex h-6 items-center gap-1 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            {copiedAll ? (
              <>
                <Check className="h-3 w-3 text-[#27AE60]" strokeWidth={2} aria-hidden="true" />
                <span className="text-[#27AE60]">Tersalin!</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                <span>Salin Semua</span>
              </>
            )}
          </button>
        </div>
      </div>

      {isAdmin && (
        <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/40 px-3 py-2">
          <div className="mb-2 flex flex-wrap items-center gap-1">
            <span className="mr-1 text-[10px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
              Sisip Simbol:
            </span>
            {QUICK_SYMBOLS.map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => insertSymbolAtCursor(sym)}
                className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 font-code text-[11px] text-[var(--text-primary)] hover:border-[var(--accent)] hover:bg-[var(--bg-hover)]"
              >
                {sym}
              </button>
            ))}
          </div>

          <textarea
            ref={textareaRef}
            id={`ascii-content-${block.id}`}
            name={`ascii-content-${block.id}`}
            autoComplete="off"
            rows={4}
            value={data.content}
            spellCheck={false}
            onChange={(e) => updateAscii({ content: e.target.value })}
            placeholder={
              data.mode === "grid"
                ? "Tulis satu simbol per baris (bisa pakai format Simbol | Label), mis:\n→ | Arah Aliran\n⇄ | Dua Arah\n✓ | Berhasil"
                : "Tempel banner MOTD ASCII Art atau pohon direktori (├──, └──) di sini..."
            }
            aria-label="Isi teks ASCII atau simbol"
            className="font-code block w-full resize-y rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 text-xs leading-tight whitespace-pre text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 focus:border-[var(--accent)] focus:outline-none"
          />
        </div>
      )}

      {data.mode === "banner" ? (
        <div
          className={`overflow-x-auto bg-[#191816] px-4 py-3.5 text-[#f1ede4] ${
            data.align === "center" ? "text-center" : "text-left"
          }`}
        >
          {data.content ? (
            <pre
              className={`font-code inline-block whitespace-pre text-left leading-tight ${ASCII_SIZE_CLASS[data.size]}`}
            >
              {data.content}
            </pre>
          ) : (
            <p className="font-code text-xs text-[#787266]">
              Pratinjau Banner / ASCII Art akan tampil presisi di sini.
            </p>
          )}
        </div>
      ) : (
        <div className="p-3">
          {symbolCards.length === 0 ? (
            <p className="py-4 text-center text-xs text-[var(--text-secondary)]">
              Tambahkan simbol di kolom atas (contoh: → | Arah Aliran) untuk menampilkan kartu klik-salin.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
              {symbolCards.map((entry, idx) => {
                const isCopied = copiedSymbolIdx === idx;
                return (
                  <button
                    key={`${entry.symbol}-${idx}`}
                    type="button"
                    onClick={() => void handleCopySymbol(idx, entry.symbol)}
                    title={`Klik untuk menyalin ${entry.symbol}`}
                    className="group flex flex-col items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-3 text-center transition-colors hover:border-[var(--accent)] hover:bg-[var(--bg-hover)]"
                  >
                    <span className="font-code text-lg font-medium text-[var(--text-primary)]">
                      {entry.symbol}
                    </span>
                    <span className="mt-1 truncate text-[11px] text-[var(--text-secondary)]">
                      {isCopied ? (
                        <span className="font-medium text-[#27AE60]">Tersalin!</span>
                      ) : (
                        entry.label || "Klik salin"
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// 3. Interactive Mermaid Topology & Flowchart Live Diagram Block

const MERMAID_PRESETS: Array<{ label: string; code: string }> = [
  {
    label: "Topologi Router-Switch-PC",
    code: `graph LR
  ISP((Internet)) --> R1[Router Gateway\\n192.168.10.1/24]
  R1 --> SW1[Switch Core\\nVLAN 10 & 20]
  SW1 --> PC1[PC-1\\n192.168.10.10]
  SW1 --> PC2[PC-2\\n192.168.10.11]`,
  },
  {
    label: "Flowchart Logika",
    code: `flowchart TD
  A[Mulai Cek Koneksi] --> B{Ping Gateway OK?}
  B -- Ya --> C[Cek DNS & Routing ISP]
  B -- Tidak --> D[Periksa Kabel & IP Interface]
  C --> E[Koneksi Normal]
  D --> A`,
  },
  {
    label: "Sequence Diagram",
    code: `sequenceDiagram
  participant Client
  participant DHCP as DHCP Server
  Client->>DHCP: DHCP Discover
  DHCP-->>Client: DHCP Offer (IP)
  Client->>DHCP: DHCP Request
  DHCP-->>Client: DHCP ACK`,
  },
];

export function MermaidBlockView({
  block,
  isAdmin,
  onChange,
}: {
  block: EditorBlock;
  isAdmin: boolean;
  onChange: (patch: Partial<EditorBlock>) => void;
}) {
  const uniqueId = useId().replace(/:/g, "");
  const [viewMode, setViewMode] = useState<"split" | "code" | "preview">("split");
  const [svgMarkup, setSvgMarkup] = useState<string>("");
  const [errorText, setErrorText] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const codeText = block.code ?? "";
  const displayTitle = block.title?.trim() || "Diagram Mermaid";

  useEffect(() => {
    let cancelled = false;
    const source = codeText.trim();
    if (!source) {
      setSvgMarkup("");
      setErrorText(null);
      return;
    }

    async function renderDiagram() {
      try {
        const svg = await renderMermaidSvg(
          `mmd-${uniqueId}-${Date.now()}`,
          source
        );
        if (!cancelled) {
          setSvgMarkup(svg);
          setErrorText(null);
        }
      } catch (error) {
        if (!cancelled) {
          setErrorText(
            error instanceof Error
              ? error.message
              : "Sintaks diagram Mermaid belum valid."
          );
        }
      }
    }

    const timer = window.setTimeout(() => void renderDiagram(), 160);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [codeText, uniqueId]);

  useEffect(() => {
    if (!fullscreen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setFullscreen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fullscreen]);

  async function handleCopy() {
    if (!codeText) return;
    try {
      await navigator.clipboard?.writeText(codeText);
      setCopied(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 1500);
    } catch {
      // Ignore clipboard denials.
    }
  }

  return (
    <div className="my-2 overflow-hidden rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 px-3 py-2 text-xs">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <div className="flex min-w-0 items-center gap-1.5 font-medium text-[var(--text-primary)]">
            <GitBranch className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
            {isAdmin ? (
              <input
                id={`mermaid-title-${block.id}`}
                name={`mermaid-title-${block.id}`}
                type="text"
                autoComplete="off"
                value={block.title ?? ""}
                onChange={(e) => onChange({ title: e.target.value })}
                placeholder="Diagram Mermaid"
                aria-label="Judul diagram Mermaid"
                className="min-w-[110px] max-w-[260px] rounded-[4px] border-b border-transparent bg-transparent px-1 py-0.5 text-xs font-medium text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 transition-colors hover:border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]/60 focus:border-[var(--accent)] focus:bg-[var(--bg-canvas)] focus:outline-none"
              />
            ) : (
              <span className="truncate">{displayTitle}</span>
            )}
          </div>

          {isAdmin && (
            <div className="inline-flex rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setViewMode("code")}
                className={`inline-flex items-center gap-1 rounded-[4px] px-2 py-0.5 ${
                  viewMode === "code"
                    ? "bg-[var(--bg-canvas)] font-medium text-[var(--accent)]"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                <Code2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                <span>Kode</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("split")}
                className={`inline-flex items-center gap-1 rounded-[4px] px-2 py-0.5 ${
                  viewMode === "split"
                    ? "bg-[var(--bg-canvas)] font-medium text-[var(--accent)]"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                <Columns2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                <span>Split</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("preview")}
                className={`inline-flex items-center gap-1 rounded-[4px] px-2 py-0.5 ${
                  viewMode === "preview"
                    ? "bg-[var(--bg-canvas)] font-medium text-[var(--accent)]"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                <Eye className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                <span>Preview</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {svgMarkup && (
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              aria-label="Perbesar diagram layar penuh"
              title="Perbesar / Fullscreen"
              className="inline-flex h-6 items-center gap-1 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-[11px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Maximize2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
              <span>Perbesar</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label="Salin kode diagram Mermaid"
            className="inline-flex h-6 items-center gap-1 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-[11px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-[#27AE60]" strokeWidth={2} aria-hidden="true" />
                <span className="text-[#27AE60]">Tersalin!</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                <span>Salin Kode</span>
              </>
            )}
          </button>
        </div>
      </div>

      {isAdmin && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/45 px-3 py-1.5 text-[11px]">
          <span className="text-[var(--text-secondary)]">Preset cepat:</span>
          {MERMAID_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => onChange({ code: preset.code })}
              className="rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] text-[var(--text-primary)] hover:border-[var(--accent)] hover:bg-[var(--bg-hover)]"
            >
              {preset.label}
            </button>
          ))}
        </div>
      )}

      <div
        className={
          isAdmin && viewMode === "split"
            ? "grid grid-cols-1 divide-y divide-[var(--border-subtle)] md:grid-cols-2 md:divide-x md:divide-y-0"
            : ""
        }
      >
        {isAdmin && (viewMode === "code" || viewMode === "split") && (
          <div className="bg-[#191816] p-3">
            <textarea
              id={`mermaid-code-${block.id}`}
              name={`mermaid-code-${block.id}`}
              autoComplete="off"
              rows={7}
              value={codeText}
              spellCheck={false}
              onChange={(e) => onChange({ code: e.target.value })}
              placeholder="graph LR&#10;  R1[Router] --> SW1[Switch]"
              aria-label="Kode diagram Mermaid"
              className="font-code block h-full min-h-[160px] w-full resize-y bg-transparent text-xs leading-relaxed text-[#f1ede4] placeholder:text-[#787266] focus:outline-none"
            />
          </div>
        )}

        {(!isAdmin || viewMode === "preview" || viewMode === "split") && (
          <div className="flex min-h-[240px] items-center overflow-x-auto bg-[#18181b] p-6">
            {errorText ? (
              <p className="mx-auto font-code text-xs text-rose-400">{errorText}</p>
            ) : svgMarkup ? (
              <div
                className="shanz-mermaid mx-auto min-w-fit [&_svg]:h-auto [&_svg]:max-w-none"
                dangerouslySetInnerHTML={{ __html: svgMarkup }}
              />
            ) : (
              <p className="mx-auto py-6 text-center text-xs text-neutral-400">
                Pilih preset atau tulis sintaks Mermaid untuk melihat diagram.
              </p>
            )}
          </div>
        )}
      </div>

      {fullscreen && svgMarkup && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Diagram Mermaid layar penuh"
          onClick={() => setFullscreen(false)}
          className="fixed inset-0 z-50 flex flex-col bg-black/80 p-3 backdrop-blur-sm sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-auto flex h-full w-full max-w-6xl flex-col overflow-hidden rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5">
              <span className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
                <GitBranch className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>{displayTitle}</span>
              </span>
              <button
                type="button"
                onClick={() => setFullscreen(false)}
                aria-label="Tutup layar penuh"
                className="inline-flex h-8 items-center gap-1 rounded-[6px] bg-[var(--accent)] px-3 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Tutup</span>
              </button>
            </div>
            <div className="flex flex-1 items-center overflow-auto bg-[#18181b] p-6">
              <div
                className="shanz-mermaid mx-auto min-w-fit [&_svg]:h-auto [&_svg]:max-w-none"
                dangerouslySetInnerHTML={{ __html: svgMarkup }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
