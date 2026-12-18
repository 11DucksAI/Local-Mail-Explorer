import { session } from "./session.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import { imageFlags } from "../src/pictures.js";
assert.equal(
  imageFlags({
    bodyHtml:
      '<img src="cid:pic"><img src="//example.test/a"><img src="data:image/png;base64,AAA">',
    attachments: [{ filename: "photo.JPG" }],
  }),
  15,
);
if (
  !fs.existsSync("fixtures/enron.pst") ||
  !fs.existsSync("fixtures/pstextractortest@outlook.com.ost")
) {
  console.log("Skipping optional Outlook image samples");
  process.exit(0);
}
const { page: p, browser, url, errors } = await session();
try {
  await p.context().setOffline(true);
  for (const [ext, term, count] of [
    ["pst", "Power Mart", 0],
    ["ost", "Welcome to your new Outlook.com", 11],
    ["ost", "jpg attachment", 1],
  ]) {
    await p.goto(url);
    await p.setInputFiles(
      "#file",
      "fixtures/" +
        (ext === "pst" ? "enron.pst" : "pstextractortest@outlook.com.ost"),
    );
    await p.waitForSelector("#list button");
    await p.fill("#q", term);
    await p.waitForTimeout(450);
    await p.locator("#list button").last().click();
    await p.waitForSelector(".attachments", { state: "attached" });
    const imgs = p.locator("#body img");
    if (count) await imgs.first().waitFor({ state: "attached" });
    else await p.waitForSelector(".attachments button", { state: "attached" });
    assert.equal(await imgs.count(), count);
    await imgs.evaluateAll((images) =>
      Promise.all(images.map((i) => i.decode())),
    );
    assert.equal(
      await p.locator("#body .localPhotos img").count(),
      count ? 1 : 0,
    );
    await p.click("#tools");
    await p.getByText("Check images", { exact: true }).click();
    await p.waitForSelector("#options h3");
    console.log(ext, term, count);
    if (!count) {
      assert.match(await p.innerText("#options"), /Verified pictures · 6/);
    }
    {
      await p
        .locator("#options button")
        .filter({ hasText: "Verified pictures" })
        .click();
      await p.waitForSelector("#list button");
      const list = p.locator("#list button");
      assert.equal(await list.count(), count ? 5 : 6);
      if (!count)
        for (let i = 0; i < 6; i++) {
          await list.nth(i).click();
          const img = p.locator("#body img").first();
          await img.waitFor({ state: "attached" });
          await img.evaluate((i) => i.decode());
        }
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
