import { readPropertyContext } from "../node_modules/pstpeek/dist/pst/ltp.js";
import { raster } from "./visuals.js";
// MS-PST NAMEID streams. Outlook assigns a different property ID in each store.
export function addressMap(archive) {
  const map = new Map();
  try {
    const p = readPropertyContext(archive.node(0x61)),
      guids = p.binary(2),
      entries = p.binary(3);
    for (let i = 0; i + 8 <= entries.length; i += 8) {
      const flags = entries.readUInt16LE(i + 4),
        offset = ((flags >>> 1) - 3) * 16;
      if (flags & 1 || offset < 0 || offset + 16 > guids.length) continue;
      if (
        guids.subarray(offset, offset + 16).toString("hex") ===
        "0420060000000000c000000000000046"
      )
        map.set(entries.readUInt32LE(i), 0x8000 + entries.readUInt16LE(i + 6));
    }
  } catch {}
  return map;
}
const esc = (s) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/\r\n?|\n/g, "\\n")
    .replace(/[,;]/g, "\\$&");
export function contactRecord(source, map, path, budget) {
  const p = source.props;
  const val = (id) => (id ? p.string(id) || "" : "").trim(),
    named = (lid) => val(map.get(lid));
  const c = {
    path,
    first: val(0x3a06),
    last: val(0x3a11),
    middle: val(0x3a44),
    prefix: val(0x3a45),
    suffix: val(0x3a05),
    org: val(0x3a16),
    department: val(0x3a18),
    title: val(0x3a17),
    notes: val(0x1000),
    headers: {},
    extra: [],
  };
  const name = val(0x3001) || named(0x8005) || val(0x37).replace(/^\x01./, "");
  if (name !== [c.first, c.last].filter(Boolean).join(" ")) c.name = name;
  const emails = new Set();
  for (const base of [0x8080, 0x8090, 0x80a0]) {
    const address = [named(base + 3), named(base + 4), named(base)].find((x) =>
      /^[^\s@<>]+@[^\s@<>]+$/.test(x),
    );
    if (address) emails.add(address);
    else if (named(base + 3)) c.partial = true;
  }
  for (const v of [val(0x39fe), val(0x3003)])
    if (/^[^\s@<>]+@[^\s@<>]+$/.test(v)) emails.add(v);
  for (const v of emails)
    if (!c.email) c.email = v;
    else c.extra.push("EMAIL;TYPE=INTERNET:" + esc(v));
  for (const [id, type] of [
    [0x3a1c, "CELL"],
    [0x3a08, "WORK"],
    [0x3a09, "HOME"],
    [0x3a1a, "VOICE"],
    [0x3a1b, "WORK"],
    [0x3a2f, "HOME"],
    [0x3a24, "WORK,FAX"],
    [0x3a25, "HOME,FAX"],
    [0x3a21, "PAGER"],
    [0x3a1f, "VOICE"],
  ]) {
    const v = val(id);
    if (!v) continue;
    if (!c.phone) {
      c.phone = v;
      c.headers.phone = "TEL;TYPE=" + type;
    } else c.extra.push("TEL;TYPE=" + type + ":" + esc(v));
  }
  const home = [0x3a5e, 0, 0x3a5d, 0x3a59, 0x3a5c, 0x3a5b, 0x3a5a].map(val);
  const work = [0x804a, 0, 0x8045, 0x8046, 0x8047, 0x8048, 0x8049].map(
    (id, i) =>
      named(id) || val([0x3a2b, 0, 0x3a29, 0x3a27, 0x3a28, 0x3a2a, 0x3a26][i]),
  );
  for (const [kind, parts] of [
    ["HOME", home],
    ["WORK", work],
  ])
    if (parts.some(Boolean))
      c.extra.push("ADR;TYPE=" + kind + ":" + parts.map(esc).join(";"));
  for (const [id, tag] of [
    [0x3a4f, "NICKNAME"],
    [0x3a50, "URL;TYPE=HOME"],
    [0x3a51, "URL;TYPE=WORK"],
  ])
    if (val(id)) c.extra.push(tag + ":" + esc(val(id)));
  const birth = p.date(0x3a42);
  if (
    birth &&
    Number.isFinite(+birth) &&
    birth.getUTCFullYear() > 1601 &&
    birth.getUTCFullYear() < 4500
  )
    c.extra.push("BDAY:" + birth.toISOString().slice(0, 10));
  if (![c.first, c.last, c.name, c.email, c.phone, c.org].some(Boolean)) {
    c.name = "—";
    c.partial = true;
  }
  try {
    const a = source
      .attachments()
      .find(
        (a) =>
          a.props.bool(0x7fff) ||
          /^contactpicture\.(jpe?g|png)$/i.test(
            a.props.string(0x3707) || a.props.string(0x3704) || "",
          ),
      );
    if (a) {
      const bytes = a.data(),
        type = raster(bytes);
      if (
        ["image/png", "image/jpeg", "image/webp"].includes(type) &&
        bytes.length <= budget.left
      ) {
        if (bytes.length <= 225000 && type !== "image/webp")
          c.photo = "data:" + type + ";base64," + bytes.toString("base64");
        else c.resize = new Blob([bytes], { type });
        budget.left -= bytes.length;
      } else c.partial = true;
    }
  } catch {
    c.partial = true;
  }
  return c;
}
