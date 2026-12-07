"use client";

import { memo, type RefObject } from "react";
import type { EditorBlock, WorkspacePage } from "@/types/workspace";
import type { BlockCatalogActionId } from "@/components/editor/BlockCatalog";
import { BlockRenderer } from "@/components/editor/BlockRenderer";
import { BlockToolbar } from "@/components/editor/BlockToolbar";
import type { MentionMenuState } from "@/components/editor/SelectionToolbar";
import type { SmartTablePreset } from "@/components/editor/SpecialBlocks";

export interface BlockRowProps {
  block: EditorBlock;
  index: number;
  totalBlocks: number;
  blocks: EditorBlock[];
  allPages: WorkspacePage[];
  isAdmin: boolean;
  isEditing: boolean;
  isDragOver: boolean;
  labStepNumber?: number;
  insertMenuOpen: boolean;
  autoLayoutOpen: boolean;
  hasAiPaste: boolean;
  menuRef: RefObject<HTMLDivElement | null>;
  toolbarRef: RefObject<HTMLDivElement | null>;
  mentionMenu: MentionMenuState;
  mentionCandidates: WorkspacePage[];
  onDragOverBlock: (blockId: string) => void;
  onDragLeaveBlock: (blockId: string) => void;
  onDropBlock: (dragId: string, dropId: string) => void;
  onDragEndBlock: () => void;
  onToggleInsertMenu: (blockId: string) => void;
  onCloseInsertMenu: () => void;
  onToggleAutoLayout: (blockId: string) => void;
  onCloseAutoLayout: () => void;
  onApplySmartTableLayout: (block: EditorBlock, preset: SmartTablePreset) => void;
  onMoveBlock: (index: number, dir: "up" | "down") => void;
  onDuplicateBlock: (index: number) => void;
  onDeleteBlock: (index: number) => void;
  onInsertBlockFromCatalog: (actionId: BlockCatalogActionId, afterBlockId: string) => void;
  onOpenAiPasteForBlock?: (afterBlockId: string) => void;
  onSetEditingBlockId: (id: string | null) => void;
  onUpdateBlock: (blockId: string, patch: Partial<EditorBlock>, immediate?: boolean) => void;
  onCommitBlocks: (next: EditorBlock[], immediate?: boolean) => void;
  onFlushPending: () => void;
  onSetToggleOpenState: (blockId: string, nextOpen: boolean) => void;
  onSelectPageById: (pageId: string) => void;
  onTextareaSelect: (blockId: string, el: HTMLTextAreaElement) => void;
  onCloseSelectionToolbar: () => void;
  onSetMentionMenu: React.Dispatch<React.SetStateAction<MentionMenuState>>;
  onInsertWikiMention: (targetPage: WorkspacePage) => void;
  onOpenFilePicker: (mode: "image" | "video" | "all", replaceBlockId?: string | null) => void;
  onAddPhotosFromDrive: (blockId: string, remainingSlots: number) => void;
  onReplacePhotoFromDrive: (blockId: string, itemId: string) => void;
}

function areBlockRowEqual(prev: BlockRowProps, next: BlockRowProps): boolean {
  return (
    prev.block === next.block &&
    prev.index === next.index &&
    prev.totalBlocks === next.totalBlocks &&
    prev.isEditing === next.isEditing &&
    prev.isDragOver === next.isDragOver &&
    prev.isAdmin === next.isAdmin &&
    prev.allPages === next.allPages &&
    prev.labStepNumber === next.labStepNumber &&
    prev.insertMenuOpen === next.insertMenuOpen &&
    prev.autoLayoutOpen === next.autoLayoutOpen &&
    prev.hasAiPaste === next.hasAiPaste &&
    prev.mentionMenu === next.mentionMenu &&
    prev.mentionCandidates === next.mentionCandidates &&
    prev.onUpdateBlock === next.onUpdateBlock &&
    prev.onCommitBlocks === next.onCommitBlocks &&
    prev.onSelectPageById === next.onSelectPageById &&
    prev.onOpenAiPasteForBlock === next.onOpenAiPasteForBlock
  );
}

