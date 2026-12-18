import { session } from "./session.mjs";
import "./make.mjs";
import fs from "node:fs";
const { browser, page: p, url } = await session();
let n = 0;
try {
  await p.goto(url);
  await p.evaluate(fs.readFileSync("node_modules/axe-core/axe.min.js", "utf8"));
  async function check(view) {
    const result = await p.evaluate(async () =>
      (
        await axe.run(document, {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
          },
        })
      ).violations.map((v) => [
        v.id,
        v.nodes.length,
        v.nodes[0].target,
        v.nodes[0].failureSummary.slice(0, 170),
      ]),
    );
    console.log(view, result);
    n += result.length;
  }
  await check("home");
  await p.click("#privacyInfo");
  await check("privacy");
  await p.keyboard.press("Escape");
  await p.click("#contacts");
  await p.getByText("New contact", { exact: true }).click();
  await check("contacts");
  await p.keyboard.press("Escape");
  await p.click("#buildVersion");
  await check("history");
  await p.keyboard.press("Escape");
  await p.click("#faq");
  await check("faq");
  await p.keyboard.press("Escape");
  await p.setInputFiles("#file", "sample-data/demo.mbox");
  await p.locator("aside button").first().click();
  await p.waitForSelector("#body strong");
  await check("mail");
  await p.click("#moon");
  await check("dark");
  await p.click("#export");
  await check("export");
  if (fs.existsSync("fixtures/enron.pst")) {
    await p.goto(url);
    await p.evaluate(
      fs.readFileSync("node_modules/axe-core/axe.min.js", "utf8"),
    );
    await p.setInputFiles("#file", "fixtures/enron.pst");
    await p.click(".branch");
    await p.locator(".branch").last().click();
    await check("nested folders");
  }
} finally {
  await browser.close();
}
if (n) process.exitCode = 1;
