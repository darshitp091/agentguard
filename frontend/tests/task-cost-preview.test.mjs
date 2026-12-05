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

test("sample task events can be inspected with a keyboard", async () => {
  const page = await browser.newPage();
  try {
    await page.goto(origin);
    const preview = page.getByLabel("Illustrative task cost breakdown");
    assert.equal(await preview.getByText("Sample data").count(), 1);
    assert.equal(await preview.getByText("$0.2831").count(), 1);
    const retry = preview.getByRole("button", { name: /Retry/ });
    await retry.focus();
    await page.keyboard.press("Enter");
    assert.equal(await retry.getAttribute("aria-pressed"), "true");
    assert.match(await preview.locator(".task-preview-detail").innerText(), /6% of sample task cost/);
  } finally {
    await page.close();
  }
});

test("sample task preview fits the requested viewport widths", async () => {
  const page = await browser.newPage();
  try {
    for (const width of [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920, 2560]) {
      await page.setViewportSize({ width, height: 900 });
      for (const route of ["/", "/product"]) {
        await page.goto(`${origin}${route}`);
        const result = await page.evaluate(() => {
          const preview = document.querySelector(".task-preview");
          const heading = document.querySelector("h1");
          const rect = preview.getBoundingClientRect();
          return {
            width: window.innerWidth,
            overflow: document.documentElement.scrollWidth > window.innerWidth,
            previewFits: rect.left >= 0 && rect.right <= window.innerWidth,
            headingSize: parseFloat(getComputedStyle(heading).fontSize),
          };
        });

        assert.equal(result.width, width, `unexpected viewport at ${route}`);
        assert.equal(result.overflow, false, `document overflow on ${route} at ${width}px`);
        assert.equal(result.previewFits, true, `preview outside viewport on ${route} at ${width}px`);
        if (route === "/" && width <= 430) assert.ok(result.headingSize <= 58, `heading too large at ${width}px`);
      }
    }
  } finally {
    await page.close();
  }
});

test("public smooth scrolling responds to reduced-motion preference", async () => {
  const page = await browser.newPage({ reducedMotion: "no-preference" });
  try {
    await page.goto(origin);
    await page.waitForFunction(() => document.documentElement.classList.contains("lenis"));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(() => !document.documentElement.classList.contains("lenis"));
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.waitForFunction(() => document.documentElement.classList.contains("lenis"));
  } finally {
    await page.close();
  }
});

test("integration search filters both catalogs and can be cleared", async () => {
  const page = await browser.newPage();
  try {
    await page.goto(`${origin}/integrations`);
    const search = page.getByRole("searchbox", { name: "Search integrations" });
    await search.fill("anthropic");
    assert.equal(await page.getByText("Anthropic", { exact: true }).count(), 1);
    assert.equal(await page.getByText("LangChain", { exact: true }).count(), 0);
    assert.equal(await page.getByRole("status").filter({ hasText: "1 integration" }).count(), 1);
    await search.fill("no-such-integration");
    assert.equal(await page.getByText("No matching integrations.").count(), 2);
    await search.clear();
    assert.equal(await page.getByText("LangChain", { exact: true }).count(), 1);
    assert.equal(await page.getByText("Anthropic", { exact: true }).count(), 1);
  } finally {
    await page.close();
  }
});

test("the dashboard example loads and the FAQ opens by keyboard", async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    await page.goto(origin);
    const image = page.locator(".landing-action-image");
    await image.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => {
      const image = document.querySelector(".landing-action-image");
      return image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0;
    });

    const question = page.getByText("How is cost calculated?", { exact: true });
    await question.focus();
    await page.keyboard.press("Enter");
    assert.equal(await question.locator("..").getAttribute("open"), "");
    assert.equal(await page.getByText(/Events without a reported cost remain unpriced/).isVisible(), true);
  } finally {
    await page.close();
  }
});

test("the about execution diagram fits beside or below its explanation", async () => {
  const page = await browser.newPage();
  try {
    for (const width of [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920, 2560]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${origin}/about`);
      const layout = await page.evaluate(() => {
        const story = document.querySelector(".about-statement").getBoundingClientRect();
        const flow = document.querySelector(".about-flow").getBoundingClientRect();
        return {
          viewport: window.innerWidth,
          overflow: document.documentElement.scrollWidth > window.innerWidth,
          fits: flow.left >= 0 && flow.right <= window.innerWidth,
          separate: story.right <= flow.left || story.bottom <= flow.top,
        };
      });
      assert.equal(layout.viewport, width);
      assert.equal(layout.overflow, false, `overflow at ${width}px`);
      assert.equal(layout.fits, true, `diagram outside viewport at ${width}px`);
      assert.equal(layout.separate, true, `diagram overlaps text at ${width}px`);
    }
  } finally {
    await page.close();
  }
});
