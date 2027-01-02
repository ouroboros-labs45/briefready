import { z } from "zod";
import { buildLiveContext } from "../../../lib/server/context-ai";
import type { CommonsThread } from "../../../lib/commons";

export const maxDuration = 30;

const Body = z.object({
  text: z.string().trim().min(1).max(20_000),
  threads: z
    .array(
      z.object({
        id: z.string(),
        group: z.enum([
          "web-stores",
          "apps-mvps",
          "design-media",
          "campus-clubs",
          "open-briefs",
        ]),
        title: z.string(),
        author: z.string(),
        role: z.string(),
        body: z.string(),
        takeaways: z.array(z.string()),
        createdAt: z.string(),
        votes: z.number(),
        comments: z.array(
          z.object({
            id: z.string(),
            author: z.string(),
            role: z.string(),
            body: z.string(),
            createdAt: z.string(),
            votes: z.number(),
          }),
        ),
      }),
    )
    .max(30)
    .optional(),
});

export async function POST(request: Request) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) {
    return Response.json(
      { error: "Provide a client request to analyze." },
      { status: 400 },
    );
  }
  const result = await buildLiveContext(
    parsed.data.text,
    parsed.data.threads as CommonsThread[] | undefined,
  );
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
