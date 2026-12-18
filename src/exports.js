import { ZipWriter, BlobReader } from "@zip.js/zip.js/lib/zip-core-native.js";
import { pdfBook } from "./pdf.js";
export { pdfBook };
export function safeName(s) {
  return (
    (s || "mail")
      .normalize("NFC")
      .replace(/[\\/:*?"<>|\x00-\x1f\u202a-\u202e\u2066-\u2069]/g, "_")
      .replace(/^\.+/, "_")
      .slice(0, 100)
      .replace(/[\uD800-\uDBFF]$/, "")
      .trim() || "mail"
  );
}
function csvCell(x) {
  let v = String(x ?? "");
  if (/^[\s\uFEFF]*[=+@\-]/.test(v)) v = "'" + v;
  return '"' + v.replaceAll('"', '""') + '"';
}
export function csv(items) {
  const lines = [
    [
      "Subject",
      "From",
      "To",
      "Cc",
      "Date (UTC)",
      "Folder / labels",
      "Bytes (Outlook estimate)",
      "Excluded",
    ],
  ];
  for (const r of items)
    lines.push([
      r.sub,
      r.from,
      r.to,
      r.cc,
      r.time ? new Date(r.time).toISOString() : "",
      r.labels,
      r.len,
      r.out,
    ]);
  return new Blob(
    ["\ufeff", lines.map((line) => line.map(csvCell).join(",")).join("\r\n")],
    { type: "text/csv;charset=utf-8" },
  );
}
function delimiter(r) {
  const d = new Date(r.time || 0),
    parts = d.toUTCString().replace(",", "").split(" ");
  return (
    "From " +
    (/^[^\s<>]+@[^\s<>]+$/.test(r.addr) ? r.addr : "local@archive.invalid") +
    " " +
    [parts[0], parts[2], parts[1], parts[4], parts[3]].join(" ") +
    "\n"
  );
}
export async function* mboxRecords(items, raw, source, check) {
  const enc = new TextEncoder();
  if (source) {
    // Coalesce contiguous original records so large Takeout files stay byte exact.
    for (let i = 0; i < items.length;) {
      let a = items[i].pos,
        b = a + items[i++].len;
      while (i < items.length && items[i].pos === b) b += items[i++].len;
      for (let p = a; p < b; p += 4194304) {
        check();
        yield source.slice(p, Math.min(b, p + 4194304));
      }
    }
    return;
  }
  for (const r of items) {
    check();
    const msg = await raw(r);
    yield new Blob([enc.encode(delimiter(r))]);
    let from = 0,
      lastNL = true;
    for (let off = 0; off < msg.size; off += 4194304) {
      check();
      const b = new Uint8Array(
        await msg.slice(off, off + 4194304 + 5).arrayBuffer(),
      );
      for (let j = 0; j < Math.min(4194304, b.length); j++) {
        if (
          lastNL &&
          b[j] === 70 &&
          b[j + 1] === 114 &&
          b[j + 2] === 111 &&
          b[j + 3] === 109 &&
          b[j + 4] === 32
        ) {
          yield new Blob([msg.slice(from, off + j), ">"]);
          from = off + j;
        }
        lastNL = b[j] === 10;
      }
    }
    yield new Blob([msg.slice(from), lastNL ? "" : "\n"]);
  }
}
export async function output(name, stream, download, check, progress) {
  let w,
    handle,
    bytes = 0,
    parts = [];
  if (window.showSaveFilePicker) {
    handle = await window.showSaveFilePicker({ suggestedName: name });
    if ((await handle.getFile()).size)
      throw Error("Choose a new filename / Elegí otro nombre");
    w = await handle.createWritable({ mode: "exclusive" });
  }
  async function write(data) {
    check();
    bytes += data.size ?? data.length;
    if (w) await w.write(data);
    else {
      if (bytes > 256 * 1024 ** 2)
        throw Error("256 MiB download limit. Use Chrome or Edge.");
      parts.push(data);
    }
    progress(bytes);
  }
  try {
    if (w && (await handle.getFile()).size)
      throw Error("Choose a new filename / Elegí otro nombre");
    await stream(write);
    check();
    if (!bytes) throw Error("No data / Sin datos");
    if (w) {
      await w.close();
      w = null;
      if ((await handle.getFile()).size !== bytes)
        throw Error("File size mismatch");
    } else download(new Blob(parts), name);
    return bytes;
  } catch (e) {
    if (w) await w.abort().catch(() => {});
    throw e;
  }
}
export async function zip(
  items,
  format,
  read,
  raw,
  write,
  check,
  progress,
  options,
) {
  const z = new ZipWriter(new WritableStream({ write }), {
    level: 0,
    useWebWorkers: false,
    bufferedWrite: false,
    zip64: true,
  });
  let entries = 0;
  const unique = uniqueNames();
  for (const [i, r] of items.entries()) {
    check();
    const base = unique(messageName(r, options));
    const files =
      format === "attachments"
        ? (await read(r)).files.map(([name, data], j) => [
            base + "/" + (j + 1) + "-" + safeName(name),
            new Blob([data]),
          ])
        : [
            [
              base + (format === "pdfs" ? ".pdf" : ".eml"),
              format === "pdfs"
                ? await pdfBook([r], read, check, () => {}, options)
                : await raw(r),
            ],
          ];
    for (const [name, data] of files) {
      check();
      await z.add(name, new BlobReader(data));
      entries++;
    }
    progress((i + 1) / items.length);
  }
  if (!entries) throw Error("No attachments / Sin adjuntos");
  await z.close();
  return entries;
}
// Leave room for extensions and collision suffixes on byte-limited filesystems.
export function messageName(r, o) {
  const sender =
    (r.from || "")
      .replace(/\s*<[^>]*>\s*$/, "")
      .replace(/^"|"$/g, "")
      .trim() ||
    r.addr ||
    r.from;
  const dt = r.time ? new Date(r.time) : null;
  const parts = [
    o.date && dt && Number.isFinite(+dt) && dt.toISOString().slice(0, 10),
    o.sender &&
      Array.from(sender || "")
        .slice(0, 42)
        .join(""),
    o.subject && r.sub,
  ];
  let result =
    safeName(parts.filter(Boolean).join(" - "))
      .replace(/[. ]+$/, "")
      .replace(/\s+/g, " ") || "mail";
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(result))
    result = "_" + result;
  const enc = new TextEncoder();
  while (enc.encode(result).length > 206)
    result = Array.from(result).slice(0, -1).join("");
  return result.replace(/[. ]+$/, "") || "mail";
}
export function uniqueNames() {
  const taken = new Set(),
    counts = new Map();
  return (name) => {
    const key = name.toLowerCase();
    let n = counts.get(key) || 1,
      out = name;
    while (taken.has(out.toLowerCase())) out = name + " (" + ++n + ")";
    counts.set(key, n);
    taken.add(out.toLowerCase());
    return out;
  };
}
