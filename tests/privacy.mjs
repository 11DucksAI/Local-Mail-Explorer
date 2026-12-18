import { session } from "./session.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
const { page: p, browser, errors, url } = await session();
const hosted = "http://localhost/test";
const requests = [];
try {
  await p.addInitScript(() => {
    window.showSaveFilePicker = undefined;
  });
  await p.route(/^https?:/, async (r) => {
    requests.push([r.request().method(), r.request().url()]);
    if (r.request().url() === hosted)
      return r.fulfill({
        path: "Local-Mail-Explorer.html",
        contentType: "text/html",
      });
    return r.abort();
  });
  for (const address of [url, hosted]) {
    requests.length = 0;
    await p.goto(address);
    for (const [lang, width] of [
      ["en", 1280],
      ["es", 390],
    ]) {
      await p.setViewportSize({ width, height: 760 });
      await p.selectOption("#lang", lang);
      await p.click(lang === "es" ? "#moon" : "#sun");
      assert.equal(
        await p.innerText("#privacyLabel"),
        lang === "en"
          ? "Processed locally in your browser"
          : "Procesado localmente en tu navegador",
      );
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await p.focus("#privacyInfo");
      await p.keyboard.press("Enter");
      await p.waitForSelector("#privacyFAQ[open] p");
      assert.match(await p.innerText("#privacyFAQ"), /IP/);
      assert.match(
        await p.innerText("#privacyFAQ"),
        lang === "en" ? /unencrypted/ : /sin cifrar/,
      );
      const links = (sel) =>
        p.locator(sel + " a").evaluateAll((nodes) => nodes.map((a) => a.href));
      const hrefs = await links("#privacyFAQ");
      assert.deepEqual(hrefs, await links("#downloadLinks"));
      assert.equal(hrefs.length, 3);
      assert.match(hrefs[0], /\/downloads\/Local-Mail-Explorer-.*\.zip$/);
      assert.equal(
        hrefs[1],
        "https://github.com/11DucksAI/Local-Mail-Explorer",
      );
      assert.equal(hrefs[2], hrefs[1] + "/archive/refs/heads/main.zip");
      assert(
        await p
          .locator("#helpBody")
          .evaluate((x) => x.scrollWidth <= x.clientWidth),
      );
      await p.keyboard.press("Escape");
      assert.equal(
        await p.evaluate(() => document.activeElement.id),
        "privacyInfo",
      );
    }
    await p.selectOption("#lang", "en");
    await p.setInputFiles("#file", "examples/Weekend.mbox");
    await p.locator("#list button").first().click();
    await p.getByText("Lake-route.txt", { exact: false }).first().waitFor();
    await p.click("#privacyInfo");
    await p.click("#closeHelp");
    await p.fill("#q", "weekend by the lake");
    await p.waitForFunction(() =>
      document.getElementById("count").textContent.includes("1 result"),
    );
    await p.click("#export");
    await p.click('[data-format="mbox"]');
    const next = p.waitForEvent("download");
    await p.click("#confirmExport");
    const out = fs.readFileSync(await (await next).path(), "utf8");
    assert.match(out, /Our weekend by the lake/);
    assert.equal(out.match(/^From /gm).length, 1);
    assert.deepEqual(requests, address === hosted ? [["GET", hosted]] : []);
    console.log(
      "PASS",
      address === hosted ? "web page" : "local file",
      requests,
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
