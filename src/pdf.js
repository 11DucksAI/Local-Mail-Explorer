// Measure a sanitized, isolated message using the browser's line and table layout.
// Draw the measured content into A4 pages, retaining selectable Latin text.
import { PDFName, PDFString, PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { mediaScope } from "./visuals.js";
import { cleanHtml } from "./archive.js";
const W = 680,
  scale = 515 / W,
  H = 740 / scale;
const pause = () => new Promise((resolve) => setTimeout(resolve, 0));
const color = (s) => {
  const [r, g, b, a = 1] = s.match(/[\d.]+/g)?.map(Number) || [];
  return a && b !== undefined
    ? rgb(
        Math.min(r, 255) / 255,
        Math.min(g, 255) / 255,
        Math.min(b, 255) / 255,
      )
    : null;
};
const rules = `
:host{all:initial;display:block;width:680px;color:#192f3b;font:15px/1.45 Arial,sans-serif;overflow-wrap:anywhere}
*{box-sizing:border-box;max-width:100%}
h1,h2,h3,h4{line-height:1.25}p{margin:.65em 0}
header{border-bottom:1px solid #b5cecc;padding-bottom:12px;margin-bottom:18px;font-size:13px}
header h1{font-size:23px;color:#00645c;margin:0 0 9px}
pre,.plain{white-space:pre-wrap;overflow-wrap:anywhere}
table{border-collapse:collapse;width:100%;table-layout:auto}
.mailBlock{margin:5px 0;overflow-wrap:anywhere}
td,th{padding:6px;border:1px solid #c3cfd2;vertical-align:top}
th{background:#e7f3f2}
img{height:auto;max-height:875px;object-fit:contain}
blockquote{margin:10px 0;border-left:3px solid #aac6c5;padding-left:12px}
li{list-style:none}hr{border:0;border-top:1px solid #9ab4b2}
`;
function compose(root, r, m, o, media) {
  const add = (parent, tag, text = "") => {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  };
  add(root, "style", rules);
  if (o.headers || (o.attachments && m.files.length)) {
    const h = add(root, "header");
    if (o.headers) {
      add(h, "h1", r.sub);
      for (const [label, value] of [
        [o.es ? "De" : "From", r.from],
        [o.es ? "Para" : "To", r.to],
        ["Cc", r.cc],
        [
          o.es ? "Fecha" : "Date",
          r.time &&
            new Date(r.time)
              .toISOString()
              .replace("T", " ")
              .replace(/\.\d+Z$/, " UTC"),
        ],
      ]) {
        if (!value) continue;
        const row = add(h, "div");
        add(row, "b", label + ": ");
        row.append(value);
      }
    }
    if (o.attachments && m.files.length) {
      const row = add(h, "div");
      add(row, "b", o.es ? "Adjuntos: " : "Attachments: ");
      m.files.forEach(([name, bytes], i) => {
        if (i) row.append("   ·   ");
        const ext = name.split(".").pop().toLowerCase();
        const badge = add(
          row,
          "strong",
          /^(pdf|docx?|xlsx?|pptx?|zip|png|jpe?g|gif|webp|csv)$/i.test(ext)
            ? ext.toUpperCase() + " "
            : "",
        );
        if (badge.textContent) {
          badge.style.backgroundColor = "#e8eff4";
          badge.style.padding = "2px";
          badge.style.fontSize = "11px";
        }
        badge.style.color =
          ext === "pdf"
            ? "#b03039"
            : ext.startsWith("xls")
              ? "#17663d"
              : "#205c92";
        row.append(
          name +
            " (" +
            (bytes.length < 1024
              ? bytes.length + " B"
              : Math.ceil(bytes.length / 1024) + " KB") +
            ")",
        );
      });
    }
  }
  const body = add(root, "div");
  if (o.rich && m.html) {
    body.append(
      cleanHtml(m.html, o.images ? media : null, m.files, { formatted: true }),
    );
    for (const li of body.querySelectorAll("li")) {
      const parent = li.parentElement;
      li.prepend(
        parent.tagName === "OL"
          ? String(Array.prototype.indexOf.call(parent.children, li) + 1) + ". "
          : "• ",
      );
    }
  }
  if (!body.textContent.trim() && !body.querySelector("img")) {
    body.className = "plain";
    body.textContent = m.text || "";
  }
  // Also show attached photos without a corresponding HTML reference.
  if (o.images) {
    const used = new Set(
      [...body.querySelectorAll("img")].map((img) => img.src),
    );
    for (const f of m.files) {
      const url = media.url(f);
      if (!url || used.has(url)) continue;
      const img = add(body, "img");
      img.src = url;
      img.alt = f[0];
      img.style.display = "block";
      img.style.marginTop = "10px";
    }
  }
}
async function measure(host, root, check) {
  const imgs = [...root.querySelectorAll("img")];
  for (const img of imgs) {
    check();
    img.loading = "eager";
    try {
      await img.decode();
    } catch {
      img.replaceWith(document.createTextNode(img.alt));
    }
  }
  const base = host.getBoundingClientRect(),
    blocks = [],
    runs = [],
    range = document.createRange();
  const box = (b) => ({
    x: b.left - base.left,
    y: b.top - base.top,
    w: b.width,
    h: b.height,
  });
  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
  );
  let count = 0;
  while (walker.nextNode()) {
    const el = walker.currentNode;
    if (++count % 500 === 0) {
      await pause();
      check();
    }
    if (count > 100000 || runs.length > 100000)
      throw Error("Message too complex for PDF / Mensaje demasiado complejo");
    if (el.nodeType === 1) {
      if (el.tagName === "STYLE") continue;
      const rect = box(el.getBoundingClientRect()),
        css = getComputedStyle(el);
      if (el.tagName === "IMG") {
        if (rect.w && rect.h) runs.push({ ...rect, img: el });
        continue;
      }
      const fill = color(css.backgroundColor);
      if (fill) blocks.push({ ...rect, fill });
      for (const side of ["Top", "Bottom", "Left", "Right"]) {
        const thickness = parseFloat(css["border" + side + "Width"]);
        if (!thickness) continue;
        const fill = color(css["border" + side + "Color"]);
        const vertical = side === "Left" || side === "Right";
        if (fill)
          blocks.push({
            ...rect,
            fill,
            x: rect.x + (side === "Right" ? rect.w - thickness : 0),
            y: rect.y + (side === "Bottom" ? rect.h - thickness : 0),
            w: vertical ? thickness : rect.w,
            h: vertical ? rect.h : thickness,
          });
      }
      continue;
    }
    if (!el.data.trim() || el.parentElement?.tagName === "STYLE") continue;
    const css = getComputedStyle(el.parentElement);
    const font = css.fontFamily,
      sz = parseFloat(css.fontSize),
      bold = Number(css.fontWeight) >= 600,
      italic = css.fontStyle === "italic";
    // Binary search each wrapped line using Range so inline spans share a baseline.
    for (let start = 0; start < el.length;) {
      if (runs.length > 100000) throw Error("PDF layout limit");
      if (start && runs.length % 300 === 0) {
        await pause();
        check();
      }
      if (el.data[start] === "\n" && css.whiteSpace.startsWith("pre")) {
        start++;
        continue;
      }
      range.setStart(el, start);
      let hi = Math.min(el.length, start + 1024),
        lo = start + 1;
      if (css.whiteSpace.startsWith("pre")) {
        const nl = el.data.slice(start, hi).indexOf("\n");
        if (nl >= 0) hi = start + nl;
      }
      range.setEnd(el, hi);
      if (range.getClientRects().length <= 1) lo = hi;
      else
        while (lo < hi) {
          const mid = Math.ceil((lo + hi) / 2);
          range.setEnd(el, mid);
          if (range.getClientRects().length <= 1) lo = mid;
          else hi = mid - 1;
        }
      if (lo < el.length && /[\uD800-\uDBFF]/.test(el.data[lo - 1])) lo++;
      range.setEnd(el, lo);
      const rect = box(range.getBoundingClientRect());
      let text = el.data.slice(start, lo).replace(/[\x00-\x1f]/g, " ");
      if (!css.whiteSpace.startsWith("pre")) text = text.replace(/ +/g, " ");
      if (rect.w && text.trim())
        runs.push({
          ...rect,
          text,
          sz,
          bold,
          italic,
          font,
          ink: color(css.color) || rgb(0, 0, 0),
          underline:
            css.textDecorationLine.includes("underline") ||
            !!el.parentElement.closest("u"),
        });
      start = lo;
    }
  }
  runs.sort((a, b) => a.y - b.y || a.x - b.x);
  return { blocks, runs };
}
async function photo(pdf, el) {
  const canvas = document.createElement("canvas");
  const ratio = Math.min(1, 1600 / Math.max(el.naturalWidth, el.naturalHeight));
  canvas.width = Math.max(1, Math.round(el.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(el.naturalHeight * ratio));
  const ctx = canvas.getContext("2d");
  ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
  const png = canvas.width * canvas.height < 350000;
  if (!png) {
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, png ? "image/png" : "image/jpeg", 0.91),
  );
  canvas.width = canvas.height = 1;
  return pdf[png ? "embedPng" : "embedJpg"](await blob.arrayBuffer());
}
async function drawRun(pdf, page, r, top, fonts, cache) {
  const x = 40 + r.x * scale,
    y = 792 - (r.y + r.h - top) * scale,
    width = Math.min(W - r.x, r.w) * scale,
    height = r.h * scale;
  if (width <= 0) return;
  if (r.img) {
    if (!cache.has(r.img.src)) cache.set(r.img.src, await photo(pdf, r.img));
    const img = cache.get(r.img.src),
      factor = Math.min(width / img.width, height / img.height);
    page.drawImage(img, {
      x: x + (width - img.width * factor) / 2,
      y,
      width: img.width * factor,
      height: img.height * factor,
    });
    return;
  }
  const family = /mono|courier/i.test(r.font)
    ? "Courier"
    : /times|georgia|^serif/i.test(r.font)
      ? "Times"
      : "Helvetica";
  const key =
    family +
    (r.bold ? "Bold" : "") +
    (r.italic ? (family === "Times" ? "Italic" : "Oblique") : "");
  const font = (fonts[key] ??= await pdf.embedFont(
    StandardFonts[key] || StandardFonts.TimesRoman,
  ));
  const size = r.sz * scale;
  let length;
  try {
    length = font.widthOfTextAtSize(r.text, size);
  } catch {}
  if (length) {
    page.drawText(r.text, {
      x,
      y: y + height * 0.2,
      size: Math.min(size, (width * size) / length),
      font,
      color: r.ink,
    });
  } else {
    const c = document.createElement("canvas");
    c.width = Math.ceil(r.w * 3);
    c.height = Math.ceil(r.h * 3);
    const ctx = c.getContext("2d");
    ctx.scale(3, 3);
    ctx.font = (r.bold ? "bold " : "") + r.sz + "px " + r.font;
    ctx.fillStyle =
      "rgb(" +
      [r.ink.red, r.ink.green, r.ink.blue]
        .map((n) => Math.round(n * 255))
        .join(",") +
      ")";
    ctx.fillText(r.text, 0, r.h * 0.8, r.w);
    page.drawImage(await pdf.embedPng(c.toDataURL()), { x, y, width, height });
  }
  if (r.underline)
    page.drawLine({
      start: { x, y },
      end: { x: x + width, y },
      thickness: 0.6,
      color: r.ink,
    });
}
export async function pdfBook(items, read, check, progress, options) {
  const { credit } = options,
    fonts = {};
  const pdf = await PDFDocument.create(),
    font = await pdf.embedFont(StandardFonts.Helvetica);
  const teal = rgb(0.01, 0.36, 0.35),
    ink = rgb(0.11, 0.18, 0.24);
  let page,
    y,
    serial = 0;
  function next(i) {
    if (++serial > 1500)
      throw Error("PDF exceeds 1,500 pages. Export smaller batches.");
    page = pdf.addPage([595, 842]);
    y = 770;
    if (credit) {
      page.drawText(credit, { x: 40, y: 25, font, size: 9, color: teal });
      const link = pdf.context.obj({
        Type: "Annot",
        Subtype: "Link",
        Rect: [40, 22, 40 + font.widthOfTextAtSize(credit, 9), 36],
        Border: [0, 0, 0],
        A: {
          Type: "Action",
          S: "URI",
          URI: PDFString.of("https://11ducks.com/"),
        },
      });
      page.node.set(
        PDFName.of("Annots"),
        pdf.context.obj([pdf.context.register(link)]),
      );
    }
    page.drawText(String(serial), { x: 530, y: 25, font, size: 9, color: ink });
  }
  for (const [i, r] of items.entries()) {
    check();
    const m = await read(r),
      media = mediaScope(),
      host = document.createElement("div");
    host.style.cssText =
      "position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none;width:680px";
    host.inert = true;
    const root = host.attachShadow({ mode: "closed" });
    try {
      compose(root, r, m, options, media);
      document.body.append(host);
      const { blocks, runs } = await measure(host, root, check),
        cache = new Map();
      let top = 0,
        start = 0;
      do {
        await pause();
        check();
        next(i);
        // Keep each image or line whole, including parallel lines in table cells.
        let end = top + H;
        if (runs[start]?.y >= end) {
          top = runs[start].y;
          end = top + H;
        }
        let stop = start;
        while (stop < runs.length && runs[stop].y < end) {
          const r = runs[stop];
          if (r.y + r.h > end) {
            end = r.y;
            while (stop > start && runs[stop - 1].y + runs[stop - 1].h > end)
              end = runs[--stop].y;
            break;
          }
          stop++;
        }
        if (stop === start && runs[start]) {
          stop++;
          end = runs[start].y + runs[start].h;
        }
        for (const b of blocks) {
          const a = Math.max(top, b.y),
            z = Math.min(end, b.y + b.h);
          if (z > a && b.x < W)
            page.drawRectangle({
              x: 40 + b.x * scale,
              y: 792 - (z - top) * scale,
              width: Math.min(b.w, W - b.x) * scale,
              height: (z - a) * scale,
              color: b.fill,
            });
        }
        for (; start < stop; start++)
          await drawRun(pdf, page, runs[start], top, fonts, cache);
        top = end;
      } while (start < runs.length);
    } finally {
      host.remove();
      media.clear();
    }
    progress((i + 1) / items.length);
  }
  check();
  return new Blob([await pdf.save()], { type: "application/pdf" });
}
