"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { examples } from "@/lib/examples";
import { start } from "@/lib/state";
import {
  listArchive,
  removeFromArchive,
  type ArchivedBrief,
} from "@/lib/workspace";

const ACTIVE_KEY = "briefready.v1";

const ARCHETYPE_NAMES: Record<string, string> = {
  "video-media": "Video & Media",
  "brand-print": "Brand & Print",
  "product-app": "Product & App",
  website: "Website",
  "campus-event": "Campus Event",
  general: "General",
};

export default function BriefsPage() {
  const router = useRouter();
  const [saved, setSaved] = useState<ArchivedBrief[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setSaved(listArchive()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  function openBrief(state: ArchivedBrief["state"]) {
    try {
      localStorage.setItem(ACTIVE_KEY, JSON.stringify(state));
      window.history.replaceState({ briefTab: "Review", y: 0, position: 0 }, "");
      router.push("/");
    } catch {
      setStatus("Could not load brief into Studio (browser storage unavailable).");
    }
  }

  function handleDelete(id: string) {
    const next = removeFromArchive(id);
    setSaved(next);
    window.dispatchEvent(new Event("briefready:archive"));
    setStatus("Removed brief from archive.");
  }

  const needle = query.trim().toLowerCase();
  const filtered = needle
    ? saved.filter(
        (entry) =>
          entry.title.toLowerCase().includes(needle) ||
          entry.preview.toLowerCase().includes(needle) ||
          (ARCHETYPE_NAMES[entry.archetype] ?? entry.archetype)
            .toLowerCase()
            .includes(needle),
      )
    : saved;

  return (
    <div className="shell">
      <main id="main" tabIndex={-1}>
        <div className="workbench-head">
          <div>
            <h1>Briefs archive</h1>
            <p className="intake-lead" style={{ marginTop: 8 }}>
              Every review you save stays locally in this browser. Open any client thread back into Studio with its quotes and replies intact.
            </p>
          </div>
          <button className="primary" onClick={() => router.push("/")}>
            New client review
          </button>
        </div>

        <div className={status ? "status-bar" : "status-bar-empty"} role="status" style={status ? { marginTop: 16 } : undefined}>
          {status}
        </div>

        <section style={{ marginTop: 24 }} aria-labelledby="saved-heading">
          <div className="briefs-toolbar">
            <h2 id="saved-heading">
              Saved client briefs ({filtered.length})
            </h2>
            {saved.length > 0 && (
              <input
                type="search"
                className="briefs-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter briefs by client or category..."
                aria-label="Filter saved briefs"
              />
            )}
          </div>
          {saved.length === 0 ? (
            <div className="surface" style={{ padding: 24 }}>
              <p style={{ color: "var(--ink-2)" }}>
                No archived briefs yet. Review a client request in Studio and click{" "}
                <strong>Save to archive</strong> to keep multiple clients organized side by side.
              </p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="surface" style={{ padding: 24 }}>
              <p style={{ color: "var(--ink-2)" }}>
                No saved briefs match “{query}”.
              </p>
            </div>
          ) : (
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>Brief</th>
                  <th>Category</th>
                  <th>Epistemic balance</th>
                  <th>Open points</th>
                  <th>Updated</th>
                  <th style={{ textAlign: "end" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((entry) => {
                  const total = Math.max(
                    1,
                    entry.confirmed + entry.pending + entry.unclear + entry.missing,
                  );
                  return (
                    <tr key={entry.id}>
                      <td>
                        <div style={{ fontWeight: 600, color: "var(--ink)" }}>
                          {entry.title}
                        </div>
                        <div style={{ fontSize: "0.8125rem", color: "var(--ink-3)", marginTop: 4 }}>
                          {entry.preview}
                        </div>
                      </td>
                      <td>
                        <span className="stamp">
                          {ARCHETYPE_NAMES[entry.archetype] ?? entry.archetype}
                        </span>
                        {entry.hasConflict && (
                          <span className="stamp unclear" style={{ marginLeft: 8 }}>
                            Clash
                          </span>
                        )}
                      </td>
                      <td className="num">
                        <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "nowrap" }}>
                          <span className="stamp confirmed">
                            {entry.confirmed} ok
                          </span>
                          {entry.pending > 0 && (
                            <span className="stamp pending-confirmation">
                              {entry.pending} pending
                            </span>
                          )}
                        </div>
                        <div
                          className="ratio-bar"
                          aria-label={`${entry.confirmed} confirmed, ${entry.pending} pending, ${entry.unclear} unclear, ${entry.missing} missing`}
                        >
                          {entry.confirmed > 0 && (
                            <span
                              className="ratio-seg confirmed"
                              style={{ flex: entry.confirmed / total }}
                            />
                          )}
                          {entry.pending > 0 && (
                            <span
                              className="ratio-seg pending"
                              style={{ flex: entry.pending / total }}
                            />
                          )}
                          {entry.unclear > 0 && (
                            <span
                              className="ratio-seg unclear"
                              style={{ flex: entry.unclear / total }}
                            />
                          )}
                          {entry.missing > 0 && (
                            <span
                              className="ratio-seg missing"
                              style={{ flex: entry.missing / total }}
                            />
                          )}
                        </div>
                      </td>
                      <td className="num" style={{ color: "var(--ink-2)" }}>
                        {entry.unclear} unclear, {entry.missing} missing
                      </td>
                      <td className="num" style={{ fontSize: "0.8125rem", color: "var(--ink-3)" }}>
                        {new Date(entry.updatedAt).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                        })}
                      </td>
                      <td style={{ textAlign: "end" }}>
                        <div className="action-row" style={{ justifyContent: "flex-end" }}>
                          <button
                            className="signal"
                            onClick={() => openBrief(entry.state)}
                          >
                            Open
                          </button>
                          <button
                            className="danger-ghost"
                            onClick={() => handleDelete(entry.id)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        <section style={{ marginTop: 40 }} aria-labelledby="curated-heading">
          <h2 id="curated-heading" style={{ marginBottom: 12 }}>
            Hand-written reference examples
          </h2>
          <div className="sample-list">
            {examples.map(({ name, review, description }) => (
              <button
                key={name}
                type="button"
                className="sample-item"
                onClick={() => openBrief(start(review))}
              >
                <span className="sample-title">{name} brief</span>
                <span className="sample-desc">{description}</span>
              </button>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
