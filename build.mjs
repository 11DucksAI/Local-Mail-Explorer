import fs from "node:fs";
import { build } from "esbuild";
const get = (p) => fs.readFileSync(p, "utf8");
const modules = new Map();
async function bundle(entry, options = {}) {
  const r = await build({
    entryPoints: ["src/" + entry + ".js"],
    bundle: true,
    minify: true,
    write: false,
    metafile: true,
    legalComments: "inline",
    target: "es2022",
    ...options,
  });
  for (const [file, meta] of Object.entries(
    Object.values(r.metafile.outputs)[0].inputs,
  )) {
    const m = file.match(/^(.*node_modules\/)((?:@[^/]+\/)?[^/]+)/);
    if (m && meta.bytesInOutput) modules.set(m[2], m[1] + m[2] + "/");
  }
  return r.outputFiles[0].text;
}
const worker = await bundle("outlook", {
  inject: ["src/platform.js"],
  alias: Object.fromEntries(
    ["node:fs", "node:path", "node:crypto", "node:zlib"].map((n) => [
      n,
      "./src/platform.js",
    ]),
  ),
});
const js = await bundle("app", {
  define: { WORKER_CODE: JSON.stringify(worker) },
});
console.log([...modules.keys()]);
const notices = [...modules.keys()].sort().map((name) => {
  const dir = modules.get(name),
    pkg = JSON.parse(get(dir + "package.json"));
  const files = fs
    .readdirSync(dir)
    .filter((f) => /^licen[cs]e(\..*|-.+)?$/i.test(f));
  if (!files.length) throw Error("Missing license " + name);
  const repo = (pkg.repository?.url || pkg.repository || "").replace(
    /^git\+|\.git$/g,
    "",
  );
  return {
    name,
    repo: repo.startsWith("https://github.com/") ? repo : "",
    version: pkg.version,
    license: pkg.license,
    url: "https://www.npmjs.com/package/" + name + "/v/" + pkg.version,
    notice:
      files.map((f) => get(dir + f)).join("\n") +
      (name === "pako"
        ? "\n" + get(dir + "lib/zlib/deflate.js").split("var utils")[0]
        : ""),
  };
});
fs.writeFileSync(
  "THIRD-PARTY-NOTICES.txt",
  notices
    .map((n) => n.name + " " + n.version + " " + n.url + "\n" + n.notice)
    .join("\n\n") +
    "\n\n" +
    get("assets/github-LICENSE.txt"),
);
// Compile both changelogs into the offline reader. Reject mismatched versions.
function readHistory(path) {
  const [intro, ...entries] = get(path).trim().split(/^### /m);
  return {
    note: intro.trim().split("\n").at(-1),
    items: entries.map((section) => {
      const [heading, ...lines] = section.trim().split("\n");
      const [version, title] = heading.split(" · ");
      const changes = lines
        .filter((line) => line.startsWith("- "))
        .map((line) => line.slice(2));
      if (!title || !changes.length)
        throw Error("Invalid release entry in " + path);
      return { version, title, changes };
    }),
  };
}
const historyData = {
  en: readHistory("CHANGELOG.md"),
  es: readHistory("CHANGELOG.es.md"),
};
const versions = (lang) => historyData[lang].items.map((item) => item.version);
if (
  versions("en")[0] !== JSON.parse(get("package.json")).version ||
  versions("en").join() !== versions("es").join()
)
  throw Error("Release history and package versions must match");
const code =
  "const RELEASES=" +
  JSON.stringify(historyData) +
  ";" +
  "const APP_LICENSE=" +
  JSON.stringify(get("LICENSE")) +
  ";const THIRD_PARTY=" +
  JSON.stringify(notices) +
  ";\n" +
  js;
fs.writeFileSync(
  "Local-Mail-Explorer.html",
  get("src/layout.html")
    .replace("@VERSION@", JSON.parse(get("package.json")).version)
    .replace("@GITHUB@", () => get("assets/github.svg").trim())
    .replace("@GITHUB_LICENSE@", () => get("assets/github-LICENSE.txt"))
    .replace("@STYLE@", () => get("src/app.css"))
    .replace("@DUCK@", fs.readFileSync("assets/duck.webp").toString("base64"))
    .replace("@ICON@", fs.readFileSync("assets/icon.png").toString("base64"))
    .replace("@CODE@", () => code.replace(/<\/script/gi, "<\\/script")),
);

// GitHub Pages publishes only the tested standalone file from /docs.
fs.mkdirSync("docs", { recursive: true });
fs.copyFileSync("Local-Mail-Explorer.html", "docs/index.html");
