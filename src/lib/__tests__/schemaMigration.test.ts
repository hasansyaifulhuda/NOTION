import { describe, expect, it } from "vitest";
import {
  CURRENT_SCHEMA_VERSION,
  isExpiredTrashTimestamp,
  migratePageSchema,
} from "@/lib/schemaMigration";
import type { WorkspacePage } from "@/types/workspace";

describe("migratePageSchema & retention helpers", () => {
  it("upgrades legacy ContentBlock[] pages to doc blocks with schema_version = 1", () => {
    const legacy = {
      id: "00000000-0000-4000-8000-000000000010",
      parent_id: null,
      slug: "legacy-page",
      title: "Catatan Lama",
      icon: null,
      cover_url: null,
      content_md: "Halo dunia",
      blocks: [
        { id: "c1", type: "heading", level: 2, text: "Judul Sub" },
        { id: "c2", type: "code", text: "ip address print" },
      ],
      position: 1,
      is_published: true,
      deleted_at: null,
      created_at: "2024-01-01T00:00:00.000Z",
      updated_at: "2024-01-01T00:00:00.000Z",
    } as WorkspacePage;

    const migrated = migratePageSchema(legacy);
    expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(!Array.isArray(migrated.blocks)).toBe(true);
    if (!Array.isArray(migrated.blocks)) {
      expect(migrated.blocks.meta?.schema_version).toBe(1);
      expect(migrated.blocks.blocks).toHaveLength(2);
      expect(migrated.blocks.blocks?.[0]?.type).toBe("heading2");
      expect(migrated.blocks.blocks?.[1]?.type).toBe("codeBlock");
    }
  });

  it("identifies trashed items older than 30 days accurately", () => {
    const now = Date.parse("2026-12-07T00:00:00.000Z");
    expect(isExpiredTrashTimestamp("2026-10-01T00:00:00.000Z", now)).toBe(true);
    expect(isExpiredTrashTimestamp("2026-11-25T00:00:00.000Z", now)).toBe(false);
    expect(isExpiredTrashTimestamp(null, now)).toBe(false);
  });
});
