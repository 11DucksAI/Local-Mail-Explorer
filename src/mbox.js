const limit = 65536,
  chunk = 4194304;
const binary = (b) => {
  let s = "";
  for (let i = 0; i < b.length; i += 16384)
    s += String.fromCharCode(...b.subarray(i, i + 16384));
  return s;
};
const raw = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
function decode(b, c = "utf-8") {
  try {
    return new TextDecoder(c).decode(b);
  } catch {
    return new TextDecoder().decode(b);
  }
}
function unpack(s, t) {
  if (/^b/i.test(t)) return raw(atob(s.replace(/\s/g, "")));
  return raw(
    /^q/i.test(t)
      ? s
          .replace(/=\r?\n/g, "")
          .replace(/=([\da-f]{2})/gi, (_, x) =>
            String.fromCharCode(parseInt(x, 16)),
          )
      : s,
  );
}
function words(s) {
  return decode(raw(s))
    .replace(/(\?=)\s+(?==\?)/g, "$1")
    .replace(/=\?([^?]+)\?([qb])\?([^?]*)\?=/gi, (m, c, t, d) => {
      try {
        return decode(unpack(/^q/i.test(t) ? d.replace(/_/g, " ") : d, t), c);
      } catch {
        return m;
      }
    });
}
function headers(s) {
  let h = Object.create(null);
  for (let l of s.replace(/\r?\n[ \t]+/g, " ").split(/\r?\n/)) {
    let p = l.indexOf(":");
    if (p > 0) h[l.slice(0, p).toLowerCase()] = l.slice(p + 1).trim();
  }
  return h;
}

export async function scan(f, { check, english, status, size, progress }) {
  status(english ? "Scanning headers…" : "Leyendo encabezados…");
  let data = [],
    tail = "",
    last = -1;
  function add(pos, s, skip) {
    let a = headers(s),
      from = words(a.from || ""),
      to = words(a.to || ""),
      sub =
        words(a.subject || "") || (english ? "(No subject)" : "(Sin asunto)"),
      labels = words(a["x-gmail-labels"] || "");
    if (!a.from && !a.date && !a.subject && !a["message-id"])
      throw Error(
        english
          ? "Unrecognized message header. Check your Takeout MBOX."
          : "Hay un encabezado que no se pudo reconocer. Verificá el MBOX de Takeout.",
      );
    let r = {
      cc: words(a.cc || ""),
      pos,
      skip,
      from,
      to,
      sub,
      labels,
      time: Date.parse(a.date) || 0,
      news: !!a["list-unsubscribe"],
    };
    if (data.length) data.at(-1).len = pos - data.at(-1).pos;
    data.push(r);
  }
  for (let off = 0; off < f.size; off += chunk) {
    check();
    let buf = new Uint8Array(await f.slice(off, off + chunk).arrayBuffer());
    // One code unit per byte preserves offsets, including non-ASCII headers.
    let s = tail + new TextDecoder("windows-1252").decode(buf),
      base = off - tail.length;
    let re =
      /(?:^|\n)(From [^\r\n]{1,1000}?\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) +[A-Z][a-z]{2} +\d{1,2} +\d\d:\d\d(?::\d\d)?[^\r\n]{0,80}\b\d{4}\b[^\r\n]{0,60}\r?\n)(?=[\w-]+:)/g;
    let m;
    while ((m = re.exec(s))) {
      let p = re.lastIndex - m[1].length,
        pos = base + p;
      if (pos <= last || (!p && base)) continue;
      let begin = re.lastIndex,
        block = s.slice(begin, begin + limit),
        end = block.search(/\r?\n\r?\n/);
      if (end < 0) {
        if (block.length >= limit || off + buf.length === f.size)
          throw Error(
            english
              ? "Incomplete or oversized header."
              : "Encabezado incompleto o demasiado largo.",
          );
        break;
      }
      if (!data.length && pos !== 0)
        throw Error(
          english
            ? "Unrecognized Gmail MBOX format."
            : "No se reconoce el inicio del MBOX de Gmail.",
        );
      let start = pos + m[1].length;
      let headerBytes =
        start >= off
          ? buf.subarray(start - off, start - off + end)
          : new Uint8Array(await f.slice(start, start + end).arrayBuffer());
      add(pos, binary(headerBytes), m[1].length);
      last = pos;
    }
    if (!data.length && off === 0)
      throw Error(
        english
          ? "Choose an extracted Gmail .mbox file."
          : "Elegí un archivo .mbox descomprimido de Gmail.",
      );
    tail = s.slice(-70000);
    progress((off + buf.length) / f.size);
    status(
      (english ? "Scanning " : "Leyendo ") +
        size(off + buf.length) +
        (english ? " of " : " de ") +
        size(f.size) +
        " · " +
        data.length +
        (english ? " messages" : " mensajes"),
    );
  }
  check();
  if (!data.length) throw Error(english ? "Empty file." : "Archivo vacío.");
  data.at(-1).len = f.size - last;
  return data;
}

export async function emlMetadata(f, idx) {
  const head = binary(
    new Uint8Array(await f.slice(0, limit).arrayBuffer()),
  ).split(/\r?\n\r?\n/, 1)[0];
  const a = headers(head);
  return {
    idx,
    len: f.size,
    from: words(a.from || ""),
    to: words(a.to || ""),
    cc: words(a.cc || ""),
    labels: words(a["x-gmail-labels"] || "EML"),
    sub: words(a.subject || ""),
    time: Date.parse(a.date) || 0,
    news: !!a["list-unsubscribe"],
  };
}
// Reuse adjacent bytes only for sequential body scans. Exports always use original records.
export function sequentialReader(source) {
  let start = 0,
    end = 0,
    page;
  return async (r) => {
    const a = r.pos + r.skip,
      b = r.pos + r.len;
    if (b - a > chunk) return source.slice(a, b);
    if (!page || a < start || end < b) {
      start = a;
      end = Math.min(start + chunk, source.size);
      page = new Blob([await source.slice(start, end).arrayBuffer()]);
    }
    return page.slice(a - start, b - start);
  };
}
