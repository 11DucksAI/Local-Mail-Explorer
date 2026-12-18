import fs from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { session } from "./session.mjs";
import { parseVCF, serialize } from "../src/vcard.js";
import { contactRecord } from "../src/outlook-contacts.js";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
  "base64",
);
const m = new Map([
  [0x3a06, "Test"],
  [0x3a11, "Person"],
  [0x3a1c, "12345"],
  [0x9012, "test@example.org"],
  [0x9033, "other@example.org"],
  [0x3a59, "Aarau"],
]);
const mock = contactRecord(
  {
    props: { string: (k) => m.get(k), date: () => undefined },
    attachments: () => [
      { props: { bool: (id) => id === 0x7fff }, data: () => png },
    ],
  },
  new Map([
    [0x8083, 0x9012],
    [0x8093, 0x9033],
  ]),
  "People",
  { left: 999999 },
);
const [round] = parseVCF(serialize(mock));
assert.equal(round.email, "test@example.org");
assert.ok(round.extra.some((x) => x.endsWith("other@example.org")));
assert.equal(round.phone, "12345");
assert.ok(round.extra.some((x) => x.includes("Aarau")));
assert.equal(round.photo, "data:image/png;base64," + png.toString("base64"));
const large = contactRecord(
  {
    props: { string: (k) => m.get(k), date: () => undefined },
    attachments: () => [
      {
        props: { bool: () => true },
        data: () => fs.readFileSync("assets/icon.png"),
      },
    ],
  },
  new Map(),
  "People",
  { left: 48000000 },
);
assert.equal(large.resize.type, "image/png");
assert.equal(large.resize.size, fs.statSync("assets/icon.png").size);
const root = process.env.PST_CONTACTS || "fixtures";
const paths = ["SampleContacts.pst", "Outlook.pst"].map((x) => root + "/" + x);
if (!paths.every((f) => fs.existsSync(f))) {
  console.log("PASS synthetic contact. Optional PST contact fixtures absent");
  process.exit(0);
}
const hash = (f) =>
  createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const before = paths.map(hash);
assert.deepEqual(before, [
  "cbf444be5030b513626c5b0fe6c4f754299397c8afc8396dd2d94c6c701b9885",
  "1ef470d59e27ad415123fd95f774ea6e7b2f7722da23bb80ae9bc9e6a9fa1b41",
]);
const { page: p, url, browser, errors } = await session();
try {
  await p.context().setOffline(true);
  await p.addInitScript(() => (window.showSaveFilePicker = undefined));
  await p.goto(url);
  await p.click("#peopleEntry");
  assert.ok(await p.isHidden(".bookGrid"));
  await p.getByText("New contact", { exact: true }).click();
  await p.fill("#contact-first", "Personal");
  await p.keyboard.press("Escape");
  await p.setInputFiles("#file", paths[0]);
  await p.waitForSelector("#book[open] .bookList button");
  assert.equal(await p.locator(".bookList button").count(), 6);
  assert.equal(await p.isVisible("#app"), false);
  async function save() {
    const d = p.waitForEvent("download");
    await p.click("#book button.main:visible");
    return parseVCF(fs.readFileSync(await (await d).path(), "utf8"));
  }
  const cards = await save();
  assert.equal(cards.length, 6);
  assert.equal(cards.filter((c) => c.email).length, 5);
  assert.equal(cards.filter((c) => c.name).length, 6);
  await p.getByText("My contacts", { exact: true }).click();
  assert.equal(await p.inputValue("#contact-first"), "Personal");
  await p.getByText("Outlook · 6", { exact: true }).click();
  await p.fill("#contact-org", "Edited");
  await p.keyboard.press("Escape");
  p.once("dialog", (d) => d.dismiss());
  await p.setInputFiles("#file", paths[1]);
  await p.click("#contacts");
  assert.equal(await p.inputValue("#contact-org"), "Edited");
  await p.getByText("Deselect all", { exact: true }).click();
  await p.locator(".bookList input").first().check();
  const single = await save();
  assert.equal(single.length, 1);
  assert.equal(single[0].org, "Edited");
  await p.keyboard.press("Escape");
  p.once("dialog", (d) => d.accept());
  await p.setInputFiles("#file", paths[1]);
  await p.waitForSelector("#foundContacts");
  assert.match(await p.innerText("#info"), /16 messages/);
  await p.click("#exportContacts");
  assert.equal(await p.isVisible(".bookGrid"), false);
  assert.equal((await save()).length, 1);
  await p.keyboard.press("Escape");
  await p.click("#foundContacts");
  assert.equal((await save()).length, 1);
  await p.keyboard.press("Escape");
  await p.click("#export");
  await p.click('[data-format="mbox"]');
  const d = p.waitForEvent("download");
  await p.click("#confirmExport");
  const data = fs.readFileSync(await (await d).path(), "utf8");
  assert.equal(data.match(/^From /gm).length, 16);
  assert.deepEqual(paths.map(hash), before);
  assert.deepEqual(errors, []);
  console.log(
    "PASS PST contacts, 6 VCF records, 5 emails, switch protection, separate personal book, 1 edited vCard, mixed PST 16 non-contact records + 1 contact, input hashes",
  );
} finally {
  await browser.close();
}
