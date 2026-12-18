import { mediaScope, cidKey } from "./visuals.js";
// Only inspect metadata and HTML already available during Outlook indexing.
export function imageFlags(m) {
  let bits = m.attachments.some(
    (a) =>
      /^image\//i.test(a.mimeType) ||
      /\.(?:png|gif|jpe?g|webp|bmp|tiff?|heic|avif|svg)$/i.test(a.filename),
  )
    ? 1
    : 0;
  for (const match of (m.bodyHtml || "").matchAll(
    /<(?:img|v:imagedata)\b[^<>]*?\ssrc\s*=\s*["']?\s*(cid:|https?:|\/\/|data:image\/)/gi,
  )) {
    bits |= /^cid/i.test(match[1]) ? 2 : /^data/i.test(match[1]) ? 8 : 4;
  }
  if (
    bits & 1 &&
    !(bits & 2) &&
    /<img\b[^<>]*?\ssrc\s*=\s*["']?\s*(?![a-z][\w+.-]*:|\/\/)[^"'<>\s:]{1,1024}\.(?:png|gif|jpe?g|webp)(?=["'?#\s>])/i.test(
      m.bodyHtml || "",
    )
  )
    bits |= 2;
  return bits;
}
// Resolve only against this message. Never guess from a remote URL.
export function inlineResolver(files) {
  const ids = new Map(),
    names = new Map();
  function record(map, key, file) {
    if (key) map.set(key, map.has(key) ? null : file);
  }
  for (const file of files) {
    record(ids, cidKey(file[2]), file);
    record(names, cidKey(file[0]), file);
  }
  return (source) => {
    const cid = /^cid:/i.test(source);
    if (!cid && /^(?:[a-z][\w+.-]*:|[\\/])/i.test(source)) return;
    const key = cidKey(cid ? source.slice(4) : source);
    if (!key) return;
    if (cid && ids.has(key)) return ids.get(key);
    if (!cid && /^(?:[a-z][\w+.-]*:|[\\/])/i.test(key)) return;
    const name = cid
      ? key.split("@")[0]
      : key.split(/[?#]/)[0].split(/[\\/]/).pop();
    if (!/\.(?:png|gif|jpe?g|webp)$/i.test(name)) return;
    return names.get(name);
  };
}
// Handle Outlook VML-only markup before the normal sanitizer runs.
// Keep the regular HTML fallback when both are present.
export function outlookMarkup(html, resolve) {
  if (!/<v:imagedata\b/i.test(html)) return html;
  const source = (tag) =>
    resolve(tag.match(/\ssrc\s*=\s*["']?([^"'\s>]+)/i)?.[1] || "");
  const fallback = new Set(
    (html.match(/<img\b[^<>]*>/gi) || []).map(source).filter(Boolean),
  );
  return html
    .replace(
      /<!--\[if\s+[^\]]{1,100}\]>([\s\S]{0,32768}?)<!\[endif\]-->/gi,
      (comment, body) => {
        const tags = body.match(/<v:imagedata\b[^<>]*>/gi);
        if (!tags) return comment;
        return tags
          .filter((tag) => source(tag) && !fallback.has(source(tag)))
          .join("");
      },
    )
    .replace(/<v:imagedata\b/gi, "<img");
}

export function showPhotos(box, files, media, label) {
  const used = new Set([...box.querySelectorAll("img")].map((i) => i.src));
  const group = document.createElement("section");
  group.className = "localPhotos";
  const title = document.createElement("strong");
  title.textContent = label;
  group.append(title);
  for (const file of files) {
    const url = media.url(file);
    if (!url || used.has(url)) continue;
    const image = new Image();
    image.alt = file[0];
    image.loading = "lazy";
    image.decoding = "async";
    image.onerror = () => {
      image.remove();
      if (group.children.length === 1) group.remove();
    };
    image.src = url;
    group.append(image);
  }
  if (group.children.length > 1) box.append(group);
}
export async function sampleImages(rows, read, clean, check, progress) {
  const candidates = rows.filter((r) => r.pictures & 11);
  const inBody = new Set(),
    asFile = new Set(),
    verified = new Set(),
    unconfirmed = new Set();
  let failed = 0,
    skipped = 0,
    budget = 60 * 1024 ** 2;
  const n = Math.min(12, candidates.length);
  for (let i = 0; i < n; i++) {
    check();
    progress(i / n);
    const r = candidates[Math.floor(((i + 0.5) * candidates.length) / n)];
    if (r.len > Math.min(budget, 12 * 1024 ** 2)) {
      skipped++;
      continue;
    }
    budget -= r.len;
    const media = mediaScope();
    try {
      const m = await read(r);
      const inline = new Set();
      if (m.html) {
        const fragment = clean(m.html, media, m.files, { reader: true });
        for (const img of fragment.querySelectorAll("img")) {
          if (
            img.src.startsWith("blob:") ||
            /^data:image\/(png|jpeg|gif|webp);base64,/i.test(img.src)
          )
            inline.add(img.src);
        }
      }
      const urls = new Set([
        ...inline,
        ...m.files.map((f) => media.url(f)).filter(Boolean),
      ]);
      let ok = false;
      for (const url of [...urls].slice(0, 3)) {
        check();
        const img = new Image();
        img.src = url;
        try {
          await img.decode();
        } catch {
          continue;
        }
        verified.add(r);
        if (inline.has(url)) inBody.add(r);
        else asFile.add(r);
        ok = true;
        break;
      }
      if (!ok) unconfirmed.add(r);
    } catch {
      failed++;
    } finally {
      media.clear();
    }
  }
  check();
  progress(1);
  return { inBody, asFile, verified, unconfirmed, failed, skipped, n };
}
