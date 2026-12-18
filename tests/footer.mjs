import { session } from "./session.mjs";
import fs from "node:fs";
import assert from "node:assert/strict";
const { browser, page: p, url, errors } = await session();
try {
  await p.goto(url);
  for (const [width, lang, theme] of [
    [1440, "en", "sun"],
    [1440, "es", "moon"],
    [390, "es", "sun"],
    [390, "en", "moon"],
  ]) {
    await p.setViewportSize({ width, height: 900 });
    await p.selectOption("#lang", lang);
    await p.click("#" + theme);
    const version =
      "v" + JSON.parse(fs.readFileSync("package.json", "utf8")).version;
    assert.equal(await p.innerText("#buildVersion"), version);
    assert.ok((await p.textContent("#helpBody")).includes(version));
    const a = p.locator("#githubStar");
    assert.equal(
      await a.getAttribute("href"),
      "https://github.com/11DucksAI/Local-Mail-Explorer",
    );
    assert.equal(await a.getAttribute("target"), "_blank");
    assert.equal(await a.locator("svg").count(), 2);
    assert.match(
      await a.innerText(),
      lang === "en" ? /Star on GitHub/ : /estrella en GitHub/,
    );
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p
      .locator("#brand")
      .screenshot({ path: "sample-data/footer-" + width + lang + ".png" });
  }
  assert.deepEqual(errors, []);
  console.log("PASS GitHub footer, EN/ES, light/dark, desktop/mobile, offline");
} finally {
  await browser.close();
}
