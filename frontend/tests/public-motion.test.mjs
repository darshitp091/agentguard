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
    await page.locator(".task-preview-total strong").filter({ hasText: "$0.2831" }).waitFor();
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

test("public motion hydrates without mismatches at either motion preference", async () => {
  for (const reducedMotion of ["reduce", "no-preference"]) {
    const context = await browser.newContext({ reducedMotion });
    try {
      const page = await context.newPage();
      const errors = [];
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(origin);
      const retry = page.getByLabel("Illustrative task cost breakdown").getByRole("button", { name: /Retry/ });
      await retry.click();
      assert.equal(await retry.getAttribute("aria-pressed"), "true");
      assert.deepEqual(errors, [], `browser errors with ${reducedMotion}`);
    } finally {
      await context.close();
    }
  }
});
