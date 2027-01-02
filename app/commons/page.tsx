"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  addComment,
  COMMONS_GROUPS,
  createThread,
  loadThreads,
  toggleVote,
  type CommonsGroup,
  type CommonsThread,
} from "@/lib/commons";

const ACTIVE_KEY = "briefready.v1";
const DRAFT_KEY = "briefready.v1.draft";

export default function CommonsPage() {
  const router = useRouter();
  const [threads, setThreads] = useState<CommonsThread[]>([]);
  const [activeGroup, setActiveGroup] = useState<"all" | CommonsGroup>("all");
  const [sortBy, setSortBy] = useState<"top" | "recent">("top");
  const [onlyWithPrompt, setOnlyWithPrompt] = useState(false);
  const [query, setQuery] = useState("");
  const [voted, setVoted] = useState<Record<string, boolean>>({});
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentAuthor, setCommentAuthor] = useState("");

  const [composing, setComposing] = useState(false);
  const [group, setGroup] = useState<CommonsGroup>("web-stores");
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [role, setRole] = useState("");
  const [body, setBody] = useState("");
  const [sampleRequest, setSampleRequest] = useState("");
  const [maskMoney, setMaskMoney] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const list = loadThreads();
      setThreads(list);
      if (list[0]) setOpenComments({ [list[0].id]: true });
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const groupMap = useMemo(
    () => Object.fromEntries(COMMONS_GROUPS.map((g) => [g.id, g])),
    [],
  );

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = threads.filter((t) => {
      if (activeGroup !== "all" && t.group !== activeGroup) return false;
      if (onlyWithPrompt && !t.sampleRequest) return false;
      if (!needle) return true;
      return (
        t.title.toLowerCase().includes(needle) ||
        t.body.toLowerCase().includes(needle) ||
        t.takeaways.some((tk) => tk.toLowerCase().includes(needle))
      );
    });
    if (sortBy === "top") {
      return [...filtered].sort((a, b) => b.votes - a.votes);
    }
    return filtered;
  }, [threads, activeGroup, onlyWithPrompt, sortBy, query]);

  function loadIntoStudio(requestText: string) {
    try {
      localStorage.removeItem(ACTIVE_KEY);
      localStorage.setItem(DRAFT_KEY, requestText);
      router.push("/");
    } catch {
      setStatus("Browser storage unavailable. Copy the snippet manually.");
    }
  }

  function handleVote(id: string) {
    const already = Boolean(voted[id]);
    setVoted({ ...voted, [id]: !already });
    setThreads(toggleVote(id, already ? -1 : 1));
  }

  function handlePost(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    const next = createThread({
      group,
      title,
      author,
      role,
      body,
      sampleRequest,
      maskMoney,
    });
    setThreads(next);
    setTitle("");
    setBody("");
    setSampleRequest("");
    setComposing(false);
    setActiveGroup("all");
    setSortBy("recent");
    setStatus("Discussion posted. BriefReady automatically scanned its scope takeaways for Studio.");
  }

  function handleComment(threadId: string, e: React.FormEvent) {
    e.preventDefault();
    const draft = (commentDrafts[threadId] ?? "").trim();
    if (!draft) return;
    const next = addComment(threadId, {
      author: commentAuthor || "builder",
      role: "Community member",
      body: draft,
    });
    setThreads(next);
    setCommentDrafts({ ...commentDrafts, [threadId]: "" });
    setOpenComments({ ...openComments, [threadId]: true });
  }

  return (
    <div className="shell">
      <main id="main" tabIndex={-1}>
        <div className="workbench-head">
          <div>
            <h1>Commons</h1>
            <p className="intake-lead" style={{ marginTop: 8 }}>
              Candid client stories, scoping debates, and open briefs shared by builders and clients. Write naturally: BriefReady scans discussions automatically to enrich your Studio context.
            </p>
          </div>
          <button
            className="primary"
            onClick={() => {
              setComposing(!composing);
              setStatus("");
            }}
            aria-expanded={composing}
          >
            {composing ? "Close composer" : "Start a discussion"}
          </button>
        </div>

        <div
          className={status ? "status-bar" : "status-bar-empty"}
          role="status"
          style={status ? { marginTop: 16 } : undefined}
        >
          {status}
        </div>

        {composing && (
          <form
            className="surface"
            style={{ padding: 24, marginTop: 20, marginBottom: 24 }}
            onSubmit={handlePost}
          >
            <h2>Start a discussion</h2>
            <p style={{ marginTop: 4, fontSize: "0.875rem", color: "var(--ink-3)" }}>
              Talk like a real thread: share a client situation, ask how others handle a tricky scope ask, or post an open brief.
            </p>
            <div className="editor-grid" style={{ marginTop: 12 }}>
              <label className="field">
                Group
                <select
                  value={group}
                  onChange={(e) => setGroup(e.target.value as CommonsGroup)}
                >
                  {COMMONS_GROUPS.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Your handle
                <input
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="e.g. rahul_builds"
                />
              </label>
            </div>
            <div className="editor-grid">
              <label className="field">
                Thread title
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="What happened with the client or what do you want feedback on?"
                />
              </label>
              <label className="field">
                Role or city (optional)
                <input
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="e.g. Freelance designer, Pune"
                />
              </label>
            </div>
            <label className="field">
              Write your post
              <textarea
                required
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Tell the story, what went sideways, or what question actually worked..."
              />
            </label>
            <label className="field">
              Optional client message snippet (lets readers test it in Studio with 1 click)
              <textarea
                rows={2}
                value={sampleRequest}
                onChange={(e) => setSampleRequest(e.target.value)}
                placeholder="Optional anonymized client message..."
              />
            </label>
            <div className="composer-bar">
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={maskMoney}
                  onChange={(e) => setMaskMoney(e.target.checked)}
                />
                Mask exact currency amounts automatically before posting
              </label>
              <div className="action-row">
                <button
                  type="button"
                  className="ghost"
                  onClick={() => setComposing(false)}
                >
                  Cancel
                </button>
                <button className="primary">Post discussion</button>
              </div>
            </div>
          </form>
        )}

        <div className="commons-layout">
          <aside className="commons-rail" aria-label="Community groups">
            <div className="surface" style={{ padding: 16 }}>
              <h3 style={{ marginBottom: 12 }}>Groups</h3>
              <div className="group-nav">
                <button
                  className={activeGroup === "all" ? "group-link active" : "group-link"}
                  onClick={() => setActiveGroup("all")}
                >
                  <span>All Discussions</span>
                  <span className="nav-count">{threads.length}</span>
                </button>
                {COMMONS_GROUPS.map((g) => {
                  const count = threads.filter((t) => t.group === g.id).length;
                  return (
                    <button
                      key={g.id}
                      className={activeGroup === g.id ? "group-link active" : "group-link"}
                      onClick={() => setActiveGroup(g.id)}
                    >
                      <span>{g.name}</span>
                      <span className="nav-count">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="surface-inset" style={{ padding: 16, marginTop: 16 }}>
              <h3 style={{ fontSize: "0.9375rem" }}>Connected to Studio</h3>
              <p style={{ marginTop: 8, fontSize: "0.8125rem", color: "var(--ink-3)" }}>
                When you review a client message in Studio, BriefReady automatically matches relevant threads here and blends their lessons with live search context.
              </p>
            </div>
          </aside>

          <section className="commons-feed">
            <div className="feed-controls">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search threads, client types, or traps..."
                aria-label="Search Commons discussions"
                style={{ margin: 0, flex: 1 }}
              />
              <button
                type="button"
                className={onlyWithPrompt ? "signal" : "ghost"}
                aria-pressed={onlyWithPrompt}
                onClick={() => setOnlyWithPrompt(!onlyWithPrompt)}
              >
                With Studio prompt
              </button>
              <div className="segmented" role="group" aria-label="Sort discussions">
                <button
                  type="button"
                  aria-pressed={sortBy === "top"}
                  onClick={() => setSortBy("top")}
                >
                  Top
                </button>
                <button
                  type="button"
                  aria-pressed={sortBy === "recent"}
                  onClick={() => setSortBy("recent")}
                >
                  Recent
                </button>
              </div>
            </div>

            <div className="commons-list" style={{ marginTop: 16 }}>
              {visible.length === 0 && (
                <div className="surface" style={{ padding: 24 }}>
                  <p>No discussions match that filter yet. Start the first thread in this group.</p>
                </div>
              )}

              {visible.map((t) => {
                const expanded = Boolean(openComments[t.id]);
                return (
                  <article key={t.id} className="thread-card">
                    <div className="vote-col">
                      <button
                        className={voted[t.id] ? "vote-btn active" : "vote-btn"}
                        aria-pressed={Boolean(voted[t.id])}
                        aria-label={`Upvote thread (${t.votes})`}
                        onClick={() => handleVote(t.id)}
                      >
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 14 14"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="M7 2.5L12 9.5H2L7 2.5Z"
                            fill="currentColor"
                          />
                        </svg>
                        <span className="num">{t.votes}</span>
                      </button>
                    </div>

                    <div className="thread-body">
                      <h2 style={{ fontSize: "1.25rem" }}>{t.title}</h2>
                      <div className="commons-meta" style={{ marginTop: 8, marginBottom: 4 }}>
                        <span
                          className={
                            t.group === "open-briefs"
                              ? "stamp confirmed"
                              : "stamp signal-mark"
                          }
                        >
                          {groupMap[t.group]?.name ?? t.group}
                        </span>
                        <span style={{ fontWeight: 600, color: "var(--ink-2)" }}>
                          u/{t.author}
                        </span>
                        <span>{t.role}</span>
                        <span className="num">{t.createdAt}</span>
                      </div>
                      <p className="prose" style={{ marginTop: 8 }}>
                        {t.body}
                      </p>

                      {t.takeaways.length > 0 && (
                        <div className="takeaway-strip">
                          <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--signal)" }}>
                            AI-scanned takeaways (indexed for Studio)
                          </div>
                          <ul>
                            {t.takeaways.map((tk) => (
                              <li key={tk}>{tk}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="thread-footer">
                        <button
                          className="ghost"
                          aria-expanded={expanded}
                          onClick={() =>
                            setOpenComments({
                              ...openComments,
                              [t.id]: !expanded,
                            })
                          }
                        >
                          {t.comments.length} {t.comments.length === 1 ? "reply" : "replies"}
                        </button>
                        {t.sampleRequest && (
                          <button
                            className="signal"
                            onClick={() => loadIntoStudio(t.sampleRequest!)}
                          >
                            Load into Studio
                          </button>
                        )}
                      </div>

                      {expanded && (
                        <div className="comments-box">
                          <div className="comment-rail">
                            {t.comments.map((c) => (
                              <div key={c.id} className="comment-row">
                                <div className="commons-meta" style={{ marginBottom: 4 }}>
                                  <strong style={{ color: "var(--ink)" }}>u/{c.author}</strong>
                                  <span>{c.role}</span>
                                  <span className="num">{c.createdAt}</span>
                                </div>
                                <p style={{ fontSize: "0.9375rem" }}>{c.body}</p>
                              </div>
                            ))}
                          </div>

                          <form
                            className="comment-form"
                            onSubmit={(e) => handleComment(t.id, e)}
                          >
                            <div className="editor-grid">
                              <input
                                value={commentAuthor}
                                onChange={(e) => setCommentAuthor(e.target.value)}
                                placeholder="Your handle (optional)"
                                aria-label="Your handle"
                                style={{ margin: 0 }}
                              />
                              <input
                                value={commentDrafts[t.id] ?? ""}
                                onChange={(e) =>
                                  setCommentDrafts({
                                    ...commentDrafts,
                                    [t.id]: e.target.value,
                                  })
                                }
                                placeholder="Add to the thread..."
                                aria-label="Add a reply"
                                style={{ margin: 0 }}
                              />
                            </div>
                            <button className="primary" style={{ alignSelf: "flex-start" }}>
                              Reply
                            </button>
                          </form>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
