import { session } from "./session.mjs";
import "./make.mjs";
import { pathParts } from "../src/panes.js";
import assert from "node:assert/strict";
import fs from "node:fs";
assert.deepEqual(pathParts("Top of Outlook data file / Archive / Inbox"), [
  "Archive",
  "Inbox",
]);
const { browser, page: p, url, errors } = await session();
async function footer() {
  const facts = await p.evaluate(() => {
    const brand = document.querySelector("#brand");
    return [
      innerHeight - brand.getBoundingClientRect().bottom,
      brand.querySelector("img").naturalWidth,
      document.documentElement.scrollWidth - innerWidth,
    ];
  });
  console.log("footer gap / duck / overflow", facts);
  assert(facts[0] >= 0 && facts[0] <= 22 && facts[1] === 24 && facts[2] <= 0);
}
async function open() {
  await p.goto(url);
  await p.setInputFiles("#file", "sample-data/demo.mbox");
  await p.waitForSelector("aside button");
  await p.waitForFunction(() =>
    document.querySelector("#folderGrip").hasAttribute("aria-valuenow"),
  );
}
const width = async (s) => (await p.locator(s).boundingBox()).width;
try {
  await p.goto(url);
  await footer();
  await open();
  await footer();
  const first = await width("#folders");
  for (const [grip, pane] of [
    ["#folderGrip", "#folders"],
    ["#listGrip", "#list"],
  ]) {
    const before = await width(pane),
      g = await p.locator(grip).boundingBox();
    await p.mouse.move(g.x + 4, g.y + 70);
    await p.mouse.down();
    await p.mouse.move(g.x + 60, g.y + 70, { steps: 6 });
    await p.mouse.up();
    assert.equal(await width(pane), before + 56);
    await p.locator(grip).press("ArrowRight");
    assert.equal(await width(pane), before + 68);
  }
  await open();
  assert.equal(await width("#folders"), first + 68);
  await p.dblclick("#folderGrip");
  assert.equal(await width("#folders"), first);
  await p.locator("aside button").last().click();
  await p.keyboard.press("ArrowDown");
  assert.match(await p.innerText("#reader h2"), /80$/);
  await p.keyboard.press("ArrowUp");
  assert.match(await p.innerText("#reader h2"), /79$/);
  await p.focus("#q");
  await p.keyboard.press("ArrowDown");
  assert.match(await p.innerText("#reader h2"), /79$/);
  await p.click("#moon");
  await footer();
  await p.setViewportSize({ width: 2048, height: 1031 });
  await footer();
  if (fs.existsSync("fixtures/enron.pst")) {
    await p.goto(url);
    await p.evaluate(() => {
      window.readings = [];
      const bar = document.querySelector("#progress");
      new MutationObserver(() => {
        if (!bar.hidden)
          window.readings.push([
            bar.position,
            document.querySelector("#status").textContent,
            document.querySelector("#pct").textContent,
          ]);
      }).observe(bar, { attributes: true });
    });
    await p.setInputFiles("#file", "fixtures/enron.pst");
    await p.waitForSelector("aside button");
    const series = await p.evaluate(() => window.readings);
    console.log(series.slice(0, 4), series.at(-1));
    assert(series.some((x) => x[0] > 0 && x[0] < 1 && x[1].includes("71")));
    assert(
      series.every((x, i) => x[0] >= 0 && (!i || x[0] >= series[i - 1][0])),
    );
    await footer();
    assert.doesNotMatch(
      await p.innerText("#folders"),
      /Top of Outlook data file/i,
    );
  }
  assert.deepEqual(errors, []);
  console.log("PASS panes, footer, arrow navigation, Outlook progress");
} finally {
  await browser.close();
}
