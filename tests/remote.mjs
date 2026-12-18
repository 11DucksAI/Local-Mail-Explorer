import { session } from "./session.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
const { page: p, browser, url, errors } = await session();
const seen = [];
try {
  await p.route("**/*", async (route) => {
    const r = route.request();
    if (!/^https?:/.test(r.url())) return route.continue();
    seen.push([r.url(), r.headers().referer]);
    await route.fulfill({
      status: 200,
      contentType: "image/webp",
      body: r.url().includes("gone")
        ? Buffer.from("broken")
        : fs.readFileSync("assets/duck.webp"),
    });
  });
  await p.addInitScript(() => (window.showSaveFilePicker = undefined));
  await p.goto(url);
  const msg = (i) => ({
    name: i + ".eml",
    mimeType: "message/rfc822",
    buffer: Buffer.from(
      [
        "From: Person <test@example.org>",
        "Subject: Remote " + i,
        "MIME-Version: 1.0",
        "Content-Type: text/html",
        "",
        '<style>p{background:url(https://bad.invalid/css)}</style><p>start</p><table role="presentation"><tr><td><img src="https://img.invalid/' +
          i +
          '" onerror="alert(42)" srcset="https://bad.invalid/other"></td></tr></table><img alt="Missing logo" src="//img.invalid/gone"><img src="https://bad.invalid/pixel" width="1"><img src="http://bad.invalid/plain"><img src="https://127.0.0.1/bad"><iframe src="https://bad.invalid/frame"></iframe><p>end</p>',
      ].join("\r\n"),
    ),
  });
  await p.setInputFiles("#file", [msg(1), msg(2)]);
  const first = p.locator("#list button").first();
  await first.click();
  const load = p.getByText("Load images for this message", { exact: true });
  await load.waitFor();
  await p.click(".privacy summary");
  assert.equal(
    await p
      .locator(".privacy details")
      .innerText()
      .then((t) => t.includes("img.invalid")),
    true,
  );
  assert.deepEqual(seen, []);
  await load.click();
  await p.getByText(/Some are unavailable/).waitFor();
  assert.deepEqual(seen, [
    ["https://img.invalid/1", undefined],
    ["https://img.invalid/gone", undefined],
  ]);
  assert.equal(await p.locator("#body img").count(), 1);
  assert.ok(await p.locator("#body img").evaluate((i) => i.naturalWidth > 0));
  assert.match(await p.innerText("#body"), /Missing logo/);
  await p.getByText("Hide external images", { exact: true }).click();
  await load.waitFor();
  assert.equal(await p.locator("#body img").count(), 0);
  await p.locator("#list button").last().click();
  await load.waitFor();
  await first.click();
  await load.waitFor();
  assert.equal(await p.locator("#body img").count(), 0);
  await p.click("#tools");
  await p.getByText("Check images", { exact: true }).click();
  await p.waitForSelector("#options h3");
  await p.keyboard.press("Escape");
  await p.click("#export");
  const d = p.waitForEvent("download");
  await p.click("#confirmExport");
  await d;
  await p.selectOption("#lang", "es");
  await p
    .getByText("Cargar imágenes de este mensaje", { exact: true })
    .waitFor();
  assert.equal(seen.length, 2);
  assert.deepEqual(errors, ["network request", "network request"]);
  console.log(
    "PASS two explicit mock image requests, no referrer, unavailable fallback, private host, HTTP and pixel excluded, hide, reopen, language, diagnostics, PDF isolation",
  );
} finally {
  await browser.close();
}
