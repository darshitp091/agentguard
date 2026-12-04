import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { chromium } from "playwright";

const origin = process.env.UI_TEST_ORIGIN ?? "http://localhost:3000";
let browser;

before(async () => {
  browser = await chromium.launch({ headless: true });
});

after(async () => {
  await browser?.close();
});

test("public reveal runs once and sample numbers settle on their original values", async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const page = await context.newPage();
    await page.goto(origin);
    await page.locator(".preview-metrics strong [aria-hidden='true']").filter({ hasText: "$205.47" }).waitFor();
    const faq = page.locator(".landing-faq");
    await faq.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => getComputedStyle(document.querySelector(".landing-faq")).opacity === "1");
    await page.evaluate(() => window.scrollTo(0, 0));
    await faq.scrollIntoViewIfNeeded();
    assert.equal(await faq.evaluate((element) => getComputedStyle(element).opacity), "1");
  } finally {
    await context.close();
  }
});

test("reduced motion and disabled JavaScript leave public content visible", async () => {
  for (const options of [{ reducedMotion: "reduce" }, { javaScriptEnabled: false }]) {
    const context = await browser.newContext(options);
    try {
      const page = await context.newPage();
      await page.goto(origin);
      const faq = page.locator(".landing-faq");
      assert.equal(await faq.evaluate((element) => getComputedStyle(element).opacity), "1");
      assert.equal(await faq.evaluate((element) => getComputedStyle(element).transform), "none");
    } finally {
      await context.close();
    }
  }
});
