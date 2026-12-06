"use client";

import { useEffect, useId, useRef } from "react";
import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import { createNewBlock, normalizeBlockImages } from "@/lib/blocks";
import type { EditorBlock, WorkspacePage } from "@/types/workspace";
import {
  CALLOUT_THEMES,
  TEXT_BLOCK_PLACEHOLDER,
  TEXT_BLOCK_STYLE,
} from "@/components/editor/blockMutations";
import { ImageBlockView } from "@/components/editor/ImageBlockView";
import { ImagePlaceholderBlock } from "@/components/editor/ImagePlaceholderBlock";
import {
  InlineText,
  normalizePastedInlineMath,
  toggleSuperscriptSelection,
} from "@/components/editor/InlineText";
import {
  AsciiSymbolBlockView,
  MermaidBlockView,
  VideoBlockView,
} from "@/components/editor/MediaBlocks";
import {
  DiagnosticChecklistBlockView,
  DiffComparisonBlockView,
  IpTableBlockView,
} from "@/components/editor/NetworkAdvancedBlocks";
import {
  LabStepBlockView,
  MultiPlatformConfigBlockView,
} from "@/components/editor/NetworkBlocks";
import { MikrotikBlockView } from "@/components/editor/MikrotikBlockView";
import {
  AutoGrowCellTextarea,
  BookmarkBlockView,
  CodeBlockView,
  DriveAttachmentBlockView,
  TableBlockView,
} from "@/components/editor/SpecialBlocks";
import type { MentionMenuState } from "@/components/editor/SelectionToolbar";

export function AutoGrowTextarea({
  value,
  autoFocus,
  placeholder,
  className,
  ariaLabel,
  onChange,
  onKeyDown,
  onSelect,
  onBlur,
}: {
  value: string;
  autoFocus?: boolean;
  placeholder: string;
  className: string;
  ariaLabel: string;
  onChange: (value: string) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onSelect: (el: HTMLTextAreaElement) => void;
  onBlur: (event: React.FocusEvent<HTMLTextAreaElement>) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const fieldId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  useEffect(() => {
    if (autoFocus && ref.current) {
      ref.current.focus();
      const len = ref.current.value.length;
      ref.current.setSelectionRange(len, len);
    }
  }, [autoFocus]);

  return (
    <textarea
      ref={ref}
      id={fieldId}
      name={fieldId}
      autoComplete="off"
      rows={1}
      value={value}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value)}
      onPaste={(e) => {
        if (e.clipboardData?.files && e.clipboardData.files.length > 0) return;
        const pasted = e.clipboardData?.getData("text/plain");
        if (!pasted) return;
        const normalized = normalizePastedInlineMath(pasted);
        if (normalized === pasted) return;
        e.preventDefault();
        const el = e.currentTarget;
        const start = el.selectionStart;
        const end = el.selectionEnd;
        const nextVal = `${value.slice(0, start)}${normalized}${value.slice(end)}`;
        onChange(nextVal);
        const caret = start + normalized.length;
        requestAnimationFrame(() => {
          el.focus();
          el.setSelectionRange(caret, caret);
        });
      }}
      onKeyDown={onKeyDown}
      onSelect={(e) => onSelect(e.currentTarget)}
      onMouseUp={(e) => onSelect(e.currentTarget)}
      onKeyUp={(e) => onSelect(e.currentTarget)}
      onBlur={onBlur}
      className={`block w-full resize-none overflow-hidden border-none bg-transparent outline-none placeholder:text-[var(--text-secondary)]/55 ${className}`}
    />
  );
}

