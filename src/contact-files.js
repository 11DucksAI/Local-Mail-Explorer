import {
  ZipWriter,
  BlobWriter,
  BlobReader,
} from "@zip.js/zip.js/lib/zip-core-native.js";
import { display, parseVCF, serialize } from "./vcard.js";
import { safeName, uniqueNames } from "./exports.js";
const links = new WeakMap();
export function linked(card) {
  return links.get(card);
}
function base(card) {
  const name = Array.from(safeName(display(card)))
    .slice(0, 48)
    .join("")
    .replace(/[. ]+$/, "");
  return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)
    ? "_" + name
    : name || "Contact";
}
export function cardName(card) {
  return base(card) + ".vcf";
}
export function vcf(cards) {
  return new Blob(cards.map(serialize), { type: "text/vcard;charset=utf-8" });
}
export async function zipCards(cards, tick) {
  const out = new ZipWriter(new BlobWriter("application/zip"), {
    level: 0,
    useWebWorkers: false,
  });
  const unique = uniqueNames();
  for (const [i, c] of cards.entries()) {
    await out.add(unique(base(c)) + ".vcf", new BlobReader(vcf([c])));
    tick(i + 1);
  }
  return out.close();
}
const digest = async (file) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", await file.arrayBuffer()),
    ),
  ).join(".");
export async function readFolder(dir, files, tick) {
  const cards = [];
  let skipped = 0,
    total = 0,
    seen = 0;
  async function read(handle, file) {
    const name = handle?.name || file.name;
    if (!/\.vcf$/i.test(name) || name.startsWith(".")) return;
    tick(++seen);
    try {
      file ??= await handle.getFile();
      if (file.size > 32 * 1024 ** 2 || total + file.size > 192 * 1024 ** 2) {
        skipped++;
        return;
      }
      total += file.size;
      const text = await file.text();
      const items = parseVCF(text);
      const valid = items.filter((c) => !c.invalid);
      if (!valid.length) {
        skipped++;
        return;
      }
      if (valid.length !== items.length) skipped++;
      for (const c of valid) {
        links.set(c, { name });
        cards.push(c);
      }
    } catch {
      skipped++;
    }
  }
  if (dir) {
    for await (const entry of dir.values())
      if (entry.kind === "file") await read(entry);
  } else
    for (const file of files)
      if (file.webkitRelativePath.split("/").length <= 2)
        await read(null, file);
  cards.sort((a, b) => display(a).localeCompare(display(b)));
  return { cards, skipped };
}
async function commit(handle, blob) {
  const writable = await handle.createWritable({ mode: "exclusive" });
  try {
    const before = await handle.getFile();
    if (before.size !== 0) throw Error("changed");
    await writable.write(blob);
    await writable.close();
  } catch (e) {
    await writable.abort().catch(() => {});
    throw e;
  }
  const expected = await digest(blob);
  if ((await digest(await handle.getFile())) !== expected)
    throw Error("verify");
  return expected;
}
async function writer(dir) {
  const unique = uniqueNames();
  for await (const key of dir.keys())
    unique(key.replace(/\.vcf$/i, "").normalize("NFC"));
  return async (stem, blob) => {
    for (;;) {
      const name = unique(stem) + ".vcf";
      try {
        await dir.getFileHandle(name);
        continue;
      } catch (e) {
        if (e.name === "TypeMismatchError") continue;
        if (e.name !== "NotFoundError") throw e;
      }
      const handle = await dir.getFileHandle(name, { create: true });
      await commit(handle, blob);
      return { name };
    }
  };
}
export async function saveCopies(dir, cards, tick, bind = false) {
  const write = await writer(dir);
  for (const [i, c] of cards.entries()) {
    const link = await write(base(c), vcf([c]));
    if (bind) links.set(c, link);
    tick(i + 1);
  }
}
