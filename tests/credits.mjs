import { session } from "./session.mjs";
import "./make.mjs";
import assert from "node:assert/strict";
const { browser, page: p, url, errors } = await session();
try {
  await p.goto(url);
  await p.setInputFiles("#file", "sample-data/demo.mbox");
  await p.waitForSelector("#tools");
  assert.equal(await p.locator("#folders svg.folder").count(), 2);
  assert.equal(
    await p.locator("#folders svg.inbox, #folders svg.excluded").count(),
    2,
  );
  for (const lang of ["en", "es"]) {
    await p.selectOption("#lang", lang);
    await p.click("#tools");
    assert.doesNotMatch(
      await p.innerText("#options"),
      /Components|Componentes|licenses|licencias/i,
    );
    await p.keyboard.press("Escape");
    for (let i = 0; i < 2; i++) {
      await p.click("#faq");
      assert.equal(
        await p.locator("#credits[open],#credits details[open]").count(),
        0,
      );
      await p.click("#credits > summary");
      assert.equal(await p.locator("#credits details").count(), 14);
      await p.locator("#credits details summary").first().click();
      await p.keyboard.press("Escape");
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS Help-only, collapsed on open and reopen, 14 notices accessible in EN and ES",
  );
} finally {
  await browser.close();
}
