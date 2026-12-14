#!/usr/bin/env node
import fs from "fs/promises";
import path from "path";
import { list, put } from "@vercel/blob";

const LOCAL_ROOT = path.join(process.cwd(), "data", "tabs");
const LOCAL_FILES_DIR = path.join(LOCAL_ROOT, "files");
const LOCAL_INDEX_PATH = path.join(LOCAL_ROOT, "index.json");

const BLOB_INDEX_PREFIX = "torotab/index";
const BLOB_FILES_PREFIX = "torotab/files";

async function main() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    console.error(
      "Missing BLOB_READ_WRITE_TOKEN. Add it to .env.local or pass it in the environment."
    );
    process.exit(1);
  }

  const localIndex = JSON.parse(await fs.readFile(LOCAL_INDEX_PATH, "utf8"));

  // Load any existing remote index so we merge without losing already-uploaded tabs
  let remoteIndex = [];
  const { blobs } = await list({ prefix: BLOB_INDEX_PREFIX, limit: 20 });
  if (blobs.length > 0) {
    const latest = [...blobs].sort(
      (a, b) =>
        new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
    )[0];
    const res = await fetch(latest.url, { cache: "no-store" });
    if (res.ok) remoteIndex = await res.json();
  }

  const bySha = new Map(remoteIndex.map((r) => [r.sha256, r]));
  let uploadedCount = 0;

  for (const item of localIndex) {
    if (bySha.has(item.sha256)) {
      console.log(`SKIP (already in blob): ${item.title} — ${item.artist}`);
      continue;
    }

    const filePath = path.join(LOCAL_FILES_DIR, path.basename(item.storedFile));
    const bytes = await fs.readFile(filePath);
    const blob = await put(`${BLOB_FILES_PREFIX}/${item.storedFile}`, bytes, {
      access: "public",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/octet-stream",
    });

    const record = { ...item, blobUrl: blob.url };
    delete record.storedFile;
    remoteIndex.push(record);
    bySha.set(item.sha256, record);
    uploadedCount++;
    console.log(`UPLOADED: ${item.title} — ${item.artist}`);
  }

  await put(
    `${BLOB_INDEX_PREFIX}-${Date.now()}.json`,
    JSON.stringify(remoteIndex, null, 2) + "\n",
    {
      access: "public",
      addRandomSuffix: true,
      contentType: "application/json",
    }
  );

  console.log(
    `\nDone! Uploaded ${uploadedCount} new tabs. Total in Vercel Blob: ${remoteIndex.length}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
