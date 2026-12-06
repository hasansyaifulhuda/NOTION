"use client";

import {
  Bold,
  Check,
  Code,
  Highlighter,
  Italic,
  Link2,
  Strikethrough,
  Trash2,
  Underline as UnderlineIcon,
} from "lucide-react";
import { NOTION_TEXT_COLORS } from "@/lib/blocks";
import type { LocalHighlight, WorkspacePage } from "@/types/workspace";
import { PageIcon } from "@/components/PageIcon";

export interface SelectionToolbarState {
  open: boolean;
  blockId: string;
  start: number;
  end: number;
  top: number;
  left: number;
  colorMenuOpen: boolean;
  linkInputOpen: boolean;
  linkUrl: string;
}

export interface MentionMenuState {
  open: boolean;
  blockId: string;
  query: string;
  triggerStart: number;
  cursorEnd: number;
  selectedIndex: number;
}

export interface GuestSelectionState {
  open: boolean;
  text: string;
  top: number;
  left: number;
  savedFeedback: boolean;
}

interface SelectionToolbarProps {
  isAdmin: boolean;
  toolbarRef: React.RefObject<HTMLDivElement | null>;
  selectionToolbar: SelectionToolbarState;
  setSelectionToolbar: React.Dispatch<React.SetStateAction<SelectionToolbarState>>;
  mentionMenu: MentionMenuState;
  mentionCandidates: WorkspacePage[];
  guestSelection: GuestSelectionState;
  localHighlights: LocalHighlight[];
  onInsertWikiMention: (page: WorkspacePage) => void;
  onApplyWrap: (prefix: string, suffix: string) => void;
  onApplyColor: (hex: string | null) => void;
  onApplySuperscript: () => void;
  onApplyLink: () => void;
  onSaveGuestHighlight: (text: string) => void;
  onDeleteHighlight: (id: string) => Promise<void>;
}

