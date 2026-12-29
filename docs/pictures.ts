/** Draws the readme's pictures from the built page: npm run pictures */
import { spawn } from "node:child_process";
import { join } from "node:path";
import { chromium } from "playwright";

const root = join(import.meta.dirname, "..");
const server = spawn(process.execPath, [join(root, "site/serve.ts")], { env: { ...process.env, PORT: "4198" } });
await new Promise((ready) => server.stdout.once("data", ready));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 780 }, deviceScaleFactor: 2 });
  await page.goto("http://localhost:4198/");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(root, "docs/first-screen.png") });
  await page.locator("#speak").screenshot({ path: join(root, "docs/call.png") });
  // The picture that shows when someone shares the link.
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.addStyleTag({ content: ".top,.player,.clips{display:none!important}.hero{padding-top:44px!important}" });
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({ path: join(root, "docs/social.png") });
} finally {
  await browser.close();
  server.kill();
}
