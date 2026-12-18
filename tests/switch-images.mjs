import { session } from "./session.mjs";
import fs from "node:fs";
import assert from "node:assert/strict";
const { browser, page: p, url, errors } = await session();
const picture = fs.readFileSync("assets/duck.webp").toString("base64");
const msg = (n) =>
  [
    "From test@example.org Fri Dec 18 10:00:00 2026",
    "From: Local <test@example.org>",
    "X-Gmail-Labels: Inbox,Family",
    "Subject: Message " + n,
    "MIME-Version: 1.0",
    ...(n < 3
      ? [
          "Content-Type: multipart/related; boundary=parts",
          "",
          "--parts",
          "Content-Type: text/html; charset=utf-8",
          "Content-Transfer-Encoding: " +
            ["quoted-printable", "base64", "8bit"][n],
          "",
          [
            '<p>Before</p><p><img src=3D"cid:photo@id"></p><p>After</p>',
            Buffer.from(
              '<p>Before</p><p><img src="cid:photo@id"></p><p>After</p>',
            ).toString("base64"),
            '<p>Before</p><p><img src="folder/duck.webp"></p><p>After</p>',
          ][n],
          "--parts",
          "Content-Type: image/webp",
          "Content-ID: <photo@id>",
          'Content-Disposition: inline; filename="duck.webp"',
          "Content-Transfer-Encoding: base64",
          "",
          picture,
          "--parts--",
        ]
      : [
          "Content-Type: text/html",
          "",
          n === 3 ? '<img src="https://example.invalid/picture">' : "Text only",
        ]),
    "",
  ].join("\r\n");
const file = {
  name: "Takeout.mbox",
  mimeType: "application/mbox",
  buffer: Buffer.from(Array.from({ length: 130 }, (_, i) => msg(i)).join("")),
};
try {
  await p.context().setOffline(true);
  await p.addInitScript(() => (window.showSaveFilePicker = undefined));
  await p.goto(url);
  p.on("dialog", (d) => d.accept());
  await p.setInputFiles(
    "#file",
    fs.existsSync("fixtures/enron.pst")
      ? "fixtures/enron.pst"
      : { ...file, name: "old.mbox" },
  );
  await p.click("#list input");
  const info = await p.innerText("#info");
  await p.evaluate(() => {
    const read = Blob.prototype.arrayBuffer;
    Blob.prototype.arrayBuffer = async function () {
      if (window.slow) await new Promise((r) => setTimeout(r, 350));
      return read.call(this);
    };
    window.slow = true;
  });
  await p.setInputFiles("#file", file);
  await p.waitForSelector("#loadDetails");
  assert.equal(await p.isVisible("#app"), false);
  assert.equal(await p.isVisible("#stats"), false);
  assert.match(await p.innerText("#loadFile"), /Takeout/);
  await p.click("#cancel");
  await p.waitForSelector("#app");
  assert.equal(await p.innerText("#info"), info);
  assert.ok(await p.isChecked("#list input"));
  await p.evaluate(() => (window.slow = false));
  await p.setInputFiles("#file", {
    ...file,
    buffer: Buffer.from("unsupported"),
  });
  await p.waitForSelector("#app");
  assert.equal(await p.innerText("#info"), info);
  await p.setInputFiles("#file", file);
  await p.waitForFunction(() =>
    document.querySelector("#info").textContent.includes("Takeout"),
  );
  assert.equal(await p.locator("#list input:checked").count(), 0);
  await p.click("#tools");
  await p.getByText("Check images", { exact: true }).click();
  await p.waitForSelector("#options h3");
  assert.match(await p.innerText("#options"), /Quick sample · 120 \/ 130/);
  await p.evaluate(() => (window.slow = true));
  await p.getByText("Check entire archive", { exact: true }).click();
  await p.click("#cancel");
  await p.getByText("Canceled", { exact: true }).waitFor();
  await p.evaluate(() => (window.slow = false));
  await p.click("#tools");
  await p.getByText("Check images", { exact: true }).click();
  await p.getByText("Check entire archive", { exact: true }).click();
  await p.getByText(/Whole archive · 130/).waitFor();
  const counts = await p.innerText("#options");
  assert.match(counts, /Inline references or image data · 3/);
  assert.match(counts, /Possible image attachments · 3/);
  assert.match(counts, /Blocked external image links · 1/);
  assert.match(counts, /Verified inline · 3/);
  await p.getByText(/Verified inline/).click();
  const list = p.locator("#list button");
  assert.equal(await list.count(), 3);
  for (let i = 0; i < 3; i++) {
    await list.nth(i).click();
    await p.locator("#body p:nth-child(2) img").evaluate((i) => i.decode());
    assert.equal(await p.locator("#body img").count(), 1);
  }
  await p.click("#export");
  await p.click('[data-format="pdf"]');
  const download = p.waitForEvent("download");
  await p.click("#confirmExport");
  await (await download).saveAs("sample-data/mbox-inline.pdf");
  await p.selectOption("#lang", "es");
  await p.click("#tools");
  await p.getByText("Diagnóstico de imágenes", { exact: true }).click();
  await p.getByText(/Verificadas en el cuerpo · 3/).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS archive switching, cancel, failure, selection reset, MBOX CID, relative, quoted-printable, base64, 120/130 quick and full counts, Spanish, offline",
  );
} finally {
  await browser.close();
}
