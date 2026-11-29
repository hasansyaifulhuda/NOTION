export interface SubnetRow {
  label: string;
  value: string;
  copyValue?: string;
}

export interface SubnetResult {
  ok: true;
  rows: SubnetRow[];
}

export interface SubnetError {
  ok: false;
  hint: string;
}

export type SubnetCalculation = SubnetResult | SubnetError;

function intToIpv4(num: number): string {
  return [
    (num >>> 24) & 255,
    (num >>> 16) & 255,
    (num >>> 8) & 255,
    num & 255,
  ].join(".");
}

function classifyIpv4(octets: [number, number, number, number]): string {
  const [a, b] = octets;

  let ipClass = "Kelas A";
  if (a >= 128 && a <= 191) ipClass = "Kelas B";
  else if (a >= 192 && a <= 223) ipClass = "Kelas C";
  else if (a >= 224 && a <= 239) ipClass = "Kelas D";
  else if (a >= 240) ipClass = "Kelas E";

  let scope = "Public";
  if (
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  ) {
    scope = "Private (RFC 1918)";
  } else if (a === 127) {
    scope = "Loopback";
  } else if (a === 169 && b === 254) {
    scope = "Link-Local (APIPA)";
  } else if (a === 100 && b >= 64 && b <= 127) {
    scope = "Private (CGNAT)";
  } else if (a >= 224 && a <= 239) {
    scope = "Multicast";
  } else if (a >= 240 || a === 0) {
    scope = "Reserved";
  }

  return `${ipClass} / ${scope}`;
}

export function calculateIpv4Subnet(rawInput: string): SubnetCalculation {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: false,
      hint: "Masukkan alamat IPv4 beserta prefix CIDR, contoh: 192.168.10.1/26",
    };
  }

  const slashIdx = trimmed.indexOf("/");
  if (slashIdx === -1) {
    return {
      ok: false,
      hint: "Tambahkan prefix CIDR (/0 sampai /32), contoh: 192.168.10.1/26",
    };
  }

  const ipPart = trimmed.slice(0, slashIdx).trim();
  const prefixPart = trimmed.slice(slashIdx + 1).trim();

  if (!/^\d{1,2}$/.test(prefixPart)) {
    return {
      ok: false,
      hint: "Prefix CIDR harus berupa angka 0 sampai 32.",
    };
  }

  const prefix = Number(prefixPart);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
    return {
      ok: false,
      hint: "Prefix IPv4 harus berada di rentang /0 sampai /32.",
    };
  }

  const parts = ipPart.split(".");
  if (parts.length !== 4 || parts.some((p) => !/^\d{1,3}$/.test(p))) {
    return {
      ok: false,
      hint: "Format IPv4 harus terdiri dari 4 oktet angka (0-255), contoh: 192.168.10.1/26",
    };
  }

  const nums = parts.map(Number);
  if (nums.some((n) => n < 0 || n > 255)) {
    return {
      ok: false,
      hint: "Setiap oktet IPv4 harus bernilai antara 0 sampai 255.",
    };
  }

  const [a, b, c, d] = nums as [number, number, number, number];
  const ipInt = (((a << 24) | (b << 16) | (c << 8) | d) >>> 0);
  const maskInt = prefix === 0 ? 0 : ((0xffffffff << (32 - prefix)) >>> 0);
  const wildcardInt = (~maskInt) >>> 0;
  const networkInt = (ipInt & maskInt) >>> 0;
  const broadcastInt = (networkInt | wildcardInt) >>> 0;

  const networkStr = intToIpv4(networkInt);
  const maskStr = intToIpv4(maskInt);
  const wildcardStr = intToIpv4(wildcardInt);
  const broadcastStr = intToIpv4(broadcastInt);

  let rangeStr: string;
  let hostCountStr: string;

  if (prefix === 32) {
    rangeStr = networkStr;
    hostCountStr = "1 (Host tunggal /32)";
  } else if (prefix === 31) {
    rangeStr = `${networkStr} - ${broadcastStr}`;
    hostCountStr = "2 (Point-to-Point RFC 3021)";
  } else {
    const firstHost = intToIpv4((networkInt + 1) >>> 0);
    const lastHost = intToIpv4((broadcastInt - 1) >>> 0);
    const usable = Math.pow(2, 32 - prefix) - 2;
    rangeStr = `${firstHost} - ${lastHost}`;
    hostCountStr = usable.toLocaleString("id-ID");
  }

  const ipClassType = classifyIpv4([a, b, c, d]);

  return {
    ok: true,
    rows: [
      { label: "Network Address", value: `${networkStr}/${prefix}`, copyValue: networkStr },
      { label: "Subnet Mask", value: maskStr },
      { label: "Wildcard Mask", value: wildcardStr },
      { label: "Broadcast Address", value: broadcastStr },
      { label: "Range Host Valid", value: rangeStr },
      { label: "Jumlah Host Valid", value: hostCountStr },
      { label: "Kelas / Tipe IP", value: ipClassType },
    ],
  };
}

