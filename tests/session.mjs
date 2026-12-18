import { chromium } from "playwright-core";
import binary from "@sparticuz/chromium";
import { pathToFileURL } from "node:url";
export async function session() {
  const browser = await chromium.launch({
    executablePath: await binary.executablePath(),
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  let errors = [];
  page.on("pageerror", (e) => {
    console.log(e.message.slice(0, 200), e.stack.slice(-340));
    errors.push(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") {
      console.log(m.text().slice(0, 150));
      errors.push(m.text().slice(0, 150));
    }
  });
  page.on("request", (r) => {
    if (/^https?:/.test(r.url()) && r.url() !== "http://localhost/test")
      errors.push("network request");
  });
  page.setDefaultTimeout(4500);
  const url = pathToFileURL(process.cwd() + "/Local-Mail-Explorer.html").href;
  return { browser, page, errors, url };
}
