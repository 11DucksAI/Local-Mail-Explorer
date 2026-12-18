import fs from "node:fs";
import { session } from "./session.mjs";
import { record } from "./make.mjs";
import { labelNames, labelFolders } from "../src/folders.js";
import assert from "node:assert/strict";
const labels = [
  "Inbox",
  "Inbox/Family",
  "Inbox/Family/Trips",
  "Inbox/Family/Trips,Inbox/Family,Inbox",
  "Inbox/Work",
  "Trash/Family",
  "Sent Items/Family",
  '"Inbox/Family/Places, hotels"',
  "Inbox/Family/Long name that should wrap without displacing the count",
  "Inbox/Family/Trips/2025",
  "[Gmail]/Notes",
];
const content = labels
  .map((tag, i) =>
    record(i).replace(/X-Gmail-Labels: .*/, "X-Gmail-Labels: " + tag),
  )
  .join("");
const { page: p, browser, url, errors } = await session();
try {
  await p.context().setOffline(true);
  await p.addInitScript(() => (window.showSaveFilePicker = undefined));
  await p.goto(url);
  await p.setInputFiles("#file", {
    name: "labels.mbox",
    mimeType: "application/mbox",
    buffer: Buffer.from(content),
  });
  const row = (key) => p.locator('.treeRow[data-key="' + key + '"]');
  const select = async (key, n) => {
    await row(key).locator(".folderName").click();
    assert.equal(await p.locator("#list button").count(), n);
  };
  const count = async (key, n) =>
    assert.equal(await row(key).locator("small").innerText(), String(n));
  await count("Inbox", 2);
  assert.equal(await p.locator("#tree-empty").count(), 0);
  await select("Inbox", 2);
  await select("Inbox/Family", 2);
  await select("Inbox/Family/Trips", 2);
  assert.match(await p.innerText("#scope"), /Inbox › Family › Trips/);
  await p.check("#tree-include");
  await count("Inbox/Family/Trips", 3);
  await count("Inbox/Family", 6);
  await count("Inbox", 8);
  await select("Inbox/Family", 6);
  await p.click("#export");
  await p.click('[data-format="mbox"]');
  const download = p.waitForEvent("download");
  await p.click("#confirmExport");
  const actual = fs.readFileSync(await (await download).path());
  const expected = [1, 2, 3, 7, 8, 9]
    .map((i) =>
      record(i).replace(/X-Gmail-Labels: .*/, "X-Gmail-Labels: " + labels[i]),
    )
    .join("");
  assert.deepEqual(actual, Buffer.from(expected));
  await select("Inbox", 8);
  assert.equal(
    await row("Inbox/Family/Places, hotels").locator("span").innerText(),
    "Places, hotels",
  );
  for (const [width, theme] of [
    [1440, "moon"],
    [390, "sun"],
  ]) {
    await p.setViewportSize({ width, height: 980 });
    await p.click("#" + theme);
    const x = async (key) => (await row(key).locator("svg").boundingBox()).x;
    const start = await x("Inbox"),
      next = await x("Inbox/Family");
    assert.ok(next >= start + 14);
    assert.equal(next, await x("Inbox/Work"));
    assert.equal(
      await x("Inbox/Family/Trips"),
      await x("Inbox/Family/Places, hotels"),
    );
    assert.ok(
      (await x("Inbox/Family/Trips/2025")) > (await x("Inbox/Family/Trips")),
    );
    assert.ok(
      await p
        .locator("#folders")
        .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
    );
    await p
      .locator("#folders")
      .screenshot({ path: "sample-data/labels-" + width + ".png" });
  }
  await p.uncheck("#tree-include");
  await select("Trash", 1);
  await select("Trash/Family", 1);
  await select("Sent Items", 1);
  await select("Sent Items/Family", 1);
  await row("Inbox").locator(".branch").click();
  assert.equal(await row("Inbox/Family").count(), 0);
  await p.selectOption("#lang", "es");
  assert.match(await p.innerText("#folders"), /Incluir subcarpetas/);
  assert.deepEqual(errors, []);
  console.log(
    "PASS nested MBOX, unique counts, virtual parents, quoted commas, duplicate leaf names, desktop/mobile indentation, Spanish",
  );
} finally {
  await browser.close();
}
const rows = Array.from({ length: 168103 }, (_, i) => ({
  tags: labelNames(labels[i % labels.length]),
}));
const counts = new Map();
for (const r of rows)
  for (const k of r.tags) counts.set(k, (counts.get(k) || 0) + 1);
const tree = labelFolders(counts, rows);
assert.equal(
  tree.nodes.get("Inbox").total,
  rows.filter((r) => r.tags.some((t) => t.startsWith("Inbox"))).length,
);
console.log("PASS 168,103 synthetic label records");
