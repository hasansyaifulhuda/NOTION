"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ImagePlus,
  Link2,
  Maximize2,
  RefreshCw,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  buildDriveImageUrls,
  extractDriveFileId,
  normalizeBlockImages,
} from "@/lib/blocks";
import { sanitizeImageUrl } from "@/lib/sanitize";
import type {
  EditorBlock,
  ImageBlockItem,
  ImageGridMode,
  ImageVerticalAlign,
} from "@/types/workspace";

const MAX_PHOTOS = 4;
const DEFAULT_ROW_HEIGHT = 220;
const MIN_ROW_HEIGHT = 140;
const MAX_ROW_HEIGHT = 420;
const DEFAULT_ASPECT_RATIO = 1.5;

const WIDTH_PRESETS: Array<{ label: string; value: number }> = [
  { label: "S 35%", value: 35 },
  { label: "M 50%", value: 50 },
  { label: "L 75%", value: 75 },
  { label: "Full", value: 100 },
];

const GRID_OPTIONS: Array<{ value: ImageGridMode; label: string }> = [
  { value: "auto", label: "Sejajar Rata Tinggi" },
  { value: "1", label: "1 Kolom" },
  { value: "2", label: "2 Kolom" },
  { value: "3", label: "3 Kolom" },
  { value: "4", label: "4 Kolom" },
];

function parseWidthPct(raw?: string): number {
  const m = (raw ?? "100%").match(/^(\d+(?:\.\d+)?)%$/);
  if (!m) return 100;
  return Math.max(25, Math.min(100, Math.round(Number(m[1]))));
}

function clampRowHeight(raw?: number): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return DEFAULT_ROW_HEIGHT;
  return Math.max(MIN_ROW_HEIGHT, Math.min(MAX_ROW_HEIGHT, Math.round(raw)));
}

function clampAspectRatio(width: number, height: number): number {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return DEFAULT_ASPECT_RATIO;
  }
  return Math.max(0.25, Math.min(4.5, width / height));
}

function getGridColumnsClass(mode: ImageGridMode): string {
  if (mode === "1") return "grid-cols-1";
  if (mode === "2") return "grid-cols-1 sm:grid-cols-2";
  if (mode === "3") return "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3";
  return "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4";
}

interface PhotoCardProps {
  item: ImageBlockItem;
  index: number;
  total: number;
  isAdmin: boolean;
  isMulti: boolean;
  isJustified: boolean;
  rowHeight: number;
  align: "left" | "center" | "right";
  blockWidthPct: number;
  onOpenLightbox: () => void;
  onUpdateItem: (patch: Partial<ImageBlockItem>) => void;
  onLiveSingleWidth: (pct: number | null) => void;
  onResizeSingleWidth: (nextPct: number) => void;
  onReplaceItem: () => void;
  onMoveItem: (dir: -1 | 1) => void;
  onDeleteItem: () => void;
}

