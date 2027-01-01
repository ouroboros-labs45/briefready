import { expect, it, vi, afterEach } from "vitest";
import { POST } from "../app/api/review/route";
import { review } from "../lib/server/review";
import { fallback } from "../lib/server/fallback";

vi.mock("../lib/server/review", () => ({ review: vi.fn() }));
afterEach(() => vi.resetAllMocks());
const send = (ip: string, text = "Need a site", client?: string) =>
  POST(
    new Request("https://test/api/review", {
      method: "POST",
      headers: { "x-forwarded-for": ip },
      body: JSON.stringify({ text, client }),
    }),
  );

it("counts by the address added by the last proxy, including invalid requests", async () => {
  for (let n = 0; n < 15; n++)
    expect((await send("192.0.2." + n + ", 203.0.113.1", "")).status).toBe(400);
  const blocked = await send("192.0.2.99, 203.0.113.1", "");
  expect(blocked.status).toBe(429);
  expect(blocked.headers.get("cache-control")).toBe("no-store");
  expect((await send("203.0.113.2", "")).status).toBe(400);
});
it("bounds streamed requests independently of Content-Length", async () => {
  const request = new Request("https://test/api/review", {
    method: "POST",
    headers: { "content-length": "1" },
    body: "ह".repeat(45000),
  });
  expect((await POST(request)).status).toBe(413);
  expect(review).not.toHaveBeenCalled();
});
it("joins only simultaneous matching text and speaker, clears success and failure", async () => {
  const text = "Sam: Need a site\nKim: Need a poster";
  const post = (client: string) => send("203.0.113.3", text, client);
  const mock = vi.mocked(review);
  mock.mockImplementation(async (value, _drop, client) => {
    await new Promise((resolve) => setTimeout(resolve, 10));
    return fallback(value, client);
  });
  const replies = await Promise.all([post("Sam"), post("Sam"), post("Kim")]);
  expect(mock).toHaveBeenCalledTimes(2);
  expect(await replies[0].json()).toEqual(await replies[1].json());
  mock.mockRejectedValueOnce(Error(text));
  const failure = await post("Sam");
  expect(failure.status).toBe(500);
  expect(await failure.text()).not.toContain("Sam");
  expect((await post("Sam")).status).toBe(200);
  expect(mock).toHaveBeenCalledTimes(4);
});
