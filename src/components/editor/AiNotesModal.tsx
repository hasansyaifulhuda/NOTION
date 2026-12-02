"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Eraser, Sparkles, X } from "lucide-react";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { CLOUDNOTE_AI_PROMPT } from "@/lib/aiPrompt";
import {
  extractBlocksFromCloudnoteJson,
  parseAiMarkdownToBlocks,
} from "@/lib/blocks";
import type { EditorBlock } from "@/types/workspace";

interface AiNotesModalProps {
  open: boolean;
  onInsertBlocks: (blocks: EditorBlock[]) => void;
  onClose: () => void;
}

const AI_PASTE_PLACEHOLDER = `Tempel catatan Markdown dari ChatGPT, Gemini, atau Claude di sini...

Contoh yang didukung otomatis:
# Judul Utama / ## Subjudul / ### Poin
Paragraf dengan **tebal**, *miring*, \`kode inline\`, dan pangkat $2^7$ atau 2^7
- Bullet list atau 1. Numbered list
> [!TIP] Tips penting atau > Catatan khusus
| Subnet | Host | Keterangan | (otomatis Auto-Fit)
\`\`\`cisco
interface GigabitEthernet0/0
\`\`\`
---
[GAMBAR: Topologi Jaringan VLAN]`;

export function AiNotesModal({
  open,
  onInsertBlocks,
  onClose,
}: AiNotesModalProps) {
  const [rawText, setRawText] = useState("");
  const [promptCopied, setPromptCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const dialogRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useDialogFocus({
    open,
    containerRef: dialogRef,
    initialFocusRef: textareaRef,
    onClose,
  });

  useEffect(() => {
    if (!open) return;
    setRawText("");
    setPromptCopied(false);
  }, [open]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  async function handleCopyPrompt() {
    let copied = false;
    try {
      await navigator.clipboard.writeText(CLOUDNOTE_AI_PROMPT);
      copied = true;
    } catch {
      const helper = document.createElement("textarea");
      helper.value = CLOUDNOTE_AI_PROMPT;
      helper.setAttribute("readonly", "");
      helper.style.position = "fixed";
      helper.style.opacity = "0";
      document.body.appendChild(helper);
      helper.select();
      copied = document.execCommand("copy");
      document.body.removeChild(helper);
    }
    if (!copied) return;
    setPromptCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setPromptCopied(false);
      copyTimerRef.current = null;
    }, 2000);
  }

  const { parsedBlocks, isCloudnoteJson } = useMemo(() => {
    const trimmed = rawText.trim();
    if (!trimmed) return { parsedBlocks: [] as EditorBlock[], isCloudnoteJson: false };
    const fromJson = extractBlocksFromCloudnoteJson(trimmed);
    if (fromJson !== null) {
      return { parsedBlocks: fromJson, isCloudnoteJson: true };
    }
    return {
      parsedBlocks: parseAiMarkdownToBlocks(rawText),
      isCloudnoteJson: false,
    };
  }, [rawText]);

  if (!open) return null;

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (parsedBlocks.length === 0) return;
    onInsertBlocks(parsedBlocks);
    setRawText("");
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-notes-modal-title"
        onSubmit={handleSubmit}
        className="pb-safe flex max-h-[92dvh] w-full max-w-full flex-col overflow-hidden rounded-t-2xl border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] shadow-2xl sm:max-w-2xl sm:rounded-[12px] sm:border"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--accent)]/30 bg-[var(--accent)]/10 text-[var(--accent)]">
              <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="ai-notes-modal-title"
                className="font-editorial text-lg font-medium text-[var(--text-primary)]"
              >
                Tempel Catatan AI
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Konversi otomatis Markdown AI menjadi blok CLOUDNOTE (Heading, List, Callout, Kode, Pangkat 2^7, Tabel Auto-Fit, &amp; Slot Gambar).
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleCopyPrompt()}
              title="Salin instruksi starter prompt untuk Gemini / NotebookLM"
              aria-label={promptCopied ? "Prompt AI tersalin" : "Salin Prompt AI"}
              className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[6px] border px-2.5 text-xs font-medium transition-colors ${
                promptCopied
                  ? "border-[var(--accent)]/40 bg-[var(--accent)]/12 text-[var(--accent)]"
                  : "border-[var(--border-control)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              {promptCopied ? (
                <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{promptCopied ? "Tersalin!" : "Salin Prompt AI"}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup dialog tempel catatan AI"
              title="Tutup (Esc)"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
            <label
              htmlFor="ai-notes-paste-input"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Tempel Teks Markdown AI atau Export JSON CLOUDNOTE
            </label>
          <textarea
            ref={textareaRef}
            id="ai-notes-paste-input"
            name="ai-notes-markdown"
            autoComplete="off"
            rows={12}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={AI_PASTE_PLACEHOLDER}
            className="font-code min-h-[240px] w-full resize-y rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)]/70 p-3 text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 focus:border-[var(--accent)] focus:bg-[var(--bg-canvas)] focus:outline-none sm:min-h-[280px] sm:text-[13px]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/55 px-5 py-3">
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            {parsedBlocks.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent)]/30 bg-[var(--accent)]/10 px-2.5 py-0.5 font-medium text-[var(--accent)]">
                {isCloudnoteJson
                  ? `JSON CLOUDNOTE · ${parsedBlocks.length} blok siap disisipkan`
                  : `Terdeteksi ${parsedBlocks.length} blok siap disisipkan`}
              </span>
            ) : (
              <span>Tempel catatan Markdown atau JSON CLOUDNOTE untuk pratinjau.</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {rawText.trim().length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setRawText("");
                  textareaRef.current?.focus();
                }}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-[6px] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <Eraser className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Bersihkan</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] rounded-[6px] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={parsedBlocks.length === 0}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] bg-[var(--accent)] px-3.5 text-xs font-medium text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-45"
            >
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Sisipkan &amp; Rapikan Otomatis</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
