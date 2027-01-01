"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { listArchive } from "@/lib/workspace";

const NAV_ITEMS = [
  { href: "/", label: "Studio" },
  { href: "/briefs", label: "Briefs" },
  { href: "/commons", label: "Commons" },
  { href: "/how-it-works", label: "How it works" },
] as const;

export function TopBar() {
  const pathname = usePathname();
  const [archiveCount, setArchiveCount] = useState(0);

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

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link href="/" className="brand-link" aria-label="BriefReady home">
          <span className="brand-mark" aria-hidden="true">
            BR
          </span>
          <span className="brand-name">BriefReady</span>
        </Link>
        <nav className="topnav" aria-label="Primary navigation">
          {NAV_ITEMS.map(({ href, label }) => {
            const active =
              href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
              >
                {label}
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
          {pathname !== "/" && (
            <Link href="/" className="btn btn-primary">
              Open Studio
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
