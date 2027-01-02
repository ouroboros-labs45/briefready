# BriefReady

**No quote, no fact.** Paste a client's message and get an editable brief, a deliverables checklist and 3 to 5 questions to send back. Every point is marked Confirmed, Unclear or Missing, and every confirmed point shows the client's exact words.

Live: https://briefready-ten-blond.vercel.app (no login)

Built for the final round of BuildWithBold India 2026 (31 Dec 2026 to 2 Jan 2027).

## Run it

Node.js 22.

```bash
npm install
npm run dev
npm run check          # types, lint and tests
npm run build && npm run test:browser   # walks the whole app in Chromium, at four screen sizes
```

Copy `.env.example` to `.env.local` and set `ADAPTION_API_KEY` and `AI_FIRST=adaption` to use Adaption first, which is how we ran every live test. Set `GEMINI_API_KEY` to use Gemini, as the first service or as the backup. The start screen names only the services that are set up. With neither key, the app uses the local fallback. `GEMINI_MODEL` overrides the first model. Use `GEMINI_TEST_BASE_URL` only for a local fake server with a dummy key.

An AI service may keep message text or use it to improve its products. On Gemini's free tier people may also read it. Leave out private details. The review stays in your browser.

## Try it

1. Paste a client's message, or open one of three examples written by hand: a bakery website, a design email and a Hinglish campus chat.
2. If a chat has several people, choose the client. Other people's lines never count as evidence.
3. Check each quote and approve the claim. Until you do, it reads "Needs your OK" and copies as "To be confirmed (not approved yet)" with the client's quote.
4. Copy the questions for WhatsApp, email or Markdown. Paste the reply, such as `1A 2B`, and approve what it changes. Each round keeps the questions the client actually saw. If an answer landed on the wrong question, use "Change match". "What changed" shows the old and new words with both quotes, ready to copy.
   Or use "Copy client link": the client opens a page with only the questions, taps or types answers, and sends them back as text. You still paste the reply and approve each answer.
5. Copy the brief or the checklist: what you deliver, what the client provides, limits and dates, what is not included, and when it is done. The brief starts with what to settle before quoting, and "Print or save as PDF" gives a clean A4 copy.
6. Later, paste a new message from the client under "Compare a later request". It shows possible changes and additions beside the approved point and its quote. It never changes the brief.

## How it works

```mermaid
flowchart LR
  A[Client message] --> B[Split into numbered sentences]
  B --> C[AI proposes facts with quotes]
  C --> D{Quote found in the client's own lines?}
  D -- no --> X[Rejected]
  D -- yes --> E{Numbers, names, exclusions and corrections agree?}
  E -- no --> U[Unclear]
  E -- yes --> F[AI checks claim against quote]
  F -- not supported --> U
  F -- supported --> G[Confirmed, waits for your OK]
  U --> Q[Ranked questions]
  M[Code lists what nobody mentioned] --> Q
```

1. Code splits the message into numbered spans with UTF-16 offsets. A client selected by name takes precedence. The AI model reads the message as data, identifies an ambiguous speaker when possible and proposes facts, vague words and relevant decisions.
2. Code verifies exact client quotes, checks quantities and qualifiers, and adds open decisions for the kind of work. The model reviews each claim against its quotes and the full client sentences, then suggests readings and questions.
3. Code ranks distinct decisions by impact and effort, adds the open choice and validates the review with `lib/contract.ts`. You decide what to accept.
4. When confirmed work looks too big for a short deadline or a small rupee budget, Review shows both quotes and asks what should come first. This idea came from Minhaj's branch (`feat/unified-briefready`) and was rebuilt here.

Each of the two model stages has a shared 20-second limit. A model gets 5 seconds when a backup can follow, and the last one gets up to 10, so a silent model does not hold up the review for long. 404, 429 and 503 trigger a switch to the next model. Adaption also switches on 500, 502 and 504. Any other refusal skips to the other service, if it has a key. Each model gets one attempt per stage. A failed first stage gives a local review with zero confirmed items, quoted hints for dates, budgets, quantities, named features and exclusions, and templates. If the second stage fails, every candidate is weak and questions use templates.

Speaker, name, quantity and date detection use heuristics. A single named sender is treated as the client. Ambiguous chats can lose evidence. A real quote can still be misinterpreted. The rate limit is per process and uses the last forwarded address, so it expects one trusted proxy in front. Identical messages sent at the same moment share one review. Finished reviews are not kept.