export function SelectionToolbar({
  isAdmin,
  toolbarRef,
  selectionToolbar,
  setSelectionToolbar,
  mentionMenu,
  mentionCandidates,
  guestSelection,
  localHighlights,
  onInsertWikiMention,
  onApplyWrap,
  onApplyColor,
  onApplySuperscript,
  onApplyLink,
  onSaveGuestHighlight,
  onDeleteHighlight,
}: SelectionToolbarProps) {
  return (
    <>
      {isAdmin && mentionMenu.open && (
        <div
          role="listbox"
          aria-label="Tautkan halaman internal"
          className="fixed bottom-5 left-1/2 z-50 w-80 max-w-[calc(100vw-2rem)] -translate-x-1/2 overflow-hidden rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1.5 shadow-xl"
        >
          <p className="border-b border-[var(--border-subtle)] px-2 pb-1 text-[11px] font-medium text-[var(--text-secondary)]">
            Tautkan Halaman (`[[{mentionMenu.query}`)
          </p>
          {mentionCandidates.length === 0 ? (
            <p className="px-2 py-3 text-center text-xs text-[var(--text-secondary)]">
              Tidak ada halaman yang cocok.
            </p>
          ) : (
            <ul className="mt-1 max-h-56 space-y-0.5 overflow-y-auto">
              {mentionCandidates.map((cand, idx) => (
                <li key={cand.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={idx === mentionMenu.selectedIndex}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onInsertWikiMention(cand)}
                    className={`flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-left text-xs transition-colors ${
                      idx === mentionMenu.selectedIndex
                        ? "bg-[var(--bg-active)] font-medium text-[var(--accent)]"
                        : "text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                    }`}
                  >
                    <PageIcon icon={cand.icon} className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{cand.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {isAdmin && selectionToolbar.open && (
        <div
          ref={toolbarRef}
          role="toolbar"
          aria-label="Pemformatan teks"
          style={{ top: selectionToolbar.top, left: selectionToolbar.left }}
          className="absolute z-40 flex max-w-[calc(100vw-2rem)] flex-wrap items-center gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1 shadow-lg"
        >
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onApplyWrap("**", "**")}
            aria-label="Tebal"
            title="Tebal"
            className="flex h-8 w-8 items-center justify-center rounded-[5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Bold className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onApplyWrap("*", "*")}
            aria-label="Miring"
            title="Miring"
            className="flex h-8 w-8 items-center justify-center rounded-[5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Italic className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onApplyWrap("__", "__")}
            aria-label="Garis Bawah"
            title="Garis Bawah"
            className="flex h-8 w-8 items-center justify-center rounded-[5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <UnderlineIcon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onApplyWrap("~~", "~~")}
            aria-label="Coret"
            title="Coret"
            className="flex h-8 w-8 items-center justify-center rounded-[5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Strikethrough className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onApplyWrap("`", "`")}
            aria-label="Kode Sebaris"
            title="Kode Sebaris"
            className="flex h-8 w-8 items-center justify-center rounded-[5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Code className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onApplySuperscript}
            aria-label="Pangkat (Superscript)"
            title="Pangkat / Superscript (Ctrl+.)"
            className="flex h-8 w-8 items-center justify-center rounded-[5px] text-xs font-semibold leading-none text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <span>
              X<sup className="ml-[1px] text-[9px]">2</sup>
            </span>
          </button>

          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setSelectionToolbar((prev) => ({
                  ...prev,
                  colorMenuOpen: !prev.colorMenuOpen,
                  linkInputOpen: false,
                }));
              }}
              aria-label="Warna Teks"
              title="Warna Teks"
              className="flex h-8 w-8 flex-col items-center justify-center rounded-[5px] text-xs font-semibold leading-none text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <span>A</span>
              <span className="mt-0.5 h-[2.5px] w-3.5 rounded-full bg-[#EB5757]" />
            </button>

            {selectionToolbar.colorMenuOpen && (
              <div
                role="menu"
                aria-label="Pilih warna teks"
                className="absolute left-0 top-9 z-50 flex max-w-[calc(100vw-2rem)] flex-wrap items-center gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1.5 shadow-lg"
              >
                {NOTION_TEXT_COLORS.map((swatch) => (
                  <button
                    key={swatch.label}
                    type="button"
                    role="menuitem"
                    title={swatch.label}
                    aria-label={`Warna ${swatch.label}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onApplyColor(swatch.value)}
                    className="flex h-7 w-7 flex-col items-center justify-center rounded-[5px] border border-[var(--border-subtle)] text-xs font-semibold leading-none hover:bg-[var(--bg-hover)]"
                    style={{ color: swatch.value ?? "var(--text-primary)" }}
                  >
                    <span>A</span>
                    <span
                      className="mt-0.5 h-[2px] w-3 rounded-full"
                      style={{
                        backgroundColor: swatch.value ?? "var(--text-secondary)",
                      }}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setSelectionToolbar((prev) => ({
                ...prev,
                colorMenuOpen: false,
                linkInputOpen: !prev.linkInputOpen,
              }));
            }}
            aria-label="Tautan"
            title="Tautan"
            className="flex h-8 w-8 items-center justify-center rounded-[5px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Link2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>

          {selectionToolbar.linkInputOpen && (
            <div className="flex items-center gap-1 border-l border-[var(--border-subtle)] pl-1.5">
              <input
                id="selection-toolbar-link-url"
                name="selection-toolbar-link-url"
                type="url"
                autoComplete="off"
                autoFocus
                value={selectionToolbar.linkUrl}
                onChange={(e) =>
                  setSelectionToolbar((prev) => ({
                    ...prev,
                    linkUrl: e.target.value,
                  }))
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    onApplyLink();
                  }
                }}
                placeholder="https://contoh.com"
                aria-label="Alamat tautan"
                className="h-8 w-44 rounded-[4px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2 text-xs text-[var(--text-primary)]"
              />
              <button
                type="button"
                onClick={onApplyLink}
                className="h-8 rounded-[4px] bg-[var(--accent)] px-2.5 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
              >
                Terapkan
              </button>
            </div>
          )}
        </div>
      )}

      {!isAdmin && guestSelection.open && (
        <div
          style={{ top: guestSelection.top, left: guestSelection.left }}
          className="absolute z-40"
        >
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onSaveGuestHighlight(guestSelection.text)}
            className="flex min-h-[38px] items-center gap-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--text-primary)] shadow-lg hover:bg-[var(--bg-hover)]"
          >
            {guestSelection.savedFeedback ? (
              <>
                <Check className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Kutipan Tersimpan</span>
              </>
            ) : (
              <>
                <Highlighter className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Simpan Kutipan Lokal</span>
              </>
            )}
          </button>
        </div>
      )}

      {localHighlights.length > 0 && (
        <section
          aria-label="Kutipan dan stabilo lokal"
          className="mt-6 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
        >
          <h2 className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
            <Highlighter className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
            <span>Kutipan Lokal ({localHighlights.length})</span>
          </h2>
          <ul className="mt-3 space-y-2">
            {localHighlights.map((item) => (
              <li
                key={item.id}
                className="flex items-start justify-between gap-3 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                <span className="leading-relaxed">&ldquo;{item.text}&rdquo;</span>
                <button
                  type="button"
                  onClick={() => void onDeleteHighlight(item.id)}
                  aria-label="Hapus kutipan lokal"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] text-[var(--text-secondary)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger)]"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
