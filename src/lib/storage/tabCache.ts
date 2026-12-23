"use client";

import type { TabSong } from "@/lib/tab/types";
import type { PerformanceVideo } from "@/lib/videoSync";
import type { StoredTabMeta } from "./types";

export interface ClientTabBundle {
  tab: StoredTabMeta;
  song: TabSong;
  videos: PerformanceVideo[];
}

const CACHE_NAME = "torotab-bundles-v1";
const TAB_LIST_SESSION_KEY = "torotab:tabList:v1";
const MAX_MEM_BUNDLES = 24;
const TAB_LIST_TTL_MS = 60_000;

const memBundles = new Map<string, ClientTabBundle>();
const inflightBundles = new Map<string, Promise<ClientTabBundle>>();

let cachedTabList: { tabs: StoredTabMeta[]; fetchedAt: number } | null = null;
let inflightTabList: Promise<StoredTabMeta[]> | null = null;

function bundleUrl(tabId: string): string {
  return `/api/tabs/${encodeURIComponent(tabId)}?format=bundle`;
}

function setMemBundle(tabId: string, bundle: ClientTabBundle) {
  if (memBundles.has(tabId)) memBundles.delete(tabId);
  memBundles.set(tabId, bundle);
  if (memBundles.size > MAX_MEM_BUNDLES) {
    const oldest = memBundles.keys().next().value;
    if (oldest !== undefined) memBundles.delete(oldest);
  }
}

export function getCachedTabBundle(tabId: string): ClientTabBundle | null {
  const hit = memBundles.get(tabId);
  if (!hit) return null;
  memBundles.delete(tabId);
  memBundles.set(tabId, hit);
  return hit;
}

export function seedTabBundle(bundle: ClientTabBundle) {
  setMemBundle(bundle.tab.id, bundle);
  void writePersistentBundle(bundle);
}

export function updateCachedBundleVideos(
  tabId: string,
  videos: PerformanceVideo[]
) {
  const existing = memBundles.get(tabId);
  if (existing) {
    const next: ClientTabBundle = {
      ...existing,
      tab: { ...existing.tab, videoCount: videos.length },
      videos,
    };
    setMemBundle(tabId, next);
    void writePersistentBundle(next);
  } else {
    void invalidatePersistentBundle(tabId);
  }
}

export function invalidateTabBundle(tabId: string) {
  memBundles.delete(tabId);
  void invalidatePersistentBundle(tabId);
}

async function readPersistentBundle(
  tabId: string
): Promise<ClientTabBundle | null> {
  if (typeof window === "undefined" || !("caches" in window)) return null;
  try {
    const cache = await window.caches.open(CACHE_NAME);
    const match = await cache.match(bundleUrl(tabId));
    if (!match) return null;
    const data = (await match.json()) as ClientTabBundle;
    if (data?.tab?.id === tabId && data.song && Array.isArray(data.videos)) {
      setMemBundle(tabId, data);
      return data;
    }
  } catch {
    // Cache Storage unavailable (private browsing / restricted origin)
  }
  return null;
}

async function writePersistentBundle(bundle: ClientTabBundle): Promise<void> {
  if (typeof window === "undefined" || !("caches" in window)) return;
  try {
    const cache = await window.caches.open(CACHE_NAME);
    const response = new Response(JSON.stringify(bundle), {
      headers: { "Content-Type": "application/json" },
    });
    await cache.put(bundleUrl(bundle.tab.id), response);
  } catch {
    // Ignore storage quota or private mode errors
  }
}

async function invalidatePersistentBundle(tabId: string): Promise<void> {
  if (typeof window === "undefined" || !("caches" in window)) return;
  try {
    const cache = await window.caches.open(CACHE_NAME);
    await cache.delete(bundleUrl(tabId));
  } catch {
    // Ignore
  }
}

