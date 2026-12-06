"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, Sparkles, X } from "lucide-react";
import { BLOCK_MENU_GROUPS } from "@/components/editor/BlockCatalog";

interface AddBlockMenuButtonProps {
  onOpenAiNotes: () => void;
}

export function AddBlockMenuButton({ onOpenAiNotes }: AddBlockMenuButtonProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
      >
        <Plus className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
        <span>Tambah Blok</span>
      </button>

      {open && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px] sm:hidden"
          />
          <div
            role="menu"
            aria-label="Pilih blok baru"
            className="pb-safe fixed inset-x-0 bottom-0 z-50 flex max-h-[60dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 shadow-2xl sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:z-40 sm:mt-1.5 sm:max-h-none sm:w-72 sm:max-w-[calc(100vw-2rem)] sm:rounded-[10px] sm:border sm:p-2 sm:shadow-lg"
          >
            <div className="mb-2 flex items-center justify-between border-b border-[var(--border-subtle)] pb-2 sm:hidden">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Tambah Blok
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup menu tambah blok"
                className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              >
                <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto sm:max-h-80">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onOpenAiNotes();
                }}
                className="flex min-h-[40px] w-full items-center gap-2.5 rounded-[6px] border border-[var(--accent)]/25 bg-[var(--accent)]/[0.08] px-2 py-1.5 text-left text-xs text-[var(--text-primary)] transition-colors hover:bg-[var(--accent)]/15 sm:min-h-[36px]"
              >
                <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-[var(--accent)]">
                    Tempel Catatan AI
                  </span>
                  <span className="block truncate text-[11px] text-[var(--text-secondary)]">
                    Konversi Markdown AI menjadi blok otomatis
                  </span>
                </span>
              </button>
              {BLOCK_MENU_GROUPS.map((group) => (
                <div key={group.category}>
                  <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    {group.category}
                  </p>
                  <ul className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.Icon;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpen(false);
                              window.dispatchEvent(
                                new CustomEvent("shanz:add-editor-block", {
                                  detail: { blockType: item.id },
                                })
                              );
                            }}
                            className="flex min-h-[40px] w-full items-center gap-2.5 rounded-[6px] px-2 py-1.5 text-left text-xs text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] sm:min-h-[36px]"
                          >
                            <Icon className="h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                            <span className="min-w-0 flex-1">
                              <span className="block font-medium">{item.label}</span>
                              <span className="block truncate text-[11px] text-[var(--text-secondary)]">
                                {item.description}
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
