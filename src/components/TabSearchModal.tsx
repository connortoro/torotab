"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, Loader2, Music2, Video, Search, X } from "lucide-react";
import {
  fetchTabList,
  getCachedTabList,
  prefetchTabBundle,
} from "@/lib/storage/tabCache";
import { StoredTabMeta } from "@/lib/storage/types";

interface TabSearchModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (tab: StoredTabMeta) => void;
  activeTabId: string | null;
  refreshKey: number;
}

export const TabSearchModal: React.FC<TabSearchModalProps> = React.memo(function TabSearchModal({
  open,
  onClose,
  onSelect,
  activeTabId,
  refreshKey,
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState("");
  const [tabs, setTabs] = useState<StoredTabMeta[]>(() => getCachedTabList() ?? []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [highlightIndex, setHighlightIndex] = useState(0);
  const lastRefreshKeyRef = useRef(refreshKey);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const cached = getCachedTabList();
    const needsForce = refreshKey !== lastRefreshKeyRef.current;
    lastRefreshKeyRef.current = refreshKey;

    if (cached && cached.length > 0) {
      setTabs(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);

    fetchTabList({ forceRefresh: needsForce })
      .then((fresh) => {
        if (!cancelled) {
          setTabs(fresh);
        }
      })
      .catch((err) => {
        if (!cancelled && (!cached || cached.length === 0)) {
          setError(
            err instanceof Error ? err.message : "Failed to load library."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, refreshKey]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setHighlightIndex(0);
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tabs;
    return tabs.filter((t) =>
      `${t.title} ${t.artist} ${t.fileName} ${t.format}`
        .toLowerCase()
        .includes(q)
    );
  }, [query, tabs]);

  useEffect(() => {
    setHighlightIndex(0);
  }, [query]);

  // Prefetch the currently highlighted tab so Enter/Click is instant (0ms!)
  useEffect(() => {
    if (!open) return;
    const highlighted = filtered[highlightIndex];
    if (highlighted && highlighted.id !== activeTabId) {
      prefetchTabBundle(highlighted.id);
    }
  }, [open, filtered, highlightIndex, activeTabId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightIndex((i) =>
          filtered.length === 0 ? 0 : (i + 1) % filtered.length
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightIndex((i) =>
          filtered.length === 0
            ? 0
            : (i - 1 + filtered.length) % filtered.length
        );
      } else if (e.key === "Enter" && filtered[highlightIndex]) {
        e.preventDefault();
        onSelect(filtered[highlightIndex]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, filtered, highlightIndex, onClose, onSelect]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search tabs"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-[12vh] backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="paper-card flex max-h-[70vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-line-2/85 bg-ink-1 shadow-[0_24px_64px_rgba(0,0,0,0.65)]">
        {/* Search Input Row */}
        <div className="flex items-center gap-2.5 border-b border-line px-3.5 py-3">
          <Search className="h-4 w-4 shrink-0 text-fg-2" strokeWidth={2} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tabs by title, artist, or format…"
            className="min-w-0 flex-1 bg-transparent text-[14px] text-fg-0 placeholder:text-fg-3 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="grid h-6 w-6 place-items-center rounded text-fg-2 hover:bg-fg-0/[0.06] hover:text-fg-0 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded border border-line px-1.5 py-0.5 font-mono text-[10px] text-fg-2 hover:border-line-2 hover:text-fg-0 cursor-pointer"
          >
            ESC
          </button>
        </div>

        {/* Results List */}
        <div className="min-h-[140px] flex-1 overflow-y-auto p-1.5">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-[13px] text-fg-2">
              <Loader2 className="h-4 w-4 animate-spin text-amber" />
              <span>Loading library…</span>
            </div>
          ) : error ? (
            <div className="px-4 py-10 text-center text-[13px] text-alert">
              {error}
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-4 py-10 text-center text-[13px] text-fg-2">
              {tabs.length === 0
                ? "No saved tabs yet. Load a tab and click Upload to persist it."
                : `No tabs matching "${query}".`}
            </div>
          ) : (
            <ul role="listbox" className="flex flex-col gap-0.5">
              {filtered.map((tab, idx) => {
                const isHighlighted = idx === highlightIndex;
                const isActive = tab.id === activeTabId;
                return (
                  <li key={tab.id} role="option" aria-selected={isActive}>
                    <button
                      type="button"
                      onMouseEnter={() => {
                        setHighlightIndex(idx);
                        if (!isActive) prefetchTabBundle(tab.id);
                      }}
                      onFocus={() => {
                        if (!isActive) prefetchTabBundle(tab.id);
                      }}
                      onClick={() => onSelect(tab)}
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors duration-100 cursor-pointer ${
                        isHighlighted
                          ? "bg-fg-0/[0.08] text-fg-0"
                          : "text-fg-1 hover:bg-fg-0/[0.05] hover:text-fg-0"
                      }`}
                    >
                      {tab.videoCount ? (
                        <Video aria-label="Video" className="h-4 w-4 shrink-0 text-red-500" />
                      ) : (
                        <Music2
                          className={`h-4 w-4 shrink-0 ${
                            isActive ? "text-amber" : "text-fg-3"
                          }`}
                          strokeWidth={1.75}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[13.5px] font-medium text-fg-0">
                            {tab.title}
                          </span>
                          {isActive && (
                            <Check
                              className="h-3.5 w-3.5 shrink-0 text-amber"
                              strokeWidth={2.25}
                            />
                          )}
                        </div>
                        <div className="truncate text-[12px] text-fg-2">
                          {tab.artist}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-fg-2">
                        <span className="hidden sm:inline">
                          {tab.measureCount} bars
                        </span>
                        <span className="rounded bg-ink-2 px-1.5 py-0.5 text-[10px] font-medium text-fg-1 ring-1 ring-inset ring-line">
                          {tab.format}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-line px-3.5 py-2 font-mono text-[11px] text-fg-3">
          <span>
            {filtered.length} {filtered.length === 1 ? "tab" : "tabs"}
          </span>
          <span className="hidden sm:inline">↑↓ navigate · ↵ open</span>
        </div>
      </div>
    </div>
  );
});
