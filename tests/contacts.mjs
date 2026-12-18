import { session } from "./session.mjs";
import fs from "node:fs";
import assert from "node:assert/strict";
import { parseVCF, serialize } from "../src/vcard.js";
const { page: p, browser, url, errors } = await session();
try {
  await p.context().setOffline(true);
  await p.goto(url);
  await p.click("#contacts");
  const input = {
    name: "people.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      'First Name,Last Name,E-mail 1 - Value,Phone 1 - Value,Notes\r\nAna,Pérez,a@example.org,123,"Line one, two\nLine 2"\r\nJohn,Smith,j@example.org,+41,Test',
    ),
  };
  await p.setInputFiles("#bookFile", input);
  await p.waitForSelector("#contact-first");
  await p.fill("#contact-org", "Zürich & Co.");
  const photo = await p.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 1400;
    c.height = 700;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "teal";
    ctx.fillRect(0, 0, 1400, 700);
    return c.toDataURL().split(",")[1];
  });
  await p.setInputFiles("#portrait", {
    name: "test.png",
    mimeType: "image/png",
    buffer: Buffer.from(photo, "base64"),
  });
  await p.waitForSelector(".bookEditor img");
  await p.selectOption('[aria-label="Field type"]', "ADR");
  await p.getByText("+ Add field", { exact: true }).click();
  await p.getByLabel("City", { exact: true }).fill("Lenzburg");
  await p.selectOption('[aria-label="Field type"]', "BDAY");
  await p.getByText("+ Add field", { exact: true }).click();
  await p.locator(".bookExtra input[type=date]").fill("1980-12-01");
  await p.selectOption('[aria-label="Field type"]', "TEL");
  await p.getByText("+ Add field", { exact: true }).click();
  await p.locator(".bookExtra").last().locator("input").fill("+41 123");
  await p.selectOption('[aria-label="Field type"]', "X-CUSTOM");
  await p.getByText("+ Add field", { exact: true }).click();
  await p.locator(".bookExtra").last().locator("input").first().fill("office");
  await p.locator(".bookExtra").last().locator("input").last().fill("Zürich");
  await p.locator(".bookList button").last().click();
  await p.setInputFiles("#portrait", "assets/duck.webp");
  await p.waitForSelector(".bookEditor img");
  await p.screenshot({ path: "sample-data/contact.png" });
  const d = p.waitForEvent("download");
  await p.click("#book button.main");
  const data = fs.readFileSync(await (await d).path(), "utf8");
  assert.ok(data.split("\r\n").every((x) => Buffer.byteLength(x) <= 75));
  const cards = parseVCF(data);
  assert.equal(cards.length, 2);
  assert.ok(
    cards.every(
      (c) =>
        c.photo.startsWith("data:image/jpeg;base64,") &&
        c.photo.length < 131072,
    ),
  );
  assert.equal(cards[0].org, "Zürich & Co.");
  assert.equal(cards[0].notes, "Line one, two\nLine 2");
  assert.ok(cards[0].extra.includes("ADR;TYPE=HOME:;;;Lenzburg;;;"));
  assert.ok(cards[0].extra.includes("BDAY:1980-12-01"));
  assert.ok(cards[0].extra.includes("TEL;TYPE=CELL:+41 123"));
  assert.ok(cards[0].extra.includes("X-OFFICE:Zürich"));
  assert.equal(cards[0].last, "Pérez");
  assert.ok(!data.includes("https:"));
  await p.reload();
  await p.click("#contacts");
  await p.setInputFiles("#bookFile", {
    name: "cards.vcf",
    mimeType: "text/vcard",
    buffer: Buffer.from(data),
  });
  await p.waitForSelector(".bookEditor img");
  assert.deepEqual(
    await p.locator(".bookList img").evaluateAll((arr) =>
      Promise.all(
        arr.map(async (x) => {
          await x.decode();
          return x.naturalWidth;
        }),
      ),
    ),
    [512, 24],
  );
  await p.locator(".bookList input").last().uncheck();
  assert.match(await p.innerText("#book button.main"), /\(1\)/);
  await p.click("#book h2 + button");
  await p.selectOption("#lang", "es");
  await p.setViewportSize({ width: 390, height: 850 });
  await p.click("#moon");
  await p.click("#contacts");
  assert.equal(
    await p
      .locator("#book")
      .evaluate((x) => x.scrollWidth <= x.clientWidth + 1),
    true,
  );
  assert.equal(await p.innerText("#bookTitle"), "Contactos");
  assert.deepEqual(errors, []);
  console.log(
    "PASS CSV, multiple VCF photos, 512px resize, field edits, address, birthday, Unicode folding, offline re-import, mobile, ES",
  );
} finally {
  await browser.close();
}
