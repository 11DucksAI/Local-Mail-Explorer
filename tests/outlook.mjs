import { session } from "./session.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
const { browser, page: p, url, errors } = await session();
try {
  await p.addInitScript(() => {
    window.showSaveFilePicker = undefined;
  });
  for (const f of fs.readdirSync("fixtures")) {
    await p.goto(url);
    await p.setInputFiles("#file", "fixtures/" + f);
    await p.waitForSelector("#list button", { timeout: 60000 });
    const total = parseInt(await p.innerText("#count"));
    await p.click("#export");
    const download = p.waitForEvent("download", { timeout: 60000 });
    await p.locator("#options button").first().click();
    await p.click("#confirmExport");
    const out = await Promise.race([
      download,
      p
        .waitForFunction(
          () =>
            !document.querySelector("#app").inert &&
            document.querySelector("#status").textContent &&
            !document
              .querySelector("#status")
              .textContent.startsWith("Export prepared"),
          null,
          { timeout: 60000 },
        )
        .then(async () => {
          throw Error(await p.innerText("#status"));
        }),
    ]);
    const file = await out.path();
    await p.goto(url);
    await p.setInputFiles("#file", file);
    await p.waitForSelector("#list button", { timeout: 60000 });
    console.log(
      f.split(".").pop(),
      total,
      parseInt(await p.innerText("#count")),
    );
    assert.equal(parseInt(await p.innerText("#count")), total);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
