import {
  parseBlocksFromPage,
  stripInlineMarkup,
} from "@/lib/markdownSerializer";
import {
  buildDriveImageUrls,
  collectDescendantIds,
  isFolderPage,
  isSectionPage,
  normalizeBlockImages,
} from "@/lib/pageHierarchy";
import {
  isLocalMediaUrl,
  resolveLocalMediaBlob,
} from "@/lib/storage/offlineMediaQueue";
import type { EditorBlock, WorkspacePage } from "@/types/workspace";

export interface PklReportMeta {
  title: string;
  studentName: string;
  studentId: string;
  companyName: string;
  supervisorName: string;
  startDate: string;
  endDate: string;
  includeImages: boolean;
}

export interface PklReportCompileResult {
  blob: Blob;
  filename: string;
  pageCount: number;
  embeddedImages: number;
  skippedImages: number;
}

interface MediaAsset {
  rId: string;
  zipPath: string;
  fileName: string;
  mimeType: "image/png" | "image/jpeg";
  ext: "png" | "jpg";
  bytes: Uint8Array;
  widthEmu: number;
  heightEmu: number;
}

const MAX_DOC_IMAGE_EMU = 5_200_000; // ~5.7 inches printable width

const XML_ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};

function escXml(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[&<>"']/g, (ch) => XML_ESCAPE_MAP[ch] ?? ch);
}

export function formatIndonesianDate(isoOrYmd?: string): string {
  if (!isoOrYmd) return "-";
  const d = new Date(isoOrYmd);
  if (Number.isNaN(d.getTime())) return isoOrYmd;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function filterReportPages(
  allPages: WorkspacePage[],
  options: {
    folderId: string;
    startDate?: string;
    endDate?: string;
  }
): WorkspacePage[] {
  const allowedIds =
    options.folderId && options.folderId !== "all"
      ? new Set<string>([
          options.folderId,
          ...collectDescendantIds(options.folderId, allPages),
        ])
      : null;

  const startYmd = options.startDate?.trim() || "";
  const endYmd = options.endDate?.trim() || "";

  return allPages
    .filter((page) => {
      if (page.deleted_at || isFolderPage(page) || isSectionPage(page)) {
        return false;
      }
      if (allowedIds && !allowedIds.has(page.id)) return false;
      const dateStamp = (page.created_at || page.updated_at || "").slice(0, 10);
      if (startYmd && dateStamp && dateStamp < startYmd) return false;
      if (endYmd && dateStamp && dateStamp > endYmd) return false;
      return true;
    })
    .sort((a, b) => {
      const da = a.created_at || a.updated_at || "";
      const db = b.created_at || b.updated_at || "";
      return da.localeCompare(db) || a.position - b.position;
    });
}

function summarizePageBrief(page: WorkspacePage): string {
  const blocks = parseBlocksFromPage(page);
  for (const block of blocks) {
    const raw =
      block.text ||
      block.summary ||
      block.title ||
      block.mikrotikData?.title ||
      "";
    const clean = stripInlineMarkup(raw).replace(/\s+/g, " ").trim();
    if (clean) {
      return clean.length > 110 ? `${clean.slice(0, 107)}...` : clean;
    }
  }
  const mdFallback = (page.content_md ?? "").replace(/\s+/g, " ").trim();
  if (!mdFallback) return "-";
  return mdFallback.length > 110 ? `${mdFallback.slice(0, 107)}...` : mdFallback;
}

function parsePngDimensions(bytes: Uint8Array): { w: number; h: number } | null {
  if (
    bytes.length >= 24 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const w = view.getUint32(16, false);
    const h = view.getUint32(20, false);
    if (w > 0 && h > 0) return { w, h };
  }
  return null;
}

function parseJpegDimensions(bytes: Uint8Array): { w: number; h: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 8 < bytes.length) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1]!;
    if (marker === 0xd8 || marker === 0xd9) {
      offset += 2;
      continue;
    }
    const len = ((bytes[offset + 2]! << 8) | bytes[offset + 3]!) >>> 0;
    if (len < 2 || offset + 2 + len > bytes.length) break;
    if (
      marker === 0xc0 ||
      marker === 0xc1 ||
      marker === 0xc2 ||
      marker === 0xc3
    ) {
      const h = (bytes[offset + 5]! << 8) | bytes[offset + 6]!;
      const w = (bytes[offset + 7]! << 8) | bytes[offset + 8]!;
      if (w > 0 && h > 0) return { w, h };
      break;
    }
    offset += 2 + len;
  }
  return null;
}

