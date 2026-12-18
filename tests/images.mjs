import { session } from "./session.mjs";
import { PDFDocument } from "pdf-lib";
import assert from "node:assert/strict";
import fs from "node:fs";
const { browser, page: p, url, errors } = await session();
try {
  await p.addInitScript(() => {
    window.showSaveFilePicker = undefined;
  });
  await p.goto(url);
  const img = fs.readFileSync("assets/duck.webp").toString("base64");
  const sample = [
    "From: Anna Keller <anna@example.org>",
    "To: Alex <alex@example.org>",
    "Subject: Summer trip to Switzerland",
    "Date: Fri, 18 Dec 2026 10:00:00 +0100",
    "MIME-Version: 1.0",
    'Content-Type: multipart/mixed; boundary="part"',
    "",
    "--part",
    "Content-Type: text/html; charset=UTF-8",
    "",
    `<p>Hi Alex,</p><p>Here are our travel plans for the summer. <img src="cid:photo@travel"></p><p>See you in Zurich! <img src="data:image/webp;base64,${img}"></p><img src="https://example.invalid/pixel" onerror="window.bad=true"><script>window.bad=true</script>`,
    "--part",
    "Content-Type: image/webp",
    "Content-ID: <photo@travel>",
    'Content-Disposition: inline; filename="duck.webp"',
    "Content-Transfer-Encoding: base64",
    "",
    img,
  ];
  for (const name of ["Tickets.pdf", "Itinerary.docx", "Budget.xlsx"])
    sample.push(
      "--part",
      "Content-Type: application/octet-stream",
      'Content-Disposition: attachment; filename="' + name + '"',
      "",
      "sample",
    );
  sample.push("--part--", "");
  await p.setInputFiles("#file", {
    name: "travel.eml",
    mimeType: "message/rfc822",
    buffer: Buffer.from(sample.join("\r\n")),
  });
  await p.click("aside button");
  await p.waitForSelector("#body img");
  await p.locator("#body img").last().scrollIntoViewIfNeeded();
  await p.waitForFunction(
    () =>
      [...document.querySelectorAll("#body img")].filter(
        (i) => i.naturalWidth === 24,
      ).length === 2,
  );
  assert.equal(await p.locator("#body img").count(), 2);
  assert.equal(await p.evaluate(() => !!window.bad), false);
  assert.ok(await p.isVisible(".privacy"));
  assert.deepEqual(
    await p.locator(".attachments .fileIcon").allTextContents(),
    ["PDF", "W", "X"],
  );
  await p.screenshot({ path: "sample-data/inline.png" });
  await p.getByText("Plain text", { exact: true }).click();
  assert.equal(await p.locator("#body img").count(), 0);
  await p.locator("#reader button").getByText("HTML", { exact: true }).click();
  for (const width of [390, 768, 1440]) {
    await p.setViewportSize({ width, height: 900 });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  for (const on of [true, false]) {
    const choice = p.locator("#reader .creditChoice input");
    if (!on) await choice.uncheck();
    assert.equal(await choice.isChecked(), on);
    await p.emulateMedia({ media: "print" });
    assert.equal(await p.isVisible(".printCredit"), on);
    assert.ok(await p.isVisible("#body img"));
    await p.emulateMedia({ media: "screen" });
    const download = p.waitForEvent("download");
    await p.locator("#reader .bar button").nth(2).click();
    await p.click("#confirmExport");
    const data = fs.readFileSync(await (await download).path());
    fs.writeFileSync("sample-data/credit-" + on + ".pdf", data);
    const doc = await PDFDocument.load(data);
    assert.equal(!!doc.getPage(0).node.Annots()?.size(), on);
    await p.click("#export");
    assert.equal(await p.isChecked("#options .creditChoice input"), on);
    await p.keyboard.press("Escape");
  }
  await p.click("#faq");
  assert.equal(await p.locator('.feedback a[href*="/issues/new"]').count(), 2);
  assert.deepEqual(errors, []);
  console.log(
    "PASS embedded images, network isolation, attachment types, print and PDF credits, feedback",
  );
} finally {
  await browser.close();
}
