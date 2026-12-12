import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

test("server-only Google Analytics reports pass in the React server environment", () => {
  const result = spawnSync(process.execPath, ["--conditions=react-server", "--import", "tsx", "--test", "tests/fixtures/google-analytics-cases.mts"], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
