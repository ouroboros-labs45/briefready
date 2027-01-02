"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  FileText,
  FolderArchive,
  LogOut,
  Menu,
  MessageSquareText,
  Search,
  ShieldCheck,
  Sparkles,
  UserCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { listArchive } from "@/lib/workspace";
import { examples } from "@/lib/examples";
import { start } from "@/lib/state";
import { SEED_THREADS } from "@/lib/commons";
import {
  loadProfile,
  normalizeHandle,
  profileInitials,
  saveProfile,
  signOutProfile,
  type UserProfile,
} from "@/lib/profile";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";

const ACTIVE_KEY = "briefready.v1";
const DRAFT_KEY = "briefready.v1.draft";

const ROUTES = [
  {
    href: "/",
    label: "Studio",
    hint: "Paste a client request and run quote-locked verification",
    icon: FileText,
    shortcut: "G S",
  },
  {
    href: "/briefs",
    label: "Briefs",
    hint: "Saved local client archive and hand-written reference briefs",
    icon: FolderArchive,
    shortcut: "G B",
  },
  {
    href: "/commons",
    label: "Commons",
    hint: "Candid builder & client threads indexed into Studio context",
    icon: MessageSquareText,
    shortcut: "G C",
  },
  {
    href: "/how-it-works",
    label: "How it works",
    hint: "5-stage verification pipeline and live guardrail inspector",
    icon: ShieldCheck,
    shortcut: "G H",
  },
] as const;

