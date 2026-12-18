import { session } from "./session.mjs";
import "./make.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
const { browser, page: p, errors, url } = await session();
try {
  await p.context().setOffline(true);
  await p.goto(url);
  for (const [lang, width, theme] of [
    ["en", 1280, "sun"],
    ["es", 390, "moon"],
  ]) {
    await p.setViewportSize({ width, height: 750 });
    await p.selectOption("#lang", lang);
    await p.click("#" + theme);
    await p.focus("#buildVersion");
    await p.keyboard.press("Enter");
    await p.waitForSelector("#releases[open]");
    assert.equal(
      await p.innerText("#releaseTitle"),
      lang === "en" ? "Release history" : "Historial de versiones",
    );
    const entries = p.locator("#releaseBody details");
    const log = fs.readFileSync(
      lang === "en" ? "CHANGELOG.md" : "CHANGELOG.es.md",
      "utf8",
    );
    assert.equal(await entries.count(), log.match(/^### /gm).length);
    assert.equal(
      await p.locator("#releaseBody details[open] summary span").innerText(),
      await p.innerText("#buildVersion"),
    );
    assert.equal(
      await p.locator("#releaseBody li").count(),
      log.match(/^- /gm).length,
    );
    await p
      .locator("#releases")
      .screenshot({ path: "sample-data/history-" + lang + ".png" });
    await entries.last().locator("summary").click();
    assert.match(await entries.last().innerText(), /MBOX/);
    assert.ok(
      await p
        .locator("#releaseBody")
        .evaluate((e) => e.scrollWidth <= e.clientWidth),
    );
    await p.click("#closeReleases");
    assert.ok(
      await p.evaluate(() => document.activeElement.id === "buildVersion"),
    );
    await p.click("#faq");
    await p.click("#originStory summary");
    const story = await p.innerText("#originStory");
    for (const term of [
      "Google Takeout",
      "PST",
      "Outlook",
      lang === "en" ? "family" : "familia",
    ])
      assert.ok(story.includes(term));
    await p.keyboard.press("Escape");
  }
  await p.setViewportSize({ width: 1280, height: 900 });
  await p.setInputFiles("#file", "sample-data/demo.mbox");
  await p.locator("aside button").first().click();
  await p.waitForSelector("#body strong");
  const content = await p.innerText("#body");
  await p.click("#buildVersion");
  await p.keyboard.press("Escape");
  assert.equal(await p.innerText("#body"), content);
  assert.deepEqual(errors, []);
  console.log("PASS offline history, navigation and origin story in EN/ES");
} finally {
  await browser.close();
}
