import { session } from "./session.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PDFDocument } from "pdf-lib";
const { browser, page: p, url, errors } = await session();
try {
  await p.addInitScript(() => (window.showSaveFilePicker = undefined));
  await p.goto(url);
  const notice = "Si no puede leer este correo correctamente haga clic aquí";
  const markup = `<table role="presentation" width="760"><tr><td colspan="2">&nbsp;</td></tr>
<tr><td width="580">Noticias de septiembre</td><td><table width="600"><tr><td width="570">Boletín mensual</td><td width="14">${notice}</td></tr>
<tr><td colspan="2"><img src="https://example.invalid/banner.jpg" alt="Oferta de septiembre"></td></tr>
<tr><td style="display:none">MOBILE DUPLICATE</td><td><img width="1" src="https://example.invalid/pixel"></td></tr></table></td></tr></table>
<table><tr><th>City</th><th>Price</th></tr><tr><td>Basel</td><td>CHF 25</td></tr></table>
<p>Final paragraph</p>`;
  const buffer = Buffer.from(
    [
      "From: Newsletter <news@example.com>",
      "To: Reader <reader@example.org>",
      "Subject: September newsletter",
      "Content-Type: text/html; charset=utf-8",
      "",
      markup,
    ].join("\r\n"),
  );
  await p.setInputFiles("#file", {
    name: "newsletter.eml",
    mimeType: "message/rfc822",
    buffer,
  });
  await p.click("aside button");
  await p.waitForSelector("#body th");
  const stats = await p
    .locator("#body")
    .evaluate((e) => [e.scrollHeight, e.scrollWidth, e.clientWidth]);
  const d = p.waitForEvent("download");
  await p.locator("#reader .bar button").nth(2).click();
  await p.click("#confirmExport");
  const data = fs.readFileSync(await (await d).path());
  const doc = await PDFDocument.load(data);
  console.log(
    "Reader height,width,visible width",
    stats,
    "PDF pages",
    doc.getPageCount(),
  );
  fs.writeFileSync("sample-data/newsletter.pdf", data);
  if (process.argv.includes("--baseline")) process.exitCode = 0;
  else {
    assert.ok(stats[0] < 420 && stats[1] <= stats[2] + 1);
    assert.equal(doc.getPageCount(), 1);
    assert.equal(await p.locator("#body table").count(), 1);
    assert.equal(await p.locator("#body img").count(), 0);
    assert.ok(await p.isVisible(".privacy"));
    const text = await p.innerText("#body");
    assert.ok(
      text.includes(notice) &&
        text.includes("Oferta de septiembre") &&
        text.includes("Final paragraph"),
    );
    assert.ok(!text.includes("MOBILE DUPLICATE"));
    assert.deepEqual(errors, []);
    console.log("PASS nested layout, alt text, real table, offline isolation");
  }
} finally {
  await browser.close();
}
