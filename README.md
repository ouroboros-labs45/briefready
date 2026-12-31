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

## Try it

1. Paste a client's message, or open one of three examples written by hand: a bakery website, a design email and a Hinglish campus chat.
2. If a chat has several people, choose the client. Other people's lines never count as evidence.
3. Check each quote and approve the claim. Until you do, it reads "Confirmed · needs your OK" and copies as "not approved yet".
4. Copy the questions for WhatsApp, email or Markdown. Paste the reply, such as `1A 2C`, and approve what it changes. Each round keeps the questions the client actually saw.
5. Copy the brief or the checklist: what you deliver, what the client provides, limits and dates, what is not included, and when it is done.

## How it works

1. Code splits the message into numbered spans with UTF-16 offsets. A client selected by name takes precedence. Gemini reads the message as data, identifies an ambiguous speaker when possible and proposes facts, vague words and relevant decisions.
2. Code verifies exact client quotes, checks quantities and qualifiers, and adds open decisions for the kind of work. Gemini reviews each claim against its quotes and the full client sentences, then suggests readings and questions.
3. Code ranks distinct decisions by impact and effort, adds the open choice and validates the review with `lib/contract.ts`. You decide what to accept.

Each of the two model stages has a shared 20-second timeout. Only 404, 429 and 503 trigger a switch to another model. Each model gets one attempt per stage. A failed first stage gives a local review with zero confirmed items, quoted hints for dates, budgets, quantities, named features and exclusions, and templates. If the second stage fails, every candidate is weak and questions use templates.

Speaker, name, quantity and date detection use heuristics. A single named sender is treated as the client. Ambiguous chats can lose evidence. A real quote can still be misinterpreted. The rate limit is per process.

`npm run test:browser` needs a build first. It uses a local fake Gemini and skips if Chromium is missing (`npx playwright install chromium`).

`npm run try -- Pottery Hindi --max-requests 12` runs selected made-up cases up to three times each. Without names it selects all 12. The default budget is 72 HTTP requests including model switches. Without a key it sends nothing.

Use `--file /tmp/cases.json` to add cases stored outside the checkout. The JSON maps case names to strings or objects with `text`, optional `client` and optional `labels`. Labels can include `confirmed`, `unsupported` and `missing` lists of expected claims or decision keys, and a `firstQuestion` decision key. Matching is case-insensitive. Without an explicit unsupported list, confirmed items outside the expected list count as unsupported. The script prints counts and denominators and writes results to a private temporary directory outside the checkout. Comparisons cover source, item labels and the first question decision.

## Tools and disclosure

- Started from `create-next-app` 16 on 31 Dec 2026. No earlier project code is used.
- Libraries: Next.js, React, Tailwind CSS, Zod, Vitest, Playwright, Prettier, ESLint, TypeScript.
- Fonts: Figtree and Young Serif, under the licences in `app/fonts`.
- AI coding tools: Claude, OpenAI Codex and Google Antigravity help write, test and review the code. The team decides, checks and is responsible for all of it.