async function normalizeBlobForDocx(blob: Blob): Promise<{
  bytes: Uint8Array;
  mimeType: "image/png" | "image/jpeg";
  ext: "png" | "jpg";
  widthEmu: number;
  heightEmu: number;
} | null> {
  const rawBytes = new Uint8Array(await blob.arrayBuffer());
  const pngDims = parsePngDimensions(rawBytes);
  if (pngDims) {
    const ratio = pngDims.h / Math.max(1, pngDims.w);
    const widthEmu = Math.min(MAX_DOC_IMAGE_EMU, pngDims.w * 9525);
    return {
      bytes: rawBytes,
      mimeType: "image/png",
      ext: "png",
      widthEmu,
      heightEmu: Math.round(widthEmu * ratio),
    };
  }
  const jpgDims = parseJpegDimensions(rawBytes);
  if (jpgDims) {
    const ratio = jpgDims.h / Math.max(1, jpgDims.w);
    const widthEmu = Math.min(MAX_DOC_IMAGE_EMU, jpgDims.w * 9525);
    return {
      bytes: rawBytes,
      mimeType: "image/jpeg",
      ext: "jpg",
      widthEmu,
      heightEmu: Math.round(widthEmu * ratio),
    };
  }

  // Convert WebP or other raster format to JPEG cleanly in browser so Word opens reliably.
  if (typeof document !== "undefined" && typeof createImageBitmap !== "undefined") {
    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(blob);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, bitmap.width, bitmap.height);
      ctx.drawImage(bitmap, 0, 0);
      const jpgBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((out) => resolve(out), "image/jpeg", 0.9)
      );
      if (!jpgBlob) return null;
      const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
      const ratio = bitmap.height / Math.max(1, bitmap.width);
      const widthEmu = Math.min(MAX_DOC_IMAGE_EMU, bitmap.width * 9525);
      return {
        bytes: jpgBytes,
        mimeType: "image/jpeg",
        ext: "jpg",
        widthEmu,
        heightEmu: Math.round(widthEmu * ratio),
      };
    } catch {
      return null;
    } finally {
      bitmap?.close();
    }
  }
  return null;
}

async function fetchImageBlob(
  fileId?: string,
  src?: string
): Promise<Blob | null> {
  if (isLocalMediaUrl(src)) {
    return resolveLocalMediaBlob(src);
  }
  const { primary, fallback } = buildDriveImageUrls(fileId, src);
  const candidates = [primary, fallback].filter(
    (u): u is string => Boolean(u && (u.startsWith("/api/media/") || u.startsWith("https://")))
  );
  for (const url of candidates) {
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(url, {
        credentials: "same-origin",
        signal: controller.signal,
      });
      if (!res.ok) continue;
      const blob = await res.blob();
      if (blob.size > 0 && blob.size <= 15 * 1024 * 1024) {
        return blob;
      }
    } catch {
      // Try next candidate.
    } finally {
      globalThis.clearTimeout(timer);
    }
  }
  return null;
}

function wParagraph(text: string, opts?: { style?: string; bold?: boolean; italic?: boolean; color?: string; sizeHalfPt?: number; spacingAfter?: number; spaceBefore?: number }): string {
  const pPrParts: string[] = [];
  if (opts?.style) pPrParts.push(`<w:pStyle w:val="${opts.style}"/>`);
  if (opts?.spaceBefore !== undefined || opts?.spacingAfter !== undefined) {
    pPrParts.push(
      `<w:spacing${opts?.spaceBefore !== undefined ? ` w:before="${opts.spaceBefore}"` : ""}${opts?.spacingAfter !== undefined ? ` w:after="${opts.spacingAfter}"` : ""}/>`
    );
  }
  const pPr = pPrParts.length ? `<w:pPr>${pPrParts.join("")}</w:pPr>` : "";

  const rPrParts: string[] = [];
  if (opts?.bold) rPrParts.push("<w:b/>");
  if (opts?.italic) rPrParts.push("<w:i/>");
  if (opts?.color) rPrParts.push(`<w:color w:val="${opts.color}"/>`);
  if (opts?.sizeHalfPt) {
    rPrParts.push(`<w:sz w:val="${opts.sizeHalfPt}"/><w:szCs w:val="${opts.sizeHalfPt}"/>`);
  }
  const rPr = rPrParts.length ? `<w:rPr>${rPrParts.join("")}</w:rPr>` : "";
  const lines = text.split("\n");
  const runs = lines
    .map(
      (line, idx) =>
        `${idx > 0 ? "<w:r><w:br/></w:r>" : ""}<w:r>${rPr}<w:t xml:space="preserve">${escXml(line)}</w:t></w:r>`
    )
    .join("");
  return `<w:p>${pPr}${runs}</w:p>`;
}

