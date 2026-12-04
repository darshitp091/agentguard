import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { chromium } from "playwright";

const origin = process.env.AUTH_TEST_ORIGIN ?? "http://localhost:3000";
let browser;
let context;
let page;
let requests;

before(async () => {
  browser = await chromium.launch({ headless: true });
  context = await browser.newContext();
  page = await context.newPage();
  requests = [];
  await context.route("**/auth/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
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

    requests.push({ url, body: request.postDataJSON() });
    const isLogin = url.pathname.endsWith("/token");
    await route.fulfill({
      status: isLogin ? 400 : 200,
      headers: { "access-control-allow-origin": "*" },
      contentType: "application/json",
      body: JSON.stringify(
        isLogin
          ? { code: "invalid_credentials", msg: "Invalid login credentials" }
          : url.pathname.endsWith("/signup")
            ? {
                id: "00000000-0000-0000-0000-000000000001",
                aud: "authenticated",
                email: "example@example.test",
                app_metadata: {},
                user_metadata: {},
                created_at: "2026-01-01T00:00:00Z",
              }
            : {},
      ),
    });
  });
});

after(async () => {
  await browser?.close();
});

test("signup validates passwords and sends pending users to verification", async () => {
  await page.goto(`${origin}/sign-up?next=%2Faccept-invitation`);
  await page.getByLabel("Full name").fill("Example User");
  await page.getByLabel("Email address").fill("example@example.test");
  await page.getByLabel("Password", { exact: true }).fill("Abcdefgh123 ");
  await page.getByLabel("Confirm password").fill("Abcdefgh123 ");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("alert").getByText("Your password must meet every requirement shown below.").waitFor();
  assert.equal(requests.length, 0);

  await page.getByLabel("Password", { exact: true }).fill("Abcdefgh123!");
  await page.getByLabel("Confirm password").fill("Different123!");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("alert").getByText("The passwords do not match.").waitFor();
  assert.equal(requests.length, 0);

  await page.getByLabel("Confirm password").fill("Abcdefgh123!");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/verify-email?*");
  const signup = requests.find((entry) => entry.url.pathname.endsWith("/signup"));
  assert.ok(signup);
  assert.equal(signup.body.data.full_name, "Example User");
  assert.ok(signup.body.code_challenge);
  const redirect = new URL(signup.url.searchParams.get("redirect_to"));
  assert.equal(redirect.origin, origin);
  assert.equal(redirect.pathname, "/auth/callback");
  assert.equal(redirect.searchParams.get("next"), "/accept-invitation");
  assert.equal(new URL(page.url()).searchParams.get("next"), "/accept-invitation");
});

test("verification resend starts a fresh same-origin PKCE flow", async () => {
  await page.getByLabel("Email address").fill("example@example.test");
  await page.getByRole("button", { name: "Resend verification email" }).click();
  await page.getByRole("status").getByText(/fresh link is on its way/).waitFor();
  const resend = requests.find((entry) => entry.url.pathname.endsWith("/resend"));
  assert.ok(resend.body.code_challenge);
  assert.equal(new URL(resend.url.searchParams.get("redirect_to")).origin, origin);
  assert.equal(new URL(resend.url.searchParams.get("redirect_to")).searchParams.get("next"), "/accept-invitation");
});

test("login submits existing short passwords and explains provider rejection", async () => {
  await page.goto(`${origin}/sign-in`);
  await page.getByLabel("Email address").fill("example@example.test");
  await page.getByLabel("Password", { exact: true }).fill("short");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("alert").getByText(/Email or password is incorrect/).waitFor();
  assert.ok(requests.find((entry) => entry.url.pathname.endsWith("/token")));
});

test("invalid callback and unsafe next paths recover without an external redirect", async () => {
  await page.goto(`${origin}/auth/callback?next=%2F%0A%2Fevil.example`);
  assert.equal(new URL(page.url()).pathname, "/verify-email");
  assert.equal(new URL(page.url()).searchParams.get("next"), "/console");
  await page.getByRole("status").getByText(/invalid, expired, or already used/).waitFor();
  await page.goto(`${origin}/auth/callback?next=%2Freset-password`);
  assert.equal(new URL(page.url()).pathname, "/forgot-password");
  await page.getByRole("status").getByText(/reset link is invalid or expired/).waitFor();
  await page.goto(`${origin}/auth/callback?next=%2Faccept-invitation&flow=magic-link`);
  assert.equal(new URL(page.url()).pathname, "/magic-link");
  assert.equal(new URL(page.url()).searchParams.get("next"), "/accept-invitation");
  await page.getByRole("status").getByText(/sign-in link is invalid/).waitFor();
});
