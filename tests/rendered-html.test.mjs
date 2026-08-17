import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

test("build emits the Cloudflare worker and site assets", async () => {
  await Promise.all([
    access(new URL("dist/server/index.js", root)),
    access(new URL("dist/client", root)),
    access(new URL("dist/.openai/hosting.json", root)),
  ]);
});

test("tracker uses database, server actions and scheduled synchronization", async () => {
  const [page, tracker, actions, worker, schema, hosting] = await Promise.all([
    readFile(new URL("app/page.tsx", root), "utf8"),
    readFile(new URL("app/tracker.tsx", root), "utf8"),
    readFile(new URL("app/actions.ts", root), "utf8"),
    readFile(new URL("worker/index.ts", root), "utf8"),
    readFile(new URL("db/schema.ts", root), "utf8"),
    readFile(new URL(".openai/hosting.json", root), "utf8"),
  ]);
  assert.match(page, /getDashboardData/);
  assert.match(tracker, /synchronizeAction/);
  assert.match(tracker, /saveSettingsAction/);
  assert.match(actions, /"use server"/);
  assert.match(worker, /scheduled/);
  assert.match(worker, /synchronize\("scheduled"\)/);
  assert.match(schema, /transactions|sourceStatus|settings|syncRuns/);
  assert.equal(JSON.parse(hosting).d1, "DB");
});

test("contains no personal live-site address", async () => {
  const files = ["README.md", "app/page.tsx", "app/tracker.tsx", "lib/data.ts", "lib/sync.ts"];
  const content = (await Promise.all(files.map((file) => readFile(new URL(file, root), "utf8")))).join("\n");
  assert.doesNotMatch(content, /chatgpt\.site/i);
  assert.doesNotMatch(content, /codex-preview|react-loading-skeleton/);
});
