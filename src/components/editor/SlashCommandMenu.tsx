"use client";

import type { Editor } from "@tiptap/react";
import {
  CheckSquare,
  ChevronRight,
  Code2,
  FilePlus2,
  GitBranch,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Lightbulb,
  Link2,
  List,
  ListOrdered,
  Minus,
  Paperclip,
  Pilcrow,
  Table2,
  type LucideIcon,
} from "lucide-react";

export interface SlashCommandItem {
  id: string;
  label: string;
  description: string;
  keywords: string[];
  Icon: LucideIcon;
  action: (editor: Editor, range: { from: number; to: number }) => void;
}

function makeTableNode() {
  const emptyCell = (isHeader = false) => ({
    type: isHeader ? "tableHeader" : "tableCell",
    content: [{ type: "paragraph" }],
  });
  return {
    type: "table",
    content: [
      { type: "tableRow", content: [emptyCell(true), emptyCell(true), emptyCell(true)] },
      { type: "tableRow", content: [emptyCell(), emptyCell(), emptyCell()] },
      { type: "tableRow", content: [emptyCell(), emptyCell(), emptyCell()] },
    ],
  };
}

function replaceEmptyParagraphOrInsert(
  editor: Editor,
  range: { from: number; to: number },
  content: Record<string, unknown>
) {
  if (range.from !== range.to) {
    editor.chain().focus().deleteRange(range).run();
  }

  const { doc, tr, selection } = editor.state;
  const isSingleEmpty =
    doc.childCount === 1 &&
    doc.firstChild?.type.name === "paragraph" &&
    doc.firstChild.content.size === 0;

  if (isSingleEmpty) {
    editor
      .chain()
      .setContent({ type: "doc", content: [content] })
      .focus("end")
      .run();
    return;
  }

  const { $from } = selection;
  if (
    $from.depth === 1 &&
    $from.parent.type.name === "paragraph" &&
    $from.parent.content.size === 0
  ) {
    const pmNode = editor.schema.nodeFromJSON(content);
    editor.view.dispatch(
      tr.replaceWith($from.before(1), $from.after(1), pmNode).scrollIntoView()
    );
    editor.view.focus();
    return;
  }

  editor.chain().focus().insertContent(content).run();
}