function PhotoCard({
  item,
  index,
  total,
  isAdmin,
  isMulti,
  isJustified,
  rowHeight,
  align,
  blockWidthPct,
  onOpenLightbox,
  onUpdateItem,
  onLiveSingleWidth,
  onResizeSingleWidth,
  onReplaceItem,
  onMoveItem,
  onDeleteItem,
}: PhotoCardProps) {
  const { primary, fallback } = buildDriveImageUrls(item.fileId, item.src);
  const [imgSrc, setImgSrc] = useState(primary);
  const [usedFallback, setUsedFallback] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [aspectRatio, setAspectRatio] = useState(DEFAULT_ASPECT_RATIO);
  const [livePct, setLivePct] = useState<number | null>(null);

  const cellRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setImgSrc(primary);
    setUsedFallback(false);
    setLoaded(false);
    setLoadError(false);
    setAspectRatio(DEFAULT_ASPECT_RATIO);
  }, [primary, retryCount]);

  useEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      setAspectRatio(clampAspectRatio(img.naturalWidth, img.naturalHeight));
      setLoaded(true);
    }
  }, [imgSrc]);

  const widthPct = livePct ?? (isMulti ? parseWidthPct(item.width) : blockWidthPct);
  const alignItemsClass =
    align === "left"
      ? "items-start"
      : align === "right"
        ? "items-end"
        : "items-center";

  function handleImageLoad(e: React.SyntheticEvent<HTMLImageElement>) {
    const img = e.currentTarget;
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      setAspectRatio(clampAspectRatio(img.naturalWidth, img.naturalHeight));
    }
    setLoaded(true);
  }

  function startRightEdgeResize(event: React.PointerEvent) {
    if (!isAdmin || isJustified) return;
    event.preventDefault();
    event.stopPropagation();

    const refBox = isMulti
      ? cellRef.current
      : cellRef.current?.closest("figure") ?? cellRef.current;
    const refW = refBox?.clientWidth ?? 0;
    const frameW = frameRef.current?.clientWidth ?? 0;
    if (refW <= 0 || frameW <= 0) return;

    const startX = event.clientX;
    let latest = widthPct;

    function handleMove(moveEvent: PointerEvent) {
      const dx = moveEvent.clientX - startX;
      const factor = align === "center" ? 2 : 1;
      const nextPx = frameW + dx * factor;
      latest = Math.max(25, Math.min(100, Math.round((nextPx / refW) * 100)));
      setLivePct(latest);
      if (!isMulti) onLiveSingleWidth(latest);
    }

    function handleUp() {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      document.body.style.userSelect = "";
      setLivePct(null);
      if (isMulti) {
        onUpdateItem({ width: `${latest}%` });
      } else {
        onLiveSingleWidth(null);
        onResizeSingleWidth(latest);
      }
    }

    document.body.style.userSelect = "none";
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  }

  // Justified Auto-Fit flex item (desktop >= 640px via CSS vars; stacks full-width on mobile < 640px).
  const rootStyle: React.CSSProperties | undefined = isJustified
    ? ({
        "--photo-ratio": String(aspectRatio),
        "--photo-basis": `calc(${aspectRatio} * ${rowHeight}px)`,
        "--photo-max-w": `calc(${aspectRatio} * ${Math.round(rowHeight * 1.5)}px)`,
      } as React.CSSProperties)
    : undefined;

  const rootClassName = isJustified
    ? "flex min-w-0 w-full flex-col sm:w-auto sm:shrink sm:[flex-grow:var(--photo-ratio)] sm:[flex-basis:var(--photo-basis)] sm:[max-width:var(--photo-max-w)]"
    : `flex w-full flex-col ${alignItemsClass}`;

  const frameStyle: React.CSSProperties | undefined = isJustified
    ? undefined
    : isMulti
      ? { width: `${widthPct}%` }
      : undefined;

  const frameClassName = isJustified
    ? "group/photo relative w-full"
    : isMulti
      ? "group/photo relative max-w-full"
      : "group/photo relative w-fit max-w-full";

  const mediaBoxStyle: React.CSSProperties | undefined = isJustified
    ? { aspectRatio: String(aspectRatio) }
    : undefined;

  const imgClassName = isJustified
    ? `block h-full w-full cursor-zoom-in object-contain transition-opacity duration-200 ${
        loaded ? "opacity-100" : "opacity-0"
      }`
    : isMulti
      ? `block h-auto w-full cursor-zoom-in object-contain transition-opacity duration-200 ${
          loaded ? "opacity-100" : "opacity-0"
        }`
      : `block h-auto max-h-[520px] w-auto max-w-full cursor-zoom-in object-contain transition-opacity duration-200 ${
          loaded ? "opacity-100" : "opacity-0"
        }`;

  return (
    <div ref={cellRef} style={rootStyle} className={rootClassName}>
      <div ref={frameRef} style={frameStyle} className={frameClassName}>
        <div
          style={mediaBoxStyle}
          className={`relative overflow-hidden rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/40 ${
            !loaded && !isJustified ? "min-h-[160px]" : ""
          }`}
        >
          {!loaded && !loadError && (
            <div aria-hidden="true" className="shanz-skeleton absolute inset-0" />
          )}

          {loadError ? (
            <div
              role="status"
              className="flex min-h-[160px] flex-col items-center justify-center gap-2 px-4 py-6 text-center"
            >
              <p className="text-xs font-medium text-[var(--text-primary)]">
                Gambar tidak dapat dimuat
              </p>
              <p className="max-w-xs text-[11px] leading-relaxed text-[var(--text-secondary)]">
                Izin Google Drive mungkin terbatas/kedaluwarsa atau tautan gambar tidak lagi tersedia.
              </p>
              <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setRetryCount((c) => c + 1);
                  }}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2.5 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                >
                  <RefreshCw className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                  <span>Muat Ulang</span>
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onReplaceItem();
                    }}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-[6px] bg-[var(--accent)] px-2.5 text-[11px] font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
                  >
                    <span>Ganti Foto</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              key={`${imgSrc}-${retryCount}`}
              ref={imgRef}
              src={imgSrc}
              alt={item.alt || `Gambar ${index + 1}`}
              loading="lazy"
              decoding="async"
              draggable={false}
              onLoad={(e) => {
                setLoadError(false);
                handleImageLoad(e);
              }}
              onClick={onOpenLightbox}
              onError={() => {
                if (!usedFallback && fallback && imgSrc !== fallback) {
                  setUsedFallback(true);
                  setImgSrc(fallback);
                } else {
                  setLoadError(true);
                  setLoaded(true);
                }
              }}
              className={imgClassName}
            />
          )}

          {/* Compact overlay controls on hover */}
          <div className="pointer-events-none absolute right-1.5 top-1.5 z-10 flex items-center gap-0.5 opacity-0 transition-opacity group-hover/photo:opacity-100 focus-within:opacity-100">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenLightbox();
              }}
              aria-label={`Perbesar gambar ${index + 1}`}
              title="Pratinjau layar penuh"
              className="pointer-events-auto flex h-6 w-6 items-center justify-center rounded-[5px] bg-black/65 text-white backdrop-blur-xs hover:bg-black/85"
            >
              <Maximize2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
            </button>

            {isAdmin && (
              <>
                {isMulti && index > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onMoveItem(-1);
                    }}
                    aria-label="Geser foto ke kiri"
                    title="Geser ke kiri"
                    className="pointer-events-auto flex h-6 w-6 items-center justify-center rounded-[5px] bg-black/65 text-white backdrop-blur-xs hover:bg-black/85"
                  >
                    <ArrowLeft className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                )}
                {isMulti && index < total - 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onMoveItem(1);
                    }}
                    aria-label="Geser foto ke kanan"
                    title="Geser ke kanan"
                    className="pointer-events-auto flex h-6 w-6 items-center justify-center rounded-[5px] bg-black/65 text-white backdrop-blur-xs hover:bg-black/85"
                  >
                    <ArrowRight className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onReplaceItem();
                  }}
                  aria-label={`Ganti foto ${index + 1}`}
                  title="Ganti foto dari Drive"
                  className="pointer-events-auto flex h-6 w-6 items-center justify-center rounded-[5px] bg-black/65 text-white backdrop-blur-xs hover:bg-black/85"
                >
                  <RefreshCw className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                </button>
                {isMulti && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteItem();
                    }}
                    aria-label={`Hapus foto ${index + 1}`}
                    title="Hapus foto ini"
                    className="pointer-events-auto flex h-6 w-6 items-center justify-center rounded-[5px] bg-black/65 text-rose-300 backdrop-blur-xs hover:bg-rose-600 hover:text-white"
                  >
                    <X className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                  </button>
                )}
              </>
            )}
          </div>

          {livePct !== null && (
            <span className="pointer-events-none absolute bottom-2 left-2 rounded bg-black/75 px-2 py-0.5 font-code text-[11px] text-white shadow">
              {livePct}%
            </span>
          )}

          {/* Right-edge drag resize handle (single photo & grid mode) */}
          {isAdmin && !isJustified && (
            <button
              type="button"
              onPointerDown={startRightEdgeResize}
              aria-label={`Tarik tepi kanan untuk ubah lebar foto ${index + 1}`}
              title="Tarik tepi kanan untuk ubah lebar (tanpa crop)"
              className="absolute right-1.5 top-1/2 z-10 h-11 w-2 -translate-y-1/2 cursor-ew-resize rounded-full border border-[var(--border-control)] bg-[var(--bg-canvas)]/90 opacity-0 shadow-sm transition-opacity group-hover/photo:opacity-100 focus-visible:opacity-100"
            />
          )}
        </div>

        {/* Per-photo caption */}
        {isAdmin ? (
          <input
            id={`photo-caption-${item.id}`}
            name={`photo-caption-${item.id}`}
            type="text"
            autoComplete="off"
            value={item.caption ?? ""}
            onChange={(e) => onUpdateItem({ caption: e.target.value })}
            placeholder={isMulti ? `Caption foto ${index + 1}...` : "Tambah caption foto..."}
            aria-label={`Caption foto ${index + 1}`}
            className="mt-1.5 w-full bg-transparent text-center text-xs text-[var(--text-secondary)] placeholder:text-[var(--text-secondary)]/50 focus:outline-none"
          />
        ) : (
          item.caption && (
            <p className="mt-1.5 text-center text-xs text-[var(--text-secondary)]">
              {item.caption}
            </p>
          )
        )}
      </div>
    </div>
  );
}

