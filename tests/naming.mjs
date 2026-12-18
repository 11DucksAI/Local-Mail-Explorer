import { session } from "./session.mjs";
import { record } from "./make.mjs";
import { PDFDocument } from "pdf-lib";
import assert from "node:assert/strict";
import fs from "node:fs";
const { browser, page: p, url, errors } = await session();
try {
  await p.addInitScript(() => {
    window.showSaveFilePicker = async ({ suggestedName }) => {
      window.suggested = suggestedName;
      throw new DOMException("Test cancel", "AbortError");
    };
  });
  await p.goto(url);
  await p.click("#moon");
  await p.setInputFiles("#file", {
    name: "project.mbox",
    mimeType: "application/mbox",
    buffer: Buffer.from(
      Array.from({ length: 64 }, (_, i) => record(i)).join(""),
    ),
  });
  await p.click("#checkAll");
  await p.click("#export");
  const preview = () => p.innerText("#previewName");
  assert.equal(await preview(), "2024-01-02 - José - Café 0 - 64 messages.pdf");
  await p.locator("#actions").screenshot({ path: "sample-data/naming.png" });
  async function alignment() {
    const values = await p.evaluate(() => {
      const x = (q) => document.querySelector(q).getBoundingClientRect();
      const confirm = x("#confirmExport"),
        btn = document.querySelector("#confirmExport");
      const range = document.createRange();
      range.selectNodeContents(btn.lastChild);
      const left = x("#confirmExport svg").left,
        right = range.getBoundingClientRect().right;
      const textLeft = (fmt) => {
        range.selectNodeContents(
          document.querySelector('[data-format="' + fmt + '"]').lastChild,
        );
        return range.getBoundingClientRect().left;
      };
      return [
        Math.abs((left + right - confirm.left - confirm.right) / 2),
        Math.abs(textLeft("attachments") - textLeft("pdf")),
        x("#actions").width <= innerWidth,
      ];
    });
    console.log("center offset, label offset, fits", values);
    assert.ok(values[0] < 2 && values[1] < 2 && values[2]);
  }
  await alignment();
  await p.uncheck("#opt-date");
  await p.uncheck("#opt-sender");
  assert.equal(await preview(), "Café 0 - 64 messages.pdf");
  await p.click("#confirmExport");
  assert.equal(
    await p.evaluate(() => window.suggested),
    "Café 0 - 64 messages.pdf",
  );
  await p.click("#export");
  await p.fill("#customName", "Family / Travel.pdf");
  assert.equal(await preview(), "Family _ Travel.pdf");
  await p.click("#confirmExport");
  assert.equal(await p.evaluate(() => window.suggested), "Family _ Travel.pdf");
  await p.evaluate(() => (window.showSaveFilePicker = undefined));
  await p.click("#export");
  await p.check("#opt-date");
  const expected = await preview();
  const d = p.waitForEvent("download", { timeout: 30000 });
  await p.click("#confirmExport");
  const done = await d;
  assert.equal(done.suggestedFilename(), expected);
  const doc = await PDFDocument.load(fs.readFileSync(await done.path()));
  assert.equal(doc.getPageCount(), 64);
  await p.selectOption("#lang", "es");
  await p.click("#sun");
  await p.setViewportSize({ width: 390, height: 780 });
  await p.click("#export");
  await alignment();
  assert.match(await preview(), /64 mensajes.pdf$/);
  await p.keyboard.press("Escape");
  for (const lang of ["es", "en"]) {
    await p.selectOption("#lang", lang);
    await p.click("#faq");
    assert.match(
      await p.innerText("#favor"),
      lang === "es" ? /opcional/ : /optional/,
    );
    assert.equal(await p.locator("#favor a").count(), 2);
    await p.keyboard.press("Escape");
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS combined 64-message PDF, name options, custom name, save suggestion, fallback, alignment, voluntary credit",
  );
} finally {
  await browser.close();
}
