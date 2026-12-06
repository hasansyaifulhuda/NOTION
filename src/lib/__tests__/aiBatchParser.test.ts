import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseAiFolderBatch } from "@/lib/aiBatchParser";
import { CLOUDNOTE_AI_PROMPT } from "@/lib/aiPrompt";

describe("parseAiFolderBatch", () => {
  it("returns empty format none for blank input", () => {
    const result = parseAiFolderBatch("   \n\t ");
    expect(result.format).toBe("none");
    expect(result.items).toEqual([]);
    expect(result.sections).toEqual([]);
    expect(result.totalBlocks).toBe(0);
  });

  it("parses === FILE === delimiter batch wrapped in an outer fence, sorts by Order, and resolves icons and colors", () => {
    const raw = [
      "```markdown",
      "=== FILE ===",
      "Section: Konfigurasi Dasar",
      "Order: 2",
      "Title: Setting IP Address & DHCP",
      "Icon: server",
      "Color: blue",
      "--- CONTENT ---",
      "# Setting IP Address & DHCP",
      "Gunakan submenu **IP -> Addresses**.",
      "```mikrotik-winbox",
      "Title: Tambah IP LAN",
      "Path: IP -> Addresses -> [+]",
      "General | Address: 192.168.10.1/24",
      "General | Interface: ether2",
      "CLI: /ip address add address=192.168.10.1/24 interface=ether2",
      "```",
      "",
      "=== FILE ===",
      "Section: Pengenalan",
      "Order: 1",
      "Title: Subnetting & CIDR",
      "Icon: BookOpen",
      "Color: #448361",
      "--- CONTENT ---",
      "| Prefix | Subnet Mask | Host Valid |",
      "| --- | --- | --- |",
      "| /24 | 255.255.255.0 | $2^8 - 2 = 254$ |",
      "```",
    ].join("\n");

    const result = parseAiFolderBatch(raw);
    expect(result.format).toBe("delimiter");
    expect(result.items).toHaveLength(2);
    expect(result.sections).toHaveLength(2);

    // Order sorting puts Order: 1 before Order: 2 inside their sequence
    const first = result.items.find((item) => item.title === "Subnetting & CIDR");
    const second = result.items.find((item) => item.title === "Setting IP Address & DHCP");

    expect(first).toBeDefined();
    expect(first?.iconName).toBe("BookOpen");
    expect(first?.color).toBe("#448361");
    expect(first?.iconSpec).toBe("lucide:BookOpen|#448361");
    expect(first?.blocks.some((b) => b.type === "table")).toBe(true);

    const tableBlock = first?.blocks.find((b) => b.type === "table");
    expect(tableBlock?.rows?.[1]?.[2]).toContain("<sup>8</sup>");

    expect(second).toBeDefined();
    expect(second?.iconName).toBe("Server");
    expect(second?.color).toBe("#337ea9");
    expect(second?.iconSpec).toBe("lucide:Server|#337ea9");
    // Duplicate top-level H1 matching Title is stripped from blocks
    expect(second?.blocks[0]?.type).not.toBe("heading1");
    expect(second?.blocks.some((b) => b.type === "mikrotikWinbox")).toBe(true);
    expect(result.totalBlocks).toBe(
      (first?.blocks.length ?? 0) + (second?.blocks.length ?? 0)
    );
  });

  it("parses JSON batch fallback payloads cleanly", () => {
    const jsonPayload = JSON.stringify({
      items: [
        {
          section: "Routing",
          order: 1,
          title: "Static Route MikroTik",
          icon: "route",
          color: "orange",
          content: "Tambahkan default gateway menuju ISP.\n\n[GAMBAR: Topologi Static Route]",
        },
      ],
    });

    const result = parseAiFolderBatch(jsonPayload);
    expect(result.format).toBe("json");
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.section).toBe("Routing");
    expect(result.items[0]?.title).toBe("Static Route MikroTik");
    expect(result.items[0]?.color).toBe("#d9730d");
    expect(result.items[0]?.blocks.some((b) => b.type === "image")).toBe(true);
  });

  it("keeps CLOUDNOTE_AI_PROMPT in src/lib/aiPrompt.ts synchronized with CLOUDNOTE_AI_PROMPT.txt", () => {
    const promptPath = path.resolve(process.cwd(), "CLOUDNOTE_AI_PROMPT.txt");
    const filePrompt = fs.readFileSync(promptPath, "utf8").trim();
    expect(CLOUDNOTE_AI_PROMPT.trim()).toBe(filePrompt);
  });
});
