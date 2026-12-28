import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createJiti } from "jiti";

test("bundle upload preserves score and links, rejects incomplete or conflicting timing", async t => {
  const root = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), "torotab-test-"));
  const output = join(dir, "test.torotab");
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.BLOB_READ_WRITE_TOKEN;
  t.after(() => {
    process.chdir(root);
    if (token !== undefined) process.env.BLOB_READ_WRITE_TOKEN = token;
    rmSync(dir, { recursive: true, force: true });
  });
  const fixture = join(root, "scripts/fixtures/ode-to-joy");
  execFileSync(process.execPath, [".agents/skills/youtube-to-tab/scripts/publish.mjs",
    fixture + ".gp5", fixture + ".json", "--bundle", output]);
  const { fileName, score, video } = JSON.parse(readFileSync(output, "utf8"));
  process.chdir(dir);
  const load = createJiti(import.meta.url, { alias: { "@": join(root, "src") } });
  const { POST } = load("@/app/api/tabs/route.ts");
  const store = load("@/lib/storage/tabStore.ts");
  async function upload(sync) {
    const form = new FormData();
    form.append("file", new File([Buffer.from(score, "base64")], fileName));
    form.append("video", JSON.stringify(sync));
    return POST(new Request("http://localhost/api/tabs", { method: "POST", body: form }));
  }
  assert.equal((await upload({ ...video, points: video.points.slice(0, 2) })).status, 400);
  assert.deepEqual(await store.listTabs(), []);
  const { tab } = await (await upload(video)).json();
  assert.deepEqual((await store.getTabWithBytes(tab.id)).bytes, readFileSync(fixture + ".gp5"));
  const reel = { ...video, videoId: "instagram:abcdefghijk" };
  assert.equal((await (await upload(reel)).json()).tab.videoCount, 2);
  assert.equal((await (await upload(reel)).json()).alreadyExists, true);
  const changed = structuredClone(reel);
  changed.points[0].seconds = 0;
  assert.equal((await upload(changed)).status, 400);
  const tiktok = { ...video, videoId: "tiktok:1234567890123456789" };
  assert.equal((await (await upload(tiktok)).json()).tab.videoCount, 3);
  assert.equal((await (await upload(tiktok)).json()).alreadyExists, true);
  assert.deepEqual(await store.getVideos(tab.id), [video, reel, tiktok]);
  assert.equal((await store.listTabs()).length, 1);
});
