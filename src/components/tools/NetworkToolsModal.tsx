"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Binary,
  Check,
  Copy,
  FilePlus2,
  Gauge,
  Info,
  Network,
  Table2,
  Wrench,
  X,
} from "lucide-react";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import {
  calculateBandwidthConversion,
  convertNetworkNumber,
  type BandwidthUnit,
  type BaseInputMode,
  type FileSizeUnit,
} from "@/lib/networkConverters";
import {
  calculateIpv4Subnet,
  calculateIpv6Subnet,
} from "@/lib/subnetting";
import type { EditorBlock } from "@/types/workspace";

interface NetworkToolsModalProps {
  open: boolean;
  canInsertToPage?: boolean;
  activePageTitle?: string;
  onInsertBlock?: (block: EditorBlock) => void;
  onClose: () => void;
}

type ToolTabId = "subnetting" | "radix" | "bandwidth";
type IpVersion = "ipv4" | "ipv6";

const TOOL_TABS: Array<{ id: ToolTabId; label: string; Icon: typeof Network }> = [
  { id: "subnetting", label: "Subnetting IPv4 / IPv6", Icon: Network },
  { id: "radix", label: "Biner / Desimal / Hexa", Icon: Binary },
  { id: "bandwidth", label: "Bandwidth & Transfer", Icon: Gauge },
];

const IPV4_EXAMPLES = ["192.168.10.1/26", "10.10.0.5/24", "172.16.1.1/30"];
const IPV6_EXAMPLES = ["2001:db8:acad:1::1/64", "fe80::1/10", "2001:db8:1234::/48"];

const RADIX_MODES: Array<{ value: BaseInputMode; label: string; placeholder: string; sample: string }> = [
  { value: "decimal", label: "Desimal", placeholder: "192", sample: "192" },
  { value: "binary", label: "Biner", placeholder: "11000000", sample: "11000000" },
  { value: "hex", label: "Hexa / MAC", placeholder: "C0 atau AA:BB:CC:DD:EE:FF", sample: "AA:BB:CC:DD:EE:FF" },
  { value: "dotted", label: "Oktet IPv4 / Mask", placeholder: "255.255.255.192", sample: "255.255.255.192" },
];

