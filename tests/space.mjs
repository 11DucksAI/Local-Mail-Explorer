import { session } from "./session.mjs";
import "./make.mjs";
import assert from "node:assert/strict";
const { browser, page: p, url, errors } = await session();
try {
  await p.goto(url);
  await p.setInputFiles("#file", "sample-data/demo.mbox");
  const buttons = p.locator("#list button"),
    checks = p.locator("#list input"),
    press = (k) => p.keyboard.press(k);
  await buttons.first().click();
  await press("ArrowDown");
  const focused = () =>
    p.evaluate(
      () =>
        document.activeElement ===
        document.querySelector("#list button.active"),
    );
  assert.ok(await focused());
  await press("Space");
  assert.ok(await checks.nth(1).isChecked());
  assert.ok(await focused());
  await press("ArrowDown");
  await press("Space");
  assert.equal(await p.locator("#list :checked").count(), 2);
  await press("ArrowUp");
  await press("Space");
  assert.ok(!(await checks.nth(1).isChecked()));
  await press("x");
  assert.ok(await focused());
  assert.ok(await checks.nth(1).isChecked());
  await p.keyboard.down("Space");
  await p.keyboard.down("Space");
  await p.keyboard.up("Space");
  assert.ok(!(await checks.nth(1).isChecked()));
  await p.mouse.move(0, 0);
  for (const mode of ["moon", "sun"]) {
    await p.click("#" + mode);
    assert.equal(
      await buttons
        .first()
        .evaluate((b) => getComputedStyle(b).backgroundColor),
      "rgba(0, 0, 0, 0)",
    );
    const colors = await p
      .locator("#list .row")
      .evaluateAll((rs) =>
        rs.slice(0, 3).map((r) => getComputedStyle(r).backgroundColor),
      );
    assert.equal(new Set(colors).size, 3);
    await p
      .locator("#list")
      .screenshot({ path: "sample-data/rows-" + mode + ".png" });
  }
  await buttons.last().click();
  await press("ArrowDown");
  await press("Space");
  assert.ok(await checks.first().isChecked());
  await press("ArrowUp");
  await press("ArrowDown");
  await press("Space");
  assert.ok(!(await checks.first().isChecked()));
  await checks.first().focus();
  await press("Space");
  assert.ok(await checks.first().isChecked());
  await press("ArrowDown");
  assert.ok(await focused());
  await p.fill("#q", "Café");
  await press("Space");
  assert.equal(await p.inputValue("#q"), "Café ");
  await p.focus("#faq");
  await press("Space");
  assert.ok(await p.isVisible("#help"));
  await press("Escape");
  assert.deepEqual(errors, []);
  console.log(
    "PASS Space, X, repeat guard, focus, pagination, search, controls and both themes",
  );
} finally {
  await browser.close();
}