function parseIpv6ToGroups(rawAddr: string): number[] | null {
  const addr = rawAddr.trim().toLowerCase();
  if (!addr) return null;

  const doubleColonParts = addr.split("::");
  if (doubleColonParts.length > 2) return null;

  const parseSegment = (segment: string): number[] | null => {
    if (!segment) return [];
    const pieces = segment.split(":");
    const result: number[] = [];
    for (const piece of pieces) {
      if (!/^[0-9a-f]{1,4}$/.test(piece)) return null;
      result.push(parseInt(piece, 16));
    }
    return result;
  };

  if (doubleColonParts.length === 2) {
    const left = parseSegment(doubleColonParts[0]!);
    const right = parseSegment(doubleColonParts[1]!);
    if (!left || !right) return null;
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    return [...left, ...Array<number>(missing).fill(0), ...right];
  }

  const groups = parseSegment(addr);
  if (!groups || groups.length !== 8) return null;
  return groups;
}

function groupsToBigInt(groups: number[]): bigint {
  let out = BigInt(0);
  const shift = BigInt(16);
  for (const g of groups) {
    out = (out << shift) | BigInt(g);
  }
  return out;
}

function bigIntToGroups(value: bigint): number[] {
  const mask = BigInt(0xffff);
  const shift = BigInt(16);
  const groups = new Array<number>(8);
  let cur = value;
  for (let i = 7; i >= 0; i--) {
    groups[i] = Number(cur & mask);
    cur >>= shift;
  }
  return groups;
}

function formatIpv6Expanded(groups: number[]): string {
  return groups.map((g) => g.toString(16).padStart(4, "0")).join(":");
}

// RFC 5952 canonical IPv6 compression: shorten longest run of >= 2 zero hextets.
function formatIpv6Compressed(groups: number[]): string {
  let bestStart = -1;
  let bestLen = 0;
  let runStart = -1;
  let runLen = 0;

  for (let i = 0; i < 8; i++) {
    if (groups[i] === 0) {
      if (runStart === -1) runStart = i;
      runLen += 1;
      if (runLen > bestLen) {
        bestStart = runStart;
        bestLen = runLen;
      }
    } else {
      runStart = -1;
      runLen = 0;
    }
  }

  const hex = groups.map((g) => g.toString(16));
  if (bestLen < 2 || bestStart === -1) {
    return hex.join(":");
  }

  const left = hex.slice(0, bestStart).join(":");
  const right = hex.slice(bestStart + bestLen).join(":");
  return `${left}::${right}`;
}

function formatBigIntCount(hostBits: number): string {
  if (hostBits === 0) return "1 alamat (2^0)";
  const exact = BigInt(1) << BigInt(hostBits);
  if (hostBits <= 64) {
    return `${exact.toLocaleString("id-ID")} (2^${hostBits})`;
  }
  const str = exact.toString();
  const lead = `${str[0]}.${str.slice(1, 4)}`;
  return `2^${hostBits} (~${lead} x 10^${str.length - 1})`;
}

export function calculateIpv6Subnet(rawInput: string): SubnetCalculation {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: false,
      hint: "Masukkan alamat IPv6 beserta prefix, contoh: 2001:db8:acad:1::1/64",
    };
  }

  const slashIdx = trimmed.indexOf("/");
  if (slashIdx === -1) {
    return {
      ok: false,
      hint: "Tambahkan prefix IPv6 (/0 sampai /128), contoh: 2001:db8:acad:1::1/64",
    };
  }

  const addrPart = trimmed.slice(0, slashIdx).trim();
  const prefixPart = trimmed.slice(slashIdx + 1).trim();

  if (!/^\d{1,3}$/.test(prefixPart)) {
    return {
      ok: false,
      hint: "Prefix IPv6 harus berupa angka 0 sampai 128.",
    };
  }

  const prefix = Number(prefixPart);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 128) {
    return {
      ok: false,
      hint: "Prefix IPv6 harus berada di rentang /0 sampai /128.",
    };
  }

  const groups = parseIpv6ToGroups(addrPart);
  if (!groups) {
    return {
      ok: false,
      hint: "Format IPv6 belum valid. Gunakan heksadesimal 0-9 dan a-f, contoh: 2001:db8:acad:1::1/64",
    };
  }

  const addrBig = groupsToBigInt(groups);
  const full128 = (BigInt(1) << BigInt(128)) - BigInt(1);
  const hostBits = 128 - prefix;
  const hostMask =
    hostBits === 0 ? BigInt(0) : (BigInt(1) << BigInt(hostBits)) - BigInt(1);
  const netMask = full128 ^ hostMask;

  const networkBig = addrBig & netMask;
  const lastBig = networkBig | hostMask;

  const networkGroups = bigIntToGroups(networkBig);
  const lastGroups = bigIntToGroups(lastBig);

  const expanded = formatIpv6Expanded(groups);
  const compressed = formatIpv6Compressed(groups);
  const networkPrefix = `${formatIpv6Compressed(networkGroups)}/${prefix}`;
  const lastAddress = formatIpv6Compressed(lastGroups);
  const totalAddresses = formatBigIntCount(hostBits);

  return {
    ok: true,
    rows: [
      { label: "Expanded Address", value: expanded },
      { label: "Compressed Address", value: compressed },
      { label: "Network Prefix", value: networkPrefix },
      {
        label: "Last Address in Subnet",
        value: lastAddress,
        copyValue: formatIpv6Expanded(lastGroups),
      },
      { label: "Prefix Length", value: `/${prefix} (${hostBits} bit host)` },
      { label: "Total Alamat Subnet", value: totalAddresses },
    ],
  };
}