async function fetchBundleFromNetwork(tabId: string, force = false): Promise<ClientTabBundle> {
  const existing = !force ? inflightBundles.get(tabId) : undefined;
  if (existing) return existing;

  const req = (async () => {
    const res = await fetch(bundleUrl(tabId), {
      cache: force ? "no-store" : "default",
    });
    if (!res.ok) {
      throw new Error("Failed to load tab from library.");
    }
    const bundle = (await res.json()) as ClientTabBundle;
    setMemBundle(tabId, bundle);
    void writePersistentBundle(bundle);
    return bundle;
  })().finally(() => {
    if (inflightBundles.get(tabId) === req) {
      inflightBundles.delete(tabId);
    }
  });

  inflightBundles.set(tabId, req);
  return req;
}

/**
 * Loads a tab bundle using memory -> Cache Storage (with silent revalidation) -> network.
 */
export async function fetchTabBundle(
  tabId: string,
  options?: { forceRefresh?: boolean; onRevalidate?: (fresh: ClientTabBundle) => void }
): Promise<ClientTabBundle> {
  if (!options?.forceRefresh) {
    const mem = getCachedTabBundle(tabId);
    if (mem) return mem;

    const persisted = await readPersistentBundle(tabId);
    if (persisted) {
      // Silently revalidate in background so newly attached videos appear seamlessly
      void fetchBundleFromNetwork(tabId, false)
        .then((fresh) => {
          if (
            options?.onRevalidate &&
            (fresh.videos.length !== persisted.videos.length ||
              fresh.tab.sha256 !== persisted.tab.sha256)
          ) {
            options.onRevalidate(fresh);
          }
        })
        .catch(() => {});
      return persisted;
    }
  }

  return fetchBundleFromNetwork(tabId, Boolean(options?.forceRefresh));
}

export function prefetchTabBundle(tabId: string): void {
  if (!tabId || memBundles.has(tabId) || inflightBundles.has(tabId)) return;
  void readPersistentBundle(tabId).then((hit) => {
    if (!hit) {
      void fetchBundleFromNetwork(tabId, false).catch(() => {});
    }
  });
}

export function seedTabList(tabs: StoredTabMeta[]) {
  cachedTabList = { tabs, fetchedAt: Date.now() };
  try {
    window.sessionStorage.setItem(TAB_LIST_SESSION_KEY, JSON.stringify(cachedTabList));
  } catch {
    // Ignore
  }
}

export function getCachedTabList(): StoredTabMeta[] | null {
  if (cachedTabList) return cachedTabList.tabs;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(TAB_LIST_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { tabs?: StoredTabMeta[]; fetchedAt?: number };
    if (Array.isArray(parsed.tabs)) {
      cachedTabList = {
        tabs: parsed.tabs,
        fetchedAt: typeof parsed.fetchedAt === "number" ? parsed.fetchedAt : 0,
      };
      return cachedTabList.tabs;
    }
  } catch {
    // Ignore
  }
  return null;
}

export function invalidateTabList() {
  cachedTabList = null;
  try {
    window.sessionStorage.removeItem(TAB_LIST_SESSION_KEY);
  } catch {
    // Ignore
  }
}

export async function fetchTabList(options?: {
  forceRefresh?: boolean;
}): Promise<StoredTabMeta[]> {
  if (
    !options?.forceRefresh &&
    cachedTabList &&
    Date.now() - cachedTabList.fetchedAt < TAB_LIST_TTL_MS
  ) {
    return cachedTabList.tabs;
  }
  if (!options?.forceRefresh && inflightTabList) {
    return inflightTabList;
  }

  const req = (async () => {
    const res = await fetch("/api/tabs", {
      cache: options?.forceRefresh ? "no-store" : "default",
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to load library.");
    const tabs: StoredTabMeta[] = Array.isArray(data.tabs) ? data.tabs : [];
    seedTabList(tabs);
    return tabs;
  })().finally(() => {
    if (inflightTabList === req) {
      inflightTabList = null;
    }
  });

  inflightTabList = req;
  return req;
}