`npm run test:browser` needs a build first. It uses a local fake Gemini and skips if Chromium is missing (`npx playwright install chromium`).

`npm run try -- Pottery Hindi --max-requests 12` runs selected made-up cases up to three times each. Without names it selects all 12. The default budget is 72 HTTP requests including model switches. Add `--interval-ms 3000` to stay under 25 requests a minute, and `--only-file` to skip the built-in cases. Without a key it sends nothing.

Use `--file /tmp/cases.json` to add cases stored outside the checkout. The JSON maps case names to strings or objects with `text`, optional `client` and optional `labels`. Labels can include `confirmed`, `unsupported` and `missing` lists of expected claims or decision keys, and a `firstQuestion` decision key. Matching is case-insensitive. Without an explicit unsupported list, confirmed items outside the expected list count as unsupported. The script prints counts and denominators and writes results to a private temporary directory outside the checkout. Comparisons cover source, item labels and the first question decision.

## Where things are

| Path                                                              | Job                                                                                 |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `lib/contract.ts`                                                 | The rules a review must meet. A quote that is not in the client's words fails here. |
| `lib/split.ts`                                                    | Sentences, chat speakers, email headings                                            |
| `lib/server/check.ts`, `claims.ts`, `details.ts`, `qualifiers.ts` | Checks on every proposed fact                                                       |
| `lib/server/read.ts`, `second.ts`, `model.ts`                     | The two AI stages, and switching between services                                   |
| `lib/server/rank.ts`, `fallback.ts`                               | Open decisions, question order, reviews without AI                                  |
| `lib/state.ts`, `lib/output.ts`, `app/`                           | Approval, reply rounds, copied text, screens                                        |
| `lib/link.ts`, `app/answer/`, `lib/later.ts`                      | Client answer link, comparing a later message                                       |
| `tests/`                                                          | Unit tests and browser walks                                                        |

## Privacy

A client link holds the round number, the questions and their choices, and nothing else from the brief. They sit after the `#`, which browsers do not send to the server. The questions can quote the client's own words, and anyone with the link can read them.

There is no account and no database. The server passes the message to the AI service that is set up (Adaption first in the setup we deploy, Gemini only if its key is added) and does not store or log its text. We have not been able to confirm how Adaption keeps or uses the text. Your draft and review stay in this browser's local storage until you choose Delete. Masking of emails and phone numbers is on by default and runs in the browser before sending. It does not hide names or addresses.

## Accessibility

Browser tests cover screen sizes from 360 to 1280 pixels, focus and labels. Status is always written in words as well as colour. We have not tested on real phones, with a real screen reader, or in Safari or Firefox.

## Known limits

- Clear facts can stay Unclear, most often in Hindi and Hinglish and when the client changes the plan. See the scores below.
- "Compare a later request" matches words in code, without AI. It marks possible changes and additions, leaves the rest as "Check manually", and can miss a change said in other words.
- Lean and Ambitious rows that drop a stated need or add excluded work are removed by code. The check compares words, so it can also remove a fair suggestion.
- About 12 reviews a minute for everyone together, because the AI service allows 25 requests a minute and a review uses two. After that, people get the standard questions.
- The client link is not tested in Safari. Very old browsers cannot open it and say so.
- The clash warning covers only clear cases, such as an app by tomorrow. It skips calendar dates, because we don't know when the message was written, and it needs the AI.
- When the quote is in Hindi or Hinglish, code cannot match English scope words such as "gallery" against it. The second AI check guards those claims.
- Later corrections are caught when they change a number or a day and use words such as "actually" or "instead". Cancelled work is set aside only when the AI also reports it. Otherwise both lines stay, marked Unclear. Other changes of mind depend on the AI.
- Quoted or forwarded text is left out when the message also has the client's own request. If the whole message is a forward, it is read as the client's. Forwards without clear marks can be misread.
- Without AI, nothing is confirmed. You get the client's details as quotes, and standard questions.
- It can ask how many pieces you need when the message already shows it, if the list is longer than a pair such as "a logo and a two sided flyer".
- Two different totals in one message ("Budget is Rs 12000. Budget is Rs 18000.", or 3 posters and then 5 in total) are shown as Unclear with both quotes. Code catches this only when each is stated plainly in its own sentence.
- A long message without punctuation is cut between the facts the AI quotes, and a doubt counts only where it stands. When it is not clear which fact a doubt belongs to, those facts stay together and stay Unclear.
- Another person's idea ("my sister thinks we should add a blog") stays open until the client decides, but only common English phrasings are caught by code.
- It reads text only. Paste what matters from images, voice notes or PDFs.

