import { session } from "./session.mjs";
import fs from "node:fs";
import assert from "node:assert/strict";
if (!fs.existsSync("fixtures/enron.pst")) process.exit(0);
const { browser, page: p, url, errors } = await session();
try {
  for (const lang of ["en", "es"]) {
    await p.goto(url);
    await p.selectOption("#lang", lang);
    await p.evaluate(() => {
      // Delay worker startup so even a small fixture has a visible counting phase.
      const send = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (...args) {
        setTimeout(() => send.apply(this, args), 2000);
      };
    });
    await p.setInputFiles("#file", "fixtures/enron.pst");
    await p.waitForFunction(() =>
      document.querySelector("#elapsed").textContent.endsWith("0:01"),
    );
    assert.ok(await p.isHidden("#pct"));
    assert.match(
      await p.innerText("#loadDetails"),
      lang === "en" ? /several minutes/ : /varios minutos/,
    );
    assert.match(
      await p.innerText("#status"),
      lang === "en" ? /counting/ : /contando/,
    );
    await p
      .locator("#activity")
      .screenshot({ path: "sample-data/load-" + lang + ".png" });
    if (lang === "es") await p.click("#cancel");
    await p.waitForSelector("#loadDetails", { state: "hidden" });
    if (lang === "en") assert.match(await p.innerText("#info"), /71 messages/);
    else assert.match(await p.innerText("#status"), /Cancelado/);
  }
  assert.deepEqual(errors, []);
  console.log("PASS counting, elapsed, cancel, EN/ES");
} finally {
  await browser.close();
}
