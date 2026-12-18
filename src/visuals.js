// Original stroke icons paired with labels. No external images or fonts.
const icons = {
  search: "M17 17l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
  analyze: "M3 3v18h18M8 16v-5m5 5V5m5 11V8",
  tools:
    "M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0m6 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
  mail: "M3 5h18v14H3zM3 6l9 7 9-7",
  export: "M12 16V3m-5 5 5-5 5 5M3 14v6h18v-6",
  archive: "M4 8h16v13H4zM2 3h20v5H2zm7 9h6",
  print: "M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zm11-3h1",
  down: "M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4",
  folder: "M2 19V5h8l2 3h10v11z",
  undo: "M4 11h11a5 5 0 1 1 0 10h-4M9 6l-5 5 5 5",
  clip: "M21 11l-9 9a6 6 0 0 1-8-9l9-9a4 4 0 0 1 6 6l-9 9a2 2 0 0 1-3-3l8-8",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3h.01",
  remove: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M8 12h8",
};
export function icon(key) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "symbol");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", icons[key]);
  svg.append(path);
  return svg;
}
export function decorateButton(button, key) {
  button.querySelector(".symbol")?.remove();
  button.prepend(icon(key));
  return button;
}
const extMap = {
  pdf: "PDF",
  doc: "W",
  docx: "W",
  docm: "W",
  rtf: "W",
  odt: "W",
  xlsx: "X",
  xls: "X",
  xlsm: "X",
  ods: "X",
  csv: "CSV",
  ppt: "P",
  pptx: "P",
  zip: "ZIP",
  "7z": "ZIP",
  rar: "ZIP",
  mbox: "MBOX",
  eml: "EML",
  msg: "MSG",
  jpg: "IMG",
  jpeg: "IMG",
  png: "IMG",
  gif: "IMG",
  webp: "IMG",
  heic: "IMG",
  txt: "TXT",
};
export function fileIcon(name) {
  const ext = name.split(".").pop().toLowerCase();
  const label = Object.hasOwn(extMap, ext) ? extMap[ext] : "FILE";
  const badge = document.createElement("span");
  badge.className = "fileIcon format" + label;
  badge.setAttribute("aria-hidden", "true");
  badge.textContent = label;
  return badge;
}
export function raster(bytes) {
  if (!bytes || bytes.length < 12 || bytes.length > 16 * 1024 ** 2) return "";
  const b = bytes;
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) return "image/jpeg";
  if (b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71)
    return "image/png";
  const sig = String.fromCharCode(...b.slice(0, 12));
  if (/^GIF8[79]a/.test(sig)) return "image/gif";
  if (sig.startsWith("RIFF") && sig.endsWith("WEBP")) return "image/webp";
  return "";
}
export function mediaScope() {
  const urls = new Map();
  return {
    url(file) {
      if (!file) return "";
      if (urls.has(file)) return urls.get(file);
      const mime = raster(file[1]);
      if (!mime || urls.size >= 60) return "";
      const value = URL.createObjectURL(new Blob([file[1]], { type: mime }));
      urls.set(file, value);
      return value;
    },
    clear() {
      for (const url of urls.values()) URL.revokeObjectURL(url);
      urls.clear();
    },
  };
}
export function cidKey(id) {
  try {
    return decodeURIComponent(id || "")
      .trim()
      .replace(/^<|>$/g, "")
      .toLowerCase();
  } catch {
    return "";
  }
}
