import { chromium } from "playwright";
import { existsSync, globSync } from "node:fs";
import { homedir } from "node:os";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";

const executablePath = [
  process.env.CHROMIUM_PATH,
  chromium.executablePath(),
  ...globSync(homedir() + "/.cache/ms-playwright/chromium-*/chrome-*/chrome"),
  "/usr/bin/chromium",
].find((path) => path && existsSync(path));
if (!executablePath) {
  console.log("Skipping engine browser tests. Chromium was not found.");
  process.exit(0);
}

const message =
  "We need a modern website for our pottery studio. I will send the logo.";
const responses = [
  {
    client: "",
    website: true,
    relevant: ["content", "goal", "pages", "features", "style", "deadline"],
    facts: [
      {
        section: "responsibilities",
        topic: "Logo",
        decision: "content",
        spanId: "S2",
        quote: "I will send the logo",
        claim: "The client will send the logo",
      },
    ],
    unclear: [
      {
        section: "constraints",
        topic: "Style",
        decision: "style",
        spanId: "S1",
        quote: "modern",
      },
    ],
    vague: [
      { topic: "Style", decision: "style", spanId: "S1", quote: "modern" },
    ],
  },
  {
    checks: [{ id: "content", support: "supported" }],
    readings: [
      { id: "goal", floor: "Show the studio", ceiling: "Book workshops" },
    ],
    questions: [
      {
        id: "goal",
        question: "What should visitors do?",
        choices: ["Find the studio", "Book a workshop"],
      },
    ],
  },
  {
    client: "",
    website: false,
    relevant: ["deliverable", "deadline"],
    facts: [
      {
        section: "project",
        topic: "Work",
        decision: "deliverable",
        spanId: "S1",
        quote: "Build a mobile app",
        claim: "Build a mobile app",
      },
    ],
    unclear: [
      {
        section: "dates",
        topic: "Deadline",
        decision: "deadline",
        spanId: "S2",
        quote: "Can you do it by tomorrow?",
      },
    ],
    vague: [],
  },
  { checks: [], readings: [], questions: [] },
];
let calls = 0;
const server = createServer(async (req, res) => {
  for await (const chunk of req) void chunk;
  const result = responses[calls++];
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(
    JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify(result) }] } }],
    }),
  );
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const base = "http://127.0.0.1:" + server.address().port;
let browser;
try {
  browser = await chromium.launch({ executablePath });
  for (const model of [false, true]) {
    const port = model ? 3419 : 3418;
    const url = "http://127.0.0.1:" + port;
    const app = spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "-H",
        "127.0.0.1",
        "-p",
        String(port),
      ],
      {
        stdio: "inherit",
        env: {
          ...process.env,
          ADAPTION_API_KEY: "",
          GEMINI_API_KEY: model ? "fake" : "",
          GEMINI_TEST_BASE_URL: base,
        },
      },
    );
    try {
      for (let i = 0; i < 100; i++) {
        if (app.exitCode !== null) throw Error("Next exited");
        if (
          await fetch(url).then(
            (r) => r.ok,
            () => false,
          )
        )
          break;
        await delay(100);
      }
      const page = await browser.newPage();
      page.setDefaultTimeout(10000);
      await page.goto(url);
      await page
        .getByText(
          model ? /^Google’s Gemini reads/ : /^No AI service is set up/,
        )
        .first()
        .waitFor();
      assert.equal(await page.getByText(/Adaption/).count(), 0);
      await page.locator("textarea").fill(message);
      const pending = page.waitForResponse((r) =>
        r.url().endsWith("/api/review"),
      );
      await page.getByRole("button", { name: "Review request" }).click();
      const result = await (await pending).json();
      assert.equal(result.source, model ? "model" : "fallback");
      await page.getByRole("button", { name: "Go to brief" }).waitFor();
      if (model) {
        await page
          .getByText("The client will send the logo", { exact: true })
          .first()
          .waitFor();
        await page
          .locator("blockquote")
          .filter({ hasText: "I will send the logo" })
          .first()
          .waitFor();
      } else
        await page
          .getByText("Nothing is confirmed yet.", { exact: false })
          .waitFor();
      await page
        .getByRole("button", { name: "Questions", exact: true })
        .click();
      // The preview is closed by default; open it to read what the client gets.
      await page.getByText("See what the client gets").click();
      await page
        .getByText("Something else / not sure", { exact: false })
        .first()
        .waitFor();
      if (model)
        await page
          .getByText("What should visitors do?", { exact: false })
          .first()
          .waitFor();
      assert.equal(calls, model ? 2 : 0);
      console.log(
        result.source,
        result.items.length,
        "items",
        result.questions.length,
        "questions",
        calls,
        "model requests",
      );
      await page.close();
      if (model) {
        const phone = await browser.newPage({
          viewport: { width: 390, height: 844 },
        });
        await phone.goto(url);
        await phone
          .getByLabel("Client message")
          .fill("Build a mobile app. Can you do it by tomorrow?");
        await phone.getByRole("button", { name: "Review request" }).click();
        const notice = phone.getByRole("region", { name: "These may clash" });
        await notice.waitFor();
        assert.deepEqual(await notice.locator("blockquote").allTextContents(), [
          "“Build a mobile app”",
          "“Can you do it by tomorrow?”",
        ]);
        for (const width of [360, 390, 1280]) {
          await phone.setViewportSize({ width, height: 844 });
          assert.ok(
            await phone.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          );
        }
        await phone.setViewportSize({ width: 390, height: 844 });
        await phone.locator("#entry-conflict").getByText("Delete").click();
        await notice.waitFor({ state: "hidden" });
        await phone.getByRole("button", { name: "Undo" }).click();
        await notice.waitFor();
        await phone
          .getByRole("button", { name: "Questions", exact: true })
          .click();
        await phone.evaluate(() =>
          Object.defineProperty(navigator.clipboard, "writeText", {
            value: () => Promise.reject(Error("Blocked")),
          }),
        );
        await phone.getByRole("button", { name: "Copy questions" }).click();
        const box = phone.getByLabel("Text to copy");
        assert.match(await box.inputValue(), /^\*1\. “tomorrow” looks tight/);
        await phone.close();
        console.log("PASS 390px conflict notice, undo and manual copy");
      }
    } finally {
      app.kill();
    }
  }
} finally {
  await browser?.close();
  server.close();
}
