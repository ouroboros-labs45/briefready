"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  addCommonsEntry,
  checkCommonsGuard,
  loadCommons,
  type CommonsEntry,
  type CommonsKind,
} from "@/lib/commons";

const ACTIVE_KEY = "briefready.v1";
const DRAFT_KEY = "briefready.v1.draft";

const TABS: { id: "all" | CommonsKind; label: string }[] = [
  { id: "all", label: "All entries" },
  { id: "field-note", label: "Client-type field notes" },
  { id: "playbook", label: "Scope playbooks" },
  { id: "open-brief", label: "Open scoped briefs" },
];

const KIND_LABELS: Record<CommonsKind, string> = {
  "field-note": "Field note",
  playbook: "Scope playbook",
  "open-brief": "Open scoped brief",
};

export default function CommonsPage() {
  const router = useRouter();
  const [entries, setEntries] = useState<CommonsEntry[]>([]);
  const [filter, setFilter] = useState<"all" | CommonsKind>("all");
  const [composing, setComposing] = useState(false);

  const [kind, setKind] = useState<CommonsKind>("field-note");
  const [title, setTitle] = useState("");
  const [archetype, setArchetype] = useState("Business Website");
  const [authorRole, setAuthorRole] = useState("");
  const [summary, setSummary] = useState("");
  const [detailsText, setDetailsText] = useState("");
  const [sampleRequest, setSampleRequest] = useState("");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setEntries(loadCommons()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const liveGuard = useMemo(() => {
    if (!title.trim() && !summary.trim()) return null;
    return checkCommonsGuard(
      title,
      [summary, detailsText, sampleRequest].join("\n"),
    );
  }, [title, summary, detailsText, sampleRequest]);

  const visible = useMemo(
    () =>
      filter === "all" ? entries : entries.filter((e) => e.kind === filter),
    [entries, filter],
  );

  function loadIntoStudio(requestText: string) {
    try {
      localStorage.removeItem(ACTIVE_KEY);
      localStorage.setItem(DRAFT_KEY, requestText);
      router.push("/");
    } catch {
      setFeedback("Browser storage unavailable; copy the request manually.");
    }
  }

  function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    const details = detailsText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    const res = addCommonsEntry({
      kind,
      title: title.trim(),
      archetype,
      authorRole: authorRole.trim() || "Independent builder",
      summary: summary.trim(),
      details: details.length ? details : [summary.trim()],
      sampleRequest: sampleRequest.trim() || undefined,
    });
    if (!res.ok) {
      setFeedback(res.reason);
      return;
    }
    setEntries(res.all);
    setTitle("");
    setSummary("");
    setDetailsText("");
    setSampleRequest("");
    setComposing(false);
    setFeedback("Published to Commons (passed Zero-Money & Anti-LARP guard).");
  }

  return (
    <div className="shell">
      <main id="main" tabIndex={-1}>
        <div className="workbench-head">
          <div>
            <h1>BriefReady Commons</h1>
            <p className="intake-lead" style={{ marginTop: 8 }}>
              A zero-money, anti-LARP exchange for freelancers and clients. Share real client-type patterns, reusable playbooks, and structured open briefs, never income bragging or bidding wars.
            </p>
          </div>
          <button
            className="primary"
            onClick={() => {
              setComposing(!composing);
              setFeedback("");
            }}
            aria-expanded={composing}
          >
            {composing ? "Close form" : "Contribute entry"}
          </button>
        </div>

        <div className="summary-strip" style={{ marginTop: 16 }}>
          <span style={{ fontSize: "0.875rem", color: "var(--ink-2)" }}>
            <strong>Strict Commons Rules:</strong> No rates, salaries, or monetary figures. No LinkedIn engagement bait. Concrete scope artifacts only.
          </span>
          <span className="stamp confirmed">Zero-Money Guard Active</span>
        </div>

        {feedback && (
          <div className="status-bar" role="status">
            {feedback}
          </div>
        )}

        {composing && (
          <form
            className="surface"
            style={{ padding: 24, marginBottom: 24 }}
            onSubmit={handlePublish}
          >
            <h2>Contribute to Commons</h2>
            <div className="editor-grid" style={{ marginTop: 12 }}>
              <label className="field">
                Entry type
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as CommonsKind)}
                >
                  <option value="field-note">Client-type field note</option>
                  <option value="playbook">Reusable scope playbook</option>
                  <option value="open-brief">Open scoped brief</option>
                </select>
              </label>
              <label className="field">
                Domain / archetype
                <select
                  value={archetype}
                  onChange={(e) => setArchetype(e.target.value)}
                >
                  <option>Business Website</option>
                  <option>Product & App</option>
                  <option>Video & Media</option>
                  <option>Brand & Print</option>
                  <option>Campus Event</option>
                  <option>General</option>
                </select>
              </label>
            </div>
            <div className="editor-grid">
              <label className="field">
                Title
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Locking revision rounds before starting print poster layouts"
                />
              </label>
              <label className="field">
                Your role & city (no company hype)
                <input
                  value={authorRole}
                  onChange={(e) => setAuthorRole(e.target.value)}
                  placeholder="e.g. Freelance designer, Jaipur"
                />
              </label>
            </div>
            <label className="field">
              Core lesson or scope summary (no money or rates)
              <textarea
                required
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Describe the concrete expectation gap, trap, or settled scope..."
              />
            </label>
            <label className="field">
              Key guardrails or questions (one per line)
              <textarea
                rows={3}
                value={detailsText}
                onChange={(e) => setDetailsText(e.target.value)}
                placeholder="Trap: ...&#10;Question that settles it: ..."
              />
            </label>
            <label className="field">
              Optional anonymized sample request (enables 1-click Load into Studio)
              <textarea
                rows={2}
                value={sampleRequest}
                onChange={(e) => setSampleRequest(e.target.value)}
                placeholder="Paste a clean, anonymized client request without prices or PII..."
              />
            </label>

            {liveGuard && !liveGuard.ok && (
              <p role="alert" style={{ marginBottom: 12 }}>
                {liveGuard.reason}
              </p>
            )}

            <div className="action-row" style={{ marginTop: 12 }}>
              <button
                className="primary"
                disabled={Boolean(liveGuard && !liveGuard.ok)}
              >
                Publish to Commons
              </button>
              <button
                type="button"
                className="ghost"
                onClick={() => setComposing(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="subtabs" role="tablist" aria-label="Commons categories">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={filter === t.id}
              onClick={() => setFilter(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="commons-list">
          {visible.map((entry) => (
            <article key={entry.id} className="commons-row">
              <div className="commons-meta">
                <span
                  className={
                    entry.kind === "open-brief"
                      ? "stamp confirmed"
                      : entry.kind === "playbook"
                        ? "stamp signal-mark"
                        : "stamp"
                  }
                >
                  {KIND_LABELS[entry.kind]}
                </span>
                <span className="stamp">{entry.archetype}</span>
                <span>{entry.authorRole}</span>
                <span className="num">{entry.createdAt}</span>
              </div>
              <div className="entry-top">
                <h2 style={{ fontSize: "1.25rem" }}>{entry.title}</h2>
                {entry.sampleRequest && (
                  <button
                    className="signal"
                    onClick={() => loadIntoStudio(entry.sampleRequest!)}
                  >
                    Load into Studio
                  </button>
                )}
              </div>
              <p className="prose" style={{ marginTop: 8 }}>
                {entry.summary}
              </p>
              <ul className="commons-points">
                {entry.details.map((pt) => (
                  <li key={pt}>{pt}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </main>
    </div>
  );
}
