const esc = (s) =>
  String(s || "")
    .replace(/\\/g, "\\\\")
    .replace(/\r\n?|\n/g, "\\n")
    .replace(/[,;]/g, "\\$&");
const unesc = (s) =>
  s.replace(/\\([nN,;\\])/g, (_, c) => (/[nN]/.test(c) ? "\n" : c));
export const display = (c) =>
  c.name ||
  [c.first, c.last].filter(Boolean).join(" ") ||
  c.org ||
  c.email ||
  c.phone ||
  "";
function fold(line) {
  if (/^[\x20-\x7e]+$/.test(line)) return line.match(/.{1,74}/g).join("\r\n ");
  let s = "",
    n = 0;
  for (const ch of line) {
    const code = ch.codePointAt(0),
      bytes = code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4;
    if (n + bytes > 75) {
      s += "\r\n ";
      n = 1;
    }
    s += ch;
    n += bytes;
  }
  return s;
}
export function serialize(c) {
  const fields = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    "FN:" + esc(display(c)),
    "N:" +
      esc(c.last) +
      ";" +
      esc(c.first) +
      ";" +
      [c.middle, c.prefix, c.suffix].map(esc).join(";"),
  ];
  for (const [key, tag] of [
    ["email", "EMAIL;TYPE=INTERNET"],
    ["phone", "TEL"],
    ["org", "ORG"],
    ["title", "TITLE"],
    ["notes", "NOTE"],
  ]) {
    if (key === "org" && (c.org || c.department)) {
      fields.push(
        "ORG:" + esc(c.org) + (c.department ? ";" + esc(c.department) : ""),
      );
      continue;
    }
    if (c[key]) fields.push((c.headers?.[key] || tag) + ":" + esc(c[key]));
  }
  fields.push(
    ...(c.extra || []).filter((s) =>
      s
        .slice(s.indexOf(":") + 1)
        .replace(/;/g, "")
        .trim(),
    ),
  );
  if (c.photo)
    fields.push(
      "PHOTO;ENCODING=b;TYPE=" +
        (c.photo.startsWith("data:image/png") ? "PNG" : "JPEG") +
        ":" +
        c.photo.split(",")[1],
    );
  fields.push("END:VCARD");
  return fields.map(fold).join("\r\n") + "\r\n";
}
export function parseVCF(text) {
  const cards = [];
  let c;
  for (const line of text
    .replace(/^\uFEFF/, "")
    .replace(/(?:\r\n|\n|\r)[ \t]/g, "")
    .split(/\r\n?|\n/)) {
    if (/^BEGIN:VCARD$/i.test(line)) {
      c = { headers: {}, extra: [] };
      continue;
    }
    if (!c || !line) continue;
    if (/^END:VCARD$/i.test(line)) {
      if (!["3.0", "4.0"].includes(c.version)) {
        c.invalid = true;
      }
      if (c.name === [c.first, c.last].filter(Boolean).join(" ")) c.name = "";
      cards.push(c);
      c = null;
      continue;
    }
    const i = line.indexOf(":");
    if (i < 1) {
      c.partial = true;
      continue;
    }
    const header = line.slice(0, i),
      k = header.split(";")[0].split(".").pop().toUpperCase(),
      v = line.slice(i + 1);
    if (k === "VERSION") {
      c.version = v;
      continue;
    }
    if (k === "PHOTO") {
      if (/^https?:\/\//i.test(v.trim())) {
        c.photoLink = unesc(v.trim());
        c.partial = true;
        continue;
      }
      const b64 = v
        .replace(/^data:image\/(?:png|jpe?g);base64,/i, "")
        .replace(/\s/g, "");
      if (
        !c.photo &&
        b64.length <= 300000 &&
        /^(?:\/9j\/|iVBORw)[A-Za-z0-9+/]*={0,2}$/.test(b64)
      ) {
        c.photo =
          "data:image/" +
          (b64.startsWith("/") ? "jpeg" : "png") +
          ";base64," +
          b64;
      } else c.partial = true;
      continue;
    }
    if (k === "N") {
      const parts = v.split(/(?<!\\);/).map(unesc);
      c.last = parts[0] || "";
      c.first = parts[1] || "";
      [c.middle, c.prefix, c.suffix] = parts.slice(2, 5);
      continue;
    }
    const key = {
      FN: "name",
      EMAIL: "email",
      TEL: "phone",
      NOTE: "notes",
      TITLE: "title",
      ORG: "org",
    }[k];
    if (key && !c[key]) {
      c[key] = k === "TEL" ? unesc(v).replace(/^tel:/i, "") : unesc(v);
      if (key === "org") {
        const parts = v.split(/(?<!\\);/).map(unesc);
        c.org = parts.shift();
        c.department = parts.join(" / ");
      }
      if (c.version === "3.0") c.headers[key] = header;
    } else if (
      /^(X-[A-Z0-9-]+|EMAIL|TEL|ADR|BDAY|UID|URL|CATEGORIES|NICKNAME|X-ABLABEL|X-ABADR|IMPP|ANNIVERSARY|TZ|GEO|ROLE|PRODID|REV)$/.test(
        k,
      )
    )
      c.extra.push(line);
    else c.partial = true;
  }
  return cards;
}
export function parseCSV(text) {
  const data = [];
  let row = [],
    quoted = false,
    value = "";
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i] ?? "\n";
    if (ch === '"' && quoted && text[i + 1] === '"') {
      value += '"';
      i++;
    } else if (ch === '"') quoted = !quoted;
    else if (!quoted && [",", "\n", "\r"].includes(ch)) {
      row.push(value.trim());
      value = "";
      if (ch !== ",") {
        if (row.some(Boolean)) data.push(row);
        row = [];
      }
    } else value += ch;
  }
  if (quoted || data.length < 2) return [];
  const headers = data
    .shift()
    .map((x) => x.toLowerCase().replace(/[^a-z0-9]/g, ""));
  return data.map((values) => {
    const find = (...keys) =>
      values[headers.findIndex((h) => keys.includes(h))] || "";
    const c = {
      photoLink: find(
        "photo",
        "photourl",
        "photo1value",
        "foto",
        "urlfoto",
        "urldelafoto",
      ).trim(),
      name: find("name", "displayname", "fullname"),
      first: find("firstname", "givenname", "nombre"),
      last: find("lastname", "familyname", "apellidos"),
      middle: find("middlename", "additionalname"),
      prefix: find("nameprefix"),
      suffix: find("namesuffix"),
      department: find("organizationdepartment", "organization1department"),
      org: find("organizationname", "organization1name", "company"),
      title: find("organizationtitle", "organization1title", "jobtitle"),
      notes: find("notes", "notas"),
      headers: {},
      extra: [],
    };
    for (const [tag, key] of [
      ["BDAY", "birthday"],
      ["NICKNAME", "nickname"],
      ["URL", "website1value"],
      ["ROLE", "role"],
    ])
      if (find(key)) c.extra.push(tag + ":" + esc(find(key)));
    for (const h of headers) {
      const id = h.match(/^address(\d+)street$/)?.[1];
      if (!id) continue;
      const addr = [
        "pobox",
        "extendedaddress",
        "street",
        "city",
        "region",
        "postalcode",
        "country",
      ].map((part) => esc(find("address" + id + part)));
      if (addr.some(Boolean)) c.extra.push("ADR:" + addr.join(";"));
    }
    for (const [i, h] of headers.entries()) {
      if (!values[i]) continue;
      const key = /^email(\d+value|address)?$/.test(h)
        ? "email"
        : /^(phone(\d+value)?|mobilephone|homephone|businessphone)$/.test(h)
          ? "phone"
          : "";
      if (!key) continue;
      const kind = find(
        h.replace(/value$/, "label"),
        h.replace(/value$/, "type"),
      )
        .toLowerCase()
        .replace(/^\* /, "");
      const type = {
        home: "HOME",
        work: "WORK",
        mobile: "CELL",
        cell: "CELL",
        fax: "FAX",
      }[kind];
      const tag =
        (key === "email" ? "EMAIL" : "TEL") +
        (typeof type === "string" ? ";TYPE=" + type : "");
      if (!c[key]) {
        c[key] = values[i];
        if (type) c.headers[key] = tag;
      } else c.extra.push(tag + ":" + esc(values[i]));
    }
    if (c.name === [c.first, c.last].filter(Boolean).join(" ")) c.name = "";
    if (!display(c)) c.invalid = true;
    return c;
  });
}
export async function photoData(file) {
  if (
    file.size > 16 * 1024 ** 2 ||
    !/^image\/(png|jpeg|webp)$/i.test(file.type)
  )
    throw Error();
  const im = await createImageBitmap(file);
  try {
    return resizePhoto(im);
  } finally {
    im.close();
  }
}
export function resizePhoto(im) {
  const canvas = document.createElement("canvas");
  for (const max of [512, 384, 256]) {
    const scale = Math.min(1, max / Math.max(im.width, im.height));
    canvas.width = Math.max(1, Math.round(im.width * scale));
    canvas.height = Math.max(1, Math.round(im.height * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(im, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.87, 0.75, 0.6]) {
      const photo = canvas.toDataURL("image/jpeg", quality);
      if (photo.startsWith("data:image/jpeg;") && photo.length < 131072)
        return photo;
    }
  }
  throw Error();
}

export function extraFields(c, editor, el, change, T) {
  const names = {
    TEL: T("Teléfono", "Phone"),
    EMAIL: T("Correo", "Email"),
    ADR: T("Dirección", "Address"),
    BDAY: T("Cumpleaños", "Birthday"),
    URL: T("Sitio web", "Website"),
    NICKNAME: T("Apodo", "Nickname"),
    ROLE: T("Función", "Role"),
    CATEGORIES: T("Grupos (separados por comas)", "Groups (comma separated)"),
    TZ: T("Zona horaria", "Time zone"),
    GEO: T("Latitud y longitud", "Latitude and longitude"),
    "X-ABLABEL": T("Etiqueta", "Label"),
    "X-ABADR": T("País de la dirección", "Address country"),
    "X-SOCIALPROFILE": T("Perfil social", "Social profile"),
    "X-CUSTOM": T("Campo personalizado", "Custom field"),
  };
  const extra = (c.extra ??= []);
  const group = el(editor, "div");
  const controls = el(editor, "div");
  controls.className = "bar";
  const opts = el(controls, "select");
  opts.setAttribute("aria-label", T("Tipo de campo", "Field type"));
  const add = el(
    controls,
    "button",
    T("+ Agregar campo", "+ Add field"),
    () => {
      const k = opts.value;
      extra.push(
        k +
          (k === "TEL"
            ? ";TYPE=CELL"
            : k === "EMAIL"
              ? ";TYPE=INTERNET"
              : k === "ADR"
                ? ";TYPE=HOME"
                : "") +
          ":",
      );
      render();
      group.lastElementChild?.querySelector("input")?.focus();
    },
  );
  function render() {
    const previous = opts.value;
    group.replaceChildren();
    opts.replaceChildren();
    const used = new Set();
    for (const [i, line] of extra.entries()) {
      const j = line.indexOf(":");
      let header = line.slice(0, j),
        key = header.split(";")[0].split(".").pop().toUpperCase(),
        value = line.slice(j + 1);
      if (!Object.hasOwn(names, key) && !/^X-[A-Z0-9-]+$/.test(key)) continue;
      used.add(key);
      const item = el(group, "div");
      item.className = "bookExtra";
      const bar = el(item, "div");
      bar.className = "bar";
      el(bar, "strong", names[key] || key);
      const update = () => {
        extra[i] = header + ":" + value;
        change(c);
      };
      if (["TEL", "EMAIL", "ADR"].includes(key)) {
        const type = el(bar, "select");
        type.setAttribute("aria-label", T("Etiqueta", "Label"));
        type.add(
          new Option(
            header.includes(";")
              ? header.slice(header.indexOf(";") + 1).replace(/^TYPE=/i, "")
              : T("Otro", "Other"),
            "",
          ),
        );
        for (const [v, l] of [
          ["HOME", T("Casa", "Home")],
          ["WORK", T("Trabajo", "Work")],
          ["CELL", T("Móvil", "Mobile")],
          ["FAX", "Fax"],
        ]) {
          if (key !== "TEL" && ["CELL", "FAX"].includes(v)) continue;
          type.add(new Option(l, v));
        }
        const old = header;
        type.onchange = () => {
          header = type.value
            ? old.split(";")[0] +
              ";TYPE=" +
              type.value +
              (key === "EMAIL" ? ",INTERNET" : "")
            : old;
          update();
        };
      }
      const remove = el(bar, "button", T("Quitar", "Remove"), () => {
        extra.splice(i, 1);
        change(c);
        render();
      });
      remove.setAttribute(
        "aria-label",
        remove.textContent + " " + (names[key] || key),
      );
      const g = el(item, "div");
      g.className = "bookFields";
      if (key === "X-CUSTOM" || (/^X-/.test(key) && !names[key])) {
        const id = el(
          el(g, "label", T("Nombre del campo", "Field name")),
          "input",
        );
        id.value = key.slice(2);
        id.oninput = () => {
          header =
            "X-" +
            (id.value.toUpperCase().replace(/[^A-Z0-9-]+/g, "-") || "CUSTOM");
          update();
        };
      }
      const labels =
        key === "ADR"
          ? [
              T("Apartado postal", "PO box"),
              T("Piso o unidad", "Unit"),
              T("Calle", "Street"),
              T("Ciudad", "City"),
              T("Provincia", "Region"),
              T("Código postal", "Postal code"),
              T("País", "Country"),
            ]
          : [names[key] || key];
      const parts =
        key === "ADR" ? value.split(/(?<!\\);/).map(unesc) : [unesc(value)];
      labels.forEach((label, n) => {
        const inp = el(el(g, "label", label), "input");
        inp.value = parts[n] || "";
        if (key === "BDAY" && (!value || /^\d{4}-\d\d-\d\d$/.test(value)))
          inp.type = "date";
        if (key === "URL") inp.placeholder = "https://";
        if (key === "GEO") inp.placeholder = "47.38;8.54";
        inp.oninput = () => {
          parts[n] = inp.value;
          value =
            key === "CATEGORIES"
              ? inp.value
                  .split(",")
                  .map((s) => esc(s.trim()))
                  .join(",")
              : ["GEO", "URL"].includes(key)
                ? inp.value.replace(/[\r\n]/g, "")
                : labels.map((_, a) => esc(parts[a])).join(";");
          update();
        };
      });
    }
    for (const [k, label] of Object.entries(names)) {
      if (
        k.startsWith("X-AB") ||
        (used.has(k) &&
          ["BDAY", "TZ", "GEO", "NICKNAME", "ROLE", "CATEGORIES"].includes(k))
      )
        continue;
      opts.add(new Option(label, k));
    }
    if ([...opts.options].some((o) => o.value === previous))
      opts.value = previous;
  }
  render();
}
