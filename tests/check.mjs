import { session } from "./session.mjs";
import { eml, record } from "./make.mjs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import fs from "node:fs";
import { unzipSync } from "fflate";
const { browser, page: p, errors, url } = await session();
const click = (s) => p.locator(s).first().click(),
  text = (s) => p.innerText(s);
const sample = "sample-data/";
async function load(files) {
  await p.goto(url);
  await p.setInputFiles("#file", files);
  await p.waitForFunction(
    () =>
      !!document.querySelector("#info").textContent &&
      !document.querySelector("#app").inert,
    null,
    { timeout: 60000 },
  );
  console.log((await text("#info")).split(" · ").slice(1).join(" · "));
}
const wait = () =>
  p.waitForFunction(() => document.querySelector("#progress").hidden);
async function runExport(i) {
  await click("#export");
  const result = p
    .waitForEvent("download", { timeout: 5000 })
    .catch(() => null);
  await p.click(
    '[data-format="' +
      ["mbox", "emls", "pdf", "pdfs", "attachments", "csv"][i] +
      '"]',
  );
  await p.click("#confirmExport");
  const d = await result;
  if (!d) throw Error(await text("#status"));
  const file = await d.path();
  return fs.readFileSync(file);
}
try {
  await p.addInitScript(() => {
    window.showSaveFilePicker = undefined;
  });
  await load(sample + "demo.mbox");
  await click("aside button");
  await p.waitForSelector("#body strong");
  assert.equal(await p.locator("#body img,#body script,#body a").count(), 0);
  await p.keyboard.press("j");
  assert.match(await text("#reader h2"), /1$/);
  await p.keyboard.press("x");
  assert.equal(await p.locator("aside :checked").count(), 1);
  await p.locator("aside input").nth(2).check();
  assert.equal((await runExport(0)).toString(), record(1) + record(2));
  const mails = Object.values(unzipSync(await runExport(1)));
  assert.equal(mails.length, 2);
  assert.equal(Buffer.from(mails[0]).toString(), eml(1));
  const pdf = await runExport(2);
  assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  fs.writeFileSync(sample + "combined.pdf", pdf);
  const multi = Object.values(unzipSync(await runExport(3)));
  assert.equal(multi.length, 2);
  assert.equal(Buffer.from(multi[1]).subarray(0, 4).toString(), "%PDF");
  const atts = Object.values(unzipSync(await runExport(4)));
  assert.equal(atts.length, 2);
  assert.equal(Buffer.from(atts[0]).toString(), "Hola");
  assert.match((await runExport(5)).toString(), /Café 2/);
  console.log("6 exports passed");
  await click("#applySelection");
  await click("#yes");
  assert.match(await text("#stats"), /Exclude 2 /);
  await click("#undo");
  assert.match(await text("#stats"), /Exclude 0 /);
  await click("#moon");
  await click("#faq");
  await p
    .locator("#help details")
    .filter({ hasText: "Components & licenses" })
    .first()
    .locator("summary")
    .first()
    .click();
  assert.match(await text("#help"), /pstpeek/);
  await p.keyboard.press("Escape");
  await p.selectOption("#lang", "es");
  await click("#analyze");
  assert.match(await text("#analysis"), /Uso de espacio/);
  await p.keyboard.press("Escape");
  await p.screenshot({ path: sample + "night.png" });
  for (const width of [390, 768, 1280]) {
    await p.setViewportSize({ width, height: 830 });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 2,
      ),
      "Overflow " + width,
    );
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  for (let i = 0; i < 2; i++) {
    await load([1, 2, 3].map((n) => sample + n + ".eml"));
    await click("#deep");
    await p.fill("#options input[type=search]", "número 2");
    await p.check("#options input[type=checkbox]");
    await click("#options button");
    await wait();
    console.log(await text("#status"));
    assert.match(await text("#count"), /^1 result ·/);
    if (i) assert.match(await text("#status"), /Cached: 3/);
  }
  await click("#tools");
  await p.locator("#options button").nth(1).click();
  await wait();
  assert.match(await text("#count"), /^1 result ·/);
  await click("#tools");
  await p.locator("#options button").nth(2).click();
  await click("#yes");
  await wait();
  assert.match(await text("#status"), /erased/);
  await click("#clear");
  const out = await runExport(0);
  fs.writeFileSync(sample + "out.mbox", out);
  await load(sample + "out.mbox");
  assert.match(await text("#count"), /^3 results/);
  await p.goto(url);
  await p.setInputFiles("#file", sample + "bad.pst");
  await p.waitForFunction(() =>
    document.querySelector("#status").textContent.includes("small"),
  );
  if (fs.existsSync("fixtures")) {
    for (const f of fs.readdirSync("fixtures")) {
      await load("fixtures/" + f);
      await click("aside button");
      await p.waitForSelector("#reader button:not([disabled])");
      await p.waitForFunction(
        () => document.querySelector("#body")?.textContent !== "Reading…",
      );
      assert(!(await text("#body")).includes("Preview unavailable"));
      await p.check("aside input >> nth=0");
      const b = await runExport(1);
      assert(Object.values(unzipSync(b))[0].length > 100);
      console.log(f.split(".").pop(), "preview, EML OK");
    }
  }
  assert.deepEqual(errors, []);
  console.log("PASS");
} finally {
  console.log((await text("#status")).slice(0, 130));
  await browser.close();
}