function wCodeBox(title: string, lines: string[], accentBg = "F6F8FA"): string {
  const allLines = lines.length > 0 ? lines : [""];
  const headerPara = title
    ? wParagraph(title, { bold: true, sizeHalfPt: 18, color: "334155", spacingAfter: 60 })
    : "";
  const codeParas = allLines
    .map(
      (line) =>
        `<w:p><w:pPr><w:spacing w:before="0" w:after="20" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="18"/><w:szCs w:val="18"/><w:color w:val="0F172A"/></w:rPr><w:t xml:space="preserve">${escXml(line)}</w:t></w:r></w:p>`
    )
    .join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/><w:left w:val="single" w:sz="18" w:space="0" w:color="2383E2"/><w:bottom w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/><w:right w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/></w:tblBorders><w:tblCellMar><w:top w:w="100" w:type="dxa"/><w:left w:w="140" w:type="dxa"/><w:bottom w:w="100" w:type="dxa"/><w:right w:w="140" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tr><w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="${accentBg}"/></w:tcPr>${headerPara}${codeParas}</w:tc></w:tr></w:tbl><w:p><w:pPr><w:spacing w:after="80"/></w:pPr></w:p>`;
}

function wGridTable(rows: string[][], hasHeader = true): string {
  if (rows.length === 0) return "";
  const colCount = Math.max(1, ...rows.map((r) => r.length));
  const colW = Math.floor(9000 / colCount);
  const trXml = rows
    .map((row, rIdx) => {
      const isHeader = hasHeader && rIdx === 0;
      const cells = Array.from({ length: colCount }, (_, cIdx) => {
        const val = stripInlineMarkup(row[cIdx] ?? "");
        const shd = isHeader
          ? '<w:shd w:val="clear" w:color="auto" w:fill="E8EEF5"/>'
          : "";
        return `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/>${shd}</w:tcPr>${wParagraph(val, { bold: isHeader, sizeHalfPt: 20, spacingAfter: 20 })}</w:tc>`;
      }).join("");
      return `<w:tr>${cells}</w:tr>`;
    })
    .join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/><w:left w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/><w:right w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/></w:tblBorders><w:tblCellMar><w:top w:w="70" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr>${trXml}</w:tbl><w:p><w:pPr><w:spacing w:after="100"/></w:pPr></w:p>`;
}

