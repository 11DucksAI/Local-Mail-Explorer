import { session } from "./session.mjs";
import { record } from "./make.mjs";
import assert from "node:assert/strict";
import { unzipSync } from "fflate";
const { browser, page: p, url, errors } = await session();
try {
  await p.route("http://localhost/test", (r) =>
    r.fulfill({ path: "Local-Mail-Explorer.html", contentType: "text/html" }),
  );
  await p.goto("http://localhost/test");
  await p.evaluate(async () => {
    // Substitute only the native picker. Use real browser file handles, streams and commits.
    const root = await navigator.storage.getDirectory();
    const folder = await root.getDirectoryHandle(
      "check-" + crypto.randomUUID(),
      { create: true },
    );
    window.showSaveFilePicker = async ({ suggestedName }) => {
      const f = await folder.getFileHandle(suggestedName, { create: true });
      window.fileTest = f;
      return f;
    };
  });
  await p.setInputFiles("#file", "sample-data/demo.mbox");
  await p.waitForSelector("#list button");
  await p.selectOption("#group", { index: 1 });
  await p.click("#bulkLabel");
  await p.click("#remove");
  await p.click("#yes");
  await p.click("#save");
  await p.click("#yes");
  const wait = () =>
    p.waitForFunction(() => document.querySelector("#progress").hidden);
  await wait();
  console.log(await p.innerText("#status"));
  const read = () =>
    p.evaluate(async () =>
      Array.from(
        new Uint8Array(await (await window.fileTest.getFile()).arrayBuffer()),
      ),
    );
  assert.equal(
    Buffer.from(await read()).toString(),
    Array.from({ length: 53 }, (_, i) => record(2 * i)).join(""),
  );
  await p.click("#save");
  await p.click("#yes");
  await wait();
  assert.match(await p.innerText("#status"), /new filename/);
  assert.equal(
    Buffer.from(await read()).toString(),
    Array.from({ length: 53 }, (_, i) => record(2 * i)).join(""),
  );
  await p.click("#clear");
  await p.click("#checkPage");
  await p.click("#export");
  await p.locator("#options button").nth(1).click();
  await p.click("#confirmExport");
  await wait();
  console.log(await p.innerText("#status"));
  assert.equal(Object.keys(unzipSync(new Uint8Array(await read()))).length, 80);
  assert.deepEqual(errors, []);
  console.log("PASS OPFS writes and overwrite guard");
} finally {
  await browser.close();
}
