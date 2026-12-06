"use client";

import {
  ArrowDown,
  ArrowUp,
  Columns3,
  Copy,
  Minimize2,
  Plus,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import {
  BLOCK_MENU_GROUPS,
  type BlockCatalogActionId,
} from "@/components/editor/BlockCatalog";
import type { SmartTablePreset } from "@/components/editor/SpecialBlocks";
import type { EditorBlock } from "@/types/workspace";

interface BlockToolbarProps {
  block: EditorBlock;
  index: number;
  totalBlocks: number;
  isEditing: boolean;
  insertMenuOpen: boolean;
  autoLayoutOpen: boolean;
  menuRef: React.RefObject<HTMLDivElement | null>;
  onToggleAutoLayout: () => void;
  onCloseAutoLayout: () => void;
  onApplySmartTableLayout: (preset: SmartTablePreset) => void;
  onToggleInsertMenu: () => void;
  onCloseInsertMenu: () => void;
  onMoveBlock: (direction: "up" | "down") => void;
  onDuplicateBlock: () => void;
  onDeleteBlock: () => void;
  onInsertBlockFromCatalog: (actionId: BlockCatalogActionId) => void;
  onOpenAiPaste?: () => void;
}

const SMART_TABLE_PRESETS: Array<{
  preset: SmartTablePreset;
  label: string;
  desc: string;
  Icon: typeof Wand2;
}> = [
  {
    preset: "autoFit",
    label: "Rapikan Otomatis (Auto-Fit)",
    desc: "Lebar kolom otomatis menyesuaikan panjang teks tiap kolom",
    Icon: Wand2,
  },
  {
    preset: "equal",
    label: "Bagi Rata Kolom (Equal Width)",
    desc: "Bagi semua kolom sama rata pas 100% lebar halaman",
    Icon: Columns3,
  },
  {
    preset: "compact",
    label: "Mode Padat / Kompak (Compact Fit)",
    desc: "Font & padding rapat agar tabel 8-12 kolom tampil utuh",
    Icon: Minimize2,
  },
];

export function BlockToolbar({
  block,
  index,
  totalBlocks,
  isEditing,
  insertMenuOpen,
  autoLayoutOpen,
  menuRef,
  onToggleAutoLayout,
  onCloseAutoLayout,
  onApplySmartTableLayout,
  onToggleInsertMenu,
  onCloseInsertMenu,
  onMoveBlock,
  onDuplicateBlock,
  onDeleteBlock,
  onInsertBlockFromCatalog,
  onOpenAiPaste,
}: BlockToolbarProps) {
  const isTable = block.type === "table" || block.type === "ipTable";

  return (
    <div
      ref={insertMenuOpen || autoLayoutOpen ? menuRef : undefined}
      role="toolbar"
      aria-label="Kontrol blok"
      className={`absolute -top-9 right-0 z-30 inline-flex max-w-[calc(100vw-1.5rem)] items-center gap-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 px-1 py-0.5 shadow-sm backdrop-blur-sm transition-opacity before:absolute before:-bottom-2 before:inset-x-0 before:h-2 before:content-[''] sm:-top-7 ${
        isEditing || insertMenuOpen || autoLayoutOpen
          ? "pointer-events-auto opacity-100"
          : "pointer-events-none opacity-0 group-hover/block:pointer-events-auto group-hover/block:opacity-100 group-focus-within/block:pointer-events-auto group-focus-within/block:opacity-100"
      }`}
    >
      {isTable && (
        <>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onToggleAutoLayout}
            aria-haspopup="menu"
            aria-expanded={autoLayoutOpen}
            aria-label="Sesuaikan Otomatis tata letak tabel"
            title="Sesuaikan Otomatis (Auto-Fit, Bagi Rata, Mode Kompak)"
            className={`inline-flex h-6 shrink-0 items-center gap-1 rounded-[4px] px-1.5 text-[11px] font-medium transition-colors ${
              autoLayoutOpen
                ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                : "text-[var(--accent)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            <Wand2 className="h-3 w-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden min-[390px]:inline">Sesuaikan Otomatis</span>
            <span className="min-[390px]:hidden">Otomatis</span>
          </button>
          <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-[var(--border-subtle)]" />
        </>
      )}

      <button
        type="button"
        disabled={index === 0}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onMoveBlock("up")}
        aria-label="Geser ke atas"
        title="Geser ke atas"
        className="flex h-8 w-8 items-center justify-center rounded-[4px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30 sm:h-6 sm:w-6"
      >
        <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
      </button>
      <button
        type="button"
        disabled={index === totalBlocks - 1}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onMoveBlock("down")}
        aria-label="Geser ke bawah"
        title="Geser ke bawah"
        className="flex h-8 w-8 items-center justify-center rounded-[4px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30 sm:h-6 sm:w-6"
      >
        <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
      </button>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onDuplicateBlock}
        aria-label="Duplikat blok"
        title="Duplikat blok"
        className="flex h-8 w-8 items-center justify-center rounded-[4px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:h-6 sm:w-6"
      >
        <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
      </button>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onToggleInsertMenu}
        aria-label="Sisipkan blok di bawah"
        aria-expanded={insertMenuOpen}
        title="Sisipkan blok di bawah"
        className={`flex h-8 w-8 items-center justify-center rounded-[4px] transition-colors sm:h-6 sm:w-6 ${
          insertMenuOpen
            ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
            : "text-[var(--accent)] hover:bg-[var(--bg-hover)]"
        }`}
      >
        <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
      </button>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onDeleteBlock}
        aria-label="Hapus blok"
        title="Hapus blok"
        className="flex h-8 w-8 items-center justify-center rounded-[4px] text-[var(--text-secondary)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)] sm:h-6 sm:w-6"
      >
        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
      </button>

      {autoLayoutOpen && isTable && (
        <>
          <div
            aria-hidden="true"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onCloseAutoLayout}
            className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px] sm:hidden"
          />
          <div
            role="menu"
            aria-label="Pilihan Sesuaikan Otomatis Tabel"
            className="pb-safe fixed inset-x-0 bottom-0 z-50 flex max-h-[60dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 shadow-2xl sm:absolute sm:inset-auto sm:right-0 sm:top-7 sm:z-40 sm:max-h-none sm:w-72 sm:max-w-[calc(100vw-2rem)] sm:rounded-[10px] sm:border sm:p-2 sm:shadow-xl"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-1 pb-1.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-primary)]">
                <Wand2 className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Sesuaikan Otomatis Tabel</span>
              </span>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={onCloseAutoLayout}
                aria-label="Tutup menu sesuaikan otomatis"
                className="flex h-6 w-6 items-center justify-center rounded-[5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <ul className="mt-1.5 space-y-1">
              {SMART_TABLE_PRESETS.map(({ preset, label, desc, Icon }) => {
                const isActive = block.tableLayoutMode === preset;
                return (
                  <li key={preset}>
                    <button
                      type="button"
                      role="menuitem"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => onApplySmartTableLayout(preset)}
                      className={`flex min-h-[44px] w-full items-start gap-2.5 rounded-[7px] px-2.5 py-2 text-left text-xs transition-colors hover:bg-[var(--bg-hover)] sm:min-h-[38px] sm:py-1.5 ${
                        isActive
                          ? "bg-[var(--bg-active)]/70 ring-1 ring-[var(--accent)]/40"
                          : ""
                      }`}
                    >
                      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-1.5 font-medium text-[var(--text-primary)]">
                          <span>{label}</span>
                          {isActive && (
                            <span className="shrink-0 rounded-full bg-[var(--accent)]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[var(--accent)]">
                              Aktif
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block text-[10.5px] leading-snug text-[var(--text-secondary)]">
                          {desc}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}

      {insertMenuOpen && (
        <>
          <div
            aria-hidden="true"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onCloseInsertMenu}
            className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px] sm:hidden"
          />
          <div
            role="menu"
            aria-label="Sisipkan blok di bawah"
            className="pb-safe fixed inset-x-0 bottom-0 z-50 flex max-h-[60dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 shadow-2xl sm:absolute sm:inset-auto sm:right-0 sm:top-7 sm:z-40 sm:max-h-none sm:w-72 sm:max-w-[calc(100vw-2rem)] sm:rounded-[10px] sm:border sm:p-2 sm:shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-1 pb-2 sm:px-2 sm:pb-1.5">
              <p className="text-xs font-semibold text-[var(--text-primary)] sm:text-[11px] sm:font-medium">
                Sisipkan blok di bawah
              </p>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={onCloseInsertMenu}
                aria-label="Tutup menu sisipkan blok"
                className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] sm:hidden"
              >
                <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
            <div className="mt-1.5 min-h-0 flex-1 space-y-2 overflow-y-auto sm:max-h-72">
              {onOpenAiPaste && (
                <button
                  type="button"
                  role="menuitem"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onCloseInsertMenu();
                    onOpenAiPaste();
                  }}
                  className="flex min-h-[40px] w-full items-center gap-2.5 rounded-[6px] border border-[var(--accent)]/25 bg-[var(--accent)]/[0.08] px-2 py-1.5 text-left text-xs text-[var(--text-primary)] transition-colors hover:bg-[var(--accent)]/15 sm:min-h-[34px] sm:py-1"
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-[var(--accent)]">
                      Tempel Catatan AI
                    </span>
                    <span className="block truncate text-[10px] text-[var(--text-secondary)]">
                      Konversi Markdown AI menjadi blok rapi
                    </span>
                  </span>
                </button>
              )}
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
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => onInsertBlockFromCatalog(item.id)}
                            className="flex min-h-[40px] w-full items-center gap-2.5 rounded-[6px] px-2 py-1.5 text-left text-xs text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] sm:min-h-[34px] sm:py-1"
                          >
                            <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                            <span className="min-w-0 flex-1">
                              <span className="block font-medium">{item.label}</span>
                              <span className="block truncate text-[10px] text-[var(--text-secondary)]">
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
