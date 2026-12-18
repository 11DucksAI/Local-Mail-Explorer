import { session } from "./session.mjs";
import fs from "node:fs";
import assert from "node:assert/strict";
const { page: p, browser, url, errors } = await session();
const root = fs.mkdtempSync("/tmp/cards17-");
try {
  fs.writeFileSync(
    root + "/case.vcf",
    "BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Ada\r\nN:;Ada;;;\r\nEND:VCARD\r\n",
  );
  await p.addInitScript(() => {
    window.showDirectoryPicker = undefined;
  });
  await p.goto(url);
  await p.click("#peopleEntry");
  await p.setInputFiles("#vcfDirectory", root);
  await p.waitForSelector("#contact-first", { timeout: 5000 });
  assert.equal(await p.inputValue("#contact-first"), "Ada");
  assert.equal(
    await p.locator("#contactFormat option[value=folder]").count(),
    0,
  );
  await p.fill("#contact-org", "New org");
  const d = p.waitForEvent("download", { timeout: 5000 });
  await p.click("#saveContact");
  assert.match(fs.readFileSync(await (await d).path(), "utf8"), /ORG:New org/);
  assert.deepEqual(errors, []);
  console.log("PASS read-only folder and single download");
} finally {
  await browser.close();
  fs.rmSync(root, { recursive: true });
}
