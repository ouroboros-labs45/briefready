import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { ReviewRequest } from "../../../lib/contract";
import { review } from "../../../lib/server/review";
import { split } from "../../../lib/split";

export const maxDuration = 45;

// Best effort per process. Proxies can share addresses or supply spoofable headers.
const limits = new Map<string, { until: number; count: number }>();
function allowed(request: Request) {
  // One trusted ingress must append or replace X-Forwarded-For. Ignore
  // any prefix supplied by the caller. Without an ingress use a shared bucket.
  const chain = request.headers.get("x-forwarded-for") ?? "";
  const last = chain.slice(chain.lastIndexOf(",") + 1).trim();
  const ip = isIP(last) ? last.toLowerCase() : "unknown";
  const now = Date.now();
  // Fixed windows expire in insertion order. Bound memory even if a
  // deployment allows callers to supply arbitrary forwarding headers.
  for (const [key, entry] of limits) {
    if (entry.until > now) break;
    limits.delete(key);
  }
  if (!limits.has(ip) && limits.size >= 4096) return false;
  const entry = limits.get(ip) ?? { until: now + 60000, count: 0 };
  limits.set(ip, entry);
  return ++entry.count <= 15;
}
// Join simultaneous submissions only. A completed review never stays in the map.
const inFlight = new Map<string, ReturnType<typeof review>>();
const noStore = { "Cache-Control": "no-store" };
const error = (error: string, status: number) =>
  Response.json({ error }, { status, headers: noStore });
export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site")
    return error("Open BriefReady to review a message.", 403);
  if (!allowed(request))
    return error("Too many requests. Try again in a minute.", 429);
  const max = 128 * 1024;
  if (Number(request.headers.get("content-length")) > max)
    return error("Message too large.", 413);
  const reader = request.body?.getReader();
  if (!reader) return error("Enter a message.", 400);
  let input: unknown;
  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let body = "";
    let bytes = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > max) {
        await reader.cancel();
        return error("Message too large.", 413);
      }
      body += decoder.decode(value, { stream: true });
    }
    input = JSON.parse(body + decoder.decode());
  } catch {
    return error("Invalid request.", 400);
  }
  const parsed = ReviewRequest.safeParse(input);
  if (!parsed.success)
    return error("Enter a message of up to 20,000 characters.", 400);
  const { text, client } = parsed.data;
  if (client && !split(text).names.includes(client))
    return error("Choose a client from this conversation.", 400);
  const key = createHash("sha256")
    .update(JSON.stringify([text, client]))
    .digest("hex");
  let task = inFlight.get(key);
  if (!task) {
    if (inFlight.size >= 16)
      return error("The service is busy. Try again shortly.", 503);
    task = review(text, undefined, client).finally(() => inFlight.delete(key));
    inFlight.set(key, task);
  }
  try {
    return Response.json(await task, { headers: noStore });
  } catch {
    // Framework error logs can include thrown data, including validation inputs.
    return error("The review failed. Please try again.", 500);
  }
}
