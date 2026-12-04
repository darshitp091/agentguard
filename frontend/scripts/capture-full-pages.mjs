import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const routes = [
  "/",
  "/about",
  "/contact",
  "/console",
  "/docs",
  "/docs/quickstart",
  "/docs/event-schema",
  "/integrations",
  "/pricing",
  "/privacy",
  "/product",
  "/security",
  "/terms",
];

const workspaceSlug = process.env.AGENTGUARD_WORKSPACE_SLUG;
const workflowId = process.env.AGENTGUARD_WORKFLOW_ID;
const taskId = process.env.AGENTGUARD_TASK_ID;
if (workspaceSlug) {
  const workspacePath = `/w/${encodeURIComponent(workspaceSlug)}`;
  routes.push(
    workspacePath,
    `${workspacePath}/dashboard`,
    `${workspacePath}/workflows`,
    `${workspacePath}/alerts`,
    `${workspacePath}/onboarding`,
    `${workspacePath}/settings`,
  );
  if (workflowId) routes.push(`${workspacePath}/workflows/${encodeURIComponent(workflowId)}`);
  if (taskId) routes.push(`${workspacePath}/tasks/${encodeURIComponent(taskId)}`);
}

const baseUrl = process.env.AGENTGUARD_BASE_URL ?? "http://127.0.0.1:3000";
const outputDirectory = path.resolve(
  process.env.AGENTGUARD_SCREENSHOT_DIR ?? path.join(process.cwd(), "screenshots"),
);
const edgePath =
  process.env.AGENTGUARD_BROWSER ??
  path.join(
    process.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)",
    "Microsoft",
    "Edge",
    "Application",
    "msedge.exe",
  );
const storageStatePath = process.env.AGENTGUARD_STORAGE_STATE
  ? path.resolve(process.env.AGENTGUARD_STORAGE_STATE)
  : undefined;
const screenshotDirectory = path.join(outputDirectory, "pages");
const manifestPath = path.join(outputDirectory, "manifest.json");
const noticePattern =
  /\b(?:pending|coming soon|not yet|not available|not enabled|not final|unavailable|draft|preview)\b/i;
const results = [];

await mkdir(screenshotDirectory, { recursive: true });

if (storageStatePath && !existsSync(storageStatePath)) {
  throw new Error(`Storage state file does not exist: ${storageStatePath}`);
}

const browser = await chromium.launch({
  headless: true,
  ...(existsSync(edgePath) ? { executablePath: edgePath } : {}),
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
  ...(storageStatePath ? { storageState: storageStatePath } : {}),
});

try {
  const page = await context.newPage();
  await page.emulateMedia({ reducedMotion: "reduce" });

  for (const route of routes) {
    const errors = [];
    page.removeAllListeners("pageerror");
    page.removeAllListeners("console");
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });

    const url = new URL(route, baseUrl).toString();
    const fileName = `${route === "/" ? "home" : route.slice(1).replaceAll("/", "-")}.png`;
    const screenshotPath = path.join(screenshotDirectory, fileName);
    let status = null;
    let title = "";
    let finalUrl = url;
    let notices = [];
    let navigationError = null;

    try {
      const response = await page.goto(url, {
        waitUntil: "networkidle",
        timeout: 60000,
      });
      status = response?.status() ?? null;
      finalUrl = page.url();
      title = await page.title();
      await page.evaluate(() => document.fonts.ready);
      const pageText = await page.locator("body").innerText();
      notices = [...new Set(pageText.split("\n").map((line) => line.trim()).filter(
        (line) => line && noticePattern.test(line),
      ))];
      await page.screenshot({
        path: screenshotPath,
        fullPage: true,
        animations: "disabled",
        caret: "hide",
      });
    } catch (error) {
      navigationError = error instanceof Error ? error.message : String(error);
    }

    const result = {
      route,
      finalUrl,
      status,
      title,
      screenshot: path.relative(outputDirectory, screenshotPath),
      notices,
      errors,
      navigationError,
    };
    results.push(result);
    console.log(
      `${status ?? "ERR"} ${route} -> ${result.screenshot}` +
        (notices.length ? ` [${notices.length} notice lines]` : ""),
    );
    if (navigationError) console.error(navigationError);
  }
} finally {
  await context.close();
  await browser.close();
}

await writeFile(manifestPath, `${JSON.stringify(results, null, 2)}\n`, "utf8");

const failures = results.filter(
  (result) =>
    result.status === null ||
    result.status >= 400 ||
    result.navigationError ||
    result.errors.length > 0,
);
console.log(`\nCaptured ${results.length} routes. Manifest: ${manifestPath}`);

if (failures.length) {
  console.error(`${failures.length} route(s) had HTTP, navigation, or browser errors.`);
  process.exitCode = 1;
}
