# BriefReady

**No quote, no fact.** Paste a client's message and get an editable brief, a deliverables checklist and 3 to 5 questions to send back. Every point is marked Confirmed, Unclear or Missing, and every confirmed point shows the client's exact words.

Built for the final round of BuildWithBold India 2026 (31 Dec 2026 to 2 Jan 2027).

## Run it

Node.js 22.

```bash
npm install
npm run dev
npm run check          # types, lint and tests
npm run build && npm run test:browser   # walks the whole app in Chromium, at four screen sizes
```

Copy `.env.example` to `.env.local` and set `GEMINI_API_KEY` to use Gemini. Leave the key empty for the local fallback. `GEMINI_MODEL` overrides the first model. Use `GEMINI_TEST_BASE_URL` only for a local fake server with a dummy key.

On the free tier, Google may use message text to improve its products and people may read it. Leave out private details. The review stays in your browser.

## How it works

1. Server code splits the request into numbered spans with UTF-16 offsets and identifies speaker labels. Gemini reads the message as data, identifies the client in ambiguous two-person chats and proposes facts, vague words and relevant decisions.
2. Code checks each quote against its client span, repairs spacing and quotation marks, checks details and adds up to eight missing decisions. A second Gemini call checks support and suggests readings and questions.
3. Code ranks open decisions by how much work they affect, adds the open choice and validates the review with `lib/contract.ts`. You decide what to accept.

Each review uses at most two model calls. A call can retry once for invalid output or server errors and switch models on 429 or 503, so HTTP attempts can exceed two. If reading fails, local code uses a word list and templates with zero confirmed facts. If the second call fails, support stays unchecked and questions use templates.

Speaker inference, sentence boundaries and name checks are heuristic. A single named sender is treated as the client. Ambiguous chats can lose evidence, and a real quote can still be misinterpreted. The in-memory rate limit is per process.

`npm run test:browser` needs a build first. It uses a local fake Gemini, never the real one, and skips if Chromium is not installed (`npx playwright install chromium`).

`npm run try` runs the 12 made-up requests in `tests/requests/` three times each with a key, printing label changes and drop reasons. This can consume 72 model calls plus retries. Without a key it exits without sending requests.

## Tools and disclosure

- Started from `create-next-app` 16 on 31 Dec 2026. No earlier project code is used.
- Libraries: Next.js, React, Tailwind CSS, Zod, Vitest, Playwright, Prettier, ESLint, TypeScript.
- Fonts: Figtree and Young Serif, under the licences in `app/fonts`.
- AI coding tools: Claude, OpenAI Codex and Google Antigravity help write, test and review the code. The team decides, checks and is responsible for all of it.
