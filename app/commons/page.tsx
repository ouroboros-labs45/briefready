"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronUp,
  MessageSquare,
  Plus,
  Search,
  Send,
  Sparkles,
  UserCircle2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  addComment,
  COMMONS_GROUPS,
  createThread,
  loadThreads,
  toggleVote,
  type CommonsGroup,
  type CommonsThread,
} from "@/lib/commons";
import { loadProfile, profileInitials, type UserProfile } from "@/lib/profile";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { SiteFooter } from "../shell";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const ACTIVE_KEY = "briefready.v1";
const DRAFT_KEY = "briefready.v1.draft";

export default function CommonsPage() {
  const router = useRouter();
  const [threads, setThreads] = useState<CommonsThread[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [activeGroup, setActiveGroup] = useState<"all" | CommonsGroup>("all");
  const [sortBy, setSortBy] = useState<"top" | "recent">("top");
  const [onlyWithPrompt, setOnlyWithPrompt] = useState(false);
  const [query, setQuery] = useState("");
  const [voted, setVoted] = useState<Record<string, boolean>>({});
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>(
    {},
  );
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
    const syncProfile = () => {
      const p = loadProfile();
      setProfile(p);
      if (p) {
        setAuthor(p.handle);
        setRole(p.role);
        setCommentAuthor(p.handle);
      }
    };
    const timer = window.setTimeout(() => {
      const list = loadThreads();
      setThreads(list);
      if (list[0]) setOpenComments({ [list[0].id]: true });
      syncProfile();
    }, 0);
    window.addEventListener("briefready:profile", syncProfile);
    window.addEventListener("storage", syncProfile);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("briefready:profile", syncProfile);
      window.removeEventListener("storage", syncProfile);
    };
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
      author: author.trim() || profile?.handle || "builder",
      role: role.trim() || profile?.role || "Community member",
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
    setStatus(
      "Discussion posted. BriefReady automatically scanned its scope takeaways for Studio.",
    );
    toast.success("Discussion posted and indexed for Studio");
  }

  function handleComment(threadId: string, e: React.FormEvent) {
    e.preventDefault();
    const draft = (commentDrafts[threadId] ?? "").trim();
    if (!draft) return;
    const next = addComment(threadId, {
      author: commentAuthor.trim() || profile?.handle || "builder",
      role: profile?.role || "Community member",
      body: draft,
    });
    setThreads(next);
    setCommentDrafts({ ...commentDrafts, [threadId]: "" });
    setOpenComments({ ...openComments, [threadId]: true });
    toast.success("Reply added to thread");
  }

  return (
    <>
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-12 sm:px-6 sm:pt-8">
      <main id="main" tabIndex={-1} className="flex flex-col gap-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-serif text-3xl text-foreground sm:text-4xl">
              Commons
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Candid client stories, scoping debates, and open briefs shared by
              builders and clients. Write naturally: BriefReady scans
              discussions automatically to enrich your Studio context.
            </p>
          </div>
          <Button
            variant={composing ? "outline" : "brand"}
            onClick={() => {
              setComposing(!composing);
              setStatus("");
            }}
            aria-expanded={composing}
            className="w-full sm:w-auto"
          >
            {composing ? (
              <>
                <X data-icon="inline-start" />
                Close composer
              </>
            ) : (
              <>
                <Plus data-icon="inline-start" />
                Start a discussion
              </>
            )}
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-border bg-card px-3.5 py-2.5 text-sm">
          {profile ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex size-6 items-center justify-center rounded-[4px] bg-brand font-mono text-[11px] font-bold text-brand-foreground">
                {profileInitials(profile)}
              </span>
              <span className="text-foreground">
                Posting as{" "}
                <strong className="font-mono text-xs font-semibold">
                  u/{profile.handle}
                </strong>
              </span>
              {profile.role && (
                <span className="text-xs text-muted-foreground">
                  {profile.role}
                </span>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-muted-foreground">
              <UserCircle2 className="size-4 shrink-0 text-foreground" />
              <span>
                Browse and reply freely, or sign in to post under your own
                handle.
              </span>
            </div>
          )}
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() =>
              window.dispatchEvent(new Event("briefready:open-signin"))
            }
          >
            {profile ? "Switch profile" : "Sign in"}
          </Button>
        </div>

        {status && (
          <div
            role="status"
            className="rounded-lg border border-border bg-card px-3.5 py-2 text-sm text-foreground"
          >
            {status}
          </div>
        )}

        {composing && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">Start a discussion</CardTitle>
              <CardDescription>
                Talk like a real thread: share a client situation, ask how
                others handle a tricky scope ask, or post an open brief.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form className="flex flex-col gap-4" onSubmit={handlePost}>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="post-group">Group</Label>
                    <select
                      id="post-group"
                      value={group}
                      onChange={(e) => setGroup(e.target.value as CommonsGroup)}
                      className="h-9 w-full rounded-md border border-input bg-card px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
                    >
                      {COMMONS_GROUPS.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="post-author">Your handle</Label>
                    <Input
                      id="post-author"
                      value={author}
                      onChange={(e) => setAuthor(e.target.value)}
                      placeholder="e.g. rahul_builds"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="post-title">Thread title</Label>
                    <Input
                      id="post-title"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="What happened with the client or what do you want feedback on?"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="post-role">Role or city (optional)</Label>
                    <Input
                      id="post-role"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      placeholder="e.g. Freelance designer, Pune"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="post-body">Write your post</Label>
                  <Textarea
                    id="post-body"
                    required
                    rows={4}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Tell the story, what went sideways, or what question actually worked..."
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="post-sample">
                    Optional client message snippet (lets readers test it in
                    Studio with 1 click)
                  </Label>
                  <Textarea
                    id="post-sample"
                    rows={2}
                    value={sampleRequest}
                    onChange={(e) => setSampleRequest(e.target.value)}
                    placeholder="Optional anonymized client message..."
                  />
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="mask-money"
                      checked={maskMoney}
                      onCheckedChange={(v) => setMaskMoney(Boolean(v))}
                    />
                    <Label
                      htmlFor="mask-money"
                      className="cursor-pointer text-sm font-normal text-muted-foreground"
                    >
                      Mask exact currency amounts automatically before posting
                    </Label>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setComposing(false)}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" variant="brand" size="sm">
                      Post discussion
                    </Button>
                  </div>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Mobile Horizontal Group Filter Strip */}
        <div
          className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1 lg:hidden"
          aria-label="Community groups"
        >
          <Button
            type="button"
            variant={activeGroup === "all" ? "default" : "outline"}
            size="xs"
            onClick={() => setActiveGroup("all")}
            className="shrink-0"
          >
            All ({threads.length})
          </Button>
          {COMMONS_GROUPS.map((g) => {
            const count = threads.filter((t) => t.group === g.id).length;
            return (
              <Button
                key={g.id}
                type="button"
                variant={activeGroup === g.id ? "default" : "outline"}
                size="xs"
                onClick={() => setActiveGroup(g.id)}
                className="shrink-0"
              >
                {g.name} ({count})
              </Button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Desktop Groups Sidebar */}
          <aside
            className="hidden flex-col gap-4 lg:sticky lg:top-20 lg:col-span-3 lg:flex"
            aria-label="Community groups"
          >
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Groups</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-1 p-3 pt-0">
                <button
                  type="button"
                  onClick={() => setActiveGroup("all")}
                  className={cn(
                    "flex items-center justify-between rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors",
                    activeGroup === "all"
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <span>All Discussions</span>
                  <span className="font-mono text-xs tabular-nums">
                    {threads.length}
                  </span>
                </button>
                {COMMONS_GROUPS.map((g) => {
                  const count = threads.filter((t) => t.group === g.id).length;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setActiveGroup(g.id)}
                      className={cn(
                        "flex items-center justify-between rounded-md px-2.5 py-2 text-left text-sm font-medium transition-colors",
                        activeGroup === g.id
                          ? "bg-accent text-accent-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      <span className="truncate">{g.name}</span>
                      <span className="font-mono text-xs tabular-nums">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </CardContent>
            </Card>

            <Card className="bg-muted/40">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-1.5 text-sm">
                  <Sparkles className="size-3.5 text-brand" />
                  Connected to Studio
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs leading-relaxed text-muted-foreground">
                When you review a client message in Studio, BriefReady
                automatically matches relevant threads here and blends their
                lessons with live search context.
              </CardContent>
            </Card>
          </aside>

          {/* Feed Column */}
          <section className="flex min-w-0 flex-col gap-4 lg:col-span-9">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search threads, client types, or traps..."
                  aria-label="Search Commons discussions"
                  className="bg-card pl-8"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant={onlyWithPrompt ? "brand" : "outline"}
                  size="sm"
                  aria-pressed={onlyWithPrompt}
                  onClick={() => setOnlyWithPrompt(!onlyWithPrompt)}
                >
                  <Sparkles data-icon="inline-start" />
                  With Studio prompt
                </Button>

                <ToggleGroup
                  type="single"
                  value={sortBy}
                  onValueChange={(v) => {
                    if (v === "top" || v === "recent") setSortBy(v);
                  }}
                  variant="outline"
                  size="sm"
                  aria-label="Sort discussions"
                >
                  <ToggleGroupItem value="top" className="text-xs">
                    Top
                  </ToggleGroupItem>
                  <ToggleGroupItem value="recent" className="text-xs">
                    Recent
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>
            </div>

            {visible.length === 0 ? (
              <Card>
                <CardContent className="p-6 text-sm text-muted-foreground">
                  No discussions match that filter yet. Start the first thread
                  in this group.
                </CardContent>
              </Card>
            ) : (
              <div className="flex flex-col gap-4">
                {visible.map((t) => {
                  const expanded = Boolean(openComments[t.id]);
                  const hasVoted = Boolean(voted[t.id]);
                  return (
                    <Card key={t.id}>
                      <CardContent className="p-4 sm:p-5">
                        <div className="flex flex-col gap-4 sm:flex-row">
                          {/* Desktop Vote Column */}
                          <div className="hidden shrink-0 sm:block">
                            <button
                              type="button"
                              aria-pressed={hasVoted}
                              aria-label={`Upvote thread (${t.votes})`}
                              onClick={() => handleVote(t.id)}
                              className={cn(
                                "flex w-12 flex-col items-center justify-center gap-0.5 rounded-md border py-2 text-xs font-semibold tabular-nums transition-colors",
                                hasVoted
                                  ? "border-brand bg-accent text-brand"
                                  : "border-border bg-muted/40 text-muted-foreground hover:border-foreground/20 hover:text-foreground",
                              )}
                            >
                              <ChevronUp className="size-4" />
                              <span>{t.votes}</span>
                            </button>
                          </div>

                          <div className="flex min-w-0 flex-1 flex-col gap-3">
                            <div>
                              <h2 className="text-base font-semibold leading-snug text-foreground sm:text-lg">
                                {t.title}
                              </h2>
                              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                <Badge
                                  variant={
                                    t.group === "open-briefs"
                                      ? "verified"
                                      : "signal"
                                  }
                                >
                                  {groupMap[t.group]?.name ?? t.group}
                                </Badge>
                                <span className="font-medium text-foreground">
                                  u/{t.author}
                                </span>
                                {profile && t.author === profile.handle && (
                                  <Badge variant="outline">You</Badge>
                                )}
                                <span>{t.role}</span>
                                <span className="font-mono tabular-nums">
                                  {t.createdAt}
                                </span>
                              </div>
                            </div>

                            <p className="text-sm leading-relaxed text-foreground/90">
                              {t.body}
                            </p>

                            {t.takeaways.length > 0 && (
                              <div className="rounded-r-md border-l-2 border-brand bg-muted/50 px-3.5 py-2.5">
                                <div className="text-[11px] font-semibold text-brand">
                                  AI-scanned takeaways (indexed for Studio)
                                </div>
                                <ul className="mt-1 list-disc space-y-1 pl-4 text-xs leading-relaxed text-muted-foreground">
                                  {t.takeaways.map((tk) => (
                                    <li key={tk}>{tk}</li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              {/* Mobile Vote Button */}
                              <Button
                                type="button"
                                variant={hasVoted ? "secondary" : "outline"}
                                size="xs"
                                aria-pressed={hasVoted}
                                aria-label={`Upvote thread (${t.votes})`}
                                onClick={() => handleVote(t.id)}
                                className={cn(
                                  "tabular-nums sm:hidden",
                                  hasVoted && "border-brand text-brand",
                                )}
                              >
                                <ChevronUp data-icon="inline-start" />
                                {t.votes}
                              </Button>

                              <Button
                                type="button"
                                variant="ghost"
                                size="xs"
                                aria-expanded={expanded}
                                onClick={() =>
                                  setOpenComments({
                                    ...openComments,
                                    [t.id]: !expanded,
                                  })
                                }
                              >
                                <MessageSquare data-icon="inline-start" />
                                {t.comments.length}{" "}
                                {t.comments.length === 1 ? "reply" : "replies"}
                              </Button>

                              {t.sampleRequest && (
                                <Button
                                  type="button"
                                  variant="brand"
                                  size="xs"
                                  onClick={() =>
                                    loadIntoStudio(t.sampleRequest!)
                                  }
                                >
                                  <Sparkles data-icon="inline-start" />
                                  Load into Studio
                                </Button>
                              )}
                            </div>

                            {expanded && (
                              <div className="mt-1 flex flex-col gap-3">
                                <Separator />
                                <div className="flex flex-col gap-2.5 border-l-2 border-border pl-3.5 sm:pl-4">
                                  {t.comments.map((c) => (
                                    <div
                                      key={c.id}
                                      className="rounded-md border border-border bg-background p-3"
                                    >
                                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                        <strong className="font-semibold text-foreground">
                                          u/{c.author}
                                        </strong>
                                        {profile &&
                                          c.author === profile.handle && (
                                            <Badge variant="outline">You</Badge>
                                          )}
                                        <span>{c.role}</span>
                                        <span className="font-mono tabular-nums">
                                          {c.createdAt}
                                        </span>
                                      </div>
                                      <p className="mt-1.5 text-sm leading-relaxed text-foreground/90">
                                        {c.body}
                                      </p>
                                    </div>
                                  ))}
                                </div>

                                <form
                                  className="flex flex-col gap-2"
                                  onSubmit={(e) => handleComment(t.id, e)}
                                >
                                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                                    <Input
                                      value={commentAuthor}
                                      onChange={(e) =>
                                        setCommentAuthor(e.target.value)
                                      }
                                      placeholder="Your handle (optional)"
                                      aria-label="Your handle"
                                      className="bg-background"
                                    />
                                    <Input
                                      value={commentDrafts[t.id] ?? ""}
                                      onChange={(e) =>
                                        setCommentDrafts({
                                          ...commentDrafts,
                                          [t.id]: e.target.value,
                                        })
                                      }
                                      placeholder="Add to the thread..."
                                      aria-label="Add a reply"
                                      className="bg-background sm:col-span-2"
                                    />
                                  </div>
                                  <div>
                                    <Button type="submit" size="sm">
                                      <Send data-icon="inline-start" />
                                      Reply
                                    </Button>
                                  </div>
                                </form>
                              </div>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>
      </div>
      <SiteFooter />
    </>
  );
}
