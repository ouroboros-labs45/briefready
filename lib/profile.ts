export type UserProfile = {
  displayName: string;
  handle: string;
  role: string;
  email?: string;
  signedInAt: string;
};

const PROFILE_KEY = "briefready.profile.v1";

export function normalizeHandle(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned.slice(0, 24) || "builder";
}

export function profileInitials(profile: Pick<UserProfile, "displayName" | "handle">): string {
  const source = (profile.displayName || profile.handle).trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return source.slice(0, 2).toUpperCase() || "BR";
}

export function loadProfile(): UserProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    if (!parsed || typeof parsed.handle !== "string" || !parsed.handle.trim()) {
      return null;
    }
    return {
      displayName: String(parsed.displayName || parsed.handle).trim(),
      handle: normalizeHandle(parsed.handle),
      role: String(parsed.role || "Builder").trim(),
      email: parsed.email ? String(parsed.email).trim() : undefined,
      signedInAt: String(parsed.signedInAt || new Date().toISOString()),
    };
  } catch {
    return null;
  }
}

export function saveProfile(input: {
  displayName: string;
  handle: string;
  role?: string;
  email?: string;
}): UserProfile {
  const handle = normalizeHandle(input.handle || input.displayName);
  const profile: UserProfile = {
    displayName: input.displayName.trim() || handle,
    handle,
    role: input.role?.trim() || "Builder",
    email: input.email?.trim() || undefined,
    signedInAt: new Date().toISOString(),
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
      window.dispatchEvent(new Event("briefready:profile"));
    } catch {
      // Ignore storage errors
    }
  }
  return profile;
}

export function signOutProfile(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PROFILE_KEY);
    window.dispatchEvent(new Event("briefready:profile"));
  } catch {
    // Ignore storage errors
  }
}
