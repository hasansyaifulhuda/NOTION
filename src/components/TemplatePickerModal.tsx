"use client";

import { useEffect } from "react";
import {
  BookOpen,
  Calendar,
  FileText,
  FolderKanban,
  X,
  type LucideIcon,
} from "lucide-react";
import type { TiptapDocument } from "@/types/workspace";

export interface PageTemplate {
  id: string;
  label: string;
  description: string;
  defaultTitle: string;
  icon: string;
  Icon: LucideIcon;
  buildDoc: () => TiptapDocument;
  plainText: string;
}

export const PAGE_TEMPLATES: PageTemplate[] = [
  {
    id: "blank",
    label: "Halaman Kosong",
    description: "Mulai menulis dari kanvas bersih tanpa kerangka.",
    defaultTitle: "Halaman Baru",
    icon: "lucide:FileText",
    Icon: FileText,
    buildDoc: () => ({ type: "doc", content: [{ type: "paragraph" }] }),
    plainText: "",
  },
  {
    id: "journal",
    label: "Jurnal Harian",
    description: "Catatan harian dengan fokus utama, ringkasan, dan refleksi.",
    defaultTitle: `Jurnal ${new Date().toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    })}`,
    icon: "lucide:Calendar",
    Icon: Calendar,
    buildDoc: () => ({
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Fokus Hari Ini" }] },
        {
          type: "taskList",
          content: [
            {
              type: "taskItem",
              attrs: { checked: false },
              content: [{ type: "paragraph", content: [{ type: "text", text: "Prioritas utama..." }] }],
            },
          ],
        },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Catatan & Kejadian" }] },
        { type: "paragraph" },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Refleksi Singkat" }] },
        { type: "paragraph" },
      ],
    }),
    plainText: "Fokus Hari Ini\nPrioritas utama...\nCatatan & Kejadian\nRefleksi Singkat",
  },
  {
    id: "study-meeting",
    label: "Catatan Belajar / Rapat",
    description: "Struktur topik, ringkasan materi, dan daftar tindak lanjut.",
    defaultTitle: "Catatan Rapat & Belajar",
    icon: "lucide:BookOpen",
    Icon: BookOpen,
    buildDoc: () => ({
      type: "doc",
      content: [
        {
          type: "calloutBlock",
          attrs: { icon: "info" },
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Topik & Tanggal: ..." }],
            },
          ],
        },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Ringkasan Materi" }] },
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [{ type: "paragraph", content: [{ type: "text", text: "Poin penting pertama" }] }],
            },
          ],
        },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Tindak Lanjut" }] },
        {
          type: "taskList",
          content: [
            {
              type: "taskItem",
              attrs: { checked: false },
              content: [{ type: "paragraph", content: [{ type: "text", text: "Langkah berikutnya..." }] }],
            },
          ],
        },
      ],
    }),
    plainText: "Topik & Tanggal: ...\nRingkasan Materi\nPoin penting pertama\nTindak Lanjut\nLangkah berikutnya...",
  },
  {
    id: "project-tracker",
    label: "Pelacak Proyek",
    description: "Tujuan proyek, kotak sorotan target, dan daftar tugas.",
    defaultTitle: "Pelacak Proyek Baru",
    icon: "lucide:Layers",
    Icon: FolderKanban,
    buildDoc: () => ({
      type: "doc",
      meta: { view_mode: "kanban", kanban_status: "doing" },
      content: [
        {
          type: "calloutBlock",
          attrs: { icon: "lightbulb" },
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "Ringkasan tujuan proyek dan tenggat..." }],
            },
          ],
        },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Target & Kriteria Selesai" }] },
        { type: "paragraph" },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Daftar Tugas" }] },
        {
          type: "taskList",
          content: [
            {
              type: "taskItem",
              attrs: { checked: false },
              content: [{ type: "paragraph", content: [{ type: "text", text: "Riset awal" }] }],
            },
            {
              type: "taskItem",
              attrs: { checked: false },
              content: [{ type: "paragraph", content: [{ type: "text", text: "Eksekusi inti" }] }],
            },
          ],
        },
      ],
    }),
    plainText: "Ringkasan tujuan proyek dan tenggat...\nTarget & Kriteria Selesai\nDaftar Tugas\nRiset awal\nEksekusi inti",
  },
];

interface TemplatePickerModalProps {
  open: boolean;
  onSelect: (template: PageTemplate) => void;
  onClose: () => void;
}

export function TemplatePickerModal({
  open,
  onSelect,
  onClose,
}: TemplatePickerModalProps) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="template-picker-title"
        className="pb-safe max-h-[90dvh] w-full max-w-full overflow-y-auto rounded-t-2xl border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-5 shadow-lg sm:max-w-lg sm:rounded-[10px] sm:border sm:p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="template-picker-title"
              className="font-editorial text-xl font-medium text-[var(--text-primary)]"
            >
              Pilih Template Halaman
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Buat halaman baru secara instan dengan struktur siap pakai.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pemilih template"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {PAGE_TEMPLATES.map((tpl) => {
            const Icon = tpl.Icon;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  onSelect(tpl);
                  onClose();
                }}
                className="flex flex-col items-start rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left transition-colors hover:border-[var(--accent)] hover:bg-[var(--bg-hover)]"
              >
                <Icon
                  className="h-5 w-5 text-[var(--accent)]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="mt-2.5 text-sm font-medium text-[var(--text-primary)]">
                  {tpl.label}
                </span>
                <span className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {tpl.description}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
