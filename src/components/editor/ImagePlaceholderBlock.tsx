"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, ImagePlus, Link2 } from "lucide-react";
import { AutoGrowCellTextarea } from "@/components/editor/SpecialBlocks";
import { extractDriveFileId } from "@/lib/blocks";
import { sanitizeImageUrl } from "@/lib/sanitize";
import type { EditorBlock, ImageBlockItem } from "@/types/workspace";

interface ImagePlaceholderBlockProps {
  block: EditorBlock;
  isAdmin: boolean;
  onChange: (patch: Partial<EditorBlock>) => void;
  onUploadFromDrive: () => void;
}

export function ImagePlaceholderBlock({
  block,
  isAdmin,
  onChange,
  onUploadFromDrive,
}: ImagePlaceholderBlockProps) {
  const [urlOpen, setUrlOpen] = useState(false);
  const [draftUrl, setDraftUrl] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const promptText = (block.caption || block.alt || "Sisipkan gambar").trim();

  async function handleCopyPrompt(event: React.MouseEvent) {
    event.stopPropagation();
    let ok = false;
    try {
      await navigator.clipboard.writeText(promptText);
      ok = true;
    } catch {
      const helper = document.createElement("textarea");
      helper.value = promptText;
      helper.setAttribute("readonly", "");
      helper.style.position = "fixed";
      helper.style.opacity = "0";
      document.body.appendChild(helper);
      helper.select();
      ok = document.execCommand("copy");
      document.body.removeChild(helper);
    }
    if (!ok) return;
    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 1800);
  }

  function handleUrlSubmit(event: React.FormEvent) {
    event.preventDefault();
    const safe = sanitizeImageUrl(draftUrl);
    if (!safe) {
      setUrlError("Masukkan URL gambar HTTPS atau Google Drive yang valid.");
      return;
    }
    const fileId = extractDriveFileId(safe);
    const newItem: ImageBlockItem = {
      id: crypto.randomUUID(),
      fileId,
      src: safe,
      alt: promptText || "Gambar",
      caption: promptText,
      width: "100%",
    };
    onChange({
      images: [newItem],
      src: safe,
      fileId,
      alt: newItem.alt,
      caption: promptText,
    });
    setDraftUrl("");
    setUrlError(null);
    setUrlOpen(false);
  }

  return (
    <figure className="my-3 rounded-[10px] border border-dashed border-[var(--border-control)] bg-[var(--bg-surface)]/55 p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--accent)]">
            <ImagePlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
            Slot Gambar
          </span>
        </div>

        <button
          type="button"
          onClick={(e) => void handleCopyPrompt(e)}
          className="inline-flex min-h-[30px] items-center gap-1.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={2} aria-hidden="true" />
              <span className="text-[var(--accent)]">Tersalin</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
              <span>Salin Prompt</span>
            </>
          )}
        </button>
      </div>

      <div className="mt-2.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5">
        {isAdmin ? (
          <AutoGrowCellTextarea
            id={`img-slot-caption-${block.id}`}
            name={`img-slot-caption-${block.id}`}
            value={block.caption ?? block.alt ?? ""}
            onChange={(val) => onChange({ caption: val, alt: val })}
            placeholder="Deskripsi atau prompt gambar untuk diisikan di sini..."
            ariaLabel="Prompt atau deskripsi slot gambar"
            className="w-full text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55"
          />
        ) : (
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--text-primary)]">
            {promptText}
          </p>
        )}
      </div>

      {isAdmin && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onUploadFromDrive();
            }}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[6px] bg-[var(--accent)] px-3 text-xs font-medium text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)]"
          >
            <ImagePlus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Upload dari Drive</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setUrlError(null);
              setUrlOpen((prev) => !prev);
            }}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            <Link2 className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
            <span>Upload / Tempel URL Gambar</span>
          </button>
        </div>
      )}

      {isAdmin && urlOpen && (
        <form
          onSubmit={handleUrlSubmit}
          onClick={(e) => e.stopPropagation()}
          className="mt-2.5 space-y-1.5"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              id={`img-slot-url-${block.id}`}
              name={`img-slot-url-${block.id}`}
              type="url"
              autoComplete="off"
              autoFocus
              value={draftUrl}
              onChange={(e) => {
                setDraftUrl(e.target.value);
                if (urlError) setUrlError(null);
              }}
              placeholder="https://... atau link Google Drive"
              aria-label="URL gambar HTTPS"
              className="min-h-[36px] min-w-[180px] flex-1 rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)]"
            />
            <button
              type="submit"
              className="min-h-[36px] rounded-[6px] bg-[var(--accent)] px-3.5 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
            >
              Simpan
            </button>
          </div>
          {urlError && (
            <p role="alert" className="text-[11px] font-medium text-[var(--danger)]">
              {urlError}
            </p>
          )}
        </form>
      )}
    </figure>
  );
}
