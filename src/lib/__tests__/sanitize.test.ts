import { describe, expect, it } from "vitest";
import {
  normalizeAndSanitizeUrl,
  sanitizeDriveFileId,
  sanitizeEditorBlock,
  sanitizeEditorBlocksArray,
  sanitizeSafeUrl,
  sanitizeSvgMarkup,
  sanitizeTiptapDocument,
} from "@/lib/sanitize";

describe("sanitize security & integrity guards", () => {
  it("blocks dangerous URI schemes, protocol-relative backslash bypasses, and control characters", () => {
    expect(sanitizeSafeUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeSafeUrl("  JaVaScRiPt:alert(document.cookie)")).toBeNull();
    expect(sanitizeSafeUrl("vbscript:msgbox(1)")).toBeNull();
    expect(sanitizeSafeUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(sanitizeSafeUrl("//evil.example/phish")).toBeNull();
    expect(sanitizeSafeUrl("/\\evil.example/phish")).toBeNull();
    expect(sanitizeSafeUrl("https://shanz.my.id/path\u0000")).toBeNull();

    expect(sanitizeSafeUrl("https://shanz.my.id/mikrotik")).toBe(
      "https://shanz.my.id/mikrotik"
    );
    expect(sanitizeSafeUrl("/docs/vlan")).toBe("/docs/vlan");
    expect(normalizeAndSanitizeUrl("shanz.my.id/routing")).toBe(
      "https://shanz.my.id/routing"
    );
  });

  it("strips dangerous SVG elements and attributes while preserving valid Mermaid SVG markup", () => {
    const maliciousSvg = [
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)">',
      "<script>alert(1)</script>",
      '<foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><img src=x onerror=alert(1)></body></foreignObject>',
      '<a href="javascript:alert(2)"><rect width="10" height="10" /></a>',
      '<path d="M0 0 L10 10" onbegin="alert(3)" />',
      "<style>@import url(https://evil.test/x.css); .node { fill: red; }</style>",
      "</svg>",
    ].join("");

    const clean = sanitizeSvgMarkup(maliciousSvg);
    expect(clean.toLowerCase()).not.toContain("<script");
    expect(clean.toLowerCase()).not.toContain("<foreignobject");
    expect(clean.toLowerCase()).not.toContain("onload");
    expect(clean.toLowerCase()).not.toContain("onbegin");
    expect(clean.toLowerCase()).not.toContain("javascript:");
    expect(clean.toLowerCase()).not.toContain("@import");

    const mermaidSvg =
      '<svg id="mermaid-1" viewBox="0 0 120 60" xmlns="http://www.w3.org/2000/svg">' +
      '<marker id="arrow"><path d="M0,0 L10,5 L0,10 z" /></marker>' +
      '<g class="nodes"><rect x="10" y="10" width="80" height="30" /><text x="50" y="28">Router</text></g>' +
      "</svg>";

    const cleanMermaid = sanitizeSvgMarkup(mermaidSvg);
    expect(cleanMermaid).toContain("<svg");
    expect(cleanMermaid).toContain("<marker");
    expect(cleanMermaid).toContain("<path");
    expect(cleanMermaid).toContain("Router");
  });

  it("validates Google Drive IDs and preserves sanitized editor blocks", () => {
    expect(sanitizeDriveFileId("1AbC_dEfGhI-jKlMnOpQrStUvWxYz01234")).toBe(
      "1AbC_dEfGhI-jKlMnOpQrStUvWxYz01234"
    );
    expect(sanitizeDriveFileId("../etc/passwd")).toBeUndefined();
    expect(sanitizeDriveFileId("bad/id?x=1")).toBeUndefined();
    expect(sanitizeDriveFileId("abc")).toBeUndefined();

    const sanitizedMikrotik = sanitizeEditorBlock({
      id: "b1",
      type: "mikrotikWinbox",
      mikrotikData: {
        title: "NAT Masquerade",
        winboxPath: "IP -> Firewall -> NAT",
        params: [
          {
            id: "p1",
            tab: "General",
            field: "Chain",
            value: "srcnat",
          },
        ],
        cliCommand: "/ip firewall nat add chain=srcnat action=masquerade",
      },
    });

    expect(sanitizedMikrotik?.type).toBe("mikrotikWinbox");
    expect(sanitizedMikrotik?.mikrotikData?.params[0]?.value).toBe("srcnat");

    const sanitizedDoc = sanitizeTiptapDocument({
      type: "doc",
      content: [],
      blocks: [
        {
          id: "b2",
          type: "paragraph",
          text: "Gunakan [color:#337ea9]VLAN 10[/color] untuk siswa.",
        },
      ],
      meta: {
        is_folder: true,
        visibility: "pin",
        has_pin: true,
      },
    });
    expect(sanitizedDoc.blocks).toHaveLength(1);
    expect(sanitizedDoc.blocks?.[0]?.text).toContain("[color:#337ea9]");
    expect(sanitizedDoc.meta?.is_folder).toBe(true);
    expect(sanitizedDoc.meta?.visibility).toBe("pin");
    expect(sanitizedDoc.meta?.has_pin).toBe(true);

    const oversizedTable = Array.from({ length: 150 }, () =>
      Array.from({ length: 25 }, () => "x".repeat(4500))
    );
    const cleanedArray = sanitizeEditorBlocksArray([
      { id: "t1", type: "table", rows: oversizedTable },
      { id: "bad", type: "bookmark", url: "javascript:alert(1)" },
    ]);
    expect(cleanedArray).toHaveLength(2);
    expect(cleanedArray[0]?.rows).toHaveLength(120);
    expect(cleanedArray[0]?.rows?.[0]).toHaveLength(20);
    expect(cleanedArray[0]?.rows?.[0]?.[0]).toHaveLength(4000);
    expect(cleanedArray[1]?.url).toBe("");
  });
});
