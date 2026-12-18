import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { normalize } from "./archive.js";
const DB = "local-mail-explorer-v1";
function database() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("chunks");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
}
async function transaction(key, value, clear = false) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(
        "chunks",
        value === undefined && !clear ? "readonly" : "readwrite",
      );
      const store = tx.objectStore("chunks");
      const r = clear
        ? store.clear()
        : value === undefined
          ? store.get(key)
          : store.put(value, key);
      tx.oncomplete = () => resolve(r.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export const forget = () => transaction(null, undefined, true);
export async function fingerprint(files, check, progress) {
  const hash = sha256.create(),
    part = 4 * 1024 ** 2;
  let completed = 0,
    total = files.reduce((n, f) => n + f.size, 0);
  for (const f of files) {
    hash.update(new TextEncoder().encode(JSON.stringify([f.name, f.size])));
    for (let i = 0; i < f.size; i += part) {
      check();
      const b = new Uint8Array(await f.slice(i, i + part).arrayBuffer());
      hash.update(b);
      completed += b.length;
      progress(completed / total);
    }
  }
  return bytesToHex(hash.digest());
}
export async function fullSearch(rows, term, load, key, check, progress) {
  const matches = new Set(),
    words = normalize(term).split(/\s+/);
  let skipped = 0,
    cached = 0;
  for (let i = 0; i < rows.length; i += 64) {
    check();
    const part = rows.slice(i, i + 64),
      k = key + ":" + i;
    let batch = key ? await transaction(k) : null;
    if (batch) cached += batch.length;
    else {
      batch = [];
      for (const r of part) {
        check();
        try {
          batch.push(normalize(await load(r)));
        } catch {
          batch.push(null);
        }
      }
      if (key && !batch.includes(null)) await transaction(k, batch);
    }
    part.forEach((r, j) => {
      if (batch[j] === null) skipped++;
      if (words.every((w) => r.key.includes(w) || batch[j]?.includes(w)))
        matches.add(r);
    });
    progress((i + part.length) / rows.length);
  }
  return { matches, skipped, cached };
}
export async function duplicates(rows, raw, check, progress) {
  const map = new Map(),
    extra = new Set();
  let missed = 0;
  for (const [i, r] of rows.entries()) {
    check();
    try {
      const blob = await raw(r),
        h = sha256.create();
      for (let p = 0; p < blob.size; p += 4194304) {
        check();
        h.update(
          new Uint8Array(await blob.slice(p, p + 4194304).arrayBuffer()),
        );
      }
      const key = bytesToHex(h.digest());
      if (map.has(key)) extra.add(r);
      else map.set(key, r);
    } catch (e) {
      check();
      missed++;
    }
    if (i % 10 === 0) progress((i + 1) / rows.length);
  }
  return { extra, missed };
}