interface BlockRendererProps {
  block: EditorBlock;
  index: number;
  blocks: EditorBlock[];
  allPages: WorkspacePage[];
  isAdmin: boolean;
  isEditing: boolean;
  labStepNumber?: number;
  toolbarRef: React.RefObject<HTMLDivElement | null>;
  mentionMenu: MentionMenuState;
  mentionCandidates: WorkspacePage[];
  onSetEditingBlockId: (id: string | null) => void;
  onUpdateBlock: (
    blockId: string,
    patch: Partial<EditorBlock>,
    immediate?: boolean
  ) => void;
  onCommitBlocks: (next: EditorBlock[], immediate?: boolean) => void;
  onFlushPending: () => void;
  onDeleteBlock: (index: number) => void;
  onSetToggleOpenState: (blockId: string, nextOpen: boolean) => void;
  onSelectPageById: (pageId: string) => void;
  onTextareaSelect: (blockId: string, el: HTMLTextAreaElement) => void;
  onCloseSelectionToolbar: () => void;
  onSetMentionMenu: React.Dispatch<React.SetStateAction<MentionMenuState>>;
  onInsertWikiMention: (page: WorkspacePage) => void;
  onOpenFilePicker: (
    mode: "image" | "video" | "all",
    replaceBlockId?: string | null
  ) => void;
  onAddPhotosFromDrive: (blockId: string, remainingSlots: number) => void;
  onReplacePhotoFromDrive: (blockId: string, itemId: string) => void;
}

