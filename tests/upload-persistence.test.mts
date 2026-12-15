import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, mkdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const execFileAsync = promisify(execFile);
const root = process.cwd();
const require = createRequire(import.meta.url);
const loader = require.resolve("tsx");

// Independent app processes emulate replacing the standalone release during sign-in.
test("an uploaded draft photo survives switching to a new application release", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "swap-upload-persistence-"));
  const shared = path.join(dir, "shared-uploads");
  const releases = [path.join(dir, "release-a"), path.join(dir, "release-b")];
  const name = "b7633069-8011-4d03-a2db-013038c8900a.webp";
  const script = `
    process.chdir(process.argv[1]);
    const { saveUpload, readUpload, validatePhotoUrls } = require(process.argv[3]);
    (async () => {
      const name = process.argv[4];
      if (process.argv[2] === 'upload') await saveUpload(name, Buffer.from('draft photo contents'));
      const checked = await validatePhotoUrls(['/uploads/' + name]);
      const contents = await readUpload(name);
      console.log(JSON.stringify({ checked, contents: contents?.toString() }));
    })().catch(() => process.exit(1));
  `;
  try {
    for (const release of releases) await mkdir(release);
    for (const [index, release] of releases.entries()) {
      const { stdout } = await execFileAsync(process.execPath, ["--import", loader, "-e", script, release, index === 0 ? "upload" : "validate", path.join(root, "src/lib/uploads.ts"), name], {
        cwd: root,
        env: { ...process.env, UPLOAD_DIR: shared, TSX_TSCONFIG_PATH: path.join(root, "tsconfig.json") },
      });
      assert.deepEqual(JSON.parse(stdout), { checked: { ok: true, photos: [`/uploads/${name}`] }, contents: "draft photo contents" });
    }
    assert.equal((await readFile(path.join(shared, name))).toString(), "draft photo contents");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
