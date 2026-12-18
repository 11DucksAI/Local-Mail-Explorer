import { remoteSlot } from "./remote.js";
import { imageFlags, inlineResolver, outlookMarkup } from "./pictures.js";
import PostalMime from "postal-mime";
import DOMPurify from "dompurify";
export function outlookClient(code) {
  const url = URL.createObjectURL(
    new Blob([code], { type: "text/javascript" }),
  );
  const worker = new Worker(url);
  URL.revokeObjectURL(url);
  let rejectCurrent,
    dead = false,
    queue = Promise.resolve();
  const close = () => {
    worker.terminate();
    dead = true;
    rejectCurrent?.(Error("Worker stopped"));
  };
  const request = (payload, onBatch) =>
    (queue = queue
      .catch(() => {})
      .then(
        () =>
          new Promise((resolve, reject) => {
            if (dead) return reject(Error("Reader unavailable"));
            rejectCurrent = reject;
            worker.onmessage = ({ data: d }) => {
              if (d.batch) onBatch(d);
              else if (d.error) reject(Error(d.error));
              else resolve(d.result);
            };
            worker.onerror = (e) => {
              reject(Error(e.message || "Outlook worker error"));
              close();
            };
            worker.postMessage(payload);
          }),
      ));
  return { request, close };
}
export async function detect(file) {
  const b = new Uint8Array(await file.slice(0, 65536).arrayBuffer());
  const s = new TextDecoder().decode(b);
  if (s.startsWith("!BDN")) return b[8] === 83 && b[9] === 79 ? "ost" : "pst";
  if ([208, 207, 17, 224, 161, 177, 26, 225].every((x, i) => b[i] === x))
    return "msg";
  if (/^From [^\r\n]+\r?\n[\w-]+:/.test(s)) return "mbox";
  if (
    /^[\w-]+:/.test(s) &&
    /^(from|subject|date|message-id|to):/im.test(s.split(/\r?\n\r?\n/, 1)[0])
  )
    return "eml";
  throw Error(
    "Unsupported or unreadable file / Archivo incompatible: " + file.name,
  );
}
export function decorate(r, i) {
  r.id = i;
  r.out = false;
  r.sub = r.sub || "—";
  r.addr = (r.from.match(/[^\s<>,"]+@[^\s<>,"]+/) || [
    r.from || "—",
  ])[0].toLowerCase();
  r.key = normalize([r.from, r.to, r.cc, r.sub, r.labels].join(" "));
  return r;
}
export const normalize = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
// Legacy campaigns use rows of nested tables as positioning scaffolding.
// Reflow those cells in reading order. Keep actual data tables intact.
function reflowMail(fragment, presentation) {
  for (const table of [...fragment.querySelectorAll("table")].reverse()) {
    const rows = Array.from(table.rows);
    const cells = rows.flatMap((row) => Array.from(row.cells));
    const hasHeaders = cells.some((c) => c.tagName === "TH");
    const narrow = cells.some(
      (c) =>
        /^([1-9]|[12]\d)px$/.test(c.style.width) &&
        c.textContent.trim().length > 8,
    );
    const layout =
      presentation.has(table) ||
      (!hasHeaders &&
        (rows.length <= 1 || rows.every((r) => r.cells.length < 2) || narrow));
    if (!layout) {
      table.style.width = "100%";
      for (const c of cells) c.style.removeProperty("width");
      continue;
    }
    const flow = document.createDocumentFragment();
    for (const cell of cells) {
      if (
        !cell.textContent.trim() &&
        !cell.querySelector("img,table,hr,.remoteSlot")
      )
        continue;
      const block = document.createElement("div");
      block.className = "mailBlock";
      block.style.textAlign = cell.style.textAlign;
      while (cell.firstChild) block.append(cell.firstChild);
      flow.append(block);
    }
    table.replaceWith(flow);
  }
}
export function cleanHtml(html, media, files = [], state = {}) {
  // Inspect a detached fragment. Strip every URL before mounting local images.
  const resolve = inlineResolver(files);
  const fragment = DOMPurify.sanitize(outlookMarkup(html, resolve), {
    RETURN_DOM_FRAGMENT: true,
    ALLOWED_TAGS:
      "img p div br b strong em i ul li ol table tr tbody thead tfoot th td font center blockquote h1 h2 h3 h4 pre code hr span u s".split(
        " ",
      ),
    ALLOWED_ATTR:
      state.formatted || state.reader
        ? [
            "src",
            "alt",
            "style",
            "role",
            "hidden",
            "border",
            "align",
            "width",
            "bgcolor",
            "color",
            "colspan",
            "rowspan",
          ]
        : ["src", "alt"],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  });
  const presentation = new WeakSet();
  if (state.formatted || state.reader) {
    for (const table of fragment.querySelectorAll("table")) {
      if (
        ["presentation", "none"].includes(table.getAttribute("role")) ||
        (table.querySelector("table") &&
          !Array.from(table.rows).some((row) =>
            Array.from(row.cells).some((c) => c.tagName === "TH"),
          )) ||
        (table.getAttribute("border") === "0" &&
          table.querySelector("img") &&
          !table.querySelector("th"))
      )
        presentation.add(table);
    }
    // Only copy bounded, inert presentation properties. Never mount the original style.
    for (const el of fragment.querySelectorAll("*")) {
      const style = el.style;
      if (
        el.hasAttribute("hidden") ||
        style.display === "none" ||
        style.visibility === "hidden"
      ) {
        el.remove();
        continue;
      }
      el.removeAttribute("role");
      el.removeAttribute("border");
      const values = {};
      for (const k of [
        "color",
        "backgroundColor",
        "fontWeight",
        "fontStyle",
        "fontFamily",
        "textAlign",
        "textDecorationLine",
        "fontSize",
        "padding",
        "width",
        "borderColor",
        "borderStyle",
        "borderWidth",
      ]) {
        let v = style[k];
        if (!v || (/[()]/.test(v) && !/^rgba?\([\d., %]+\)$/.test(v))) continue;
        if (k === "fontSize" && !/^(?:[89]|[1-4]\d)(px|pt)$/.test(v)) continue;
        if (k === "padding" && !/^(?:[0-9]|1[0-9]|2[0-4])px$/.test(v)) continue;
        if (k === "width" && !/^(?:\d{1,3}px|\d{1,2}%|100%)$/.test(v)) continue;
        if (k === "borderWidth" && !/^[0-4]px$/.test(v)) continue;
        if (k === "fontFamily" && !/^[a-z ,"'_-]+$/i.test(v)) continue;
        values[k] = v;
      }
      el.removeAttribute("style");
      for (const k of [
        "align",
        "bgcolor",
        "color",
        "width",
        "colspan",
        "rowspan",
      ]) {
        const v = el.getAttribute(k);
        if (!v) continue;
        el.removeAttribute(k);
        if (k === "align" && /^(center|right|left)$/i.test(v))
          style.textAlign = v;
        if (
          (k === "color" || k === "bgcolor") &&
          /^(#[a-f0-9]{3,8}|[a-z]+)$/i.test(v)
        )
          style[k === "color" ? "color" : "backgroundColor"] = v;
        if (k === "width" && /^\d{1,3}%?$/.test(v))
          style.width = v.endsWith("%") ? v : v + "px";
        if (k.endsWith("span") && /^[1-9]$/.test(v)) el.setAttribute(k, v);
      }
      Object.assign(style, values);
      if (state.reader) {
        const w = style.width,
          align = style.textAlign;
        el.removeAttribute("style");
        if (["TD", "TH", "IMG"].includes(el.tagName)) style.width = w;
        if (["left", "right", "center"].includes(align))
          style.textAlign = align;
      }
    }
  }

  let budget = 24 * 1024 ** 2;
  for (const node of fragment.querySelectorAll("[src],img")) {
    const original = node.getAttribute("src") || "";
    node.removeAttribute("src");
    if (node.tagName !== "IMG") continue;
    if (!media) {
      node.remove();
      continue;
    }
    const file = resolve(original.trim());
    let url = media.url(file);
    if (
      !url &&
      original.length <= budget &&
      /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(
        original,
      )
    ) {
      url = original;
      budget -= url.length;
    }
    if (!url) {
      if (/^https?:|^\/\//i.test(original.trim())) {
        state.remote = true;
        if (state.slots) {
          remoteSlot(node, original.trim(), state);
          continue;
        }
      }
      node.replaceWith(document.createTextNode(node.alt || ""));
      continue;
    }
    node.loading = "lazy";
    node.decoding = "async";
    node.alt = node.alt || file?.[0] || "";
    node.onerror = () => node.replaceWith(document.createTextNode(node.alt));
    node.src = url;
  }
  if (state.formatted || state.reader) reflowMail(fragment, presentation);
  return fragment;
}
export function htmlText(html) {
  const fragment = cleanHtml(html || "");
  for (const n of fragment.querySelectorAll("p,br,li,div,tr,td,h1,h2,h3,h4"))
    n.append("\n");
  return fragment.textContent.trim();
}
async function parseMime(blob) {
  if (blob.size > 64 * 1024 * 1024) throw Error("64 MiB MIME limit");
  return PostalMime.parse(await blob.arrayBuffer(), {
    maxNestingDepth: 48,
    maxHeadersSize: 1024 * 1024,
  });
}
export async function mimePictures(blob) {
  const m = await parseMime(blob);
  return imageFlags({ bodyHtml: m.html, attachments: m.attachments });
}
export async function mime(blob) {
  const m = await parseMime(blob);
  return {
    text: m.text || htmlText(m.html),
    html: m.html,
    files: m.attachments.map((a) => [
      a.filename || "attachment",
      new Uint8Array(a.content),
      a.contentId,
    ]),
  };
}
