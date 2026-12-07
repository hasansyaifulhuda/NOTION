import { describe, expect, it } from "vitest";
import { compilePklDocx, filterReportPages } from "@/lib/reportCompiler";
import { sanitizeImageUrl } from "@/lib/sanitize";
import type { WorkspacePage } from "@/types/workspace";

function makePage(overrides: Partial<WorkspacePage>): WorkspacePage {
  return {
    id: crypto.randomUUID(),
    parent_id: null,
    slug: "catatan-pkl",
    title: "Catatan PKL",
    icon: "lucide:FileText",
    cover_url: null,
    content_md: "Konfigurasi dasar router",
    blocks: {
      type: "doc",
      content: [],
      blocks: [{ id: "b1", type: "paragraph", text: "Konfigurasi dasar router" }],
    },
    position: 0,
    is_published: true,
    deleted_at: null,
    created_at: "2026-10-05T08:00:00.000Z",
    updated_at: "2026-10-05T08:00:00.000Z",
    ...overrides,
  };
}

describe("filterReportPages", () => {
  it("filters nested pages by folderId and chronological date range", () => {
    const folder = makePage({
      id: "f1",
      title: "Folder PKL",
      blocks: { type: "doc", content: [], blocks: [], meta: { is_folder: true } },
    });
    const otherFolder = makePage({
      id: "f2",
      title: "Folder Lain",
      blocks: { type: "doc", content: [], blocks: [], meta: { is_folder: true } },
    });
    const p1 = makePage({
      id: "p1",
      parent_id: "f1",
      title: "Hari 2",
      created_at: "2026-10-02T09:00:00.000Z",
    });
    const p2 = makePage({
      id: "p2",
      parent_id: "f1",
      title: "Hari 1",
      created_at: "2026-10-01T09:00:00.000Z",
    });
    const pOut = makePage({
      id: "p3",
      parent_id: "f1",
      title: "Terlalu Lama",
      created_at: "2026-09-20T09:00:00.000Z",
    });
    const pOther = makePage({
      id: "p4",
      parent_id: "f2",
      title: "Beda Folder",
      created_at: "2026-10-03T09:00:00.000Z",
    });

    const res = filterReportPages([folder, otherFolder, p1, p2, pOut, pOther], {
      folderId: "f1",
      startDate: "2026-10-01",
      endDate: "2026-10-31",
    });

    expect(res.map((p) => p.title)).toEqual(["Hari 1", "Hari 2"]);
  });
});

describe("compilePklDocx & local-media sanitize", () => {
  it("allows safe local-media outbox URLs in sanitizeImageUrl", () => {
    expect(sanitizeImageUrl("local-media://abc12345-def6")).toBe(
      "local-media://abc12345-def6"
    );
    expect(sanitizeImageUrl("local-media://bad/path?x=1")).toBeNull();
  });

  it("compiles a valid PKZIP .docx blob containing document.xml", async () => {
    const page = makePage({
      title: "Setting VLAN MikroTik",
      blocks: {
        type: "doc",
        content: [],
        blocks: [
          { id: "h1", type: "heading1", text: "Topologi" },
          {
            id: "mk1",
            type: "mikrotikWinbox",
            mikrotikData: {
              title: "Bridge VLAN",
              winboxPath: "Bridge -> VLANs",
              params: [{ id: "r1", field: "VLAN IDs", value: "10,20" }],
              cliCommand: "/interface/bridge/vlan/add vlan-ids=10,20",
            },
          },
          {
            id: "tb1",
            type: "table",
            rows: [
              ["Interface", "IP"],
              ["ether1", "10.10.10.1/24"],
            ],
          },
        ],
      },
    });

    const result = await compilePklDocx([page], {
      title: "Laporan PKL Jaringan",
      studentName: "Shanz Test",
      studentId: "12345",
      companyName: "PT Net",
      supervisorName: "Budi",
      startDate: "2026-10-01",
      endDate: "2026-10-31",
      includeImages: false,
    });

    expect(result.filename).toBe("laporan-pkl-shanz-test.docx");
    expect(result.pageCount).toBe(1);
    const bytes = new Uint8Array(await result.blob.arrayBuffer());
    // PKZIP local file magic signature: PK\x03\x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);
    const rawText = new TextDecoder().decode(bytes);
    expect(rawText).toContain("word/document.xml");
    expect(rawText).toContain("Setting VLAN MikroTik");
    expect(rawText).toContain("/interface/bridge/vlan/add vlan-ids=10,20");
  });
});
