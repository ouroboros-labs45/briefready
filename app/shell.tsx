"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { listArchive } from "@/lib/workspace";
import { examples } from "@/lib/examples";
import { start } from "@/lib/state";
import { SEED_THREADS } from "@/lib/commons";

const ACTIVE_KEY = "briefready.v1";
const DRAFT_KEY = "briefready.v1.draft";

type NavItem = {
  href: string;
  label: string;
  icon: "studio" | "briefs" | "commons" | "verify";
};

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Studio", icon: "studio" },
  { href: "/briefs", label: "Briefs", icon: "briefs" },
  { href: "/commons", label: "Commons", icon: "commons" },
  { href: "/how-it-works", label: "How it works", icon: "verify" },
];

function NavIcon({ kind }: { kind: NavItem["icon"] }) {
  switch (kind) {
    case "studio":
      return (
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2" y="2.5" width="12" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
          <line x1="6.5" y1="2.5" x2="6.5" y2="13.5" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );
    case "briefs":
      return (
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M3 3.5H13M3 8H13M3 12.5H9.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="square" />
        </svg>
      );
    case "commons":
      return (
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M2.5 3.5H13.5V10.5H7L4 13V10.5H2.5V3.5Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="miter" />
        </svg>
      );
    case "verify":
      return (
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M8 2L13 4.2V8.2C13 11.2 10.9 13.2 8 14C5.1 13.2 3 11.2 3 8.2V4.2L8 2Z" stroke="currentColor" strokeWidth="1.4" />
          <path d="M5.7 8.1L7.3 9.7L10.5 6.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="square" />
        </svg>
      );
  }
}

type PaletteAction = {
  id: string;
  group: string;
  label: string;
  hint: string;
  run: () => void;
};

export function TopBar() {
  const pathname = usePathname();
  const router = useRouter();
  const [archiveCount, setArchiveCount] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const sync = () => setArchiveCount(listArchive().length);
    const timer = window.setTimeout(sync, 0);
    window.addEventListener("storage", sync);
    window.addEventListener("briefready:archive", sync);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", sync);
      window.removeEventListener("briefready:archive", sync);
    };
  }, [pathname]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
        setSearch("");
        setSelectedIndex(0);
      } else if (e.key === "Escape") {
        setPaletteOpen(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (paletteOpen) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [paletteOpen]);

  const actions = useMemo<PaletteAction[]>(() => {
    const list: PaletteAction[] = [
      ...NAV_ITEMS.map((item) => ({
        id: "nav-" + item.href,
        group: "Navigate",
        label: item.label,
        hint: item.href,
        run: () => router.push(item.href),
      })),
      ...examples.map((ex) => ({
        id: "ex-" + ex.name,
        group: "Load example",
        label: `Open ${ex.name.toLowerCase()} example`,
        hint: ex.description,
        run: () => {
          try {
            localStorage.setItem(ACTIVE_KEY, JSON.stringify(start(ex.review)));
            window.history.replaceState({ briefTab: "Review", y: 0, position: 0 }, "");
          } catch {
            // Fallback to plain navigation
          }
          if (pathname === "/") window.location.reload();
          else router.push("/");
        },
      })),
      ...SEED_THREADS.slice(0, 3).map((th) => ({
        id: "th-" + th.id,
        group: "Commons prompt",
        label: th.title.slice(0, 62),
        hint: "Load into Studio",
        run: () => {
          if (th.sampleRequest) {
            try {
              localStorage.removeItem(ACTIVE_KEY);
              localStorage.setItem(DRAFT_KEY, th.sampleRequest);
            } catch {
              // Ignore storage errors
            }
          }
          if (pathname === "/") window.location.reload();
          else router.push("/");
        },
      })),
    ];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.hint.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q),
    );
  }, [pathname, router, search]);

  const safeIndex = Math.min(selectedIndex, Math.max(0, actions.length - 1));

  function execute(action: PaletteAction) {
    setPaletteOpen(false);
    setSearch("");
    action.run();
  }

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <Link href="/" className="brand-link" aria-label="BriefReady home">
            <span className="brand-mark" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M5 2.5H2.5V13.5H5" stroke="currentColor" strokeWidth="1.6" />
                <path d="M11 2.5H13.5V13.5H11" stroke="currentColor" strokeWidth="1.6" />
                <line x1="5.5" y1="6" x2="10.5" y2="6" stroke="currentColor" strokeWidth="1.6" />
                <line x1="5.5" y1="10" x2="9" y2="10" stroke="currentColor" strokeWidth="1.6" />
              </svg>
            </span>
            <span className="brand-name">BriefReady</span>
          </Link>

          <nav className="topnav" aria-label="Primary navigation">
            {NAV_ITEMS.map(({ href, label, icon }) => {
              const active =
                href === "/" ? pathname === "/" : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                >
                  <NavIcon kind={icon} />
                  <span>{label}</span>
                  {href === "/briefs" && archiveCount > 0 && (
                    <span className="nav-count" aria-label={`${archiveCount} saved`}>
                      {archiveCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="topbar-actions">
            <button
              type="button"
              className="cmd-trigger"
              onClick={() => {
                setPaletteOpen(true);
                setSearch("");
                setSelectedIndex(0);
              }}
              aria-label="Open quick command menu"
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.5" />
                <path d="M10.5 10.5L13.5 13.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
              </svg>
              <span className="cmd-label">Quick jump</span>
              <kbd className="cmd-kbd">⌘K</kbd>
            </button>
          </div>
        </div>
      </header>

      {paletteOpen && (
        <div
          className="cmd-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Quick command menu"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPaletteOpen(false);
          }}
        >
          <div className="cmd-dialog">
            <div className="cmd-input-row">
              <input
                ref={inputRef}
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setSelectedIndex(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setSelectedIndex((i) => Math.min(actions.length - 1, i + 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setSelectedIndex((i) => Math.max(0, i - 1));
                  } else if (e.key === "Enter" && actions[safeIndex]) {
                    e.preventDefault();
                    execute(actions[safeIndex]);
                  }
                }}
                placeholder="Jump to a page, example brief, or Commons prompt…"
                aria-label="Search commands"
              />
              <button
                type="button"
                className="ghost"
                onClick={() => setPaletteOpen(false)}
              >
                Esc
              </button>
            </div>

            <div className="cmd-list" role="listbox">
              {actions.length === 0 ? (
                <div className="cmd-empty">No matching actions.</div>
              ) : (
                actions.map((action, idx) => (
                  <button
                    key={action.id}
                    type="button"
                    role="option"
                    aria-selected={idx === safeIndex}
                    className={idx === safeIndex ? "cmd-item active" : "cmd-item"}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => execute(action)}
                  >
                    <div>
                      <div className="cmd-item-title">{action.label}</div>
                      <div className="cmd-item-hint">{action.hint}</div>
                    </div>
                    <span className="stamp">{action.group}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
