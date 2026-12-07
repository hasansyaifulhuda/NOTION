"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  Download,
  FileText,
  Folder,
  Loader2,
  Printer,
  X,
} from "lucide-react";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { parseBlocksFromPage, stripInlineMarkup } from "@/lib/markdownSerializer";
import { buildDriveImageUrls, isFolderPage, normalizeBlockImages } from "@/lib/pageHierarchy";
import {
  compilePklDocx,
  filterReportPages,
  formatIndonesianDate,
  type PklReportMeta,
} from "@/lib/reportCompiler";
import type { EditorBlock, WorkspacePage } from "@/types/workspace";

interface PklReportModalProps {
  open: boolean;
  pages: WorkspacePage[];
  activeFolderId?: string | null;
  onHydratePage: (id: string) => Promise<WorkspacePage | null>;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

function renderBlockPrintPreview(block: EditorBlock): React.ReactNode {
  switch (block.type) {
    case "heading1":
      return (
        <h3 className="mt-4 text-base font-bold text-slate-900">
          {stripInlineMarkup(block.text ?? "")}
        </h3>
      );
    case "heading2":
      return (
        <h4 className="mt-3 text-sm font-semibold text-slate-800">
          {stripInlineMarkup(block.text ?? "")}
        </h4>
      );
    case "heading3":
      return (
        <h5 className="mt-2.5 text-sm font-medium text-slate-800">
          {stripInlineMarkup(block.text ?? "")}
        </h5>
      );
    case "paragraph":
      return block.text?.trim() ? (
        <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
          {stripInlineMarkup(block.text)}
        </p>
      ) : null;
    case "bulletList":
      return (
        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-slate-800">
          {(block.text ?? "")
            .split("\n")
            .filter((l) => l.trim())
            .map((line, i) => (
              <li key={i}>{stripInlineMarkup(line)}</li>
            ))}
        </ul>
      );
    case "orderedList":
      return (
        <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-sm text-slate-800">
          {(block.text ?? "")
            .split("\n")
            .filter((l) => l.trim())
            .map((line, i) => (
              <li key={i}>{stripInlineMarkup(line)}</li>
            ))}
        </ol>
      );
    case "todo":
      return (
        <ul className="mt-1.5 space-y-1 text-sm text-slate-800">
          {(block.items ?? []).map((it) => (
            <li key={it.id} className="font-mono text-xs">
              {it.checked ? "[x]" : "[ ]"}{" "}
              <span className="font-sans text-sm">{stripInlineMarkup(it.text)}</span>
            </li>
          ))}
        </ul>
      );
    case "callout":
    case "quote":
      return (
        <blockquote className="mt-2 border-l-4 border-blue-600 bg-slate-50 px-3 py-2 text-sm text-slate-800">
          {stripInlineMarkup(block.text ?? "")}
        </blockquote>
      );
    case "codeBlock":
      return (
        <pre className="mt-2 overflow-x-auto rounded border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-900">
          {block.code ?? ""}
        </pre>
      );
    case "mikrotikWinbox": {
      const mk = block.mikrotikData;
      if (!mk) return null;
      return (
        <div className="mt-2 rounded border border-slate-300 bg-slate-50 p-3 text-xs text-slate-900">
          <p className="font-semibold">{mk.title || "Konfigurasi MikroTik"}</p>
          {mk.winboxPath && <p className="mt-1 text-slate-600">GUI: {mk.winboxPath}</p>}
          {mk.cliCommand && (
            <pre className="mt-2 whitespace-pre-wrap font-mono text-xs">{mk.cliCommand}</pre>
          )}
        </div>
      );
    }
    case "table":
    case "ipTable": {
      const rows = block.rows ?? [];
      if (rows.length === 0) return null;
      return (
        <table className="mt-2 w-full border-collapse text-left text-xs">
          <thead>
            <tr>
              {rows[0]!.map((cell, idx) => (
                <th
                  key={idx}
                  className="border border-slate-400 bg-slate-100 px-2 py-1 font-semibold text-slate-900"
                >
                  {stripInlineMarkup(cell)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(1).map((row, rIdx) => (
              <tr key={rIdx}>
                {row.map((cell, cIdx) => (
                  <td key={cIdx} className="border border-slate-300 px-2 py-1 text-slate-800">
                    {stripInlineMarkup(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    case "image": {
      const imgs = normalizeBlockImages(block);
      return (
        <div className="mt-2 space-y-2">
          {imgs.map((img) => {
            const url = buildDriveImageUrls(img.fileId, img.src).primary;
            if (!url || url.startsWith("local-media://")) {
              return (
                <p key={img.id} className="text-xs italic text-slate-500">
                  [Lampiran Foto: {img.caption || img.alt || "Dokumentasi"}]
                </p>
              );
            }
            return (
              <figure key={img.id} className="my-2 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt={img.alt || "Dokumentasi PKL"}
                  className="mx-auto max-h-[340px] max-w-full rounded border border-slate-200 object-contain"
                />
                {(img.caption || block.caption) && (
                  <figcaption className="mt-1 text-xs italic text-slate-600">
                    {img.caption || block.caption}
                  </figcaption>
                )}
              </figure>
            );
          })}
        </div>
      );
    }
    default:
      return null;
  }
}

export function PklReportModal({
  open,
  pages,
  activeFolderId,
  onHydratePage,
  onNotify,
  onClose,
}: PklReportModalProps) {
  const [title, setTitle] = useState("Laporan Praktik Kerja Lapangan (PKL)");
  const [studentName, setStudentName] = useState("");
  const [studentId, setStudentId] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [supervisorName, setSupervisorName] = useState("");
  const [folderId, setFolderId] = useState<string>(activeFolderId || "all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [includeImages, setIncludeImages] = useState(true);
  const [workingLabel, setWorkingLabel] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [printPages, setPrintPages] = useState<WorkspacePage[] | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const busy = workingLabel !== null;

  useDialogFocus({
    open,
    containerRef: dialogRef,
    onClose,
    closeOnEscape: !busy,
  });

  useEffect(() => {
    if (!open) return;
    setFolderId(activeFolderId || "all");
    setErrorMsg(null);
  }, [open, activeFolderId]);

  const folderOptions = useMemo(
    () =>
      pages
        .filter((p) => !p.deleted_at && isFolderPage(p))
        .sort((a, b) => a.title.localeCompare(b.title)),
    [pages]
  );

  const matchedPages = useMemo(
    () => filterReportPages(pages, { folderId, startDate, endDate }),
    [pages, folderId, startDate, endDate]
  );

  async function hydrateSelectedPages(): Promise<WorkspacePage[]> {
    const out: WorkspacePage[] = [];
    for (let i = 0; i < matchedPages.length; i += 1) {
      const p = matchedPages[i]!;
      setWorkingLabel(`Mengunduh catatan ${i + 1}/${matchedPages.length}...`);
      const hydrated =
        p.content_loaded === false ? (await onHydratePage(p.id)) ?? p : p;
      out.push(hydrated);
    }
    return out;
  }

  async function handleExportDocx() {
    if (matchedPages.length === 0 || busy) return;
    setErrorMsg(null);
    try {
      const hydrated = await hydrateSelectedPages();
      const meta: PklReportMeta = {
        title,
        studentName,
        studentId,
        companyName,
        supervisorName,
        startDate,
        endDate,
        includeImages,
      };
      const result = await compilePklDocx(hydrated, meta, (label) =>
        setWorkingLabel(label)
      );
      const url = URL.createObjectURL(result.blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = result.filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
      onNotify(
        `Laporan "${result.filename}" (${result.pageCount} catatan, ${result.embeddedImages} foto) berhasil dibuat.`
      );
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : "Gagal menyusun file .docx."
      );
    } finally {
      setWorkingLabel(null);
    }
  }

  async function handlePrintPdf() {
    if (matchedPages.length === 0 || busy) return;
    setErrorMsg(null);
    try {
      const hydrated = await hydrateSelectedPages();
      setPrintPages(hydrated);
      document.body.classList.add("pkl-printing");
      window.setTimeout(() => {
        window.print();
        document.body.classList.remove("pkl-printing");
        setPrintPages(null);
        setWorkingLabel(null);
      }, 250);
    } catch (error) {
      document.body.classList.remove("pkl-printing");
      setWorkingLabel(null);
      setErrorMsg(
        error instanceof Error ? error.message : "Gagal menyiapkan tampilan cetak."
      );
    }
  }

  if (!open) return null;

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pkl-report-title"
        onClick={() => !busy && onClose()}
        className="print-hidden fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs sm:p-5"
      >
        <div
          ref={dialogRef}
          onClick={(e) => e.stopPropagation()}
          className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] shadow-2xl"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-2.5">
              <FileText className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
              <h2
                id="pkl-report-title"
                className="text-sm font-semibold text-[var(--text-primary)] sm:text-base"
              >
                Ekspor Laporan PKL (.docx / PDF)
              </h2>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              aria-label="Tutup modal ekspor laporan"
              className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-40"
            >
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Kompilasi dilakukan 100% di perangkat Anda menjadi dokumen Word (.docx)
              dengan halaman sampul, rekap logbook kronologis, blok konfigurasi MikroTik,
              tabel, serta lampiran foto.
            </p>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-[8px] border border-[var(--danger)] bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger)]"
              >
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="pkl-title"
                  className="mb-1 block text-xs font-medium text-[var(--text-primary)]"
                >
                  Judul Laporan
                </label>
                <input
                  id="pkl-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="min-h-[38px] w-full rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor="pkl-student-name"
                  className="mb-1 block text-xs font-medium text-[var(--text-primary)]"
                >
                  Nama Siswa / Mahasiswa
                </label>
                <input
                  id="pkl-student-name"
                  type="text"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="cth: Ahmad Shanz"
                  className="min-h-[38px] w-full rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor="pkl-student-id"
                  className="mb-1 block text-xs font-medium text-[var(--text-primary)]"
                >
                  NIS / NIM (Opsional)
                </label>
                <input
                  id="pkl-student-id"
                  type="text"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  placeholder="cth: 2210441001"
                  className="min-h-[38px] w-full rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor="pkl-company"
                  className="mb-1 block text-xs font-medium text-[var(--text-primary)]"
                >
                  Tempat PKL / Instansi
                </label>
                <input
                  id="pkl-company"
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="cth: PT Jaringan Nusantara"
                  className="min-h-[38px] w-full rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor="pkl-supervisor"
                  className="mb-1 block text-xs font-medium text-[var(--text-primary)]"
                >
                  Pembimbing Lapangan (Opsional)
                </label>
                <input
                  id="pkl-supervisor"
                  type="text"
                  value={supervisorName}
                  onChange={(e) => setSupervisorName(e.target.value)}
                  placeholder="Nama pembimbing"
                  className="min-h-[38px] w-full rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="pkl-folder"
                  className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]"
                >
                  <Folder className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                  <span>Folder Sumber Catatan</span>
                </label>
                <select
                  id="pkl-folder"
                  value={folderId}
                  onChange={(e) => setFolderId(e.target.value)}
                  className="min-h-[38px] w-full rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                >
                  <option value="all">Semua Folder Aktif</option>
                  {folderOptions.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="pkl-start-date"
                  className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]"
                >
                  <Calendar className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
                  <span>Tanggal Mulai</span>
                </label>
                <input
                  id="pkl-start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="min-h-[38px] w-full rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor="pkl-end-date"
                  className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]"
                >
                  <Calendar className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
                  <span>Tanggal Selesai</span>
                </label>
                <input
                  id="pkl-end-date"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="min-h-[38px] w-full rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 px-3 py-2.5 text-xs text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={includeImages}
                onChange={(e) => setIncludeImages(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              <span>Sertakan gambar dokumentasi di dalam dokumen (.docx)</span>
            </label>

            <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 p-3">
              <p className="text-xs font-medium text-[var(--text-primary)]">
                Ringkasan Materi Terpilih: {matchedPages.length} catatan
              </p>
              {matchedPages.length === 0 ? (
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Tidak ada catatan yang cocok pada folder atau rentang tanggal ini.
                </p>
              ) : (
                <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto text-xs text-[var(--text-secondary)]">
                  {matchedPages.map((p, idx) => (
                    <li key={p.id} className="flex items-center justify-between gap-2">
                      <span className="truncate">
                        {idx + 1}. {p.title || "Tanpa Judul"}
                      </span>
                      <span className="shrink-0 font-code text-[11px]">
                        {formatIndonesianDate(p.created_at || p.updated_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/60 px-4 py-3 sm:px-5">
            {workingLabel ? (
              <span className="inline-flex items-center gap-2 text-xs text-[var(--accent)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
                <span className="max-w-[240px] truncate">{workingLabel}</span>
              </span>
            ) : (
              <span className="text-[11px] text-[var(--text-secondary)]">
                Urutan otomatis disusun kronologis
              </span>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy || matchedPages.length === 0}
                onClick={() => void handlePrintPdf()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-45"
              >
                <Printer className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Cetak / PDF</span>
              </button>
              <button
                type="button"
                disabled={busy || matchedPages.length === 0}
                onClick={() => void handleExportDocx()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[6px] bg-[var(--accent)] px-3.5 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-45"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Unduh .DOCX</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {printPages && (
        <section className="pkl-print-only hidden bg-white p-6 text-slate-900">
          <h1 className="text-2xl font-bold">{title}</h1>
          <table className="mt-4 w-full border-collapse text-xs">
            <tbody>
              <tr>
                <td className="border border-slate-300 bg-slate-100 px-3 py-1.5 font-semibold">
                  Nama Penyusun
                </td>
                <td className="border border-slate-300 px-3 py-1.5">
                  {studentName || "-"}{studentId ? ` (${studentId})` : ""}
                </td>
              </tr>
              <tr>
                <td className="border border-slate-300 bg-slate-100 px-3 py-1.5 font-semibold">
                  Tempat PKL
                </td>
                <td className="border border-slate-300 px-3 py-1.5">{companyName || "-"}</td>
              </tr>
              <tr>
                <td className="border border-slate-300 bg-slate-100 px-3 py-1.5 font-semibold">
                  Periode
                </td>
                <td className="border border-slate-300 px-3 py-1.5">
                  {startDate && endDate
                    ? `${formatIndonesianDate(startDate)} s.d. ${formatIndonesianDate(endDate)}`
                    : formatIndonesianDate(new Date().toISOString())}
                </td>
              </tr>
            </tbody>
          </table>

          {printPages.map((page, idx) => (
            <div key={page.id} className="mt-6 break-before-page">
              <h2 className="border-b border-slate-300 pb-1 text-lg font-bold">
                {idx + 1}. {page.title}
              </h2>
              <p className="mt-1 text-xs italic text-slate-600">
                Tanggal: {formatIndonesianDate(page.created_at || page.updated_at)}
              </p>
              <div className="mt-3">
                {parseBlocksFromPage(page).map((block) => (
                  <div key={block.id}>{renderBlockPrintPreview(block)}</div>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}
    </>
  );
}