## Real AI runs so far

On 1 January 2027 we ran 16 messages through Adaption's `qwen4-35b-a3b`, including Hindi, Hinglish and a group chat where the client changes the page count. All 16 got an AI review, with a median time of 3.5 seconds. We then ran six of the harder ones three times each: all 18 got a review, and one failed call was covered by the second model. Wording and a few open points changed between runs. We wrote these messages ourselves and fixed the code against them, so they show that the app works, not how accurate it is on messages it has not seen. Gemini has not been run live yet.

### Messages the code had not seen

An AI agent that never opened this code wrote four sets of 20 made-up client messages, each with the facts a careful reader should find. Labels were locked before each run. Each message ran once. Our lead AI agent compared the answers with the labels, so no person has scored them yet.

|                                  | Set 1, first version     | Set 2, after fixes       | Set 3, near-final        | Set 4, this version      |
| -------------------------------- | ------------------------ | ------------------------ | ------------------------ | ------------------------ |
| Got an AI review                 | 20 of 20                 | 20 of 20                 | 20 of 20                 | 20 of 20                 |
| Expected facts marked Confirmed  | 46 of 56, 2 more in part | 54 of 64, 4 more in part | 58 of 82, 3 more in part | 71 of 82, 4 more in part |
| Confirmed points that were wrong | 7 of 79                  | 3 of 76                  | 0 of 79                  | 0 of 84                  |
| Median time                      | 4.0 s                    | 3.7 s                    | 2.1 s                    | 2.8 s                    |

The sets hold different messages, so the columns are not a strict before and after. In set 1 most errors were questions read as decisions, such as "Could you do this for 1.5 lakh?". In set 2 the app read "the full video is 1 hour" as a video to make, showed another person's pasted price as a budget point, and took a signature as a fact. We fixed the last two and some clear requests that stayed Unclear.

In set 3 nothing wrong was Confirmed, and none of the 22 claims the labels said must never be Confirmed was. But 21 expected facts were not Confirmed, a lower share found than in set 2. In the 10 English messages it found 36 of 43. In the 10 Hindi, Hinglish, Tamil-English and Bengali-English messages it found 22 of 39. The worst was a Hinglish chat where the client changes the plan: 0 of 5. Clear lines such as "actually make it 6 posts" and "har reel tees second ki ho" stayed Unclear, so the user has to settle them by hand. After this run (commit `324e5ee`) we changed only how questions are chosen, not how facts are found.

Set 4 ran once on this version and once, side by side, on an experiment meant to find more facts in Hindi, Hinglish and changed plans. We had agreed to use the experiment only if it found clearly more and got no more wrong. It found 75 of 82, 37 of 40 outside English against 33 of 40 here, but it Confirmed one wrong point: a coffee shop "called Namma coffee kadai", where "namma" only means "our". So we did not use it. Scoring was done with the version names hidden.

Sets 3 and 4 tested the same fact code, and the sets differ in difficulty. Together: 129 of 164 facts found and 0 of 163 Confirmed points wrong. In English 74 of 85 were found, in the other messages 55 of 79.

These are not real client messages.

## Changed since our Round 1 plan

- We planned for Gemini. The setup we deploy uses Adaption first, with open models (`qwen4-35b-a3b`, then `gemma-4-31b-it`), because event credits covered it. Gemini is an optional backup and has not been run live. The start screen names the services in use and warns against pasting private details.
- One second call checks support and suggests both readings and questions. Separate calls would use up request limits sooner.

## Next

1. Results on more real client messages, including the misses
2. Rate limits shared between servers
3. Client answers that arrive without pasting

## Tools and disclosure

- Started from `create-next-app` 16 on 31 Dec 2026. No earlier project code is used.
- Libraries: Next.js, React, Tailwind CSS, Zod, Vitest, Playwright, Prettier, ESLint, TypeScript.
- Services: the Adaption API (credits given to event participants), and the Google Gemini API as an optional backup.
- Fonts: Figtree and Young Serif, under the licences in `app/fonts`.
- AI coding tools: Claude, OpenAI Codex and Google Antigravity help write, test and review the code. The team decides, checks and is responsible for all of it.
