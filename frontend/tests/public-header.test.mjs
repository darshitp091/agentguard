import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright";

const origin = process.env.AUTH_TEST_ORIGIN ?? "http://localhost:3000";

test("the header switches between sign-in links and an account menu", async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const user = {
    id: "00000000-0000-0000-0000-000000000001",
    aud: "authenticated",
    email: "example@example.test",
    app_metadata: {},
    user_metadata: {},
    created_at: "2026-01-01T00:00:00Z",
  };
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const accessToken = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 })}.signature`;
  await context.route("**/auth/v1/**", async (route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    if (request.method() === "OPTIONS") {
      await route.fulfill({
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "POST, GET, OPTIONS",
          "access-control-allow-headers": "*",
        },
      });
      return;
    }
    let response = {};
    if (pathname.endsWith("/signup")) {
      response = { access_token: accessToken, refresh_token: "test-refresh", token_type: "bearer", expires_in: 3600, user };
    } else if (pathname.endsWith("/user")) {
      response = user;
    }
    await route.fulfill({
      status: 200,
      headers: { "access-control-allow-origin": "*" },
      contentType: "application/json",
      body: JSON.stringify(response),
    });
  });

  try {
    await page.goto(`${origin}/sign-up`);
    await page.locator(".public-actions").getByRole("link", { name: "Sign in" }).waitFor();
    await page.getByLabel("Full name").fill("Example User");
    await page.getByLabel("Email address").fill(user.email);
    await page.getByLabel("Password", { exact: true }).fill("Abcdefgh123!");
    await page.getByLabel("Confirm password").fill("Abcdefgh123!");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL("**/verify-email?*");
    await page.locator(".public-actions").getByLabel("Account menu").click();
    await page.locator(".public-actions").getByRole("link", { name: "Your workspaces" }).waitFor();
    assert.equal(await page.locator(".public-actions").getByRole("link", { name: "Sign in" }).count(), 0);

    await page.setViewportSize({ width: 375, height: 812 });
    await page.locator(".public-account-mobile").getByLabel("Account menu").click();
    await page.locator(".public-account-mobile").getByRole("link", { name: "Your workspaces" }).waitFor();
    await page.getByLabel("Toggle navigation menu").click();
    await page.locator(".public-mobile-menu").getByRole("link", { name: "Your workspaces" }).waitFor();
    await page.locator(".public-mobile-menu").getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL(`${origin}/`);
    await page.getByLabel("Toggle navigation menu").click();
    await page.locator(".public-mobile-menu").getByRole("link", { name: "Sign in" }).waitFor();
  } finally {
    await browser.close();
  }
});
