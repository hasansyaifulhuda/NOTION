"use client";

import { useEffect, useState } from "react";
import { StickyNote } from "lucide-react";

interface StickyNotePanelProps {
  pageId: string;
  initialNote: string;
  onSaveNote: (pageId: string, note: string) => Promise<void>;
}

export function StickyNotePanel({
  pageId,
  initialNote,
  onSaveNote,
}: StickyNotePanelProps) {
  const [note, setNote] = useState(initialNote);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");

  useEffect(() => {
    setNote(initialNote);
    setSaveState("idle");
  }, [pageId, initialNote]);

  useEffect(() => {
    if (note === initialNote) return;

    setSaveState("saving");
    const timer = window.setTimeout(() => {
      void onSaveNote(pageId, note).then(() => {
        setSaveState("saved");
      });
    }, 350);

    return () => window.clearTimeout(timer);
  }, [note, initialNote, pageId, onSaveNote]);

  return (
    <section
      aria-labelledby="sticky-note-heading"
      className="mt-12 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <StickyNote
            className="h-4 w-4 text-[var(--accent)]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <h2
            id="sticky-note-heading"
            className="text-sm font-medium text-[var(--text-primary)]"
          >
            Sticky Note Pribadi (Lokal Perangkat Ini)
          </h2>
        </div>

        <span className="text-xs text-[var(--text-secondary)]" aria-live="polite">
          {saveState === "saving"
            ? "Menyimpan..."
            : saveState === "saved"
              ? "Tersimpan di browser Anda"
              : "Hanya tersimpan di perangkat ini"}
        </span>
      </div>

      <label htmlFor={`sticky-note-${pageId}`} className="sr-only">
        Catatan pemahaman pribadi untuk halaman ini
      </label>
      <textarea
        id={`sticky-note-${pageId}`}
        rows={4}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder="Tulis catatan pemahaman pribadi Anda di sini. Catatan ini tidak dikirim ke server dan tetap aman walau halaman diperbarui Admin."
        className="mt-3 w-full resize-y rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] p-3 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
      />
    </section>
  );
}