function wImageParagraph(asset: MediaAsset, docPrId: number): string {
  return `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="80" w:after="40"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${asset.widthEmu}" cy="${asset.heightEmu}"/><wp:docPr id="${docPrId}" name="${escXml(asset.fileName)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="0" name="${escXml(asset.fileName)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${asset.rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${asset.widthEmu}" cy="${asset.heightEmu}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}

async function renderBlockToDocxXml(
  block: EditorBlock,
  context: {
    includeImages: boolean;
    assets: MediaAsset[];
    nextImageIndex: () => number;
    stats: { embedded: number; skipped: number };
    stepCounters: { lab: number };
    onProgress?: (label: string) => void;
  }
): Promise<string> {
  switch (block.type) {
    case "heading1":
      return wParagraph(stripInlineMarkup(block.text ?? ""), { style: "Heading2", spaceBefore: 160, spacingAfter: 60 });
    case "heading2":
      return wParagraph(stripInlineMarkup(block.text ?? ""), { style: "Heading3", spaceBefore: 120, spacingAfter: 40 });
    case "heading3":
      return wParagraph(stripInlineMarkup(block.text ?? ""), { bold: true, sizeHalfPt: 22, spaceBefore: 100, spacingAfter: 40 });
    case "paragraph": {
      const clean = stripInlineMarkup(block.text ?? "").trim();
      return clean ? wParagraph(clean, { spacingAfter: 80 }) : "";
    }
    case "bulletList":
      return (block.text ?? "")
        .split("\n")
        .filter((l) => l.trim())
        .map((line) => wParagraph(`- ${stripInlineMarkup(line)}`, { spacingAfter: 40 }))
        .join("");
    case "orderedList":
      return (block.text ?? "")
        .split("\n")
        .filter((l) => l.trim())
        .map((line, i) => wParagraph(`${i + 1}. ${stripInlineMarkup(line)}`, { spacingAfter: 40 }))
        .join("");
    case "todo":
      return (block.items ?? [])
        .map((it) =>
          wParagraph(`${it.checked ? "[x]" : "[ ]"} ${stripInlineMarkup(it.text)}`, { spacingAfter: 40 })
        )
        .join("");
    case "quote":
      return wCodeBox("", stripInlineMarkup(block.text ?? "").split("\n"), "F8FAFC");
    case "callout":
      return wCodeBox(
        `Catatan (${(block.calloutTheme ?? "info").toUpperCase()})`,
        stripInlineMarkup(block.text ?? "").split("\n"),
        "EFF6FF"
      );
    case "toggle":
      return [
        wParagraph(stripInlineMarkup(block.summary || "Rincian"), { bold: true, spaceBefore: 80, spacingAfter: 40 }),
        ...(block.text ? [wParagraph(stripInlineMarkup(block.text), { spacingAfter: 80 })] : []),
      ].join("");
    case "codeBlock":
      return wCodeBox(
        block.language ? `Kode (${block.language})` : "Blok Kode",
        (block.code ?? "").split("\n")
      );
    case "asciiArt":
      return wCodeBox(
        block.asciiData?.title || "Diagram / Topologi ASCII",
        (block.asciiData?.content ?? "").split("\n")
      );
    case "mikrotikWinbox": {
      const mk = block.mikrotikData;
      if (!mk) return "";
      const lines: string[] = [];
      if (mk.winboxPath) lines.push(`GUI Path : ${mk.winboxPath}`);
      for (const p of mk.params ?? []) {
        if (p.field || p.value) {
          lines.push(`  - ${p.field}: ${p.value}${p.tab ? ` (${p.tab})` : ""}`);
        }
      }
      if (mk.cliCommand) {
        if (lines.length > 0) lines.push("");
        lines.push("CLI RouterOS:");
        lines.push(...mk.cliCommand.split("\n"));
      }
      return wCodeBox(mk.title || "Konfigurasi MikroTik", lines);
    }
    case "multiPlatformConfig": {
      const p = block.platforms;
      if (!p) return "";
      const lines: string[] = [];
      if (p.mikrotik?.trim()) lines.push("[MikroTik]", ...p.mikrotik.split("\n"), "");
      if (p.cisco?.trim()) lines.push("[Cisco IOS]", ...p.cisco.split("\n"), "");
      if (p.linux?.trim()) lines.push("[Linux]", ...p.linux.split("\n"));
      return wCodeBox("Konfigurasi Multi-Platform", lines);
    }
    case "labStep": {
      context.stepCounters.lab += 1;
      const head = wParagraph(
        `Langkah ${context.stepCounters.lab}: ${stripInlineMarkup(block.title || "Prosedur Lab")}`,
        { bold: true, sizeHalfPt: 22, spaceBefore: 100, spacingAfter: 40 }
      );
      const body = block.text ? wParagraph(stripInlineMarkup(block.text), { spacingAfter: 60 }) : "";
      const cli = block.code ? wCodeBox("Perintah / Verifikasi", block.code.split("\n")) : "";
      return `${head}${body}${cli}`;
    }
    case "diffComparison": {
      const d = block.diffData;
      if (!d) return "";
      return wGridTable(
        [
          [d.wrongTitle || "Sebelum / Salah", d.rightTitle || "Sesudah / Benar"],
          [
            [d.wrongCode, d.wrongNote].filter(Boolean).join("\n"),
            [d.rightCode, d.rightNote].filter(Boolean).join("\n"),
          ],
        ],
        true
      );
    }
    case "diagnosticChecklist": {
      const header = block.diagnosticTitle
        ? wParagraph(block.diagnosticTitle, { bold: true, spaceBefore: 80, spacingAfter: 40 })
        : "";
      const rows = (block.diagnosticSteps ?? []).map((s) => [
        s.layer || "-",
        s.title || "-",
        s.command || "-",
      ]);
      return `${header}${rows.length ? wGridTable([["Layer", "Pemeriksaan", "Perintah"], ...rows], true) : ""}`;
    }
    case "table":
    case "ipTable":
      return wGridTable(block.rows ?? [], true);
    case "image": {
      const imgs = normalizeBlockImages(block);
      if (imgs.length === 0) return "";
      const parts: string[] = [];
      for (const img of imgs) {
        if (!context.includeImages) {
          context.stats.skipped += 1;
          parts.push(
            wParagraph(`[Lampiran Foto: ${img.caption || img.alt || "Dokumentasi"}]`, {
              italic: true,
              color: "64748B",
              spacingAfter: 60,
            })
          );
          continue;
        }
        context.onProgress?.(`Mengambil lampiran foto: ${img.alt || "Gambar"}`);
        const rawBlob = await fetchImageBlob(img.fileId, img.src);
        const normalized = rawBlob ? await normalizeBlobForDocx(rawBlob) : null;
        if (!normalized) {
          context.stats.skipped += 1;
          parts.push(
            wParagraph(
              `[Lampiran Foto tidak tersedia offline: ${img.caption || img.alt || "Gambar"}]`,
              { italic: true, color: "64748B", spacingAfter: 60 }
            )
          );
          continue;
        }
        const imgIdx = context.nextImageIndex();
        const rId = `rIdImg${imgIdx}`;
        const fileName = `img_${imgIdx}.${normalized.ext}`;
        context.assets.push({
          rId,
          zipPath: `word/media/${fileName}`,
          fileName,
          mimeType: normalized.mimeType,
          ext: normalized.ext,
          bytes: normalized.bytes,
          widthEmu: normalized.widthEmu,
          heightEmu: normalized.heightEmu,
        });
        context.stats.embedded += 1;
        parts.push(wImageParagraph(context.assets[context.assets.length - 1]!, imgIdx));
        const cap = img.caption || (!imgs[1] ? block.caption : "");
        if (cap) {
          parts.push(
            wParagraph(stripInlineMarkup(cap), {
              italic: true,
              sizeHalfPt: 18,
              color: "475569",
              spacingAfter: 80,
            })
          );
        }
      }
      if (imgs.length > 1 && block.caption) {
        parts.push(
          wParagraph(stripInlineMarkup(block.caption), {
            italic: true,
            sizeHalfPt: 18,
            color: "475569",
            spacingAfter: 80,
          })
        );
      }
      return parts.join("");
    }
    case "driveAttachment":
    case "bookmark":
    case "video": {
      const label = block.title || block.name || block.caption || block.url || "Lampiran";
      const ref = block.url ? `${label} (${block.url})` : label;
      return wParagraph(`Lampiran: ${ref}`, { italic: true, color: "2563EB", spacingAfter: 60 });
    }
    case "divider":
      return wParagraph("----------------------------------------", { color: "94A3B8", spacingAfter: 60 });
    default:
      return "";
  }
}

// Minimal CRC-32 + PKZIP (STORE) builder for pure client-side .docx generation.
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipBlob(entries: Array<{ name: string; data: Uint8Array }>): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    const size = entry.data.length;

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, entry.data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + size;
  }

  let centralSize = 0;
  for (const part of centralParts) centralSize += part.length;

  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const blobParts: BlobPart[] = [
    ...localParts.map((part) => Uint8Array.from(part).buffer),
    ...centralParts.map((part) => Uint8Array.from(part).buffer),
    Uint8Array.from(endRecord).buffer,
  ];
  return new Blob(blobParts, {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

export async function compilePklDocx(
  pages: WorkspacePage[],
  meta: PklReportMeta,
  onProgress?: (label: string) => void
): Promise<PklReportCompileResult> {
  const assets: MediaAsset[] = [];
  const stats = { embedded: 0, skipped: 0 };
  let imgSeq = 0;
  const nextImageIndex = () => {
    imgSeq += 1;
    return imgSeq;
  };

  const periodeLabel =
    meta.startDate && meta.endDate
      ? `${formatIndonesianDate(meta.startDate)} s.d. ${formatIndonesianDate(meta.endDate)}`
      : formatIndonesianDate(new Date().toISOString());

  const coverMetaRows: string[][] = [
    ["Field", "Keterangan"],
    ["Judul Laporan", meta.title.trim() || "Laporan Praktik Kerja Lapangan (PKL)"],
    ["Nama Penyusun", meta.studentName.trim() || "-"],
    ...(meta.studentId.trim() ? [["NIS / NIM", meta.studentId.trim()]] : []),
    ["Tempat PKL / Instansi", meta.companyName.trim() || "-"],
    ...(meta.supervisorName.trim()
      ? [["Pembimbing", meta.supervisorName.trim()]]
      : []),
    ["Periode Kegiatan", periodeLabel],
    ["Jumlah Catatan", `${pages.length} dokumen`],
    ["Disusun Menggunakan", "CLOUDNOTE Field Compiler"],
  ];

  const logbookRows: string[][] = [
    ["No", "Tanggal", "Kegiatan / Materi", "Ringkasan"],
    ...pages.map((p, idx) => [
      String(idx + 1),
      formatIndonesianDate(p.created_at || p.updated_at),
      p.title || "Tanpa Judul",
      summarizePageBrief(p),
    ]),
  ];

  const chapterChunks: string[] = [];
  for (let i = 0; i < pages.length; i += 1) {
    const page = pages[i]!;
    onProgress?.(`Menyusun bab ${i + 1}/${pages.length}: ${page.title}`);
    const blocks = parseBlocksFromPage(page);
    const stepCounters = { lab: 0 };
    const renderedBlocks: string[] = [];
    for (const block of blocks) {
      renderedBlocks.push(
        await renderBlockToDocxXml(block, {
          includeImages: meta.includeImages,
          assets,
          nextImageIndex,
          stats,
          stepCounters,
          onProgress,
        })
      );
    }

    const chapterHeader = [
      '<w:p><w:r><w:br w:type="page"/></w:r></w:p>',
      wParagraph(`${i + 1}. ${page.title || "Tanpa Judul"}`, {
        style: "Heading1",
        spaceBefore: 0,
        spacingAfter: 40,
      }),
      wParagraph(
        `Tanggal Catatan: ${formatIndonesianDate(page.created_at || page.updated_at)}`,
        { italic: true, sizeHalfPt: 18, color: "64748B", spacingAfter: 120 }
      ),
    ].join("");

    chapterChunks.push(chapterHeader + renderedBlocks.join(""));
  }

  const documentBody = [
    wParagraph(meta.title.trim() || "LAPORAN PRAKTIK KERJA LAPANGAN (PKL)", {
      style: "Title",
      spacingAfter: 120,
    }),
    wParagraph("Dokumentasi Teknis & Logbook Kegiatan Harian", {
      italic: true,
      color: "475569",
      sizeHalfPt: 22,
      spacingAfter: 200,
    }),
    wGridTable(coverMetaRows, true),
    wParagraph("Rekapitulasi Logbook Kegiatan PKL", {
      style: "Heading1",
      spaceBefore: 160,
      spacingAfter: 80,
    }),
    wGridTable(logbookRows, true),
    ...chapterChunks,
  ].join("");

  const encoder = new TextEncoder();
  const hasPng = assets.some((a) => a.ext === "png");
  const hasJpg = assets.some((a) => a.ext === "jpg");

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${hasPng ? '<Default Extension="png" ContentType="image/png"/>' : ""}
  ${hasJpg ? '<Default Extension="jpg" ContentType="image/jpeg"/>' : ""}
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  ${assets
    .map(
      (a) =>
        `<Relationship Id="${a.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${a.fileName}"/>`
    )
    .join("")}
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/><w:color w:val="1E293B"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Title">
    <w:name w:val="Title"/>
    <w:rPr><w:b/><w:sz w:val="36"/><w:color w:val="0F172A"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:rPr><w:b/><w:sz w:val="28"/><w:color w:val="0F172A"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:rPr><w:b/><w:sz w:val="24"/><w:color w:val="1E293B"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading3">
    <w:name w:val="heading 3"/>
    <w:rPr><w:b/><w:sz w:val="22"/><w:color w:val="334155"/></w:rPr>
  </w:style>
</w:styles>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
  <w:body>
    ${documentBody}
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>
  </w:body>
</w:document>`;

  const blob = buildZipBlob([
    { name: "[Content_Types].xml", data: encoder.encode(contentTypesXml) },
    { name: "_rels/.rels", data: encoder.encode(rootRelsXml) },
    { name: "word/_rels/document.xml.rels", data: encoder.encode(docRelsXml) },
    { name: "word/styles.xml", data: encoder.encode(stylesXml) },
    { name: "word/document.xml", data: encoder.encode(documentXml) },
    ...assets.map((a) => ({ name: a.zipPath, data: a.bytes })),
  ]);

  const slugName = (meta.studentName || "CLOUDNOTE")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return {
    blob,
    filename: `laporan-pkl-${slugName || "cloudnote"}.docx`,
    pageCount: pages.length,
    embeddedImages: stats.embedded,
    skippedImages: stats.skipped,
  };
}
