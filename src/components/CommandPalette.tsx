"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { searchWorkspacePages, splitHighlightParts } from "@/lib/search";
import type { WorkspacePage } from "@/types/workspace";
import { PageIcon } from "@/components/PageIcon";

interface CommandPaletteProps {
  open: boolean;
  pages: WorkspacePage[];
  onSelectPage: (pageId: string) => void;
  onClose: () => void;
}

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const parts = splitHighlightParts(text, query);
  return (
    <>
      {parts.map((part, idx) =>
        part.matched ? (
          <mark
            key={idx}
            className="rounded-[2px] bg-[var(--accent)]/18 px-0.5 font-semibold text-[var(--text-primary)]"
          >
            {part.text}
          </mark>
        ) : (
          <span key={idx}>{part.text}</span>
        )
      )}
    </>
  );
}

export function CommandPalette({
  open,
  pages,
  onSelectPage,
  onClose,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useDialogFocus({
    open,
    containerRef: dialogRef,
    initialFocusRef: inputRef,
    onClose,
  });

  const results = useMemo(
    () => searchWorkspacePages(pages, query, 10),
    [pages, query]
  );

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setSelectedIndex(0);
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    itemRefs.current[selectedIndex]?.scrollIntoView({ block: "nearest" });
  }, [open, selectedIndex]);

  if (!open) return null;

  function handleKeyDown(event: React.KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelectedIndex((prev) =>
        results.length === 0 ? 0 : (prev + 1) % results.length
      );
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelectedIndex((prev) =>
        results.length === 0 ? 0 : (prev - 1 + results.length) % results.length
      );
      return;
    }
    if (event.key === "Enter" && results[selectedIndex]) {
      event.preventDefault();
      onSelectPage(results[selectedIndex]!.page.id);
      onClose();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-3 pt-4 sm:p-4 sm:pt-20"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Pencarian cepat halaman"
        onKeyDown={handleKeyDown}
        className="flex max-h-[85dvh] w-full max-w-full flex-col overflow-hidden rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] shadow-lg sm:max-w-xl sm:rounded-[10px]"
      >
        <div className="flex shrink-0 items-center gap-2 border-b border-[var(--border-subtle)] px-3.5 py-2">
          <Search
            className="h-4 w-4 shrink-0 text-[var(--text-secondary)]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <label htmlFor="command-palette-input" className="sr-only">
            Cari judul folder, materi, atau isi blok kode
          </label>
          <input
            ref={inputRef}
            id="command-palette-input"
            name="command-palette-query"
            type="text"
            autoComplete="off"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari folder, judul materi, atau isi blok/kode..."
            className="min-h-[44px] flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pencarian cepat"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 sm:max-h-96">
          {results.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-[var(--text-secondary)]">
              Tidak ditemukan halaman untuk &ldquo;{query}&rdquo;.
            </p>
          ) : (
            <ul role="listbox" aria-label="Hasil pencarian" className="space-y-0.5">
              {results.map((hit, index) => {
                const active = index === selectedIndex;
                return (
                  <li key={hit.page.id}>
                    <button
                      ref={(el) => {
                        itemRefs.current[index] = el;
                      }}
                      id={`command-hit-${index}`}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onMouseEnter={() => setSelectedIndex(index)}
                      onClick={() => {
                        onSelectPage(hit.page.id);
                        onClose();
                      }}
                      className={`flex min-h-[44px] w-full items-start gap-3 rounded-[6px] px-3 py-2.5 text-left transition-colors ${
                        active
                          ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
                          : "text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                      }`}
                    >
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent)]">
                        <PageIcon
                          icon={hit.page.icon}
                          fallback={hit.isFolder ? "folder" : "file"}
                          className="h-3.5 w-3.5 shrink-0"
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-medium">
                            <HighlightMatch text={hit.page.title} query={query} />
                          </span>
                          <span className="max-w-full truncate rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">
                            <HighlightMatch text={hit.pathLabel} query={query} />
                          </span>
                        </span>
                        {hit.snippet && (
                          <span className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                            <HighlightMatch text={hit.snippet} query={query} />
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="hidden items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs text-[var(--text-secondary)] sm:flex">
          <span>Panah atas/bawah untuk memilih, Enter untuk membuka</span>
          <span>Esc untuk tutup</span>
        </div>
      </div>
    </div>
  );
}
