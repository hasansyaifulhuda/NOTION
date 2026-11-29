export interface ConverterRow {
  label: string;
  value: string;
  copyValue?: string;
}

export type BaseInputMode = "decimal" | "binary" | "hex" | "dotted";

export type BaseConversionResult =
  | { ok: true; rows: ConverterRow[] }
  | { ok: false; hint: string };

function padBinary8(n: number): string {
  return (n & 0xff).toString(2).padStart(8, "0");
}

function uint32ToDotted(val: number): string {
  return [
    (val >>> 24) & 255,
    (val >>> 16) & 255,
    (val >>> 8) & 255,
    val & 255,
  ].join(".");
}

function uint32ToBinaryGrouped(val: number): string {
  return [
    padBinary8(val >>> 24),
    padBinary8(val >>> 16),
    padBinary8(val >>> 8),
    padBinary8(val),
  ].join(".");
}

function uint32ToHexGrouped(val: number): string {
  return [
    ((val >>> 24) & 255).toString(16).padStart(2, "0"),
    ((val >>> 16) & 255).toString(16).padStart(2, "0"),
    ((val >>> 8) & 255).toString(16).padStart(2, "0"),
    (val & 255).toString(16).padStart(2, "0"),
  ]
    .join(".")
    .toUpperCase();
}

export function convertNetworkNumber(
  rawInput: string,
  mode: BaseInputMode
): BaseConversionResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: false,
      hint: "Masukkan angka desimal, biner, heksadesimal, IPv4, atau MAC address.",
    };
  }

  // Handle dotted IPv4 / Subnet Mask input.
  if (mode === "dotted") {
    const parts = trimmed.split(".");
    if (parts.length !== 4 || parts.some((p) => !/^\d{1,3}$/.test(p))) {
      return {
        ok: false,
        hint: "Format IPv4 / Subnet Mask harus 4 oktet (0-255), contoh: 255.255.255.192",
      };
    }
    const nums = parts.map(Number);
    if (nums.some((n) => n < 0 || n > 255)) {
      return { ok: false, hint: "Setiap oktet harus bernilai 0 sampai 255." };
    }
    const uint32 =
      (((nums[0]! << 24) | (nums[1]! << 16) | (nums[2]! << 8) | nums[3]!) >>> 0);
    const binFull = uint32.toString(2).padStart(32, "0");
    const isMask = /^1*0*$/.test(binFull);
    const cidr = isMask ? binFull.indexOf("0") === -1 ? 32 : binFull.indexOf("0") : null;

    const rows: ConverterRow[] = [
      { label: "Biner (4 x 8-bit)", value: uint32ToBinaryGrouped(uint32) },
      { label: "Biner (32-bit utuh)", value: binFull },
      { label: "Heksadesimal (Oktet)", value: uint32ToHexGrouped(uint32) },
      { label: "Heksadesimal (32-bit)", value: `0x${uint32.toString(16).toUpperCase().padStart(8, "0")}` },
      { label: "Desimal (32-bit)", value: uint32.toString(10) },
    ];
    if (cidr !== null) {
      rows.push({ label: "Prefix CIDR (Mask Valid)", value: `/${cidr}` });
    }
    return { ok: true, rows };
  }

  // Handle 48-bit MAC Address in Hex mode (AA:BB:CC:DD:EE:FF or AA-BB-CC-DD-EE-FF).
  if (mode === "hex" && /^([0-9a-fA-F]{2}[:-]){5}[0-9a-fA-F]{2}$/.test(trimmed)) {
    const octets = trimmed.split(/[:-]/).map((h) => parseInt(h, 16));
    const colonMac = octets
      .map((o) => o.toString(16).padStart(2, "0").toUpperCase())
      .join(":");
    const dashMac = colonMac.replace(/:/g, "-");
    const ciscoMac = `${colonMac.slice(0, 2)}${colonMac.slice(3, 5)}.${colonMac.slice(6, 8)}${colonMac.slice(9, 11)}.${colonMac.slice(12, 14)}${colonMac.slice(15, 17)}`.toLowerCase();
    const bin48 = octets.map(padBinary8).join(" ");
    const decOctets = octets.join(".");
    return {
      ok: true,
      rows: [
        { label: "MAC (Standar IEEE)", value: colonMac },
        { label: "MAC (Windows / Dash)", value: dashMac },
        { label: "MAC (Format Cisco)", value: ciscoMac },
        { label: "Biner (48-bit)", value: bin48 },
        { label: "Oktet Desimal", value: decOctets },
      ],
    };
  }

  let parsedValue: number | null = null;

  if (mode === "decimal") {
    if (!/^\d+$/.test(trimmed)) {
      return { ok: false, hint: "Masukkan bilangan bulat positif 0 sampai 4294967295." };
    }
    const n = Number(trimmed);
    if (!Number.isSafeInteger(n) || n < 0 || n > 0xffffffff) {
      return { ok: false, hint: "Rentang maksimum adalah 32-bit unsigned (0 sampai 4294967295)." };
    }
    parsedValue = n >>> 0;
  } else if (mode === "binary") {
    const cleaned = trimmed.replace(/[.\s_-]/g, "");
    if (!/^[01]{1,32}$/.test(cleaned)) {
      return {
        ok: false,
        hint: "Masukkan digit biner 0 dan 1 (maksimal 32 bit), contoh: 11000000",
      };
    }
    parsedValue = parseInt(cleaned, 2) >>> 0;
  } else if (mode === "hex") {
    const cleaned = trimmed.replace(/^0x/i, "").replace(/[\s_.-]/g, "");
    if (!/^[0-9a-fA-F]{1,8}$/.test(cleaned)) {
      return {
        ok: false,
        hint: "Masukkan nilai heksadesimal (maks 8 digit) atau MAC Address (AA:BB:CC:DD:EE:FF).",
      };
    }
    parsedValue = parseInt(cleaned, 16) >>> 0;
  }

  if (parsedValue === null) {
    return { ok: false, hint: "Input tidak valid." };
  }

  const isByte = parsedValue <= 255;
  const rows: ConverterRow[] = [
    {
      label: "Desimal",
      value: parsedValue.toString(10),
    },
    {
      label: isByte ? "Biner (8-bit)" : "Biner (32-bit)",
      value: isByte ? padBinary8(parsedValue) : uint32ToBinaryGrouped(parsedValue),
    },
    {
      label: "Heksadesimal",
      value: `0x${parsedValue.toString(16).toUpperCase().padStart(isByte ? 2 : 8, "0")}`,
      copyValue: parsedValue.toString(16).toUpperCase(),
    },
  ];

  if (!isByte) {
    rows.push({
      label: "Representasi IPv4",
      value: uint32ToDotted(parsedValue),
    });
  } else {
    rows.push({
      label: "Biner 32-bit penuh",
      value: uint32ToBinaryGrouped(parsedValue),
    });
  }

  return { ok: true, rows };
}

