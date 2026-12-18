import { session } from "./session.mjs";
import fs from "node:fs";
import { unzipSync } from "fflate";
import assert from "node:assert/strict";
import { parseVCF } from "../src/vcard.js";
const { browser, page: p, errors, url } = await session();
try {
  await p.route("http://localhost/test", (r) =>
    r.fulfill({ path: "Local-Mail-Explorer.html", contentType: "text/html" }),
  );
  await p.goto("http://localhost/test");
  await p.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    window.dir = await root.getDirectoryHandle("People", { create: true });
    window.showDirectoryPicker = async () => dir;
    window.writeTest = async (name, text) => {
      const f = await dir.getFileHandle(name, { create: true });
      const w = await f.createWritable();
      await w.write(text);
      await w.close();
    };
    await writeTest("ignore.txt", "unchanged");
    await writeTest(
      "Ana.vcf",
      "BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Existing\r\nN:Existing;;;;\r\nEND:VCARD\r\n",
    );
  });
  const status = p.locator("#book [role=status]");
  const read = (name) =>
    p.evaluate(
      async (name) => (await (await dir.getFileHandle(name)).getFile()).text(),
      name,
    );
  await p.click("#contacts");
  await p.setInputFiles("#bookFile", {
    name: "contacts.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "First Name,E-mail 1 - Value,Photo\nAna,a@example.org,https://example.invalid/avatar\nAna,b@example.org,",
    ),
  });
  await p.waitForSelector("#contact-first");
  assert.match(await p.innerText(".photoTip strong"), /0 \/ 2/);
  await p.setInputFiles("#portrait", "assets/duck.webp");
  await p.waitForSelector(".bookEditor img");
  assert.match(await p.innerText(".photoTip strong"), /1 \/ 2/);
  await p.click(".photoTip summary");
  assert.match(await p.innerText(".photoTip"), /Base64/);
  await p.click(".photoTip summary");
  const exportAs = async (fmt) => {
    await p.selectOption("#contactFormat", fmt);
    await p.click("#book button.main");
  };
  let d = p.waitForEvent("download");
  await exportAs("zip");
  const zip = unzipSync(fs.readFileSync(await (await d).path()));
  assert.deepEqual(Object.keys(zip), ["Ana.vcf", "Ana (2).vcf"]);
  assert.ok(parseVCF(Buffer.from(zip["Ana.vcf"]).toString())[0].photo);
  await exportAs("folder");
  await p.getByText(/2 new VCF files/).waitFor();
  const orig = await read("Ana (2).vcf"),
    other = await read("Ana (3).vcf");
  assert.match(orig, /ENCODING=b/);
  assert.match(await read("Ana.vcf"), /Existing/);
  await p.click("#openFolder");
  await p.getByText(/Contacts found · 3/).waitFor();
  await p
    .locator(".bookList button")
    .filter({ hasText: "a@example.org" })
    .click();
  await p.fill("#contact-org", "Local Team");
  await p.click("#saveContact");
  await p.getByText(/Saved in People · Ana \(4\)/).waitFor();
  assert.equal(await read("Ana (2).vcf"), orig);
  assert.equal(await read("Ana (3).vcf"), other);
  const copy = await read("Ana (4).vcf");
  assert.match(copy, /ORG:Local Team/);
  assert.ok(parseVCF(copy)[0].photo);
  await p.fill("#contact-org", "Next Team");
  await p.click("#saveContact");
  await p.getByText(/Saved in People · Ana \(5\)/).waitFor();
  assert.equal(await read("Ana (4).vcf"), copy);
  assert.match(await read("Ana (5).vcf"), /ORG:Next Team/);
  await p.getByText("New contact", { exact: true }).click();
  await p.fill("#contact-first", "Eva");
  await p.click("#saveContact");
  await p.getByText(/Saved in People · Eva/).waitFor();
  assert.match(await read("Eva.vcf"), /FN:Eva/);
  const combined = (await read("Eva.vcf")) + (await read("Ana.vcf"));
  await p.evaluate((data) => writeTest("combined.vcf", data), combined);
  p.once("dialog", (d) => d.accept());
  await p.click("#openFolder");
  await p.getByText(/Contacts found · 8/).waitFor();
  for (const row of await p
    .locator(".bookList button")
    .filter({ hasText: "Eva" })
    .all()) {
    await row.click();
    if ((await p.innerText(".saveState")).includes("combined.vcf")) break;
  }
  assert.match(await p.innerText(".saveState"), /combined.vcf/);
  await p.click("#saveContact");
  await p.getByText(/Saved in People/).waitFor();
  assert.equal(await read("combined.vcf"), combined);
  assert.equal(await read("ignore.txt"), "unchanged");
  assert.deepEqual(errors, []);
  console.log(
    "PASS CSV to ZIP and direct folder, collision protection, reopen with photo, two new copies, original and prior copy preserved, new contact",
  );
} catch (e) {
  console.log((await p.innerText("#book")).slice(0, 520));
  throw e;
} finally {
  await browser.close();
}
