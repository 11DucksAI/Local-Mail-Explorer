import { session } from "./session.mjs";
import { parseVCF } from "../src/vcard.js";
import fs from "node:fs";
import assert from "node:assert/strict";
const { page: p, browser, url } = await session();
try {
  const requests = [],
    errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("https://**/*", async (r) => {
    const req = r.request();
    requests.push([req.url(), req.headers().referer, req.headers().cookie]);
    await r.fulfill({
      body: fs.readFileSync("assets/duck.webp"),
      contentType: "image/webp",
      headers: req.url().endsWith("/ok")
        ? { "access-control-allow-origin": "*" }
        : { "access-control-allow-origin": "https://different.example.org" },
    });
  });
  await p.goto(url);
  await p.click("#contacts");
  const card =
    "BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Vic\r\nPHOTO;VALUE=uri:https://images.example.org/ok\r\nEND:VCARD\r\n";
  await p.setInputFiles("#bookFile", [
    {
      name: "a.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "First Name,Photo\nAna,https://images.example.org/blocked\nBen,https://images.example.org/skip\nCam,https://images.example.org/local\nDee,",
      ),
    },
    { name: "a.vcf", mimeType: "text/vcard", buffer: Buffer.from(card) },
  ]);
  await p.waitForSelector("#embedPhotos:visible");
  await p.locator(".bookList input").nth(1).uncheck();
  await p.locator(".bookList button").nth(2).click();
  await p.setInputFiles("#portrait", "assets/duck.webp");
  await p.waitForSelector(".bookEditor img");
  assert.equal(await p.innerText("#embedPhotos"), "Embed linked photos (2)");
  p.once("dialog", (d) => d.dismiss());
  await p.click("#embedPhotos");
  assert.equal(requests.length, 0);
  p.once("dialog", (d) => d.accept());
  await p.click("#embedPhotos");
  await p.getByText(/Photos added · 1 · Failed · 1/).waitFor();
  assert.deepEqual(
    requests.sort(),
    ["blocked", "ok"].map((k) => [
      "https://images.example.org/" + k,
      undefined,
      undefined,
    ]),
  );
  assert.equal(await p.innerText("#embedPhotos"), "Embed linked photos (1)");
  const d = p.waitForEvent("download");
  await p.click("#book button.main:visible");
  const bytes = fs.readFileSync(await (await d).path());
  assert.equal(parseVCF(bytes.toString()).filter((c) => c.photo).length, 2);
  assert(!bytes.toString().includes("images.example.org"));
  await p.context().setOffline(true);
  await p.setInputFiles("#bookFile", {
    name: "again.vcf",
    mimeType: "text/vcard",
    buffer: bytes,
  });
  await p.getByText(/Photos to embed in VCF · 2 \/ 4/).waitFor();
  await p.locator(".bookList button").filter({ hasText: "Vic" }).last().click();
  await p.locator(".bookEditor img").evaluate((im) => im.decode());
  assert.deepEqual(errors, []);
  console.log(
    "PASS opt-in, skipped selection, existing photo, mixed success, offline VCF",
  );
} finally {
  await browser.close();
}
