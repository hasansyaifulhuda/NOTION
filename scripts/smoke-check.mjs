import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

function collectFiles(dir, extensions) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, extensions));
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

// Verify Next.js server build output, SEO metadata, and PWA assets exist.
const nextHtmlPath = path.join(root, ".next", "server", "app", "index.html");
const exportHtmlPath = path.join(root, "out", "index.html");
const indexHtmlPath = fs.existsSync(nextHtmlPath) ? nextHtmlPath : exportHtmlPath;
assert.ok(fs.existsSync(indexHtmlPath), "Built index.html must exist after next build");

const html = fs.readFileSync(indexHtmlPath, "utf8");
assert.ok(html.includes('lang="id"'), 'index.html must declare lang="id"');
assert.ok(/<title>cloudnote<\/title>/i.test(html), "index.html must contain CLOUDNOTE title");
assert.ok(html.includes("nosnippet"), "index.html must include robots nosnippet directive");
assert.ok(html.includes("application/ld+json"), "index.html must contain WebSite JSON-LD");
assert.ok(html.includes('rel="manifest"'), "index.html must link manifest.json");
assert.ok(html.includes("icon.svg"), "index.html must reference icon.svg");

for (const asset of ["manifest.json", "icon.svg", "icon-192.png", "icon-512.png"]) {
  assert.ok(
    fs.existsSync(path.join(root, "public", asset)),
    `public/${asset} must exist for PWA support`
  );
}

const manifest = JSON.parse(
  fs.readFileSync(path.join(root, "public", "manifest.json"), "utf8")
);
assert.equal(manifest.name, "CLOUDNOTE");
assert.equal(manifest.short_name, "CLOUDNOTE");
assert.equal(manifest.display, "standalone");

const swSource = fs.readFileSync(path.join(root, "public", "sw.js"), "utf8");
assert.ok(swSource.includes("cloudnote-cache-v4"), "sw.js must use cloudnote-cache-v4");
assert.ok(swSource.includes("/_next/"), "sw.js must bypass /_next/ chunks");
assert.ok(swSource.includes("/api/"), "sw.js must bypass /api/ routes");

// Verify .agents was preserved untouched.
assert.ok(fs.existsSync(path.join(root, ".agents")), ".agents folder must remain intact");

// Verify zero sensitive server-only credentials leak into client bundles or client code.
const forbiddenSecrets = [
  "SUPABASE_SERVICE_ROLE_KEY",
  "AUTH_SESSION_SECRET",
  "DRIVE_CLIENT_SECRET",
  "DRIVE_REFRESH_TOKEN",
];

for (const filePath of collectFiles(path.join(root, "src"), [".ts", ".tsx", ".css"])) {
  const rel = path.relative(root, filePath);
  const text = fs.readFileSync(filePath, "utf8");
  assert.ok(!text.includes("—"), `Em dash found in ${rel}`);
  assert.ok(
    !/\bconsole\.(?:log|debug|info)\s*\(/.test(text),
    `Development console log found in ${rel}`
  );
  // Server-only session helper and API routes may read AUTH_SESSION_SECRET / SUPABASE_SERVICE_ROLE_KEY.
  const isServerOnly =
    rel.startsWith("src/app/api/") || rel.startsWith("src/lib/server/");
  if (!isServerOnly) {
    for (const secretName of forbiddenSecrets) {
      assert.ok(
        !text.includes(secretName),
        `Forbidden secret reference ${secretName} found in client module ${rel}`
      );
    }
  }
}

for (const filePath of collectFiles(path.join(root, ".next", "static"), [".js", ".css"])) {
  const text = fs.readFileSync(filePath, "utf8");
  for (const secretName of forbiddenSecrets) {
    assert.ok(
      !text.includes(secretName),
      `Forbidden secret reference ${secretName} leaked into ${path.relative(root, filePath)}`
    );
  }
}

// Verify SQL schema enforces RLS on all tables and defines is_admin().
const schemaSql = fs.readFileSync(path.join(root, "supabase", "schema.sql"), "utf8");
assert.ok(schemaSql.includes("enable row level security"), "schema.sql must enable RLS");
assert.ok(schemaSql.includes("public.is_admin()"), "schema.sql must enforce public.is_admin()");
assert.ok(schemaSql.includes("_system_ping"), "schema.sql must define _system_ping");

// Verify keep-alive workflow pings every 4 days with minimal payload.
const workflow = fs.readFileSync(
  path.join(root, ".github", "workflows", "keep-alive.yml"),
  "utf8"
);
assert.ok(workflow.includes("0 3 */4 * *"), "keep-alive.yml must run every 4 days");
assert.ok(workflow.includes("_system_ping"), "keep-alive.yml must target _system_ping");
assert.ok(workflow.includes("return=minimal"), "keep-alive.yml must keep response minimal");

console.log("smoke-check: all assertions passed.");