export function TopBar() {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const [savedCount, setSavedCount] = useState(0);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [handle, setHandle] = useState("");
  const [role, setRole] = useState("");
  const [email, setEmail] = useState("");

  useEffect(() => {
    const syncArchive = () => setSavedCount(listArchive().length);
    const syncProfile = () => {
      const next = loadProfile();
      setProfile(next);
      if (next) {
        setDisplayName(next.displayName);
        setHandle(next.handle);
        setRole(next.role);
        setEmail(next.email ?? "");
      }
    };
    const openAuth = () => setAuthOpen(true);
    const timer = window.setTimeout(() => {
      syncArchive();
      syncProfile();
    }, 0);
    window.addEventListener("storage", syncArchive);
    window.addEventListener("briefready:archive", syncArchive);
    window.addEventListener("storage", syncProfile);
    window.addEventListener("briefready:profile", syncProfile);
    window.addEventListener("briefready:open-signin", openAuth);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", syncArchive);
      window.removeEventListener("briefready:archive", syncArchive);
      window.removeEventListener("storage", syncProfile);
      window.removeEventListener("briefready:profile", syncProfile);
      window.removeEventListener("briefready:open-signin", openAuth);
    };
  }, [pathname]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((open) => !open);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!displayName.trim() && !handle.trim()) return;
    const saved = saveProfile({
      displayName: displayName.trim() || handle.trim(),
      handle: handle.trim() || displayName.trim(),
      role: role.trim() || "Builder",
      email: email.trim() || undefined,
    });
    setProfile(saved);
    setAuthOpen(false);
    toast.success(`Signed in as u/${saved.handle}`);
  }

  function handleSignOut() {
    signOutProfile();
    setProfile(null);
    setDisplayName("");
    setHandle("");
    setRole("");
    setEmail("");
    setAuthOpen(false);
    toast.success("Signed out");
  }

  function go(href: string) {
    setCmdOpen(false);
    setDrawerOpen(false);
    router.push(href);
  }

  function openExample(index: number) {
    const ex = examples[index];
    if (!ex) return;
    try {
      localStorage.setItem(ACTIVE_KEY, JSON.stringify(start(ex.review)));
      window.history.replaceState(
        { briefTab: "Review", y: 0, position: 0 },
        "",
      );
    } catch {
      // Ignore storage failures
    }
    setCmdOpen(false);
    setDrawerOpen(false);
    if (pathname === "/") window.location.reload();
    else router.push("/");
  }

  function openPrompt(text: string) {
    try {
      localStorage.removeItem(ACTIVE_KEY);
      localStorage.setItem(DRAFT_KEY, text);
    } catch {
      // Ignore storage failures
    }
    setCmdOpen(false);
    setDrawerOpen(false);
    if (pathname === "/") window.location.reload();
    else router.push("/");
  }

  return (
    <>
      <header className="sticky top-0 z-40 h-14 w-full border-b border-border/90 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2.5 text-foreground transition-opacity hover:opacity-85"
            aria-label="BriefReady Studio Home"
          >
            <span className="flex size-7 items-center justify-center rounded-[5px] bg-primary text-primary-foreground">
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M4.5 3H2.5V13H4.5M11.5 3H13.5V13H11.5M5.5 6H10.5M5.5 9.5H8.5"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="square"
                />
              </svg>
            </span>
            <span className="font-serif text-[17px] tracking-tight">
              BriefReady
            </span>
          </Link>

          <nav
            className="hidden h-full items-center gap-1 md:flex"
            aria-label="Primary navigation"
          >
            {ROUTES.map((route) => {
              const active =
                route.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(route.href);
              const Icon = route.icon;
              return (
                <Link
                  key={route.href}
                  href={route.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex h-full items-center gap-2 px-3 text-sm font-medium transition-colors",
                    active
                      ? "text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Icon className="size-4 shrink-0" />
                  <span>{route.label}</span>
                  {route.href === "/briefs" && savedCount > 0 && (
                    <Badge
                      variant="signal"
                      className="h-5 px-1.5 font-mono text-[10px] tabular-nums"
                    >
                      {savedCount}
                    </Badge>
                  )}
                  {active && (
                    <motion.span
                      layoutId="topbar-active-underline"
                      transition={{
                        type: "spring",
                        stiffness: 460,
                        damping: 36,
                      }}
                      className="absolute inset-x-2 bottom-0 h-0.5 bg-brand"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="hidden h-8 gap-2 border-border bg-card px-2.5 text-xs text-muted-foreground hover:text-foreground lg:inline-flex"
              onClick={() => setCmdOpen(true)}
              aria-label="Open quick jump palette"
            >
              <Search className="size-3.5" />
              <span>Quick jump</span>
              <kbd className="rounded-[3px] border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-foreground">
                ⌘K
              </kbd>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              className="lg:hidden"
              onClick={() => setCmdOpen(true)}
              aria-label="Open quick jump palette"
            >
              <Search className="size-4" />
            </Button>

            {profile ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAuthOpen(true)}
                className="h-8 gap-2 border-border bg-card px-2 text-xs font-medium text-foreground hover:border-brand/50"
                aria-label={`Profile u/${profile.handle}`}
              >
                <span className="flex size-5 items-center justify-center rounded-[4px] bg-brand font-mono text-[10px] font-semibold text-white">
                  {profileInitials(profile)}
                </span>
                <span className="hidden max-w-[100px] truncate sm:inline">
                  u/{profile.handle}
                </span>
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAuthOpen(true)}
                className="hidden h-8 gap-1.5 border-border bg-card px-2.5 text-xs font-medium text-foreground hover:border-brand/50 sm:inline-flex"
              >
                <UserCircle2 className="size-3.5 text-brand" />
                Sign in
              </Button>
            )}

            <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  className="md:hidden"
                  aria-label="Open navigation menu"
                >
                  <Menu className="size-4" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-[300px] sm:w-[340px]">
                <SheetHeader className="border-b border-border pb-4 text-left">
                  <SheetTitle className="flex items-center gap-2 font-serif text-base">
                    <span className="flex size-6 items-center justify-center rounded-[4px] bg-primary text-primary-foreground">
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 16 16"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M4.5 3H2.5V13H4.5M11.5 3H13.5V13H11.5M5.5 6H10.5M5.5 9.5H8.5"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="square"
                        />
                      </svg>
                    </span>
                    BriefReady
                  </SheetTitle>
                  <SheetDescription>
                    Quote-locked client briefs & scope verification.
                  </SheetDescription>
                </SheetHeader>

                <div className="px-4">
                  {profile ? (
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        setAuthOpen(true);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg border border-border bg-muted/40 p-2.5 text-left"
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-brand font-mono text-xs font-semibold text-white">
                        {profileInitials(profile)}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-foreground">
                          {profile.displayName}
                        </div>
                        <div className="truncate font-mono text-xs text-muted-foreground">
                          u/{profile.handle} · {profile.role}
                        </div>
                      </div>
                    </button>
                  ) : (
                    <Button
                      type="button"
                      variant="brand"
                      size="sm"
                      className="w-full"
                      onClick={() => {
                        setDrawerOpen(false);
                        setAuthOpen(true);
                      }}
                    >
                      <UserCircle2 data-icon="inline-start" />
                      Sign in for Commons
                    </Button>
                  )}
                </div>

                <div className="flex flex-col gap-1 px-4">
                  <p className="mb-1 text-xs font-medium text-muted-foreground">
                    Workspace
                  </p>
                  {ROUTES.map((route) => {
                    const active =
                      route.href === "/"
                        ? pathname === "/"
                        : pathname.startsWith(route.href);
                    const Icon = route.icon;
                    return (
                      <Link
                        key={route.href}
                        href={route.href}
                        onClick={() => setDrawerOpen(false)}
                        className={cn(
                          "flex items-center justify-between rounded-md px-3 py-2.5 text-sm font-medium transition-colors",
                          active
                            ? "bg-accent text-accent-foreground"
                            : "text-foreground hover:bg-muted",
                        )}
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="size-4 shrink-0" />
                          {route.label}
                        </span>
                        {route.href === "/briefs" && savedCount > 0 && (
                          <Badge
                            variant="signal"
                            className="font-mono text-[10px]"
                          >
                            {savedCount}
                          </Badge>
                        )}
                      </Link>
                    );
                  })}
                </div>

                <Separator className="mx-4 w-auto" />

                <div className="flex flex-col gap-1.5 px-4">
                  <p className="mb-1 text-xs font-medium text-muted-foreground">
                    Quick reference briefs
                  </p>
                  {examples.map((ex, i) => (
                    <button
                      key={ex.name}
                      type="button"
                      onClick={() => openExample(i)}
                      className="flex items-center justify-between rounded-md border border-border bg-background px-3 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-muted"
                    >
                      <span className="truncate">{ex.name} brief</span>
                      <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
                    </button>
                  ))}
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      {/* Zero-friction Identity Dialog for Commons & Builder Profile */}
      <Dialog open={authOpen} onOpenChange={setAuthOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">
              {profile ? "Your BriefReady profile" : "Sign in to BriefReady"}
            </DialogTitle>
            <DialogDescription>
              Set your name and handle so your posts and replies in Commons
              carry your identity automatically. Stored locally in your browser
              — no password required.
            </DialogDescription>
          </DialogHeader>

          <form className="flex flex-col gap-3.5" onSubmit={handleSaveProfile}>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="prof-name">Display name</Label>
              <Input
                id="prof-name"
                required
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  if (!handle && !profile) {
                    setHandle(normalizeHandle(e.target.value));
                  }
                }}
                placeholder="e.g. Minhaj Uddin"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="prof-handle">Commons handle</Label>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-xs text-muted-foreground">
                  u/
                </span>
                <Input
                  id="prof-handle"
                  required
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="minhaj_dev"
                  className="pl-7 font-mono text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="prof-role">Role or city</Label>
                <Input
                  id="prof-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="Full-Stack Dev · IIT Patna"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="prof-email">Email (optional)</Label>
                <Input
                  id="prof-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                />
              </div>
            </div>

            <DialogFooter className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
              {profile ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleSignOut}
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  <LogOut data-icon="inline-start" />
                  Sign out
                </Button>
              ) : (
                <span />
              )}
              <Button type="submit" variant="brand" size="sm">
                {profile ? "Save profile" : "Continue as builder"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <CommandDialog
        open={cmdOpen}
        onOpenChange={setCmdOpen}
        title="Quick Jump"
        description="Jump to pages, curated examples, or Commons prompts."
      >
        <Command>
          <CommandInput placeholder="Jump to a page, example brief, or Commons prompt..." />
          <CommandList>
            <CommandEmpty>No matching pages or prompts.</CommandEmpty>
            <CommandGroup heading="Pages">
              {ROUTES.map((route) => {
                const Icon = route.icon;
                return (
                  <CommandItem
                    key={route.href}
                    value={`${route.label} ${route.hint}`}
                    onSelect={() => go(route.href)}
                  >
                    <Icon />
                    <div className="flex min-w-0 flex-col">
                      <span className="font-medium">{route.label}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        {route.hint}
                      </span>
                    </div>
                    <CommandShortcut>{route.shortcut}</CommandShortcut>
                  </CommandItem>
                );
              })}
            </CommandGroup>

            <CommandSeparator />

            <CommandGroup heading="Curated Examples">
              {examples.map((ex, i) => (
                <CommandItem
                  key={ex.name}
                  value={`example ${ex.name} ${ex.description}`}
                  onSelect={() => openExample(i)}
                >
                  <Sparkles />
                  <div className="flex min-w-0 flex-col">
                    <span className="font-medium">
                      Inspect {ex.name.toLowerCase()} brief
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {ex.description}
                    </span>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>

            <CommandSeparator />

            <CommandGroup heading="Commons Prompts">
              {SEED_THREADS.filter((t) => Boolean(t.sampleRequest))
                .slice(0, 3)
                .map((th) => (
                  <CommandItem
                    key={th.id}
                    value={`commons ${th.title} ${th.group}`}
                    onSelect={() => openPrompt(th.sampleRequest!)}
                  >
                    <MessageSquareText />
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate font-medium">{th.title}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        Load into Studio from Commons
                      </span>
                    </div>
                  </CommandItem>
                ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}

export function SiteFooter({
  onDeleteDraft,
}: {
  onDeleteDraft?: () => void;
}) {
  return (
    <footer className="mt-auto w-full border-t border-[#2A2622] bg-[#161412] text-[#F6F4EF]">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-12">
          <div className="flex flex-col gap-3 lg:col-span-5">
            <Link
              href="/"
              className="flex w-fit items-center gap-2.5 text-[#FFFDF9]"
            >
              <span className="flex size-7 items-center justify-center rounded-[5px] bg-brand text-white">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M4.5 3H2.5V13H4.5M11.5 3H13.5V13H11.5M5.5 6H10.5M5.5 9.5H8.5"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="square"
                  />
                </svg>
              </span>
              <span className="font-serif text-lg tracking-tight">
                BriefReady
              </span>
            </Link>
            <p className="max-w-xs text-sm leading-relaxed text-[#A8A095]">
              Turn messy client messages into quote-verified briefs, checklists,
              and clear follow-up questions.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 lg:col-span-3">
            <span className="text-xs font-semibold tracking-wider text-[#FFFDF9] uppercase">
              Product
            </span>
            <nav
              className="flex flex-col gap-2 text-sm text-[#A8A095]"
              aria-label="Footer navigation"
            >
              {ROUTES.map((route) => (
                <Link
                  key={route.href}
                  href={route.href}
                  className="w-fit transition-colors hover:text-[#FFFDF9]"
                >
                  {route.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="flex flex-col gap-2.5 lg:col-span-4">
            <span className="text-xs font-semibold tracking-wider text-[#FFFDF9] uppercase">
              Quick Jump
            </span>
            <p className="text-sm leading-relaxed text-[#A8A095]">
              Press{" "}
              <kbd className="rounded-[3px] border border-white/15 bg-white/8 px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#FFFDF9]">
                ⌘K
              </kbd>{" "}
              anywhere to jump across pages, examples, or Commons prompts.
            </p>
            {onDeleteDraft && (
              <div className="pt-1">
                <Button
                  type="button"
                  variant="destructive"
                  size="xs"
                  onClick={onDeleteDraft}
                  className="border border-red-500/40 bg-red-500/15 text-red-200 hover:bg-red-500/25"
                >
                  Delete saved draft
                </Button>
              </div>
            )}
          </div>
        </div>

        <div className="my-7 h-px w-full bg-white/10" />

        <div className="flex flex-col items-start justify-between gap-2 text-xs text-[#8C8479] sm:flex-row sm:items-center">
          <span>© 2027 BriefReady · Team Dualarpa</span>
          <span>No sign-in wall · Works in incognito</span>
        </div>
      </div>
    </footer>
  );
}
