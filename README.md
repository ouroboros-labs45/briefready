# BriefReady

**No quote, no fact.** Paste a client's message and get an editable brief, a deliverables checklist and 3 to 5 questions to send back. Every point is marked Confirmed, Unclear or Missing, and every confirmed point shows the client's exact words.

In progress for BuildWithBold India 2026, Round 2 (31 Dec 2026 to 4 Jan 2027).

## Run it

Node.js 22.

```bash
npm install
npm run dev
npm run check          # types, lint and tests
npm run build && npm run test:browser   # walks the whole app in Chromium, at four screen sizes
```

The bakery example works without a key. Reading your own messages needs the engine, which is not connected yet.

## How it fits together

`lib/contract.ts` is the agreement between the engine and the screens. It refuses a review if a quote is not in the client's text, or if an open item states a fact.

## Tools and disclosure

- Started from `create-next-app` 16 on 31 Dec 2026. No earlier project code is used.
- Libraries: Next.js, React, Tailwind CSS, Zod, Vitest, Playwright, Prettier, ESLint, TypeScript.
- Fonts: Figtree and Young Serif, under the licences in `app/fonts`.
- AI coding tools: Claude, OpenAI Codex and Google Antigravity help write, test and review the code. The team decides, checks and is responsible for all of it.
