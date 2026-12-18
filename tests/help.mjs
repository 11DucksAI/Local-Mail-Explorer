import { session } from "./session.mjs";
import assert from "node:assert/strict";
const { browser, page: p, url, errors } = await session();
try {
  await p.goto(url);
  for (const lang of ["en", "es"]) {
    await p.selectOption("#lang", lang);
    for (const width of [1280, 390]) {
      await p.setViewportSize({ width, height: 750 });
      await p.click("#faq");
      const titles = await p
        .locator("#helpBody > details > summary")
        .allTextContents();
      assert.ok(titles.length >= 18);
      if (width === 1280 && lang === "en") {
        console.log(titles);
        await p.locator("#help").screenshot({ path: "sample-data/faq.png" });
      }
      await p.click("#credits > summary");
      await p.locator("#credits details summary").last().click();
      await p
        .locator("#helpBody")
        .evaluate((b) => (b.scrollTop = b.scrollHeight));
      await p.locator("#closeHelp").click();
      assert.equal(await p.isVisible("#help"), false);
      await p.click("#guide");
      assert.ok(await p.isVisible("#takeoutGuide p"));
      const r = await p.locator("#takeoutGuide summary").boundingBox();
      assert.ok(r.y > 0 && r.y < 300);
      await p.mouse.click(2, 2);
      assert.equal(await p.isVisible("#help"), false);
      await p.click("#faq");
      await p.keyboard.press("Escape");
      assert.equal(await p.isVisible("#help"), false);
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS Help dismissal, deep scroll, Gmail shortcut, EN/ES, desktop and mobile",
  );
} finally {
  await browser.close();
}
