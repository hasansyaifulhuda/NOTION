"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useDialogFocus } from "@/hooks/useDialogFocus";

interface FolderSectionModalProps {
  open: boolean;
  mode: "create" | "edit";
  initialTitle?: string;
  onSubmit: (title: string) => void;
  onClose: () => void;
}

export function FolderSectionModal({
  open,
  mode,
  initialTitle = "",
  onSubmit,
  onClose,
}: FolderSectionModalProps) {
  const [title, setTitle] = useState(initialTitle);
  const dialogRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useDialogFocus({
    open,
    containerRef: dialogRef,
    initialFocusRef: inputRef,
    onClose,
  });

  useEffect(() => {
    if (!open) return;
    setTitle(initialTitle);
    if (mode === "edit") {
      window.requestAnimationFrame(() => {
        inputRef.current?.select();
      });
    }
  }, [open, mode, initialTitle]);

  if (!open) return null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="folder-section-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
    >
      <form
        ref={dialogRef}
        tabIndex={-1}
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm overflow-hidden rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] shadow-xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
          <h2
            id="folder-section-modal-title"
            className="font-editorial text-base font-medium text-[var(--text-primary)]"
          >
            {mode === "create" ? "New Section" : "Ubah Judul Bagian"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog section"
            className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="px-4 py-4">
          <label
            htmlFor="folder-section-title-input"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            Judul Bagian / Kelompok Materi
          </label>
          <input
            ref={inputRef}
            id="folder-section-title-input"
            name="folder-section-title"
            type="text"
            autoComplete="off"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Contoh: Basic Cisco, Tugas 1, 29 Nov 2026..."
            className="mt-1.5 min-h-[40px] w-full rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/65 focus:border-[var(--accent)] focus:bg-[var(--bg-canvas)] focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/55 px-4 py-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[34px] rounded-[6px] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={!title.trim()}
            className="min-h-[34px] rounded-[6px] bg-[var(--accent)] px-3.5 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-45"
          >
            {mode === "create" ? "Buat Section" : "Simpan"}
          </button>
        </div>
      </form>
    </div>
  );
}
