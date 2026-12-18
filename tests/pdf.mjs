import { session } from "./session.mjs";
import fs from "node:fs";
import assert from "node:assert/strict";
import { unzipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
import { messageName, uniqueNames } from "../src/exports.js";
const { page: p, browser, url, errors } = await session();
try {
  const unique = uniqueNames();
  assert.deepEqual(["Foo", "foo", "Foo (2)"].map(unique), [
    "Foo",
    "foo (2)",
    "Foo (2) (2)",
  ]);
  assert.equal(messageName({ sub: "CON" }, { subject: true }), "_CON");
  await p.addInitScript(() => (window.showSaveFilePicker = undefined));
  await p.goto(url);
  const files = [];
  for (const i of [1, 2, 3]) {
    const img = await p.evaluate((i) => {
      const c = document.createElement("canvas");
      c.width = 360;
      c.height = 100;
      const ctx = c.getContext("2d");
      ctx.fillStyle = ["", "#0a7993", "#984622", "#19552f"][i];
      ctx.fillRect(0, 0, 360, 100);
      ctx.font = "bold 30px Arial";
      ctx.fillStyle = "white";
      ctx.fillText("ZURICH   /   0" + i, 24, 60);
      return c.toDataURL(i === 2 ? "image/jpeg" : "image/png");
    }, i);
    const html = `<h2 style="color:#075387">Trip number ${i}</h2><p>Here is the <strong>travel schedule</strong> for this summer.</p>
<table><tr><th style="background-color:#14485b;color:white">City</th><th>Departure</th></tr><tr><td>Basel</td><td>09:30</td></tr></table><p><img src="${i === 3 ? img : "cid:logo@demo"}"></p>
<img src="https://example.invalid/tracking"><div style="background:url(https://example.invalid/tracking2)">Safe content</div>
${i === 1 ? Array.from({ length: 115 }, (_, j) => "<p>Entry " + String(j).padStart(3, "0") + " end</p>").join("") : ""}<p>Final line ${i}</p>`;
    const m = [
      "From: Jane Smith <jane@example.com>",
      "To: alex@example.com",
      "Date: Tue, 02 Jan 2024 16:00:00 +0000",
      "Subject: Summer trip",
      "MIME-Version: 1.0",
      'Content-Type: multipart/mixed; boundary="demo"',
      "",
      "--demo",
      "Content-Type: text/html; charset=UTF-8",
      "",
      html,
    ];
    if (i !== 3)
      m.push(
        "--demo",
        "Content-Type: " + img.split(";")[0].slice(5),
        "Content-ID: <logo@demo>",
        'Content-Disposition: inline; filename="badge.png"',
        "Content-Transfer-Encoding: base64",
        "",
        img.split(",")[1],
      );
    m.push("--demo--", "");
    files.push({
      name: i + ".eml",
      mimeType: "message/rfc822",
      buffer: Buffer.from(m.join("\r\n")),
    });
  }
  await p.setInputFiles("#file", files);
  await p.click("#checkAll");
  async function open(fmt) {
    await p.click("#export");
    await p.click('[data-format="' + fmt + '"]');
  }
  async function save() {
    const d = p.waitForEvent("download", { timeout: 12000 });
    await p.click("#confirmExport");
    const f = await d;
    return fs.readFileSync(await f.path());
  }
  await open("pdf");
  const combined = await save();
  fs.writeFileSync("sample-data/formatted.pdf", combined);
  const doc = await PDFDocument.load(combined);
  assert.ok(doc.getPageCount() >= 6);
  await open("pdfs");
  console.log(await p.innerText("#previewName"));
  assert.equal(
    await p.innerText("#previewName"),
    "2024-01-02 - Jane Smith - Summer trip.pdf",
  );
  await p.locator("#actions").screenshot({ path: "sample-data/options.png" });
  const individual = unzipSync(await save());
  assert.equal(Object.keys(individual).length, 3);
  let total = 0;
  for (const [i, b] of Object.values(individual).entries()) {
    total += (await PDFDocument.load(b)).getPageCount();
    fs.writeFileSync("sample-data/split" + i + ".pdf", b);
  }
  assert.equal(total, doc.getPageCount());
  await open("emls");
  await p.uncheck("#opt-date");
  await p.uncheck("#opt-sender");
  await p.uncheck("#opt-subject");
  assert.ok(await p.isDisabled("#confirmExport"));
  await p.check("#opt-subject");
  const mails = unzipSync(await save());
  assert.deepEqual(Object.keys(mails), [
    "Summer trip.eml",
    "Summer trip (2).eml",
    "Summer trip (3).eml",
  ]);
  for (const [i, b] of Object.values(mails).entries())
    assert.deepEqual(Buffer.from(b), files[i].buffer);
  await open("pdf");
  for (const id of ["rich", "images", "headers", "attachments"])
    await p.uncheck("#opt-" + id);
  await p.uncheck("#options .creditChoice input");
  fs.writeFileSync("sample-data/plain.pdf", await save());
  await p.selectOption("#lang", "es");
  await open("pdfs");
  assert.equal(await p.innerText("#previewName"), "Summer trip.pdf");
  await p.setViewportSize({ width: 390, height: 760 });
  assert.ok(
    await p.evaluate(() => {
      const d = document.querySelector("#actions");
      return d.scrollWidth <= d.clientWidth;
    }),
  );
  await p.keyboard.press("Escape");
  await p.goto(url);
  await p.setInputFiles("#file", "sample-data/demo.mbox");
  await open("pdf");
  await p.click("#confirmExport");
  await p.click("#cancel");
  await p.waitForFunction(() =>
    document.querySelector("#status").textContent.includes("Canceled"),
  );
  assert.equal(await p.locator("body > div[inert]").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "PASS PDF batch",
    total,
    "pages, 3 split files, EML names, Spanish mobile",
  );
} finally {
  console.log(await p.innerText("#status"));
  await browser.close();
}
