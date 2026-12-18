import { session } from "./session.mjs";
import { outlookFolders, folderSet } from "../src/folders.js";
import assert from "node:assert/strict";
import fs from "node:fs";
import { unzipSync } from "fflate";
const state = outlookFolders(
  ["Store", "Friends", "School", "Sam", "Work", "Sam", "Nested / name"].map(
    (name, i) => ({
      id: "f" + i,
      name,
      parent: "f" + [null, 0, 1, 2, 1, 4, 3][i],
    }),
  ),
  [3, 5, 6].map((i) => ({ ref: { folderId: "f" + i } })),
);
assert.equal(state.nodes.get("f1").total, 3);
assert.equal(
  state.nodes.get("f6").path,
  "Friends › School › Sam › Nested / name",
);
state.include = true;
assert.deepEqual([...folderSet(state, "f2")], ["f2", "f3", "f6"]);
if (!fs.existsSync("fixtures/enron.pst")) process.exit(0);
const { browser, page: p, errors, url } = await session();
try {
  await p.addInitScript(() => (window.showSaveFilePicker = undefined));
  const branch = (name) =>
    p.locator(".treeRow").filter({ hasText: name }).locator(".branch");
  const choose = (name) =>
    p.locator(".folderName").filter({ hasText: name }).click();
  const count = async (n) =>
    assert.equal(parseInt(await p.innerText("#count")), n);
  await p.goto(url);
  await p.setInputFiles("#file", "fixtures/enron.pst");
  await p.waitForSelector(".branch");
  console.log(await p.innerText("#folders"));
  await p.locator("#list input").first().check();
  await branch("lokay-m").click();
  await branch("MLOKAY").click();
  assert.equal(await p.locator("#list input:checked").count(), 1);
  await choose("Personal");
  await count(47);
  await p.locator("#folders").screenshot({ path: "sample-data/tree.png" });
  await branch("lokay-m").click();
  assert.equal(
    await p.locator(".folderName").filter({ hasText: "Personal" }).count(),
    0,
  );
  await count(47);
  await branch("lokay-m").click();
  await choose("MLOKAY");
  await count(1);
  await p.check("#tree-include");
  await count(71);
  await choose("lokay-m");
  await count(71);
  await p.uncheck("#tree-include");
  await count(0);
  assert.match(await p.innerText("#list"), /Mail is in the subfolders/);
  await p.check("#tree-empty");
  assert.match(await p.innerText("#folders"), /Deleted Items/);
  await p.check("#tree-include");
  await choose("MLOKAY");
  await p.click("#export");
  await p.click("[data-format=emls]");
  const download = p.waitForEvent("download", { timeout: 30000 });
  await p.click("#confirmExport");
  assert.equal(
    Object.keys(unzipSync(fs.readFileSync(await (await download).path())))
      .length,
    71,
  );
  await p.goto(url);
  const ost = fs.readdirSync("fixtures").find((f) => f.endsWith(".ost"));
  if (ost) {
    await p.setInputFiles("#file", "fixtures/" + ost);
    await p.waitForSelector(".branch");
    console.log(await p.innerText("#folders"));
    await p.click("#moon");
    await p.selectOption("#lang", "es");
    await branch("Calendar").click();
    await choose("Calendar");
    await count(9);
    await p.check("#tree-include");
    await count(169);
    await choose("United States holidays");
    await count(160);
    await p.setViewportSize({ width: 390, height: 840 });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS PST and OST nesting, direct mail, subtree counts, selection, EML ZIP",
  );
} finally {
  await browser.close();
}