export type BandwidthUnit = "bps" | "Kbps" | "Mbps" | "Gbps";
export type FileSizeUnit = "MB" | "GB";

const UNIT_TO_BPS: Record<BandwidthUnit, number> = {
  bps: 1,
  Kbps: 1_000,
  Mbps: 1_000_000,
  Gbps: 1_000_000_000,
};

function formatCompactNum(n: number): string {
  if (!Number.isFinite(n)) return "0";
  if (n >= 1000) return n.toLocaleString("id-ID", { maximumFractionDigits: 2 });
  if (n >= 1) return n.toLocaleString("id-ID", { maximumFractionDigits: 3 });
  return n.toLocaleString("id-ID", { maximumFractionDigits: 6 });
}

function formatDurationSeconds(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return "-";
  if (totalSeconds < 1) return `${(totalSeconds * 1000).toFixed(0)} ms`;
  if (totalSeconds < 60) return `${totalSeconds.toFixed(1)} detik`;
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.round(totalSeconds % 60);
  if (hrs > 0) return `${hrs} jam ${mins} menit ${secs} detik`;
  return `${mins} menit ${secs} detik`;
}

export function calculateBandwidthConversion(
  rawSpeed: string,
  speedUnit: BandwidthUnit,
  rawFileSize: string,
  fileUnit: FileSizeUnit
): BaseConversionResult {
  const speed = Number(rawSpeed.replace(",", "."));
  if (!Number.isFinite(speed) || speed <= 0) {
    return {
      ok: false,
      hint: "Masukkan kecepatan bandwidth lebih dari 0, contoh: 100 Mbps.",
    };
  }

  const bps = speed * UNIT_TO_BPS[speedUnit];
  const bytesPerSec = bps / 8;
  const kbPerSec = bytesPerSec / 1_000;
  const mbPerSec = bytesPerSec / 1_000_000;
  const gbPerSec = bytesPerSec / 1_000_000_000;

  const fileSize = Number(rawFileSize.replace(",", "."));
  const fileBytes =
    Number.isFinite(fileSize) && fileSize > 0
      ? fileSize * (fileUnit === "GB" ? 1_000_000_000 : 1_000_000)
      : 0;
  const transferSec = fileBytes > 0 ? fileBytes / bytesPerSec : 0;

  const rows: ConverterRow[] = [
    { label: "bps (bit/detik)", value: `${formatCompactNum(bps)} bps` },
    { label: "Kbps", value: `${formatCompactNum(bps / 1_000)} Kbps` },
    { label: "Mbps", value: `${formatCompactNum(bps / 1_000_000)} Mbps` },
    { label: "Gbps", value: `${formatCompactNum(bps / 1_000_000_000)} Gbps` },
    { label: "Kecepatan Unduh (KB/s)", value: `${formatCompactNum(kbPerSec)} KB/s` },
    { label: "Kecepatan Unduh (MB/s)", value: `${formatCompactNum(mbPerSec)} MB/s` },
    { label: "Kecepatan Unduh (GB/s)", value: `${formatCompactNum(gbPerSec)} GB/s` },
  ];

  if (fileBytes > 0) {
    rows.push({
      label: `Estimasi Transfer (${fileSize} ${fileUnit})`,
      value: formatDurationSeconds(transferSec),
    });
  }

  return { ok: true, rows };
}
