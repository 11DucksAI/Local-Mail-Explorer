import { session } from "./session.mjs";
import { inlineResolver } from "../src/pictures.js";
import assert from "node:assert/strict";
import fs from "node:fs";
const f = ["photo.jpg", null, "real"],
  g = ["photo.jpg", null, "other"];
const match = inlineResolver([f, g]);
assert.equal(match("cid:real"), f);
assert.ok(!match("cid:photo.jpg@example"));
assert.ok(!inlineResolver([f])("https://example.org/photo.jpg"));
const { page: p, browser, url, errors } = await session();
try {
  await p.addInitScript(() => (window.showSaveFilePicker = undefined));
  await p.context().setOffline(true);
  const img = fs.readFileSync("assets/duck.webp").toString("base64");
  for (const [i, tag] of [
    '<img src="cid:DUCK.webp%40outlook">',
    '<img src="message_files/duck.webp">',
    '<!--[if gte vml 1]><v:shape><v:imagedata src="cid:duck.webp"/></v:shape><![endif]-->',
  ].entries()) {
    await p.goto(url);
    const msg = [
      "From: Test <a@example.org>",
      "Subject: Inline " + i,
      "MIME-Version: 1.0",
      "Content-Type: multipart/mixed; boundary=abc",
      "",
      "--abc",
      "Content-Type: text/html",
      "",
      "<p>Before the picture</p><p>" +
        tag +
        '</p><p>After the picture</p><img src="https://example.invalid/duck.webp">',
      "--abc",
      "Content-Type: image/webp",
      'Content-Disposition: inline; filename="duck.webp"',
      "Content-Transfer-Encoding: base64",
      "",
      img,
      "--abc--",
      "",
    ];
    await p.setInputFiles("#file", {
      name: "inline.eml",
      mimeType: "message/rfc822",
      buffer: Buffer.from(msg.join("\r\n")),
    });
    await p.click("aside button");
    await p.waitForSelector("#body img");
    assert.equal(await p.locator("#body img").count(), 1);
    await p.locator("#body p:nth-child(2) img").evaluate((i) => i.decode());
    assert.equal(await p.locator("#body .localPhotos").count(), 0);
    const download = p.waitForEvent("download");
    await p.locator("#reader .bar button").nth(2).click();
    await p.click("#confirmExport");
    await (await download).saveAs("sample-data/placement-" + i + ".pdf");
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS inline filename, relative resource, VML, duplicate and remote guards",
  );
} finally {
  await browser.close();
}
