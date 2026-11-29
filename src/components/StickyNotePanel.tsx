"use client";

import { useEffect, useRef, useState } from "react";
import { FilePlus2, StickyNote, Trash2, X } from "lucide-react";
import { useDialogFocus } from "@/hooks/useDialogFocus";

interface StickyNotePanelProps {
  open: boolean;
  storageKey: string;
  contextLabel: string;
  initialNote: string;
  canConvertToPage: boolean;
  onSaveNote: (note: string) => Promise<void>;
  onConvertToPage?: (noteText: string) => Promise<void>;
  onClose: () => void;
}

export function StickyNotePanel({
  open,
  storageKey,
  contextLabel,
  initialNote,
  canConvertToPage,
  onSaveNote,
  onConvertToPage,
  onClose,
}: StickyNotePanelProps) {
  const [note, setNote] = useState(initialNote);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [converting, setConverting] = useState(false);
  const dialogRef = useRef<HTMLElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useDialogFocus({
    open,
    containerRef: dialogRef,
    initialFocusRef: textareaRef,
    onClose,
    closeOnEscape: !converting,
  });

  useEffect(() => {
    setNote(initialNote);
    setSaveState("idle");
  }, [storageKey, initialNote]);

  useEffect(() => {
    if (note === initialNote) return;

    setSaveState("saving");
    const timer = window.setTimeout(() => {
      void onSaveNote(note).then(() => {
        setSaveState("saved");
      });
    }, 350);

    return () => window.clearTimeout(timer);
  }, [note, initialNote, onSaveNote]);

  if (!open) return null;

  async function handleConvert() {
    if (!onConvertToPage || !note.trim() || converting) return;
    setConverting(true);
    try {
      const content = note.trim();
      await onConvertToPage(content);
      setNote("");
      await onSaveNote("");
      onClose();
    } finally {
      setConverting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-end bg-black/35 backdrop-blur-[1px] sm:items-start sm:p-4 sm:pt-16"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sticky-note-heading"
        className="pb-safe flex w-full max-w-full flex-col rounded-t-2xl border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 shadow-2xl sm:w-[400px] sm:rounded-[12px] sm:border sm:p-5 sm:pb-5"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <StickyNote
                className="h-4 w-4 shrink-0 text-[var(--accent)]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <h2
                id="sticky-note-heading"
                className="text-sm font-semibold text-[var(--text-primary)]"
              >
                Catatan Tempel Cepat
              </h2>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">
              {contextLabel}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel catatan tempel"
            title="Tutup (Esc)"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <label htmlFor={`sticky-note-${storageKey}`} className="sr-only">
          Catatan tempel cepat
        </label>
        <textarea
          ref={textareaRef}
          id={`sticky-note-${storageKey}`}
          name="sticky-note-content"
          autoComplete="off"
          rows={7}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Tulis ide cepat, rumus sementara, atau catatan belajar di sini... Otomatis tersimpan."
          className="mt-3 w-full resize-y rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] p-3 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:border-[var(--accent)] focus:bg-[var(--bg-canvas)] focus:outline-none"
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-[var(--text-secondary)]" aria-live="polite">
            {saveState === "saving"
              ? "Menyimpan..."
              : saveState === "saved"
                ? "Tersimpan otomatis"
                : "Auto-save aktif di perangkat ini"}
          </span>

          <div className="flex items-center gap-1.5">
            {note.trim().length > 0 && (
              <button
                type="button"
                onClick={() => setNote("")}
                aria-label="Bersihkan catatan tempel"
                title="Bersihkan catatan"
                className="inline-flex min-h-[34px] items-center gap-1 rounded-[6px] border border-[var(--border-subtle)] px-2.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Hapus</span>
              </button>
            )}

            {canConvertToPage && onConvertToPage && note.trim().length > 0 && (
              <button
                type="button"
                disabled={converting}
                onClick={() => void handleConvert()}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[6px] bg-[var(--accent)] px-3 text-xs font-medium text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60"
              >
                <FilePlus2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {converting ? "Memindahkan..." : "Pindahkan ke Halaman Baru"}
                </span>
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
