import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { load } from "cheerio";

const dist = new URL("../dist/", import.meta.url);
const read = (file) => readFileSync(new URL(file, dist), "utf8");

test("the phone guide and app icons ship with the site", () => {
  const manifest = JSON.parse(read("manifest.webmanifest"));
  assert.equal(manifest.name, "Classical Watch");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "./");
  const $ = load(read("index.html"));
  const guide = $("#install").text();
  assert.match(guide, /iPhone · Safari/);
  assert.match(guide, /Android · Chrome/);
  for (const file of readdirSync(dist).filter((f) => f.endsWith(".html"))) {
    const page = load(read(file));
    assert.match(page('link[rel="manifest"]').attr("href"), /manifest\.webmanifest$/, file);
    assert.ok(page('link[rel="icon"]').length, file);
    assert.ok(page('link[rel="apple-touch-icon"]').length, file);
  }
  const icon = (src, size) => {
    const png = readFileSync(new URL(src, dist));
    assert.equal(png.toString("ascii", 1, 4), "PNG");
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
  };
  icon($('link[rel="apple-touch-icon"]').attr("href"), 180);
  for (const [size, purpose] of [[192, "any"], [512, "any"], [512, "maskable"]]) {
    const entry = manifest.icons.find(
      (item) => item.purpose === purpose && item.sizes === size + "x" + size,
    );
    assert.ok(entry, purpose + " icon at " + size);
    icon(entry.src, size);
  }
});