export const BlockRow = memo(function BlockRow({
  block,
  index,
  totalBlocks,
  blocks,
  allPages,
  isAdmin,
  isEditing,
  isDragOver,
  labStepNumber,
  insertMenuOpen,
  autoLayoutOpen,
  hasAiPaste,
  menuRef,
  toolbarRef,
  mentionMenu,
  mentionCandidates,
  onDragOverBlock,
  onDragLeaveBlock,
  onDropBlock,
  onDragEndBlock,
  onToggleInsertMenu,
  onCloseInsertMenu,
  onToggleAutoLayout,
  onCloseAutoLayout,
  onApplySmartTableLayout,
  onMoveBlock,
  onDuplicateBlock,
  onDeleteBlock,
  onInsertBlockFromCatalog,
  onOpenAiPasteForBlock,
  onSetEditingBlockId,
  onUpdateBlock,
  onCommitBlocks,
  onFlushPending,
  onSetToggleOpenState,
  onSelectPageById,
  onTextareaSelect,
  onCloseSelectionToolbar,
  onSetMentionMenu,
  onInsertWikiMention,
  onOpenFilePicker,
  onAddPhotosFromDrive,
  onReplacePhotoFromDrive,
}: BlockRowProps) {
  const isHeading =
    block.type === "heading1" ||
    block.type === "heading2" ||
    block.type === "heading3";

  return (
    <div
      data-block-id={block.id}
      data-heading-block={isHeading ? "true" : undefined}
      draggable={isAdmin && block.type === "image"}
      onDragStart={(e) => {
        if (!isAdmin || block.type !== "image") return;
        e.dataTransfer.setData("application/x-shanz-block-id", block.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(e) => {
        if (
          isAdmin &&
          e.dataTransfer.types.includes("application/x-shanz-block-id")
        ) {
          e.preventDefault();
          onDragOverBlock(block.id);
        }
      }}
      onDragLeave={() => onDragLeaveBlock(block.id)}
      onDrop={(e) => {
        const draggedId = e.dataTransfer.getData("application/x-shanz-block-id");
        if (!draggedId) return;
        e.preventDefault();
        e.stopPropagation();
        onDropBlock(draggedId, block.id);
      }}
      onDragEnd={onDragEndBlock}
      className={`group/block relative scroll-mt-16 rounded-[6px] transition-colors ${
        isDragOver
          ? "ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-canvas)]"
          : ""
      }`}
    >
      {isAdmin && (
        <BlockToolbar
          block={block}
          index={index}
          totalBlocks={totalBlocks}
          isEditing={isEditing}
          insertMenuOpen={insertMenuOpen}
          autoLayoutOpen={autoLayoutOpen}
          menuRef={menuRef}
          onToggleAutoLayout={() => onToggleAutoLayout(block.id)}
          onCloseAutoLayout={onCloseAutoLayout}
          onApplySmartTableLayout={(preset) =>
            onApplySmartTableLayout(block, preset)
          }
          onToggleInsertMenu={() => onToggleInsertMenu(block.id)}
          onCloseInsertMenu={onCloseInsertMenu}
          onMoveBlock={(dir) => onMoveBlock(index, dir)}
          onDuplicateBlock={() => onDuplicateBlock(index)}
          onDeleteBlock={() => onDeleteBlock(index)}
          onInsertBlockFromCatalog={(actionId) =>
            onInsertBlockFromCatalog(actionId, block.id)
          }
          onOpenAiPaste={
            hasAiPaste && onOpenAiPasteForBlock
              ? () => onOpenAiPasteForBlock(block.id)
              : undefined
          }
        />
      )}

      <BlockRenderer
        block={block}
        index={index}
        blocks={blocks}
        allPages={allPages}
        isAdmin={isAdmin}
        isEditing={isEditing}
        labStepNumber={labStepNumber}
        toolbarRef={toolbarRef}
        mentionMenu={mentionMenu}
        mentionCandidates={mentionCandidates}
        onSetEditingBlockId={onSetEditingBlockId}
        onUpdateBlock={onUpdateBlock}
        onCommitBlocks={onCommitBlocks}
        onFlushPending={onFlushPending}
        onDeleteBlock={onDeleteBlock}
        onSetToggleOpenState={onSetToggleOpenState}
        onSelectPageById={onSelectPageById}
        onTextareaSelect={onTextareaSelect}
        onCloseSelectionToolbar={onCloseSelectionToolbar}
        onSetMentionMenu={onSetMentionMenu}
        onInsertWikiMention={onInsertWikiMention}
        onOpenFilePicker={onOpenFilePicker}
        onAddPhotosFromDrive={(blockId, remainingSlots) =>
          onAddPhotosFromDrive(blockId, remainingSlots)
        }
        onReplacePhotoFromDrive={(blockId, itemId) =>
          onReplacePhotoFromDrive(blockId, itemId)
        }
      />
    </div>
  );
}, areBlockRowEqual);
