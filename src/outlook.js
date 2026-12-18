import { addressMap, contactRecord } from "./outlook-contacts.js";
import { imageFlags } from "./pictures.js";
import { PstArchive } from "../node_modules/pstpeek/dist/pst/pst.js";
import { parseMsg } from "../node_modules/pstpeek/dist/msg/msg.js";
import { buildMessage } from "../node_modules/pstpeek/dist/mapi/message.js";
import {
  buildEml,
  formatAddressList,
} from "../node_modules/pstpeek/dist/export/mime.js";
import { Buffer } from "buffer";
const reader = new FileReaderSync();
class Source {
  constructor(file) {
    this.file = file;
    this.size = file.size;
    this.pages = new Map();
  }
  read(start, n) {
    if (
      !Number.isSafeInteger(start) ||
      start < 0 ||
      !Number.isSafeInteger(n) ||
      n < 0 ||
      start + n > this.size
    )
      throw Error("Incomplete Outlook block");
    const pageSize = 256 * 1024,
      base = Math.floor(start / pageSize) * pageSize;
    if (start + n > base + pageSize)
      return Buffer.from(
        reader.readAsArrayBuffer(this.file.slice(start, start + n)),
      );
    if (!this.pages.has(base)) {
      if (this.pages.size >= 48)
        this.pages.delete(this.pages.keys().next().value);
      this.pages.set(
        base,
        new Uint8Array(
          reader.readAsArrayBuffer(this.file.slice(base, base + pageSize)),
        ),
      );
    }
    return Buffer.from(
      this.pages.get(base).subarray(start - base, start - base + n),
    );
  }
  close() {
    this.pages.clear();
  }
}
let archive, files;
function get(ref) {
  if (ref.msg)
    return parseMsg(Buffer.from(reader.readAsArrayBuffer(files[ref.index])));
  // Pinned pstpeek adapter. Resolve one NID on demand without retaining message bodies.
  return buildMessage(archive.messageSource(archive.node(ref.nid)));
}
function metadata(ref, labels, m) {
  const from = m.from || m.sender;
  return {
    ref,
    labels,
    pictures: imageFlags(m),
    from: from ? formatAddressList([from]) : "",
    to: formatAddressList(m.to),
    cc: formatAddressList(m.cc),
    sub: m.subject,
    time: m.date?.getTime() || 0,
    len: ref.msg
      ? files[ref.index].size
      : Math.max(
          1,
          Buffer.byteLength(m.bodyHtml || m.bodyText || "") +
            m.attachments.reduce((s, a) => s + (a.size || 0), 0),
        ),
    news: /^List-Unsubscribe:/im.test(m.transportHeaders || ""),
  };
}
onmessage = ({ data }) => {
  const budget = { left: 48 * 1024 ** 2 };
  let names,
    cards = [];
  let total = 0,
    skipped = 0,
    hierarchy = [],
    batch = [],
    count = 0;
  function flush() {
    postMessage({ batch, count, skipped, total, hierarchy, cards });
    cards = [];
    hierarchy = [];
    batch = [];
  }
  function add(ref, path) {
    try {
      const source = ref.msg
        ? null
        : archive.messageSource(archive.node(ref.nid));
      if (
        source &&
        /^IPM\.Contact(?:\.|$)/i.test(source.props.string(0x001a) || "")
      ) {
        names ??= addressMap(archive);
        cards.push(contactRecord(source, names, path, budget));
      } else
        batch.push(
          metadata(ref, path, source ? buildMessage(source) : get(ref)),
        );
      count++;
    } catch {
      skipped++;
    }
    if (
      cards.length >= 32 ||
      batch.length >= 128 ||
      (total < 512 && batch.length >= 8)
    )
      flush();
  }
  try {
    if (data.ref) {
      const m = get(data.ref);
      if (data.text) {
        postMessage({
          result: {
            text: m.bodyText,
            html: m.bodyHtml,
            names: m.attachments.map((a) => a.filename),
          },
        });
        return;
      }
      const bytes = buildEml(m);
      postMessage({ result: new Blob([bytes], { type: "message/rfc822" }) });
      return;
    }
    files = data.files;
    if (data.msg) {
      total = files.length;
      flush();
      files.forEach((file, index) => {
        if (file.size > 128 * 1024 * 1024) skipped++;
        else add({ msg: true, index }, "MSG");
      });
    } else {
      archive = new PstArchive(new Source(files[0]));
      const groups = [];
      const todo = [[archive.root, null]],
        seen = new Set();
      while (todo.length) {
        const [f, parent] = todo.pop();
        const id = "f" + hierarchy.length;
        hierarchy.push({ id, parent, name: f.name });
        for (const child of f.children) todo.push([child, id]);
        try {
          const ids = [];
          for (let nid of archive.messageNids(archive.folderNids.get(f))) {
            if (seen.has(nid)) continue;
            seen.add(nid);
            ids.push(nid);
          }
          groups.push([ids, f.path.slice(1).join(" / ") || f.name, id]);
          total += ids.length;
        } catch {
          skipped++;
        }
      }
      total += skipped;
      flush();
      for (const [ids, path, folderId] of groups)
        for (const nid of ids) add({ nid, folderId }, path);
    }
    flush();
    postMessage({ result: { skipped, kind: archive?.kind || "msg" } });
  } catch (e) {
    flush();
    postMessage({ error: e.message });
  }
};