export function NetworkToolsModal({
  open,
  canInsertToPage = false,
  activePageTitle,
  onInsertBlock,
  onClose,
}: NetworkToolsModalProps) {
  const [activeTab, setActiveTab] = useState<ToolTabId>("subnetting");
  const [copiedRow, setCopiedRow] = useState<string | null>(null);

  // Tab 1: Subnetting
  const [ipVersion, setIpVersion] = useState<IpVersion>("ipv4");
  const [ipv4Input, setIpv4Input] = useState("192.168.10.1/26");
  const [ipv6Input, setIpv6Input] = useState("2001:db8:acad:1::1/64");

  // Tab 2: Binary / Decimal / Hex / MAC
  const [radixMode, setRadixMode] = useState<BaseInputMode>("dotted");
  const [radixInput, setRadixInput] = useState("255.255.255.192");

  // Tab 3: Bandwidth & Transfer
  const [bwValue, setBwValue] = useState("100");
  const [bwUnit, setBwUnit] = useState<BandwidthUnit>("Mbps");
  const [fileSize, setFileSize] = useState("1");
  const [fileUnit, setFileUnit] = useState<FileSizeUnit>("GB");

  const dialogRef = useRef<HTMLDivElement>(null);
  const subnetInputRef = useRef<HTMLInputElement>(null);
  const copyTimerRef = useRef<number | null>(null);

  useDialogFocus({
    open,
    containerRef: dialogRef,
    initialFocusRef: subnetInputRef,
    onClose,
  });

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const subnetResult = useMemo(
    () =>
      ipVersion === "ipv4"
        ? calculateIpv4Subnet(ipv4Input)
        : calculateIpv6Subnet(ipv6Input),
    [ipVersion, ipv4Input, ipv6Input]
  );

  const radixResult = useMemo(
    () => convertNetworkNumber(radixInput, radixMode),
    [radixInput, radixMode]
  );

  const bwResult = useMemo(
    () => calculateBandwidthConversion(bwValue, bwUnit, fileSize, fileUnit),
    [bwValue, bwUnit, fileSize, fileUnit]
  );

  if (!open) return null;

  async function handleCopy(label: string, text: string) {
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedRow(label);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedRow((prev) => (prev === label ? null : prev));
        copyTimerRef.current = null;
      }, 1500);
    } catch {
      // Ignore clipboard denials.
    }
  }

  function renderResultTable(
    res:
      | { ok: true; rows: Array<{ label: string; value: string; copyValue?: string }> }
      | { ok: false; hint: string }
  ) {
    if (!res.ok) {
      return (
        <div className="flex items-start gap-2.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-3 text-xs text-[var(--text-secondary)]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
          <span className="leading-relaxed">{res.hint}</span>
        </div>
      );
    }

    return (
      <div className="overflow-hidden rounded-[8px] border border-[var(--border-subtle)]">
        <table className="w-full border-collapse text-left">
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {res.rows.map((row) => {
              const isCopied = copiedRow === row.label;
              const copyTarget = row.copyValue ?? row.value;
              return (
                <tr key={row.label} className="transition-colors hover:bg-[var(--bg-hover)]/45">
                  <th
                    scope="row"
                    className="w-[40%] bg-[var(--bg-surface)]/75 px-3 py-2.5 text-xs font-medium text-[var(--text-secondary)] sm:w-[36%] sm:px-3.5"
                  >
                    {row.label}
                  </th>
                  <td className="px-3 py-2.5 sm:px-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-code break-all text-xs text-[var(--text-primary)] sm:text-[13px]">
                        {row.value}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopy(row.label, copyTarget)}
                        aria-label={`Salin ${row.label}`}
                        title={isCopied ? "Tersalin!" : `Salin ${row.label}`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                      >
                        {isCopied ? (
                          <Check className="h-3.5 w-3.5 text-[#27AE60]" strokeWidth={2} aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  const examples = ipVersion === "ipv4" ? IPV4_EXAMPLES : IPV6_EXAMPLES;
  const activeRadixMeta =
    RADIX_MODES.find((m) => m.value === radixMode) ?? RADIX_MODES[0]!;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tools Jaringan CLOUDNOTE"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 backdrop-blur-[2px] sm:p-4"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] shadow-xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-[6px] bg-[var(--bg-surface)] text-[var(--accent)]">
              <Wrench className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Tools Jaringan
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Kalkulator Subnetting, Konverter Biner/Hexa, dan Bandwidth &amp; Transfer
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Tools Jaringan"
            className="flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Pilih alat jaringan"
          className="flex items-center gap-1 overflow-x-auto border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/55 px-3 pt-2"
        >
          {TOOL_TABS.map((tab) => {
            const Icon = tab.Icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                  active
                    ? "border-[var(--accent)] text-[var(--accent)]"
                    : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-4 overflow-y-auto p-4 sm:p-5">
          {activeTab === "subnetting" && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="group"
                  aria-label="Pilih versi IP"
                  className="inline-flex rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setIpVersion("ipv4")}
                    aria-pressed={ipVersion === "ipv4"}
                    className={`min-h-[30px] rounded-[6px] px-3.5 text-xs font-medium transition-colors ${
                      ipVersion === "ipv4"
                        ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    IPv4
                  </button>
                  <button
                    type="button"
                    onClick={() => setIpVersion("ipv6")}
                    aria-pressed={ipVersion === "ipv6"}
                    className={`min-h-[30px] rounded-[6px] px-3.5 text-xs font-medium transition-colors ${
                      ipVersion === "ipv6"
                        ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    IPv6
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[11px] text-[var(--text-secondary)]">Contoh:</span>
                  {examples.map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() =>
                        ipVersion === "ipv4"
                          ? setIpv4Input(sample)
                          : setIpv6Input(sample)
                      }
                      className="rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-code text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="shanz-subnet-input"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  {ipVersion === "ipv4"
                    ? "Alamat IPv4 / CIDR"
                    : "Alamat IPv6 / Prefix (128-bit)"}
                </label>
                <input
                  ref={subnetInputRef}
                  id="shanz-subnet-input"
                  name="subnet-cidr"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  value={ipVersion === "ipv4" ? ipv4Input : ipv6Input}
                  onChange={(e) =>
                    ipVersion === "ipv4"
                      ? setIpv4Input(e.target.value)
                      : setIpv6Input(e.target.value)
                  }
                  placeholder={
                    ipVersion === "ipv4"
                      ? "192.168.10.1/26"
                      : "2001:db8:acad:1::1/64"
                  }
                  className="font-code mt-1.5 min-h-[42px] w-full rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--accent)] focus:bg-[var(--bg-canvas)] focus:outline-none"
                />
              </div>

              {renderResultTable(subnetResult)}

              {canInsertToPage && onInsertBlock && subnetResult.ok && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[var(--accent)]/30 bg-[var(--accent)]/[0.06] px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[var(--text-primary)]">
                      Sisipkan Hasil ke Halaman Aktif
                    </p>
                    {activePageTitle && (
                      <p className="truncate text-[11px] text-[var(--text-secondary)]">
                        Target: {activePageTitle}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const inputLabel =
                          ipVersion === "ipv4" ? ipv4Input.trim() : ipv6Input.trim();
                        const block: EditorBlock = {
                          id: crypto.randomUUID(),
                          type: "table",
                          rows: [
                            [
                              `Perhitungan Subnetting (${ipVersion.toUpperCase()})`,
                              inputLabel,
                            ],
                            ...subnetResult.rows.map((r) => [r.label, r.value]),
                          ],
                          colWidths: [40, 60],
                          tableScale: 100,
                          tableLayoutMode: "autoFit",
                        };
                        onInsertBlock(block);
                        onClose();
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[6px] bg-[var(--accent)] px-3 text-xs font-medium text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)]"
                    >
                      <Table2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Sisipkan Tabel</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const inputLabel =
                          ipVersion === "ipv4" ? ipv4Input.trim() : ipv6Input.trim();
                        const lines = subnetResult.rows.map(
                          (r) => `- **${r.label}**: \`${r.value}\``
                        );
                        const block: EditorBlock = {
                          id: crypto.randomUUID(),
                          type: "callout",
                          calloutTheme: "info",
                          text: `**Hasil Subnetting ${ipVersion.toUpperCase()} (${inputLabel})**\n${lines.join("\n")}`,
                        };
                        onInsertBlock(block);
                        onClose();
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[6px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                    >
                      <FilePlus2 className="h-3.5 w-3.5 text-[var(--accent)]" strokeWidth={1.75} aria-hidden="true" />
                      <span>Sisipkan Callout</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {activeTab === "radix" && (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                {RADIX_MODES.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    aria-pressed={radixMode === m.value}
                    onClick={() => {
                      setRadixMode(m.value);
                      setRadixInput(m.sample);
                    }}
                    className={`min-h-[30px] rounded-[6px] border px-3 text-xs font-medium transition-colors ${
                      radixMode === m.value
                        ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div>
                <label
                  htmlFor="shanz-radix-input"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Nilai Input ({activeRadixMeta.label})
                </label>
                <input
                  id="shanz-radix-input"
                  name="radix-value"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  value={radixInput}
                  onChange={(e) => setRadixInput(e.target.value)}
                  placeholder={activeRadixMeta.placeholder}
                  className="font-code mt-1.5 min-h-[42px] w-full rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--accent)] focus:bg-[var(--bg-canvas)] focus:outline-none"
                />
              </div>

              {renderResultTable(radixResult)}
            </>
          )}

          {activeTab === "bandwidth" && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="shanz-bw-speed"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Kecepatan Bandwidth
                  </label>
                  <div className="mt-1.5 flex gap-1.5">
                    <input
                      id="shanz-bw-speed"
                      name="bandwidth-speed"
                      type="text"
                      autoComplete="off"
                      inputMode="decimal"
                      value={bwValue}
                      onChange={(e) => setBwValue(e.target.value)}
                      placeholder="100"
                      className="font-code min-h-[40px] min-w-0 flex-1 rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:bg-[var(--bg-canvas)] focus:outline-none"
                    />
                    <select
                      id="shanz-bw-unit"
                      name="bandwidth-unit"
                      aria-label="Satuan bandwidth"
                      value={bwUnit}
                      onChange={(e) => setBwUnit(e.target.value as BandwidthUnit)}
                      className="min-h-[40px] rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    >
                      <option value="bps">bps</option>
                      <option value="Kbps">Kbps</option>
                      <option value="Mbps">Mbps</option>
                      <option value="Gbps">Gbps</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="shanz-bw-file"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Ukuran File (Estimasi Waktu Transfer)
                  </label>
                  <div className="mt-1.5 flex gap-1.5">
                    <input
                      id="shanz-bw-file"
                      name="transfer-file-size"
                      type="text"
                      autoComplete="off"
                      inputMode="decimal"
                      value={fileSize}
                      onChange={(e) => setFileSize(e.target.value)}
                      placeholder="1"
                      className="font-code min-h-[40px] min-w-0 flex-1 rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:bg-[var(--bg-canvas)] focus:outline-none"
                    />
                    <select
                      id="shanz-bw-file-unit"
                      name="transfer-file-unit"
                      aria-label="Satuan ukuran file"
                      value={fileUnit}
                      onChange={(e) => setFileUnit(e.target.value as FileSizeUnit)}
                      className="min-h-[40px] rounded-[8px] border border-[var(--border-control)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    >
                      <option value="MB">MB</option>
                      <option value="GB">GB</option>
                    </select>
                  </div>
                </div>
              </div>

              {renderResultTable(bwResult)}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
