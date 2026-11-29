"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";

export const NOTION_ICON_PALETTE: Array<{ label: string; hex: string | null; swatch: string }> = [
  { label: "Default", hex: null, swatch: "var(--accent)" },
  { label: "Abu-abu", hex: "#787774", swatch: "#787774" },
  { label: "Cokelat", hex: "#9f6b53", swatch: "#9f6b53" },
  { label: "Oranye", hex: "#d9730d", swatch: "#d9730d" },
  { label: "Kuning Emas", hex: "#cb912f", swatch: "#cb912f" },
  { label: "Hijau", hex: "#448361", swatch: "#448361" },
  { label: "Biru", hex: "#337ea9", swatch: "#337ea9" },
  { label: "Ungu", hex: "#9065b0", swatch: "#9065b0" },
  { label: "Pink", hex: "#c14c8a", swatch: "#c14c8a" },
  { label: "Merah", hex: "#d44c47", swatch: "#d44c47" },
];

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  const toHex = (val: number) =>
    Math.round((val + m) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { h: 25, s: 0.72, v: 0.85 };
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

interface IconColorPickerProps {
  color: string | null;
  onChange: (nextColor: string | null) => void;
  previewNode?: React.ReactNode;
}

export function IconColorPicker({
  color,
  onChange,
  previewNode,
}: IconColorPickerProps) {
  const initial = color ? hexToHsv(color) : { h: 25, s: 0.75, v: 0.85 };
  const [hue, setHue] = useState(initial.h);
  const [sat, setSat] = useState(initial.s);
  const [val, setVal] = useState(initial.v);
  const [wheelOpen, setWheelOpen] = useState(false);

  const svRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);
  const hueValRef = useRef(hue);
  const satValRef = useRef(sat);
  const valValRef = useRef(val);
  hueValRef.current = hue;
  satValRef.current = sat;
  valValRef.current = val;

  useEffect(() => {
    if (!color) return;
    const parsed = hexToHsv(color);
    setHue(parsed.h);
    setSat(parsed.s);
    setVal(parsed.v);
  }, [color]);

  function startSvDrag(event: React.PointerEvent<HTMLDivElement>) {
    event.preventDefault();
    const box = svRef.current;
    if (!box) return;

    function updateFromClient(clientX: number, clientY: number) {
      const rect = box!.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nextS = clamp01((clientX - rect.left) / rect.width);
      const nextV = 1 - clamp01((clientY - rect.top) / rect.height);
      setSat(nextS);
      setVal(nextV);
      onChange(hsvToHex(hueValRef.current, nextS, nextV));
    }

    updateFromClient(event.clientX, event.clientY);

    function onMove(e: PointerEvent) {
      updateFromClient(e.clientX, e.clientY);
    }
    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function startHueDrag(event: React.PointerEvent<HTMLDivElement>) {
    event.preventDefault();
    const bar = hueRef.current;
    if (!bar) return;

    function updateFromClient(clientX: number) {
      const rect = bar!.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = clamp01((clientX - rect.left) / rect.width);
      const nextH = Math.round(ratio * 359);
      setHue(nextH);
      onChange(hsvToHex(nextH, satValRef.current, valValRef.current));
    }

    updateFromClient(event.clientX);

    function onMove(e: PointerEvent) {
      updateFromClient(e.clientX);
    }
    function onUp() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  return (
    <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/65 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {previewNode && (
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--accent)]">
              {previewNode}
            </span>
          )}
          <div>
            <p className="text-[11px] font-medium text-[var(--text-primary)]">
              Warna Ikon
            </p>
            <p className="font-code text-[10px] text-[var(--text-secondary)]">
              {color ? color.toUpperCase() : "Bawaan Tema"}
            </p>
          </div>
        </div>

        <button
          type="button"
          aria-expanded={wheelOpen}
          onClick={() => setWheelOpen((prev) => !prev)}
          className="inline-flex h-7 items-center gap-1.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
        >
          <span
            aria-hidden="true"
            className="h-3 w-3 rounded-full border border-black/15"
            style={{
              background:
                "conic-gradient(#ef4444, #f59e0b, #22c55e, #06b6d4, #3b82f6, #a855f7, #ef4444)",
            }}
          />
          <span>{wheelOpen ? "Tutup Spektrum" : "Pilih Bebas"}</span>
        </button>
      </div>

      {/* Notion quick palette swatches */}
      <div
        role="radiogroup"
        aria-label="Pilihan warna cepat ikon"
        className="mt-2.5 flex flex-wrap items-center gap-1.5"
      >
        {NOTION_ICON_PALETTE.map((swatch) => {
          const active =
            swatch.hex === null
              ? color === null
              : color?.toLowerCase() === swatch.hex;
          return (
            <button
              key={swatch.label}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={`Warna ${swatch.label}`}
              title={swatch.label}
              onClick={() => onChange(swatch.hex)}
              className={`flex h-6 w-6 items-center justify-center rounded-full border transition-transform hover:scale-110 ${
                active
                  ? "ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--bg-surface)]"
                  : "border-black/15"
              }`}
              style={{
                backgroundColor: swatch.hex ?? "var(--bg-canvas)",
              }}
            >
              {swatch.hex === null && (
                <RotateCcw
                  className="h-3 w-3 text-[var(--text-secondary)]"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Interactive 2D HSV Spectrum Area + Rainbow Hue Slider */}
      {wheelOpen && (
        <div className="mt-2.5 space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
          <div
            ref={svRef}
            onPointerDown={startSvDrag}
            role="slider"
            aria-label="Area spektrum saturasi dan kecerahan warna"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(sat * 100)}
            tabIndex={0}
            className="relative h-28 w-full touch-none select-none overflow-hidden rounded-[7px] border border-black/15 cursor-crosshair"
            style={{
              backgroundColor: `hsl(${hue}, 100%, 50%)`,
              backgroundImage:
                "linear-gradient(to top, #000000, transparent), linear-gradient(to right, #ffffff, transparent)",
            }}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
              style={{
                left: `${sat * 100}%`,
                top: `${(1 - val) * 100}%`,
                backgroundColor: hsvToHex(hue, sat, val),
              }}
            />
          </div>

          <div
            ref={hueRef}
            onPointerDown={startHueDrag}
            role="slider"
            aria-label="Slider spektrum hue warna"
            aria-valuemin={0}
            aria-valuemax={359}
            aria-valuenow={Math.round(hue)}
            tabIndex={0}
            className="relative h-3.5 w-full touch-none select-none rounded-full border border-black/15 cursor-ew-resize"
            style={{
              background:
                "linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)",
            }}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
              style={{
                left: `${(hue / 359) * 100}%`,
                backgroundColor: `hsl(${hue}, 100%, 50%)`,
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