export function BlockRenderer({
  block,
  index,
  blocks,
  allPages,
  isAdmin,
  isEditing,
  labStepNumber = 1,
  toolbarRef,
  mentionMenu,
  mentionCandidates,
  onSetEditingBlockId,
  onUpdateBlock,
  onCommitBlocks,
  onFlushPending,
  onDeleteBlock,
  onSetToggleOpenState,
  onSelectPageById,
  onTextareaSelect,
  onCloseSelectionToolbar,
  onSetMentionMenu,
  onInsertWikiMention,
  onOpenFilePicker,
  onAddPhotosFromDrive,
  onReplacePhotoFromDrive,
}: BlockRendererProps) {
  const isHeading =
    block.type === "heading1" ||
    block.type === "heading2" ||
    block.type === "heading3";
  const isTextBlock =
    block.type === "paragraph" ||
    isHeading ||
    block.type === "bulletList" ||
    block.type === "orderedList" ||
    block.type === "quote" ||
    block.type === "callout";

  if (isTextBlock) {
    const calloutTheme =
      CALLOUT_THEMES.find((t) => t.key === (block.calloutTheme ?? "info")) ??
      CALLOUT_THEMES[0]!;
    const CalloutIcon = calloutTheme.Icon;

    return (
      <div
        onClick={() => {
          if (isAdmin && !isEditing) onSetEditingBlockId(block.id);
        }}
        className={
          block.type === "quote"
            ? "border-l-[3px] border-[var(--accent)] py-0.5 pl-4"
            : block.type === "callout"
              ? `flex items-start gap-3 rounded-[8px] border px-4 py-3 ${calloutTheme.boxClass}`
              : ""
        }
      >
        {block.type === "callout" && (
          <div className="flex shrink-0 flex-col items-center gap-1.5 pt-0.5">
            <CalloutIcon
              className="h-4 w-4"
              style={{ color: calloutTheme.color }}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            {isAdmin && (
              <div className="flex items-center gap-1">
                {CALLOUT_THEMES.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    title={`Tema ${t.label}`}
                    aria-label={`Ubah tema callout ke ${t.label}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateBlock(block.id, { calloutTheme: t.key });
                    }}
                    className={`h-2.5 w-2.5 rounded-full transition-transform ${
                      calloutTheme.key === t.key
                        ? "scale-125 ring-1 ring-offset-1"
                        : "opacity-60 hover:opacity-100"
                    }`}
                    style={{ backgroundColor: t.color }}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        <div className="min-w-0 flex-1">
          {isEditing ? (
            <AutoGrowTextarea
              autoFocus
              value={block.text ?? ""}
              placeholder={TEXT_BLOCK_PLACEHOLDER[block.type] ?? ""}
              ariaLabel={`Edit ${block.type}`}
              className={TEXT_BLOCK_STYLE[block.type] ?? ""}
              onChange={(val) => onUpdateBlock(block.id, { text: val })}
              onSelect={(el) => onTextareaSelect(block.id, el)}
              onBlur={(e) => {
                if (
                  e.relatedTarget &&
                  toolbarRef.current?.contains(e.relatedTarget as Node)
                ) {
                  return;
                }
                onCloseSelectionToolbar();
                if ((block.text ?? "").trim().length > 0) {
                  onSetEditingBlockId(null);
                }
                onFlushPending();
              }}
              onKeyDown={(e) => {
                if (mentionMenu.open && mentionMenu.blockId === block.id) {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    onSetMentionMenu((prev) => ({ ...prev, open: false }));
                    return;
                  }
                  if (e.key === "ArrowDown" && mentionCandidates.length > 0) {
                    e.preventDefault();
                    onSetMentionMenu((prev) => ({
                      ...prev,
                      selectedIndex:
                        (prev.selectedIndex + 1) % mentionCandidates.length,
                    }));
                    return;
                  }
                  if (e.key === "ArrowUp" && mentionCandidates.length > 0) {
                    e.preventDefault();
                    onSetMentionMenu((prev) => ({
                      ...prev,
                      selectedIndex:
                        (prev.selectedIndex - 1 + mentionCandidates.length) %
                        mentionCandidates.length,
                    }));
                    return;
                  }
                  if (
                    e.key === "Enter" &&
                    mentionCandidates[mentionMenu.selectedIndex]
                  ) {
                    e.preventDefault();
                    onInsertWikiMention(
                      mentionCandidates[mentionMenu.selectedIndex]!
                    );
                    return;
                  }
                }
                if ((e.metaKey || e.ctrlKey) && e.key === ".") {
                  e.preventDefault();
                  const el = e.currentTarget;
                  const result = toggleSuperscriptSelection(
                    block.text ?? "",
                    el.selectionStart,
                    el.selectionEnd
                  );
                  onUpdateBlock(block.id, { text: result.text });
                  requestAnimationFrame(() => {
                    el.focus();
                    el.setSelectionRange(result.caretStart, result.caretEnd);
                  });
                  return;
                }
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  onSetEditingBlockId(null);
                  return;
                }
                if (e.key === "Backspace" && (block.text ?? "").length === 0) {
                  e.preventDefault();
                  onDeleteBlock(index);
                  return;
                }
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  block.type !== "bulletList" &&
                  block.type !== "orderedList" &&
                  block.type !== "callout"
                ) {
                  e.preventDefault();
                  const nextBlock = createNewBlock("paragraph");
                  const nextList = [
                    ...blocks.slice(0, index + 1),
                    nextBlock,
                    ...blocks.slice(index + 1),
                  ];
                  onCommitBlocks(nextList);
                  onSetEditingBlockId(nextBlock.id);
                }
              }}
            />
          ) : block.type === "bulletList" ? (
            <ul className="list-disc space-y-1 pl-6 leading-[1.7]">
              {(block.text ?? "").split("\n").map((line, i) => (
                <li key={i}>
                  <InlineText
                    text={line}
                    allPages={allPages}
                    onSelectPageById={onSelectPageById}
                  />
                </li>
              ))}
            </ul>
          ) : block.type === "orderedList" ? (
            <ol className="list-decimal space-y-1 pl-6 leading-[1.7]">
              {(block.text ?? "").split("\n").map((line, i) => (
                <li key={i}>
                  <InlineText
                    text={line}
                    allPages={allPages}
                    onSelectPageById={onSelectPageById}
                  />
                </li>
              ))}
            </ol>
          ) : (
            <div
              className={`${TEXT_BLOCK_STYLE[block.type] ?? ""} ${
                isAdmin ? "cursor-text" : ""
              } min-h-[1.5em] break-words`}
            >
              {(block.text ?? "").trim() ? (
                <InlineText
                  text={block.text ?? ""}
                  allPages={allPages}
                  onSelectPageById={onSelectPageById}
                />
              ) : (
                <span className="text-[var(--text-secondary)]/55">
                  {isAdmin ? TEXT_BLOCK_PLACEHOLDER[block.type] : ""}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  switch (block.type) {
    case "toggle":
      return (
        <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSetToggleOpenState(block.id, !(block.open ?? true))}
              aria-expanded={block.open ?? true}
              aria-label={block.open ?? true ? "Tutup toggle" : "Buka toggle"}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              {block.open ?? true ? (
                <ChevronDown className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>

            {isAdmin ? (
              <AutoGrowCellTextarea
                id={`toggle-summary-${block.id}`}
                name={`toggle-summary-${block.id}`}
                value={block.summary ?? ""}
                onChange={(val) => onUpdateBlock(block.id, { summary: val })}
                placeholder="Judul toggle / soal..."
                ariaLabel="Judul toggle"
                className="min-w-0 flex-1 text-sm font-medium text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60"
              />
            ) : (
              <button
                type="button"
                onClick={() =>
                  onSetToggleOpenState(block.id, !(block.open ?? true))
                }
                className="min-w-0 flex-1 whitespace-pre-wrap break-words text-left text-sm font-medium leading-snug text-[var(--text-primary)]"
              >
                {block.summary || "Detail"}
              </button>
            )}
          </div>

          {(block.open ?? true) && (
            <div className="mt-2 border-l border-[var(--border-subtle)] pl-7 text-sm">
              {isAdmin ? (
                <AutoGrowTextarea
                  value={block.text ?? ""}
                  placeholder="Tulis isi atau jawaban di dalam toggle..."
                  ariaLabel="Isi toggle"
                  className="leading-[1.7]"
                  onChange={(val) => onUpdateBlock(block.id, { text: val })}
                  onSelect={(el) => onTextareaSelect(block.id, el)}
                  onBlur={() => {}}
                  onKeyDown={() => {}}
                />
              ) : (
                <div className="leading-[1.7] text-[var(--text-primary)]">
                  <InlineText
                    text={block.text ?? ""}
                    allPages={allPages}
                    onSelectPageById={onSelectPageById}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      );

    case "todo":
      return (
        <div className="space-y-1.5 py-0.5">
          {(block.items ?? []).map((item, itemIdx) => (
            <div key={item.id} className="flex items-start gap-2.5">
              <input
                id={`todo-check-${item.id}`}
                name={`todo-check-${item.id}`}
                type="checkbox"
                checked={item.checked}
                disabled={!isAdmin}
                aria-label={
                  item.text
                    ? `Tandai selesai: ${item.text}`
                    : `Tandai tugas ${itemIdx + 1}`
                }
                onChange={(e) => {
                  const nextItems = (block.items ?? []).map((it) =>
                    it.id === item.id ? { ...it, checked: e.target.checked } : it
                  );
                  onUpdateBlock(block.id, { items: nextItems });
                }}
                className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent)]"
              />
              {isAdmin ? (
                <AutoGrowCellTextarea
                  id={`todo-text-${item.id}`}
                  name={`todo-text-${item.id}`}
                  ariaLabel={`Teks tugas ${itemIdx + 1}`}
                  value={item.text}
                  placeholder="Tulis tugas..."
                  onChange={(val) => {
                    const nextItems = (block.items ?? []).map((it) =>
                      it.id === item.id ? { ...it, text: val } : it
                    );
                    onUpdateBlock(block.id, { items: nextItems });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      const added = {
                        id: crypto.randomUUID(),
                        text: "",
                        checked: false,
                      };
                      const cur = block.items ?? [];
                      onUpdateBlock(block.id, {
                        items: [
                          ...cur.slice(0, itemIdx + 1),
                          added,
                          ...cur.slice(itemIdx + 1),
                        ],
                      });
                    } else if (e.key === "Backspace" && item.text === "") {
                      e.preventDefault();
                      const cur = (block.items ?? []).filter(
                        (it) => it.id !== item.id
                      );
                      if (cur.length === 0) onDeleteBlock(index);
                      else onUpdateBlock(block.id, { items: cur });
                    }
                  }}
                  className={`min-w-0 flex-1 text-sm ${
                    item.checked
                      ? "text-[var(--text-secondary)] line-through"
                      : "text-[var(--text-primary)]"
                  }`}
                />
              ) : (
                <span
                  className={`min-w-0 flex-1 whitespace-pre-wrap break-words text-sm leading-snug ${
                    item.checked
                      ? "text-[var(--text-secondary)] line-through"
                      : "text-[var(--text-primary)]"
                  }`}
                >
                  <InlineText
                    text={item.text}
                    allPages={allPages}
                    onSelectPageById={onSelectPageById}
                  />
                </span>
              )}
            </div>
          ))}
          {isAdmin && (
            <button
              type="button"
              onClick={() =>
                onUpdateBlock(block.id, {
                  items: [
                    ...(block.items ?? []),
                    { id: crypto.randomUUID(), text: "", checked: false },
                  ],
                })
              }
              className="inline-flex items-center gap-1 pl-6 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Plus className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
              <span>Tambah item</span>
            </button>
          )}
        </div>
      );

    case "codeBlock":
      return block.language?.toLowerCase() === "mermaid" ? (
        <MermaidBlockView
          block={block}
          isAdmin={isAdmin}
          onChange={(patch) => onUpdateBlock(block.id, patch)}
        />
      ) : (
        <CodeBlockView
          block={block}
          isAdmin={isAdmin}
          onChange={(patch) => onUpdateBlock(block.id, patch)}
        />
      );

    case "mikrotikWinbox":
      return (
        <MikrotikBlockView
          block={block}
          isAdmin={isAdmin}
          onChange={(patch) => onUpdateBlock(block.id, patch)}
        />
      );

    case "multiPlatformConfig":
      return (
        <MultiPlatformConfigBlockView
          block={block}
          isAdmin={isAdmin}
          onChange={(patch) => onUpdateBlock(block.id, patch)}
        />
      );

    case "ipTable":
      return (
        <IpTableBlockView
          block={block}
          isAdmin={isAdmin}
          allPages={allPages}
          onSelectPageById={onSelectPageById}
          onChange={(patch) => onUpdateBlock(block.id, patch)}
        />
      );

    case "diffComparison":
      return (
        <DiffComparisonBlockView
          block={block}
          isAdmin={isAdmin}
          onChange={(patch) => onUpdateBlock(block.id, patch)}
        />
      );

    case "diagnosticChecklist":
      return (
        <DiagnosticChecklistBlockView
          block={block}
          isAdmin={isAdmin}
          onChange={(patch) => onUpdateBlock(block.id, patch)}
        />
      );

    case "video":
      return (
        <VideoBlockView
          block={block}
          isAdmin={isAdmin}
          onChange={(patch) => onUpdateBlock(block.id, patch)}
          onUploadVideo={() => onOpenFilePicker("video", block.id)}
        />
      );

    case "asciiArt":
      return (
        <AsciiSymbolBlockView
          block={block}
          isAdmin={isAdmin}
          onChange={(patch) => onUpdateBlock(block.id, patch)}
        />
      );

    case "labStep":
      return (
        <LabStepBlockView
          block={block}
          stepNumber={labStepNumber}
          isAdmin={isAdmin}
          allPages={allPages}
          onSelectPageById={onSelectPageById}
          onChange={(patch) => onUpdateBlock(block.id, patch)}
          onSelectText={(el) => onTextareaSelect(block.id, el)}
        />
      );

    case "image":
      if (normalizeBlockImages(block).length === 0) {
        return (
          <ImagePlaceholderBlock
            block={block}
            isAdmin={isAdmin}
            onChange={(patch) => onUpdateBlock(block.id, patch)}
            onUploadFromDrive={() => onReplacePhotoFromDrive(block.id, block.id)}
          />
        );
      }
      return (
        <ImageBlockView
          block={block}
          isAdmin={isAdmin}
          onChange={(patch) => onUpdateBlock(block.id, patch)}
          onAddPhotosFromDrive={(remainingSlots) =>
            onAddPhotosFromDrive(block.id, remainingSlots)
          }
          onReplacePhotoFromDrive={(itemId) =>
            onReplacePhotoFromDrive(block.id, itemId)
          }
        />
      );

    case "table":
      return (
        <TableBlockView
          block={block}
          isAdmin={isAdmin}
          allPages={allPages}
          onSelectPageById={onSelectPageById}
          onChange={(patch) => onUpdateBlock(block.id, patch)}
          onDeleteBlock={() => onDeleteBlock(index)}
        />
      );

    case "driveAttachment":
      return (
        <DriveAttachmentBlockView
          block={block}
          isAdmin={isAdmin}
          onReplace={() => onOpenFilePicker("all", block.id)}
          onChange={(patch) => onUpdateBlock(block.id, patch)}
        />
      );

    case "bookmark":
      return (
        <BookmarkBlockView
          block={block}
          isAdmin={isAdmin}
          onChange={(patch) => onUpdateBlock(block.id, patch)}
        />
      );

    case "divider":
      return <hr className="my-4 border-0 border-t border-[var(--border-subtle)]" />;

    default:
      return null;
  }
}
