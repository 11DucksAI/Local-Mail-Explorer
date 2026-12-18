import { session } from "./session.mjs";
import { record } from "./make.mjs";
import fs from "node:fs";
import assert from "node:assert/strict";
const { page: p, browser, url, errors } = await session();
const big = "sample-data/big.mbox",
  stress = "sample-data/stress.mbox";
function make() {
  let f = fs.openSync(stress, "w");
  const hundred = Array.from({ length: 100 }, (_, i) => record(i)).join("");
  for (let i = 0; i < 1681; i++) fs.writeSync(f, hundred);
  fs.writeSync(f, record(1) + record(2) + record(3));
  fs.closeSync(f);
  f = fs.openSync(big, "w");
  fs.writeSync(f, record(0));
  fs.writeSync(f, "\n" + record(1), 4194304 - 18);
  fs.writeSync(f, "\n" + record(2), 3 * 1024 ** 3);
  fs.closeSync(f);
}
try {
  make();
  for (const [file, n] of [
    [big, 3],
    [stress, 168103],
  ]) {
    await p.goto(url);
    let start = Date.now();
    await p.setInputFiles("#file", file);
    if (file === big) {
      await p.waitForFunction(
        () => document.querySelector("#progress").value > 0.04,
        null,
        { timeout: 30000 },
      );
      assert(
        await p.evaluate(
          () =>
            Math.abs(
              innerHeight -
                document.querySelector("#brand").getBoundingClientRect().bottom,
            ) < 24,
        ),
      );
      await p.screenshot({ path: "sample-data/load.png" });
      await p.click("#moon");
      await p.screenshot({ path: "sample-data/load-dark.png" });
    }
    await p.waitForFunction(
      () =>
        document.querySelector("#info").textContent.length > 0 &&
        !document.querySelector("#app").inert,
      null,
      { timeout: 150000 },
    );
    console.log(await p.innerText("#info"), Date.now() - start);
    assert.match(await p.innerText("#count"), new RegExp("^" + n + " results"));
    if (n === 3) {
      await p.locator("aside button").last().click();
      await p.waitForSelector("#body strong");
      assert.match(await p.innerText("#body"), /número 2/);
    } else {
      await p.fill("#q", "friend42@");
      await p.waitForFunction(() =>
        document.querySelector("#count").textContent.startsWith("1681 "),
      );
      await p.click("#analyze");
      await p.waitForSelector("#ranks button");
    }
  }
  await p.goto(url);
  await p.setInputFiles("#file", big);
  await p.click("#cancel");
  await p.waitForFunction(() =>
    document.querySelector("#status").textContent.includes("Canceled"),
  );
  assert.deepEqual(errors, []);
  console.log("PASS scale and cancellation");
} finally {
  await browser.close();
  for (const f of [big, stress]) if (fs.existsSync(f)) fs.unlinkSync(f);
}
