import { session } from "./session.mjs";
import assert from "node:assert/strict";
const { page: p, browser, url } = await session();
try {
  await p.setViewportSize({ width: 390, height: 844 });
  await p.route("https://images.example.org/**", async (r) => {
    await new Promise((res) => setTimeout(res, 1300));
    await r.abort().catch(() => {});
  });
  await p.goto(url);
  await p.selectOption("#lang", "es");
  await p.click("#peopleEntry");
  await p.setInputFiles("#bookFile", {
    name: "test.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Nombre,Foto\nAna,https://images.example.org/pic"),
  });
  await p.waitForSelector("#embedPhotos:visible");
  assert(
    await p.locator("#book").evaluate((x) => x.scrollWidth <= x.clientWidth),
  );
  p.once("dialog", (d) => d.accept());
  await p.click("#embedPhotos");
  await p
    .getByText("Cancelar", { exact: true })
    .filter({ visible: true })
    .first()
    .click();
  await p.getByText(/Omitidas · 1/).waitFor({ timeout: 1000 });
  console.log("PASS Spanish, mobile width, cancel");
} finally {
  await browser.close();
}
