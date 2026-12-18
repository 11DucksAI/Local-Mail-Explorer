import { session } from "./session.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PDFDocument } from "pdf-lib";
const { browser, page: p, url, errors } = await session();
try {
  await p.addInitScript(() => (window.showSaveFilePicker = undefined));
  for (const file of fs.readdirSync("fixtures")) {
    await p.goto(url);
    await p.setInputFiles("#file", "fixtures/" + file);
    await p.waitForSelector("#list button", { timeout: 30000 });
    const n = Math.min(await p.locator("#list input").count(), 3);
    for (let i = 0; i < n; i++) await p.locator("#list input").nth(i).check();
    await p.click("#export");
    const download = p.waitForEvent("download", { timeout: 20000 });
    await p.click("#confirmExport");
    const pdf = await PDFDocument.load(
      fs.readFileSync(await (await download).path()),
    );
    console.log(
      file.split(".").pop(),
      n,
      "messages",
      pdf.getPageCount(),
      "pages",
    );
    assert.ok(pdf.getPageCount() >= n);
  }
  assert.deepEqual(errors, []);
} finally {
  console.log(await p.innerText("#status"));
  await browser.close();
}
