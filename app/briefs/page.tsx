"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  FolderOpen,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { examples } from "@/lib/examples";
import { start } from "@/lib/state";
import {
  listArchive,
  removeFromArchive,
  type ArchivedBrief,
} from "@/lib/workspace";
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
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const ACTIVE_KEY = "briefready.v1";

const ARCHETYPE_NAMES: Record<string, string> = {
  "video-media": "Video & Media",
  "brand-print": "Brand & Print",
  "product-app": "Product & App",
  website: "Website",
  "campus-event": "Campus Event",
  general: "General",
};

function RatioBar({ entry }: { entry: ArchivedBrief }) {
  const total = Math.max(
    1,
    entry.confirmed + entry.pending + entry.unclear + entry.missing,
  );
  return (
    <div
      className="flex h-1.5 w-full max-w-[136px] gap-0.5 overflow-hidden rounded-[2px] bg-muted"
      aria-label={`${entry.confirmed} confirmed, ${entry.pending} pending, ${entry.unclear} unclear, ${entry.missing} missing`}
    >
      {entry.confirmed > 0 && (
        <span
          className="bg-emerald-600"
          style={{ flex: entry.confirmed / total }}
        />
      )}
      {entry.pending > 0 && (
        <span
          className="bg-amber-500"
          style={{ flex: entry.pending / total }}
        />
      )}
      {entry.unclear > 0 && (
        <span className="bg-red-600" style={{ flex: entry.unclear / total }} />
      )}
      {entry.missing > 0 && (
        <span className="bg-zinc-400" style={{ flex: entry.missing / total }} />
      )}
    </div>
  );
}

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
      window.history.replaceState(
        { briefTab: "Review", y: 0, position: 0 },
        "",
      );
      router.push("/");
    } catch {
      setStatus(
        "Could not load brief into Studio (browser storage unavailable).",
      );
    }
  }

  function handleDelete(id: string) {
    const next = removeFromArchive(id);
    setSaved(next);
    window.dispatchEvent(new Event("briefready:archive"));
    setStatus("Removed brief from archive.");
    toast.success("Removed brief from archive");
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
    <>
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-12 sm:px-6 sm:pt-8">
      <main id="main" tabIndex={-1} className="flex flex-col gap-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-serif text-3xl text-foreground sm:text-4xl">
              Briefs archive
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Every review you save stays locally in this browser. Open any
              client thread back into Studio with its quotes and replies intact.
            </p>
          </div>
          <Button
            variant="brand"
            onClick={() => router.push("/")}
            className="w-full sm:w-auto"
          >
            <Plus data-icon="inline-start" />
            New client review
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

        <section aria-labelledby="saved-heading" className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2
              id="saved-heading"
              className="text-lg font-semibold tracking-tight text-foreground"
            >
              Saved client briefs ({filtered.length})
            </h2>

            {saved.length > 0 && (
              <div className="relative w-full sm:max-w-xs">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter briefs by client or category..."
                  aria-label="Filter saved briefs"
                  className="bg-card pl-8"
                />
              </div>
            )}
          </div>

          {saved.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-start gap-2 p-6">
                <p className="text-sm text-muted-foreground">
                  No archived briefs yet. Review a client request in Studio and
                  click <strong className="text-foreground">Save to archive</strong>{" "}
                  to keep multiple clients organized side by side.
                </p>
              </CardContent>
            </Card>
          ) : filtered.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-sm text-muted-foreground">
                No saved briefs match “{query}”.
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Desktop Table */}
              <Card className="hidden overflow-hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40">
                      <TableHead className="w-[34%]">Brief</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Epistemic balance</TableHead>
                      <TableHead>Open points</TableHead>
                      <TableHead>Updated</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((entry) => (
                      <TableRow key={entry.id}>
                        <TableCell className="whitespace-normal">
                          <div className="font-semibold text-foreground">
                            {entry.title}
                          </div>
                          <div className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                            {entry.preview}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="secondary">
                              {ARCHETYPE_NAMES[entry.archetype] ??
                                entry.archetype}
                            </Badge>
                            {entry.hasConflict && (
                              <Badge variant="warning">Clash</Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="tabular-nums">
                          <div className="flex flex-col gap-1.5">
                            <div className="flex items-center gap-1.5">
                              <Badge variant="verified">
                                {entry.confirmed} ok
                              </Badge>
                              {entry.pending > 0 && (
                                <Badge variant="pending">
                                  {entry.pending} pending
                                </Badge>
                              )}
                            </div>
                            <RatioBar entry={entry} />
                          </div>
                        </TableCell>
                        <TableCell className="text-xs tabular-nums text-muted-foreground">
                          {entry.unclear} unclear, {entry.missing} missing
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums text-muted-foreground">
                          {new Date(entry.updatedAt).toLocaleDateString(
                            "en-IN",
                            {
                              day: "numeric",
                              month: "short",
                            },
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="brand"
                              size="xs"
                              onClick={() => openBrief(entry.state)}
                            >
                              <FolderOpen data-icon="inline-start" />
                              Open
                            </Button>
                            <Button
                              variant="ghost"
                              size="xs"
                              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => handleDelete(entry.id)}
                            >
                              <Trash2 data-icon="inline-start" />
                              Delete
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>

              {/* Mobile Stacked Cards */}
              <div className="flex flex-col gap-3 md:hidden">
                {filtered.map((entry) => (
                  <Card key={entry.id}>
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <CardTitle className="text-base leading-snug">
                          {entry.title}
                        </CardTitle>
                        <span className="shrink-0 font-mono text-xs text-muted-foreground">
                          {new Date(entry.updatedAt).toLocaleDateString(
                            "en-IN",
                            {
                              day: "numeric",
                              month: "short",
                            },
                          )}
                        </span>
                      </div>
                      <CardDescription className="line-clamp-2">
                        {entry.preview}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-3 pt-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="secondary">
                          {ARCHETYPE_NAMES[entry.archetype] ?? entry.archetype}
                        </Badge>
                        {entry.hasConflict && (
                          <Badge variant="warning">Clash</Badge>
                        )}
                        <Badge variant="verified">{entry.confirmed} ok</Badge>
                        {entry.pending > 0 && (
                          <Badge variant="pending">
                            {entry.pending} pending
                          </Badge>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <RatioBar entry={entry} />
                        <span className="text-xs tabular-nums text-muted-foreground">
                          {entry.unclear} unclear · {entry.missing} missing
                        </span>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <Button
                          variant="brand"
                          size="sm"
                          className="flex-1"
                          onClick={() => openBrief(entry.state)}
                        >
                          <FolderOpen data-icon="inline-start" />
                          Open in Studio
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                          onClick={() => handleDelete(entry.id)}
                        >
                          <Trash2 data-icon="inline-start" />
                          Delete
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </>
          )}
        </section>

        <Separator />

        <section aria-labelledby="curated-heading" className="flex flex-col gap-4">
          <h2
            id="curated-heading"
            className="text-lg font-semibold tracking-tight text-foreground"
          >
            Hand-written reference examples
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {examples.map(({ name, review, description }) => (
              <button
                key={name}
                type="button"
                onClick={() => openBrief(start(review))}
                className="group flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-5 text-left shadow-xs transition-all hover:border-brand/50 hover:shadow-sm"
              >
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground group-hover:text-brand">
                      {name} brief
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-brand" />
                  </div>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {description}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      </main>
      </div>
      <SiteFooter />
    </>
  );
}
