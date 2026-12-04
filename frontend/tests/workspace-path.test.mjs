import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

test("workspace URLs include the workspace route and dashboard", async () => {
  const source = await readFile(new URL("../app/lib/workspace-path.ts", import.meta.url), "utf8");
  const javascript = ts.transpile(source, { module: ts.ModuleKind.ESNext });
  const { workspaceDashboardPath } = await import(`data:text/javascript,${encodeURIComponent(javascript)}`);
  assert.equal(workspaceDashboardPath("my-team"), "/w/my-team/dashboard");
  assert.equal(workspaceDashboardPath("one/two"), "/w/one%2Ftwo/dashboard");
});
