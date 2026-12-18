import { session } from "./session.mjs";
import { record } from "./make.mjs";
import assert from "node:assert/strict";
const { browser, page: p, url, errors } = await session();
try {
  await p.goto(url);
  await p.evaluate(
    (record) => {
      const dt = new DataTransfer();
      dt.items.add(new File([record], "unknown.dat"));
      document.dispatchEvent(
        new DragEvent("drop", { bubbles: true, dataTransfer: dt }),
      );
    },
    record(0) + record(1) + record(2),
  );
  await p.waitForSelector("aside button");
  await p.click("#deep");
  await p.fill("#options input[type=search]", "número 2");
  await p.click("#options button");
  await p.waitForFunction(() =>
    document.querySelector("#count").textContent.startsWith("1 result ·"),
  );
  await p.click("#clear");
  await p.locator("aside input").first().click();
  await p
    .locator("aside input")
    .last()
    .click({ modifiers: ["Shift"] });
  assert.equal(await p.locator("#list :checked").count(), 3);
  await p.click("#uncheck");
  await p.locator("aside button").first().click();
  await p.waitForSelector("#body strong");
  let file = p.waitForEvent("download");
  await p
    .locator("article button")
    .filter({ hasText: "Export to EML" })
    .click();
  await p.click("#confirmExport");
  assert.match((await file).suggestedFilename(), /\.eml$/);
  await p.keyboard.press("/");
  assert(await p.locator("#q").evaluate((e) => document.activeElement === e));
  await p.goto(url);
  await p.setInputFiles("#file", [
    "sample-data/1.eml",
    "sample-data/demo.mbox",
  ]);
  await p.waitForFunction(() =>
    document.querySelector("#status").textContent.includes("same type"),
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS drop, MBOX full text, range selection, EML, shortcuts, mixed-file rejection",
  );
} finally {
  await browser.close();
}
