import { describe, expect, it } from "vitest";
import {
  blocksToMarkdown,
  blocksToMikrotikRsc,
  collectDescendantIds,
  computeAutoFitTableLayout,
  extractMikrotikCliCommands,
  getPageVisibility,
  isPageAccessibleToRole,
  parseAiMarkdownToBlocks,
} from "@/lib/blocks";
import type { WorkspacePage } from "@/types/workspace";

function makePage(overrides: Partial<WorkspacePage> & { id: string }): WorkspacePage {
  return {
    parent_id: null,
    title: "Untitled",
    slug: overrides.id,
    icon: "lucide:FileText",
    cover_url: null,
    content_md: "",
    blocks: { type: "doc", content: [], blocks: [] },
    is_published: true,
    position: 0,
    deleted_at: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("blocks parser & serializers", () => {
  it("parses mikrotik-winbox fence into structured mikrotikData and round-trips to Markdown", () => {
    const md = [
      "```mikrotik-winbox",
      "Title: Konfigurasi Hotspot Walled Garden",
      "Path: IP -> Hotspot -> Tab Walled Garden",
      "General | Action: allow",
      "General | Dst. Host: *ujian.sekolah.sch.id*",
      "CLI: /ip hotspot walled-garden add action=allow dst-host=*ujian.sekolah.sch.id*",
      "```",
    ].join("\n");

    const blocks = parseAiMarkdownToBlocks(md);
    expect(blocks).toHaveLength(1);
    const block = blocks[0];
    expect(block?.type).toBe("mikrotikWinbox");
    expect(block?.mikrotikData?.title).toBe("Konfigurasi Hotspot Walled Garden");
    expect(block?.mikrotikData?.winboxPath).toBe("IP -> Hotspot -> Tab Walled Garden");
    expect(block?.mikrotikData?.params).toHaveLength(2);
    expect(block?.mikrotikData?.params[0]?.tab).toBe("General");
    expect(block?.mikrotikData?.params[0]?.field).toBe("Action");
    expect(block?.mikrotikData?.params[0]?.value).toBe("allow");
    expect(block?.mikrotikData?.cliCommand).toContain("/ip hotspot walled-garden add");

    const serialized = blocksToMarkdown("Hotspot", blocks);
    expect(serialized).toContain("```mikrotik-winbox");
    expect(serialized).toContain("Title: Konfigurasi Hotspot Walled Garden");
    expect(serialized).toContain("Path: IP -> Hotspot -> Tab Walled Garden");
    expect(serialized).toContain("CLI: /ip hotspot walled-garden add");
  });

  it("parses Markdown tables, formats inline math exponents, and preserves image placeholders", () => {
    const md = [
      "## Subnetting IPv4",
      "",
      "Jumlah host valid adalah $2^7 - 2 = 126$.",
      "",
      "| Blok | Network | Broadcast |",
      "| --- | --- | --- |",
      "| A | 192.168.1.0/25 | 192.168.1.127 |",
      "",
      "[GAMBAR: Diagram Topologi LAN]",
    ].join("\n");

    const blocks = parseAiMarkdownToBlocks(md);
    expect(blocks.map((b) => b.type)).toEqual([
      "heading2",
      "paragraph",
      "table",
      "image",
    ]);

    const paragraph = blocks[1];
    expect(paragraph?.text).toContain("2<sup>7</sup> - 2 = 126");

    const table = blocks[2];
    expect(table?.rows).toHaveLength(2);
    expect(table?.colWidths).toHaveLength(3);

    const image = blocks[3];
    expect(image?.alt).toBe("Diagram Topologi LAN");
    expect(image?.caption).toBe("Diagram Topologi LAN");
  });

  it("computes normalized auto-fit column widths and scales down wide tables", () => {
    const narrow = computeAutoFitTableLayout([
      ["No", "Interface", "Keterangan Panjang Sekali Untuk Port Ether1"],
      ["1", "ether1", "Uplink ISP Fiber Optic Utama"],
    ]);
    expect(narrow.tableScale).toBe(100);
    expect(narrow.tableLayoutMode).toBe("autoFit");
    expect(narrow.colWidths).toHaveLength(3);
    expect(narrow.colWidths[2]!).toBeGreaterThan(narrow.colWidths[0]!);

    const wideHeaders = Array.from({ length: 9 }, (_, i) => `Kolom_${i + 1}`);
    const wide = computeAutoFitTableLayout([wideHeaders]);
    expect(wide.tableScale).toBe(75);
    expect(wide.colWidths).toHaveLength(9);
  });

  it("collects nested descendants and enforces guest visibility across folder hierarchy", () => {
    const publicFolder = makePage({ id: "f-pub", is_published: true });
    const privateFolder = makePage({ id: "f-priv", is_published: false });
    const sectionRow = makePage({
      id: "sec-1",
      parent_id: "f-pub",
      blocks: { type: "doc", content: [], meta: { is_section: true }, blocks: [] },
    });
    const fileInPublic = makePage({
      id: "doc-pub",
      parent_id: "f-pub",
      is_published: true,
    });
    const fileInsidePrivateFolder = makePage({
      id: "doc-hidden",
      parent_id: "f-priv",
      is_published: true,
    });
    const trashedFile = makePage({
      id: "doc-trash",
      parent_id: "f-pub",
      deleted_at: "2026-01-02T00:00:00.000Z",
    });

    const all = [
      publicFolder,
      privateFolder,
      sectionRow,
      fileInPublic,
      fileInsidePrivateFolder,
      trashedFile,
    ];
    const byId = new Map(all.map((p) => [p.id, p]));

    const descendants = collectDescendantIds("f-pub", all);
    expect(Array.from(descendants).sort()).toEqual(["doc-pub", "doc-trash", "sec-1"]);

    expect(isPageAccessibleToRole(fileInPublic, byId, "guest")).toBe(true);
    expect(isPageAccessibleToRole(fileInsidePrivateFolder, byId, "guest")).toBe(false);
    expect(isPageAccessibleToRole(sectionRow, byId, "guest")).toBe(false);
    expect(isPageAccessibleToRole(trashedFile, byId, "guest")).toBe(false);

    expect(isPageAccessibleToRole(fileInsidePrivateFolder, byId, "admin")).toBe(true);
    expect(isPageAccessibleToRole(trashedFile, byId, "admin")).toBe(false);
  });

  it("extracts MikroTik CLI commands into clean .rsc export scripts and resolves visibility modes", () => {
    const md = [
      "```mikrotik-winbox",
      "Title: Bridge LAN",
      "Path: Bridge -> Bridges",
      "General | Name: bridge-lan",
      "CLI: /interface bridge add name=bridge-lan",
      "```",
      "",
      "```mikrotik",
      "/ip dhcp-client add interface=ether1 disabled=no",
      "```",
      "",
      "```cisco",
      "interface GigabitEthernet0/0",
      "```",
    ].join("\n");

    const blocks = parseAiMarkdownToBlocks(md);
    const cmds = extractMikrotikCliCommands(blocks);
    expect(cmds).toEqual([
      "/interface bridge add name=bridge-lan",
      "/ip dhcp-client add interface=ether1 disabled=no",
    ]);

    const rsc = blocksToMikrotikRsc(
      "Lab Dasar",
      blocks,
      new Date("2026-12-06T01:00:00.000Z")
    );
    expect(rsc).toContain("# CLOUDNOTE MikroTik RouterOS Script");
    expect(rsc).toContain("# Materi: Lab Dasar");
    expect(rsc).toContain("/interface bridge add name=bridge-lan");
    expect(rsc).toContain("/ip dhcp-client add interface=ether1 disabled=no");
    expect(rsc).not.toContain("GigabitEthernet0/0");

    expect(
      blocksToMikrotikRsc("Kosong", [{ id: "p1", type: "paragraph", text: "Halo" }])
    ).toBe("");

    const pinPage = makePage({
      id: "pin-1",
      is_published: false,
      blocks: {
        type: "doc",
        content: [],
        blocks: [],
        meta: { visibility: "pin", has_pin: true },
      },
    });
    expect(getPageVisibility(pinPage)).toBe("pin");
    expect(getPageVisibility(makePage({ id: "pub-1", is_published: true }))).toBe("public");
    expect(getPageVisibility(makePage({ id: "priv-1", is_published: false }))).toBe("private");
  });
});