interface ImageBlockViewProps {
  block: EditorBlock;
  isAdmin: boolean;
  onChange: (patch: Partial<EditorBlock>) => void;
  onAddPhotosFromDrive: (remainingSlots: number) => void;
  onReplacePhotoFromDrive: (itemId: string) => void;
}

export function ImageBlockView({
  block,
  isAdmin,
  onChange,
  onAddPhotosFromDrive,
  onReplacePhotoFromDrive,
}: ImageBlockViewProps) {
  const items = useMemo(() => normalizeBlockImages(block), [block]);
  const [selected, setSelected] = useState(false);
  const [urlInputOpen, setUrlInputOpen] = useState(false);
  const [draftUrl, setDraftUrl] = useState("");
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [liveBlockPct, setLiveBlockPct] = useState<number | null>(null);
  const wrapperRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!selected) return;
    function onPointerDown(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setSelected(false);
      }
    }
    window.addEventListener("mousedown", onPointerDown);
    return () => window.removeEventListener("mousedown", onPointerDown);
  }, [selected]);

  const [lightboxZoom, setLightboxZoom] = useState(1);

  useEffect(() => {
    setLightboxZoom(1);
  }, [lightboxIdx]);

  useEffect(() => {
    if (lightboxIdx === null) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setLightboxIdx(null);
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        setLightboxZoom((z) => Math.min(3, Math.round((z + 0.25) * 100) / 100));
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        setLightboxZoom((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100));
      } else if (e.key === "0") {
        e.preventDefault();
        setLightboxZoom(1);
      } else if (e.key === "ArrowLeft" && items.length > 1) {
        setLightboxIdx((prev) =>
          prev === null ? null : (prev - 1 + items.length) % items.length
        );
      } else if (e.key === "ArrowRight" && items.length > 1) {
        setLightboxIdx((prev) =>
          prev === null ? null : (prev + 1) % items.length
        );
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxIdx, items.length]);

  if (items.length === 0) {
    const slotLabel = (block.caption || block.alt || "Sisipkan gambar").trim();
    return (
      <figure
        ref={wrapperRef}
        className="my-3 rounded-[10px] border border-dashed border-[var(--border-control)] bg-[var(--bg-surface)]/55 p-4 text-center"
      >
        <div className="mx-auto flex max-w-md flex-col items-center gap-2">
          <span className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--accent)]">
            <ImagePlus className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
            Slot Gambar
          </p>
          {isAdmin ? (
            <input
              id={`img-slot-caption-${block.id}`}
              name={`img-slot-caption-${block.id}`}
              type="text"
              autoComplete="off"
              value={block.caption ?? block.alt ?? ""}
              onChange={(e) => onChange({ caption: e.target.value, alt: e.target.value })}
              placeholder="Deskripsi gambar yang perlu disisipkan..."
              aria-label="Deskripsi slot gambar"
              className="w-full bg-transparent text-center text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 focus:outline-none"
            />
          ) : (
            <p className="text-sm text-[var(--text-primary)]">{slotLabel}</p>
          )}

          {isAdmin && (
            <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onReplacePhotoFromDrive(block.id);
                }}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[6px] bg-[var(--accent)] px-3 text-xs font-medium text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)]"
              >
                <ImagePlus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Unggah ke Drive</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setUrlInputOpen((prev) => !prev);
                }}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
              >
                <Link2 className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>Tempel URL Gambar</span>
              </button>
            </div>
          )}

          {isAdmin && urlInputOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const safe = sanitizeImageUrl(draftUrl);
                if (!safe) return;
                const fileId = extractDriveFileId(safe);
                const newItem: ImageBlockItem = {
                  id: crypto.randomUUID(),
                  fileId,
                  src: safe,
                  alt: slotLabel || "Gambar",
                  caption: slotLabel,
                  width: "100%",
                };
                onChange({
                  images: [newItem],
                  src: safe,
                  fileId,
                  alt: newItem.alt,
                });
                setDraftUrl("");
                setUrlInputOpen(false);
              }}
              onClick={(e) => e.stopPropagation()}
              className="mt-2 flex w-full items-center gap-1.5"
            >
              <input
                id={`img-slot-url-${block.id}`}
                name={`img-slot-url-${block.id}`}
                type="url"
                autoComplete="off"
                autoFocus
                value={draftUrl}
                onChange={(e) => setDraftUrl(e.target.value)}
                placeholder="https://..."
                aria-label="URL gambar HTTPS"
                className="min-h-[34px] min-w-0 flex-1 rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)]"
              />
              <button
                type="submit"
                className="min-h-[34px] rounded-[6px] bg-[var(--accent)] px-3 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
              >
                Simpan
              </button>
            </form>
          )}
        </div>
      </figure>
    );
  }

  const blockWidthPct = liveBlockPct ?? parseWidthPct(block.width);
  const align = block.align ?? "center";
  const gridMode: ImageGridMode = block.gridMode ?? "auto";
  const rowHeight = clampRowHeight(block.rowHeight);
  const verticalAlign: ImageVerticalAlign = block.verticalAlign ?? "top";
  const isMulti = items.length > 1;
  const isJustified = isMulti && gridMode === "auto";
  const remainingSlots = Math.max(0, MAX_PHOTOS - items.length);

  function commitItems(nextItems: ImageBlockItem[]) {
    const trimmed = nextItems.slice(0, MAX_PHOTOS);
    onChange({
      images: trimmed,
      src: trimmed[0]?.src ?? "",
      fileId: trimmed[0]?.fileId,
      alt: trimmed[0]?.alt ?? "Gambar",
    });
  }

  function updateItem(itemId: string, patch: Partial<ImageBlockItem>) {
    commitItems(items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)));
  }

  function moveItem(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(target, 0, moved);
    commitItems(next);
  }

  function deleteItem(index: number) {
    if (items.length <= 1) return;
    commitItems(items.filter((_, i) => i !== index));
  }

  function handleAddUrlPhoto(e: React.FormEvent) {
    e.preventDefault();
    const safe = sanitizeImageUrl(draftUrl);
    if (!safe || remainingSlots <= 0) return;
    const added: ImageBlockItem = {
      id: crypto.randomUUID(),
      fileId: extractDriveFileId(safe),
      src: safe,
      alt: `Gambar ${items.length + 1}`,
      caption: "",
      width: "100%",
    };
    commitItems([...items, added]);
    setDraftUrl("");
    setUrlInputOpen(false);
  }

  const alignWrapperClass =
    align === "left"
      ? "items-start"
      : align === "right"
        ? "items-end"
        : "items-center";

  const justifiedAlignClass =
    align === "left"
      ? "justify-start"
      : align === "right"
        ? "justify-end"
        : "justify-center";

  const vAlignClass =
    verticalAlign === "center"
      ? "items-center"
      : verticalAlign === "bottom"
        ? "items-end"
        : "items-start";

  const activeLightboxItem =
    lightboxIdx !== null ? items[lightboxIdx] ?? null : null;
  const activeLightboxUrl = activeLightboxItem
    ? buildDriveImageUrls(activeLightboxItem.fileId, activeLightboxItem.src).primary
    : null;

  return (
    <figure
      ref={wrapperRef}
      onClick={() => isAdmin && setSelected(true)}
      className={`group/imgblock my-3 flex w-full flex-col ${alignWrapperClass}`}
    >
      {isAdmin && (
        <div
          role="toolbar"
          aria-label="Kontrol blok gambar"
          onClick={(e) => e.stopPropagation()}
          className={`mb-2.5 flex w-full flex-wrap items-center gap-1.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 px-2.5 py-2 text-[11px] shadow-md backdrop-blur-sm transition-opacity ${
            selected || urlInputOpen
              ? "pointer-events-auto opacity-100"
              : "pointer-events-none opacity-0 group-hover/imgblock:pointer-events-auto group-hover/imgblock:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100"
          }`}
        >
          {remainingSlots > 0 && (
            <>
              <button
                type="button"
                onClick={() => onAddPhotosFromDrive(remainingSlots)}
                className="inline-flex h-6 items-center gap-1 rounded-[4px] bg-[var(--accent)] px-2 font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
              >
                <ImagePlus className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                <span>+ Tambah Foto ({items.length}/4)</span>
              </button>
              <button
                type="button"
                onClick={() => setUrlInputOpen((prev) => !prev)}
                className="inline-flex h-6 items-center gap-1 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Link2 className="h-3 w-3 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                <span>+ URL</span>
              </button>
              <span aria-hidden="true" className="h-3.5 w-px bg-[var(--border-subtle)]" />
            </>
          )}

          {isMulti && (
            <>
              <div className="inline-flex items-center gap-0.5 rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
                {GRID_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={gridMode === opt.value}
                    onClick={() => onChange({ gridMode: opt.value })}
                    className={`h-5 rounded-[3px] px-1.5 text-[10px] font-medium transition-colors ${
                      gridMode === opt.value
                        ? "bg-[var(--bg-canvas)] text-[var(--accent)] shadow-xs"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {isJustified && (
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-medium text-[var(--text-secondary)]">
                    Tinggi Baris:
                  </span>
                  <input
                    id={`img-row-height-${block.id}`}
                    name={`img-row-height-${block.id}`}
                    type="range"
                    min={MIN_ROW_HEIGHT}
                    max={MAX_ROW_HEIGHT}
                    step={10}
                    value={rowHeight}
                    onChange={(e) => onChange({ rowHeight: Number(e.target.value) })}
                    aria-label="Tinggi baris foto sejajar"
                    className="h-1.5 w-20 accent-[var(--accent)]"
                  />
                  <span className="w-9 font-code text-[10px] text-[var(--text-secondary)]">
                    {rowHeight}px
                  </span>
                </div>
              )}
              <span aria-hidden="true" className="h-3.5 w-px bg-[var(--border-subtle)]" />
            </>
          )}

          {/* Width slider + quick presets (25% - 100%, zero crop) */}
          <div className="flex items-center gap-1">
            {WIDTH_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                aria-pressed={blockWidthPct === preset.value}
                onClick={() => onChange({ width: `${preset.value}%` })}
                className={`h-6 rounded-[4px] px-1.5 font-medium transition-colors ${
                  blockWidthPct === preset.value
                    ? "bg-[var(--bg-active)] text-[var(--accent)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                }`}
              >
                {preset.label}
              </button>
            ))}
            <input
              id={`img-width-${block.id}`}
              name={`img-width-${block.id}`}
              type="range"
              min={25}
              max={100}
              step={5}
              value={blockWidthPct}
              onChange={(e) => onChange({ width: `${e.target.value}%` })}
              aria-label="Lebar kontainer gambar"
              className="mx-1 h-1.5 w-16 accent-[var(--accent)]"
            />
            <span className="w-8 font-code text-[10px] text-[var(--text-secondary)]">
              {blockWidthPct}%
            </span>
          </div>

          <span aria-hidden="true" className="h-3.5 w-px bg-[var(--border-subtle)]" />

          {/* Horizontal alignment */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              aria-label="Rata kiri"
              title="Rata kiri"
              aria-pressed={align === "left"}
              onClick={() => onChange({ align: "left" })}
              className={`flex h-6 w-6 items-center justify-center rounded-[4px] ${
                align === "left"
                  ? "bg-[var(--bg-active)] text-[var(--accent)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              <AlignLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Rata tengah"
              title="Rata tengah"
              aria-pressed={align === "center"}
              onClick={() => onChange({ align: "center" })}
              className={`flex h-6 w-6 items-center justify-center rounded-[4px] ${
                align === "center"
                  ? "bg-[var(--bg-active)] text-[var(--accent)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              <AlignCenter className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Rata kanan"
              title="Rata kanan"
              aria-pressed={align === "right"}
              onClick={() => onChange({ align: "right" })}
              className={`flex h-6 w-6 items-center justify-center rounded-[4px] ${
                align === "right"
                  ? "bg-[var(--bg-active)] text-[var(--accent)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              <AlignRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          {/* Vertical alignment for multi-column grid rows */}
          {isMulti && !isJustified && gridMode !== "1" && (
            <>
              <span aria-hidden="true" className="h-3.5 w-px bg-[var(--border-subtle)]" />
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  aria-label="Sejajar atas"
                  title="Sejajar atas"
                  aria-pressed={verticalAlign === "top"}
                  onClick={() => onChange({ verticalAlign: "top" })}
                  className={`flex h-6 w-6 items-center justify-center rounded-[4px] ${
                    verticalAlign === "top"
                      ? "bg-[var(--bg-active)] text-[var(--accent)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                  }`}
                >
                  <AlignVerticalJustifyStart className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Sejajar tengah vertikal"
                  title="Sejajar tengah vertikal"
                  aria-pressed={verticalAlign === "center"}
                  onClick={() => onChange({ verticalAlign: "center" })}
                  className={`flex h-6 w-6 items-center justify-center rounded-[4px] ${
                    verticalAlign === "center"
                      ? "bg-[var(--bg-active)] text-[var(--accent)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                  }`}
                >
                  <AlignVerticalJustifyCenter className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Sejajar bawah"
                  title="Sejajar bawah"
                  aria-pressed={verticalAlign === "bottom"}
                  onClick={() => onChange({ verticalAlign: "bottom" })}
                  className={`flex h-6 w-6 items-center justify-center rounded-[4px] ${
                    verticalAlign === "bottom"
                      ? "bg-[var(--bg-active)] text-[var(--accent)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                  }`}
                >
                  <AlignVerticalJustifyEnd className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {isAdmin && urlInputOpen && remainingSlots > 0 && (
        <form
          onSubmit={handleAddUrlPhoto}
          onClick={(e) => e.stopPropagation()}
          className="mb-2 flex w-full items-center gap-1.5 rounded-[7px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2"
        >
          <input
            id={`img-url-add-${block.id}`}
            name={`img-url-add-${block.id}`}
            type="url"
            autoComplete="off"
            autoFocus
            value={draftUrl}
            onChange={(e) => setDraftUrl(e.target.value)}
            placeholder="Tempel URL gambar HTTPS (https://...)..."
            aria-label="URL foto tambahan HTTPS"
            className="min-h-[34px] flex-1 rounded-[5px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)]"
          />
          <button
            type="submit"
            className="min-h-[34px] rounded-[5px] bg-[var(--accent)] px-3 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
          >
            Tambahkan
          </button>
          <button
            type="button"
            onClick={() => setUrlInputOpen(false)}
            aria-label="Batal tambah URL"
            className="flex h-[34px] w-[34px] items-center justify-center rounded-[5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </form>
      )}

      {/* Gallery container */}
      <div style={{ width: `${blockWidthPct}%` }} className="max-w-full">
        <div
          className={
            isJustified
              ? `flex flex-wrap items-start gap-3 ${justifiedAlignClass} max-sm:flex-col`
              : isMulti
                ? `grid gap-3 ${getGridColumnsClass(gridMode)} ${vAlignClass}`
                : "w-full"
          }
        >
          {items.map((item, idx) => (
            <PhotoCard
              key={item.id}
              item={item}
              index={idx}
              total={items.length}
              isAdmin={isAdmin}
              isMulti={isMulti}
              isJustified={isJustified}
              rowHeight={rowHeight}
              align={isMulti ? "center" : align}
              blockWidthPct={blockWidthPct}
              onOpenLightbox={() => setLightboxIdx(idx)}
              onUpdateItem={(patch) => updateItem(item.id, patch)}
              onLiveSingleWidth={setLiveBlockPct}
              onResizeSingleWidth={(pct) => onChange({ width: `${pct}%` })}
              onReplaceItem={() => onReplacePhotoFromDrive(item.id)}
              onMoveItem={(dir) => moveItem(idx, dir)}
              onDeleteItem={() => deleteItem(idx)}
            />
          ))}
        </div>

        {/* Main gallery caption */}
        {isMulti &&
          (isAdmin ? (
            <input
              id={`img-gallery-caption-${block.id}`}
              name={`img-gallery-caption-${block.id}`}
              type="text"
              autoComplete="off"
              value={block.caption ?? ""}
              onChange={(e) => onChange({ caption: e.target.value })}
              placeholder="Tambah caption utama galeri (opsional)..."
              aria-label="Caption utama galeri"
              className="mt-2 w-full bg-transparent text-center text-xs text-[var(--text-secondary)] placeholder:text-[var(--text-secondary)]/50 focus:outline-none"
            />
          ) : (
            block.caption && (
              <figcaption className="mt-2 text-center text-xs text-[var(--text-secondary)]">
                {block.caption}
              </figcaption>
            )
          ))}
      </div>

      {/* Fullscreen Lightbox with Zoom Controls & Arrow Navigation */}
      {lightboxIdx !== null && activeLightboxItem && activeLightboxUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau gambar penuh"
          onClick={() => setLightboxIdx(null)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/88 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="fixed inset-x-3 top-3 z-20 flex flex-wrap items-center justify-between gap-2 sm:inset-x-5 sm:top-4"
          >
            <div className="flex items-center gap-1 rounded-full border border-white/15 bg-black/60 p-1 text-white backdrop-blur-md">
              <button
                type="button"
                disabled={lightboxZoom <= 0.5}
                onClick={() =>
                  setLightboxZoom((z) =>
                    Math.max(0.5, Math.round((z - 0.25) * 100) / 100)
                  )
                }
                aria-label="Perkecil gambar"
                title="Perkecil (-)"
                className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/15 disabled:opacity-35"
              >
                <ZoomOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setLightboxZoom(1)}
                aria-label="Reset zoom ke 100%"
                title="Reset zoom (0)"
                className="min-w-[48px] rounded-full px-2 py-1 font-code text-xs hover:bg-white/15"
              >
                {Math.round(lightboxZoom * 100)}%
              </button>
              <button
                type="button"
                disabled={lightboxZoom >= 3}
                onClick={() =>
                  setLightboxZoom((z) =>
                    Math.min(3, Math.round((z + 0.25) * 100) / 100)
                  )
                }
                aria-label="Perbesar gambar"
                title="Perbesar (+)"
                className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/15 disabled:opacity-35"
              >
                <ZoomIn className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
              {lightboxZoom !== 1 && (
                <button
                  type="button"
                  onClick={() => setLightboxZoom(1)}
                  aria-label="Kembalikan ukuran semula"
                  title="Reset zoom"
                  className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/15"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {items.length > 1 && (
                <span className="rounded-full bg-white/15 px-3 py-1 font-code text-xs text-white">
                  {lightboxIdx + 1} / {items.length}
                </span>
              )}
              <a
                href={activeLightboxUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Buka atau unduh gambar asli"
                title="Buka / unduh gambar asli"
                className="flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-black/60 px-3 text-xs font-medium text-white backdrop-blur-md hover:bg-white/20"
              >
                <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span className="hidden sm:inline">Buka Asli</span>
              </a>
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                aria-label="Tutup pratinjau gambar"
                title="Tutup (Esc)"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-md hover:bg-white/20"
              >
                <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          </div>

          {items.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIdx((lightboxIdx - 1 + items.length) % items.length);
                }}
                aria-label="Foto sebelumnya"
                className="fixed left-3 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 sm:left-5"
              >
                <ChevronLeft className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIdx((lightboxIdx + 1) % items.length);
                }}
                aria-label="Foto berikutnya"
                className="fixed right-3 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 sm:right-5"
              >
                <ChevronRight className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
              </button>
            </>
          )}

          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[82dvh] max-w-[94vw] items-center justify-center overflow-auto rounded-[8px]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activeLightboxUrl}
              alt={activeLightboxItem.alt || "Pratinjau gambar"}
              onDoubleClick={() =>
                setLightboxZoom((z) => (z === 1 ? 2 : 1))
              }
              style={{
                transform: `scale(${lightboxZoom})`,
                transformOrigin: "center center",
              }}
              className={`max-h-[80dvh] max-w-[90vw] rounded-[8px] object-contain shadow-2xl transition-transform duration-150 ${
                lightboxZoom > 1 ? "cursor-zoom-out" : "cursor-zoom-in"
              }`}
            />
          </div>

          {(activeLightboxItem.caption || block.caption) && (
            <p className="mt-3 max-w-xl text-center text-sm text-white/85">
              {activeLightboxItem.caption || block.caption}
            </p>
          )}
        </div>
      )}
    </figure>
  );
}