export const SLASH_COMMANDS: SlashCommandItem[] = [
  {
    id: "paragraph",
    label: "Teks / Paragraf",
    description: "Paragraf teks biasa",
    keywords: ["teks", "paragraf", "text", "paragraph"],
    Icon: Pilcrow,
    action: (editor, range) =>
      replaceEmptyParagraphOrInsert(editor, range, { type: "paragraph" }),
  },
  {
    id: "h1",
    label: "Heading 1",
    description: "Judul utama bagian besar",
    keywords: ["h1", "heading", "judul"],
    Icon: Heading1,
    action: (editor, range) =>
      replaceEmptyParagraphOrInsert(editor, range, {
        type: "heading",
        attrs: { level: 1 },
      }),
  },
  {
    id: "h2",
    label: "Heading 2",
    description: "Subjudul bagian",
    keywords: ["h2", "heading", "subjudul"],
    Icon: Heading2,
    action: (editor, range) =>
      replaceEmptyParagraphOrInsert(editor, range, {
        type: "heading",
        attrs: { level: 2 },
      }),
  },
  {
    id: "h3",
    label: "Heading 3",
    description: "Judul kecil",
    keywords: ["h3", "heading", "judul"],
    Icon: Heading3,
    action: (editor, range) =>
      replaceEmptyParagraphOrInsert(editor, range, {
        type: "heading",
        attrs: { level: 3 },
      }),
  },
  {
    id: "bullet",
    label: "Daftar Poin",
    description: "Daftar berpoin sederhana",
    keywords: ["bullet", "poin", "list"],
    Icon: List,
    action: (editor, range) =>
      replaceEmptyParagraphOrInsert(editor, range, {
        type: "bulletList",
        content: [{ type: "listItem", content: [{ type: "paragraph" }] }],
      }),
  },
  {
    id: "ordered",
    label: "Daftar Bernomor",
    description: "Daftar urut bernomor",
    keywords: ["number", "nomor", "ordered"],
    Icon: ListOrdered,
    action: (editor, range) =>
      replaceEmptyParagraphOrInsert(editor, range, {
        type: "orderedList",
        content: [{ type: "listItem", content: [{ type: "paragraph" }] }],
      }),
  },
  {
    id: "todo",
    label: "Daftar Tugas",
    description: "Checklist tugas yang bisa dicentang",
    keywords: ["todo", "tugas", "checklist"],
    Icon: CheckSquare,
    action: (editor, range) =>
      replaceEmptyParagraphOrInsert(editor, range, {
        type: "taskList",
        content: [
          {
            type: "taskItem",
            attrs: { checked: false },
            content: [{ type: "paragraph" }],
          },
        ],
      }),
  },
  {
    id: "toggle",
    label: "Daftar Lipat",
    description: "Blok lipat untuk meringkas penjelasan panjang",
    keywords: ["toggle", "lipat", "details"],
    Icon: ChevronRight,
    action: (editor, range) =>
      replaceEmptyParagraphOrInsert(editor, range, {
        type: "toggleBlock",
        attrs: { summary: "Ringkasan bagian", open: true },
        content: [{ type: "paragraph" }],
      }),
  },
  {
    id: "callout",
    label: "Kotak Sorotan",
    description: "Kotak catatan penting dengan ikon",
    keywords: ["callout", "sorotan", "info", "catatan"],
    Icon: Lightbulb,
    action: (editor, range) =>
      replaceEmptyParagraphOrInsert(editor, range, {
        type: "calloutBlock",
        attrs: { icon: "info" },
        content: [{ type: "paragraph" }],
      }),
  },
  {
    id: "code",
    label: "Blok Kode",
    description: "Potongan kode dengan tombol salin",
    keywords: ["code", "kode", "pre"],
    Icon: Code2,
    action: (editor, range) =>
      replaceEmptyParagraphOrInsert(editor, range, {
        type: "codeBlock",
        attrs: { language: "" },
      }),
  },
  {
    id: "diagram",
    label: "Diagram Flowchart",
    description: "Diagram visual Mermaid (flowchart, arsitektur, alur)",
    keywords: ["diagram", "mermaid", "flowchart", "bagan", "alur"],
    Icon: GitBranch,
    action: (editor, range) =>
      replaceEmptyParagraphOrInsert(editor, range, {
        type: "codeBlock",
        attrs: { language: "mermaid" },
        content: [
          {
            type: "text",
            text: "graph TD\n  A[Mulai] --> B[Proses]\n  B --> C[Selesai]",
          },
        ],
      }),
  },
  {
    id: "table",
    label: "Tabel",
    description: "Tabel terstruktur dengan kolom dan baris",
    keywords: ["tabel", "table", "grid"],
    Icon: Table2,
    action: (editor, range) =>
      replaceEmptyParagraphOrInsert(editor, range, makeTableNode()),
  },
  {
    id: "divider",
    label: "Garis Pemisah",
    description: "Pemisah antar bagian materi",
    keywords: ["divider", "garis", "hr"],
    Icon: Minus,
    action: (editor, range) =>
      replaceEmptyParagraphOrInsert(editor, range, { type: "horizontalRule" }),
  },
  {
    id: "subpage",
    label: "File Materi Baru",
    description: "Buat file materi baru di dalam folder dan sisipkan tautannya",
    keywords: ["materi", "subhalaman", "subpage", "page", "halaman"],
    Icon: FilePlus2,
    action: (editor, range) => {
      editor.chain().focus().deleteRange(range).run();
      window.dispatchEvent(new CustomEvent("shanz:create-inline-subpage"));
    },
  },
  {
    id: "backlinks",
    label: "Halaman Terhubung",
    description: "Tampilkan daftar halaman yang menautkan halaman ini",
    keywords: ["terhubung", "backlinks", "tautan", "link"],
    Icon: Link2,
    action: (editor, range) =>
      replaceEmptyParagraphOrInsert(editor, range, { type: "backlinksBlock" }),
  },
  {
    id: "drive-image",
    label: "Gambar",
    description: "Unggah foto atau gambar ke Google Drive 5 TB",
    keywords: ["gambar", "image", "foto", "drive", "upload"],
    Icon: ImagePlus,
    action: (editor, range) => {
      editor.chain().focus().deleteRange(range).run();
      window.dispatchEvent(
        new CustomEvent("shanz:open-drive-upload", { detail: { mode: "image" } })
      );
    },
  },
  {
    id: "drive-attachment",
    label: "Lampiran File",
    description: "Unggah dokumen PDF, Office, teks, atau arsip ke Drive",
    keywords: ["lampiran", "file", "pdf", "dokumen", "zip", "drive"],
    Icon: Paperclip,
    action: (editor, range) => {
      editor.chain().focus().deleteRange(range).run();
      window.dispatchEvent(
        new CustomEvent("shanz:open-drive-upload", { detail: { mode: "all" } })
      );
    },
  },
];

interface SlashCommandMenuProps {
  items: SlashCommandItem[];
  selectedIndex: number;
  position: { top: number; left: number };
  onSelect: (item: SlashCommandItem) => void;
}

export function SlashCommandMenu({
  items,
  selectedIndex,
  position,
  onSelect,
}: SlashCommandMenuProps) {
  return (
    <div
      role="listbox"
      aria-label="Menu sisipkan blok"
      style={
        {
          "--slash-top": `${position.top}px`,
          "--slash-left": `${Math.max(8, position.left)}px`,
        } as React.CSSProperties
      }
      className="pb-safe fixed inset-x-0 bottom-0 z-50 flex max-h-[60dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 shadow-2xl sm:absolute sm:inset-auto sm:z-40 sm:max-h-none sm:w-72 sm:max-w-[calc(100vw-2rem)] sm:rounded-[10px] sm:border sm:p-1.5 sm:shadow-lg sm:[left:var(--slash-left)] sm:[top:var(--slash-top)]"
    >
      {items.length === 0 ? (
        <p className="px-3 py-2 text-xs text-[var(--text-secondary)]">
          Tidak ada blok yang cocok.
        </p>
      ) : (
        <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto sm:max-h-72">
          {items.map((item, idx) => {
            const Icon = item.Icon;
            const active = idx === selectedIndex;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    onSelect(item);
                  }}
                  className={`flex min-h-[40px] w-full items-center gap-2.5 rounded-[6px] px-2.5 py-1.5 text-left transition-colors ${
                    active
                      ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
                      : "text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                  }`}
                >
                  <Icon
                    className="h-4 w-4 shrink-0 text-[var(--accent)]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{item.label}</span>
                    <span className="block truncate text-xs text-[var(--text-secondary)]">
                      {item.description}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
