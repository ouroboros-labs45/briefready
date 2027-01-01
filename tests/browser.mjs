import { chromium } from "playwright";
import assert from "node:assert/strict";
import { existsSync, globSync, mkdirSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { homedir } from "node:os";
const executablePath = [
  process.env.CHROMIUM_PATH,
  chromium.executablePath(),
  ...globSync(homedir() + "/.cache/ms-playwright/chromium-*/chrome-*/chrome"),
  "/usr/bin/chromium",
].find((path) => path && existsSync(path));
if (!executablePath) {
  console.log(
    "Skipping browser tests. Chromium was not found. Set CHROMIUM_PATH or install Playwright Chromium.",
  );
  process.exit(0);
}
const shots = process.env.BRIEFREADY_SHOTS ?? "/tmp/briefready-shots4";
mkdirSync(shots, { recursive: true });
const probe = createServer().listen(0, "127.0.0.1");
await once(probe, "listening");
const port = probe.address().port;
probe.close();
const url = "http://127.0.0.1:" + port;
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "-H",
    "127.0.0.1",
    "-p",
    String(port),
  ],
  { stdio: "inherit" },
);
let browser;
const errors = [];
async function test(name, fn) {
  if (process.env.BRIEFREADY_CASE && !name.match(process.env.BRIEFREADY_CASE))
    return;
  try {
    await fn();
    console.log("PASS", name);
  } catch (e) {
    errors.push(name);
    console.error("FAIL", name, e.message.slice(0, 1100));
  }
}
async function page(width = 390, context) {
  const opts = {
    viewport: { width, height: 900 },
    permissions: ["clipboard-read", "clipboard-write"],
  };
  const p = await (context ?? (await browser.newContext(opts))).newPage();
  p.setDefaultTimeout(4500);
  p.on("pageerror", (e) => errors.push(e.message));
  return p;
}
const button = (p, name) =>
  p.getByRole("button", { name, exact: true }).first();
const click = (p, name) => button(p, name).click();
const reply = (p) => p.getByLabel("Paste their answer");
const item = (p, id) => p.locator("#entry-" + id);
const edit = (p, id) =>
  item(p, id).getByRole("button", { name: "Edit" }).click();
const copy = async (p, tab) => {
  await click(p, "Copy " + tab.toLowerCase());
  await p
    .getByText(/copied$/)
    .first()
    .waitFor();
  return p.evaluate(() => navigator.clipboard.readText());
};
const shot = async (p, name) => {
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    "overflow " + name,
  );
  await p.screenshot({ path: shots + "/" + name + ".png" });
};
async function bakery(p) {
  await p.goto(url);
  await click(p, "Try the bakery example");
  await item(p, "phones").waitFor();
}
async function path(width) {
  const p = await page(width);
  await p.goto(url);
  await shot(p, width + "-start");
  await click(p, "Try the bakery example");
  await shot(p, width + "-review");
  await edit(p, "style");
  await p.getByLabel("Label", { exact: true }).selectOption("confirmed");
  await p.getByLabel("Wording").fill("Modern design");
  await p.getByLabel("Exact client quote").fill("modern");
  await click(p, "Save item");
  await click(p, "Approve all");
  await item(p, "style").getByText("Approve", { exact: true }).click();
  await click(p, "Go to brief");
  await click(p, "Questions");
  await click(p, "Edit question");
  await p.getByLabel("Question 1").fill("What should the bakery site do?");
  await click(p, "Save question");
  for (const format of ["WhatsApp", "Email", "Markdown"]) {
    await p.getByLabel("Copy format").selectOption(format);
    assert.ok(
      (await copy(p, "Questions")).includes("What should the bakery site do?"),
    );
  }
  await shot(p, width + "-Questions");
  await reply(p).fill("1A, 2B, 3A");
  for (let i = 0; i < 3; i++) await click(p, "Approve answer");
  await shot(p, width + "-answers");
  await p.getByText("All questions are settled.").waitFor();
  for (const tab of ["Brief", "Checklist"]) {
    await click(p, tab);
    for (const format of ["WhatsApp", "Email", "Markdown"]) {
      await p.getByLabel("Copy format").selectOption(format);
      const value = await copy(p, tab);
      assert.ok(value.includes("Client answered: “I will”"));
      assert.ok(!value.includes("Late content"));
    }
    await shot(p, width + "-" + tab);
  }
  await p.reload();
  await click(p, "Brief");
  await p.getByText("Reply: “1A”").waitFor();
  await p.close();
}
async function roundTwo(width) {
  const p = await page(width);
  try {
    await p.goto(url);
    await p.getByText("No quote, no fact.").waitFor();
    await p
      .getByLabel("Client message")
      .fill("Asha: bhai site jaldi chahiye.\nJai: Friday?");
    await p.getByText("Who is the client?").waitFor();
    await p.getByRole("radio", { name: "Asha" }).check();
    await p
      .getByLabel("Client message")
      .fill("Asha: bhai site jaldi chahiye.\nVik: Friday?");
    assert.equal(
      await p.getByRole("radio", { name: "Asha" }).isChecked(),
      false,
    );
    await p.getByRole("radio", { name: "Asha" }).check();
    await p.route("**/api/review", async (route) => {
      const { text, client } = route.request().postDataJSON();
      assert.equal(client, "Asha");
      const start = text.indexOf("bhai"),
        end = text.indexOf("\n");
      await route.fulfill({
        json: {
          version: 1,
          text,
          source: "fallback",
          spans: [
            { id: "S1", start, end, speaker: "client" },
            {
              id: "S2",
              start: text.indexOf("Friday"),
              end: text.length,
              speaker: "builder",
            },
          ],
          items: [
            {
              id: "deadline",
              section: "dates",
              topic: "Deadline",
              label: "missing",
              claim: null,
              quotes: [],
              support: "unchecked",
              readings: { floor: "This week", ceiling: "Next week" },
            },
          ],
          vague: [],
          questions: [],
        },
      });
    });
    await click(p, "Review request");
    await p
      .getByText("Our AI isn’t available right now.", { exact: false })
      .waitFor();
    await shot(p, width + "-fallback");
    await click(p, "See an example");
    await click(p, "Try the design example");
    await p.getByText("Example, written by hand").waitFor();
    await shot(p, width + "-design");
    assert.ok(
      await p
        .locator(".sentence")
        .nth(1)
        .evaluate((el) => {
          const last = el.lastElementChild;
          const quote = el.querySelector("mark");
          return (
            !quote ||
            last.getBoundingClientRect().top <
              quote.getBoundingClientRect().bottom
          );
        }),
      "Orphaned punctuation",
    );
    await click(p, "Back to my message");
    await p.getByLabel("Client message").waitFor();
    assert.ok(
      (await p.getByLabel("Client message").inputValue()).includes("bhai"),
    );
    await click(p, "Try the campus example");
    await p.locator(".builder").first().waitFor();
    await shot(p, width + "-campus");
    await click(p, "Questions");
    await p.getByText("Example, written by hand").waitFor();
    await click(p, "Brief");
    await p.getByText("Example, written by hand").waitFor();
    await click(p, "Checklist");
    await p.getByText("Example, written by hand").waitFor();
    await click(p, "Back to my message");
    await p.reload();
    await p.getByLabel("Client message").waitFor();
    assert.ok(
      (await p.getByLabel("Client message").inputValue()).includes("bhai"),
    );
    await p.getByRole("radio", { name: "Asha" }).check();
    await click(p, "Review request");
    await p.getByText("Common options", { exact: false }).waitFor();
    await p.getByRole("button", { name: "S1", exact: true }).click();
    await click(p, "Add as confirmed");
    await p.getByText("Added by you").waitFor();
    await click(p, "Try again");
    await click(p, "Try the bakery example");
    await p.getByText("2 confirmed").waitFor();
    await click(p, "Questions");
    await copy(p, "Questions");
    await reply(p).fill("1A");
    await click(p, "Approve answer");
    await copy(p, "Questions");
    await p.getByLabel("Reply round").selectOption("1");
    await reply(p).fill("1B");
    p.once("dialog", (d) => d.dismiss());
    await click(p, "Use reply");
    p.once("dialog", (d) => d.accept());
    await click(p, "Use reply");
    await p.reload();
    await click(p, "Questions");
    await p.getByText("What changed").waitFor();
    await shot(p, width + "-rounds");
    await click(p, "Brief");
    const latest = await copy(p, "Brief");
    assert.ok(latest.includes("1B") && !latest.includes("1A"));
    await p.evaluate(() =>
      Object.defineProperty(navigator.clipboard, "writeText", {
        value: () => Promise.reject(new Error("Blocked")),
      }),
    );
    await click(p, "Copy brief");
    const box = p.getByLabel("Text to copy");
    await box.waitFor();
    assert.ok(
      await box.evaluate(
        (el) =>
          el.selectionStart === 0 &&
          el.selectionEnd === el.value.length &&
          el.value.length > 0,
      ),
    );
    await shot(p, width + "-clipboard");
  } finally {
    await p.close();
  }
}
async function review(n, fn) {
  await test("Report " + n, async () => {
    const p = await page();
    try {
      await bakery(p);
      await fn(p);
    } finally {
      await p.close();
    }
  });
}
async function fixture(p, fallback = false) {
  const lines = [
    "Namaste, mithai shop ke liye ek simple website chahiye.",
    "Please send the logo.",
    "हिंदी में भी मेन्यू चाहिए।",
    "Can you share your budget?",
    ...Array.from(
      { length: 11 },
      (_, n) => "Line " + n + " mein mobile par menu dikhana hai.",
    ),
  ];
  await p.route("**/api/review", async (route) => {
    const { text } = route.request().postDataJSON();
    const spans = lines.map((line, n) => ({
      id: "S" + (n + 1),
      start: text.indexOf(line),
      end: text.indexOf(line) + line.length,
      speaker: [1, 3].includes(n) ? "builder" : "client",
    }));
    const quote = (word) => ({
      spanId: "S1",
      text: word,
      start: text.indexOf(word),
      end: text.indexOf(word) + word.length,
    });
    const item = {
      id: "site",
      section: "project",
      topic: "Site",
      claim: "Website",
      label: "confirmed",
      quotes: [quote("mithai shop ke liye ek simple website")],
      support: "ok",
      readings: null,
    };
    await route.fulfill({
      json: {
        version: 1,
        text,
        source: fallback ? "fallback" : "model",
        spans,
        items: fallback
          ? [{ ...item, claim: null, quotes: [], label: "missing" }]
          : [item],
        vague: fallback ? [] : [{ quote: quote("simple"), itemId: "site" }],
        questions: [],
      },
    });
  });
  await p.goto(url);
  await p.getByLabel("Client message").fill(lines.join("\n"));
  await click(p, "Review request");
  await item(p, "site").waitFor();
}
try {
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw Error("Build first with npm run build");
    if (
      await fetch(url)
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await delay(100);
  }
  browser = await chromium.launch({ executablePath });
  await test("Pasting over an old reply starts on the newest round", async () => {
    const p = await page();
    const round = p.getByLabel("Reply round");
    const paste = async (text) => {
      await p.evaluate((text) => navigator.clipboard.writeText(text), text);
      await reply(p).press("ControlOrMeta+a");
      await reply(p).press("ControlOrMeta+v");
      assert.equal(await reply(p).inputValue(), text);
    };
    try {
      await bakery(p);
      await click(p, "Questions");
      await copy(p, "Questions");
      await reply(p).fill("1A, 2 whenever");
      await click(p, "Approve answer");
      await copy(p, "Questions");
      assert.equal(await round.inputValue(), "1");
      await reply(p).press("End");
      await reply(p).press("Backspace");
      assert.equal(await round.inputValue(), "1");
      await reply(p).press("r");
      await paste("1B");
      assert.equal(await round.inputValue(), "2");
      await p
        .locator(".reply article")
        .getByText(/In 2 to 3 weeks/)
        .waitFor();
      await reply(p).press("ControlOrMeta+z");
      assert.equal(await reply(p).inputValue(), "1A, 2 whenever");
      assert.equal(await round.inputValue(), "1");
      await reply(p).press("ControlOrMeta+Shift+z");
      assert.equal(await reply(p).inputValue(), "1B");
      assert.equal(await round.inputValue(), "2");
    } finally {
      await p.close();
    }
  });
  await test("Phone rounds and history", async () => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const p = await page(390, context);
    const tap = (name) => button(p, name).tap();
    const round = p.getByLabel("Reply round");
    const jump = async () => {
      await p.getByText("Got a reply?").tap();
      assert.ok(await reply(p).evaluate((el) => el === document.activeElement));
    };
    try {
      await p.goto(url);
      await tap("Try the bakery example");
      await tap("Questions");
      await tap("Copy questions");
      await p.getByText("WhatsApp copied").waitFor();
      await jump();
      await reply(p).fill("1A");
      await tap("Approve answer");
      await tap("Copy questions");
      await p.getByText("WhatsApp copied").waitFor();
      await shot(p, "phone-round");
      assert.equal(await round.inputValue(), "2");
      assert.equal(await reply(p).inputValue(), "");
      await p.reload();
      await jump();
      await reply(p).fill("1B");
      await p
        .locator(".reply article")
        .getByText(/In 2 to 3 weeks/)
        .waitFor();
      await shot(p, "phone-deadline");
      await round.selectOption("1");
      await p.reload();
      await p
        .locator(".reply article")
        .getByText(/Take orders online/)
        .waitFor();
      await jump();
      await shot(p, "phone-correction");
      await tap("Copy questions");
      await p.getByText("WhatsApp copied").waitFor();
      assert.equal(await round.inputValue(), "1");
      await p.getByRole("button", { name: "Match to round 2" }).tap();
      await p
        .locator(".reply article")
        .getByText(/In 2 to 3 weeks/)
        .waitFor();
      await reply(p).fill("1B, 2A");
      await tap("Approve answer");
      await tap("Copy questions");
      await p.getByText("WhatsApp copied").waitFor();
      await p.reload();
      assert.equal(await round.inputValue(), "2");
      assert.equal(await reply(p).inputValue(), "1B, 2A");
      await jump();
      await shot(p, "phone-pending");
      await p.getByRole("button", { name: "Match to round 3" }).tap();
      await reply(p).fill("1A");
      await p
        .locator(".reply article")
        .getByText(/I will/)
        .waitFor();
      await jump();
      await p.evaluate(() => scrollTo(0, 80));
      const y = await p.evaluate(() => scrollY);
      await tap("Brief");
      await tap("Checklist");
      await p.reload();
      await p
        .getByRole("heading", { name: "Checklist", exact: true })
        .waitFor();
      await p.goBack();
      await p.getByRole("heading", { name: "Brief", exact: true }).waitFor();
      await p.goBack();
      await reply(p).waitFor();
      await delay(250);
      await shot(p, "phone-back");
      const restored = await p.evaluate(() => scrollY);
      assert.ok(
        Math.abs(restored - y) < 10,
        "Expected scroll " + y + " got " + restored,
      );
      await p.goBack();
      await button(p, "Go to brief").waitFor();
      await p.goBack();
      await p.getByLabel("Client message").waitFor();
      await p.goForward();
      await button(p, "Go to brief").waitFor();
      await tap("Questions");
      await jump();
      await reply(p).fill("1A");
      await p
        .locator(".reply article")
        .getByText(/I will/)
        .waitFor();
      await tap("Review");
      await item(p, "project").getByRole("button", { name: "Edit" }).tap();
      await p.getByLabel("Label", { exact: true }).selectOption("decision");
      await p.getByLabel("Wording").fill("The client cancelled the reel");
      await tap("Save item");
      await tap("Checklist");
      const cancellation = p.getByText(/The client cancelled the reel/);
      await cancellation.scrollIntoViewIfNeeded();
      await shot(p, "phone-cancelled");
      assert.ok(
        (await p.locator("main").innerText())
          .split("Not included")[1]
          .includes("The client cancelled the reel"),
      );
    } finally {
      await context.close();
    }
  });
  await test("Phone first copy after approval", async () => {
    const p = await page();
    try {
      await bakery(p);
      await click(p, "Questions");
      await reply(p).fill("1A");
      await click(p, "Approve answer");
      await copy(p, "Questions");
      await p.reload();
      assert.equal(await reply(p).inputValue(), "");
      await reply(p).fill("1B");
      await p
        .locator(".reply article")
        .getByText(/In 2 to 3 weeks/)
        .waitFor();
    } finally {
      await p.close();
    }
  });
  await test("Phone back and reload", async () => {
    const p = await page();
    try {
      await bakery(p);
      await click(p, "Questions");
      await p.getByText("Got a reply?").click();
      await reply(p).fill("1A");
      await click(p, "Brief");
      await p.goBack();
      await reply(p).waitFor();
      await p.reload();
      await reply(p).waitFor();
      assert.equal(await reply(p).inputValue(), "1A");
      assert.ok(!p.url().includes("1A"));
    } finally {
      await p.close();
    }
  });
  await test("Phone paste before the page is ready", async () => {
    const p = await page();
    try {
      await p.route("**/*.js*", async (route) => {
        await delay(500);
        await route.continue();
      });
      await p.goto(url, { waitUntil: "commit" });
      const box = p.getByLabel("Client message");
      await box.fill("need logo urgent");
      await p.locator(".compose .primary:enabled, .primary:enabled").waitFor();
      assert.equal(await box.inputValue(), "need logo urgent");
      await click(p, "Review request");
      await p.getByRole("heading", { name: "Review", exact: true }).waitFor();
    } finally {
      await p.close();
    }
  });
  await test("Phone wait", async () => {
    const p = await page();
    try {
      await p.route("**/api/review", async (route) => {
        await delay(4800);
        await route.fulfill({ status: 503 });
      });
      await p.goto(url);
      await p.getByLabel("Client message").fill("need logo urgent");
      await click(p, "Review request");
      const wait = p.getByText("Still reviewing your message.");
      assert.equal(await wait.count(), 0);
      await wait.waitFor();
      await shot(p, "phone-wait");
      await button(p, "Try again").waitFor();
      assert.equal(await wait.count(), 0);
    } finally {
      await p.close();
    }
  });
  for (const format of ["WhatsApp", "Email", "Markdown"])
    await review("manual " + format, async (p) => {
      await click(p, "Questions");
      await p.getByLabel("Copy format").selectOption(format);
      await p.evaluate(() =>
        Object.defineProperty(navigator.clipboard, "writeText", {
          value: () => Promise.reject(Error("Blocked")),
        }),
      );
      await click(p, "Copy questions");
      const box = p.getByLabel("Text to copy");
      await box.waitFor();
      const text = await box.inputValue();
      const rounds = () =>
        p.evaluate(
          () =>
            JSON.parse(localStorage.getItem("briefready.v1")).rounds?.length ??
            0,
        );
      assert.equal(await rounds(), 0);
      await shot(p, "390-manual-" + format);
      await box.press("Control+c");
      assert.equal(
        await p.evaluate(() => navigator.clipboard.readText()),
        text,
      );
      assert.equal(await rounds(), 1);
      await click(p, "Copy questions");
      await box.waitFor();
      await box.press("Control+c");
      assert.equal(await rounds(), 1);
      await click(p, "Edit question");
      await p.getByLabel("Question 1").fill("Which paper stock?");
      await p.getByLabel("Option A").fill("Glossy paper");
      await click(p, "Save question");
      await p.reload();
      await reply(p).fill("1A");
      await p
        .locator(".reply article")
        .getByText("Show the menu and opening hours", { exact: false })
        .waitFor();
    });
  await test("Poster quantity", async () => {
    const p = await page();
    try {
      await p.goto(url);
      await p.getByLabel("Client message").fill("Need a poster.");
      await click(p, "Review request");
      await click(p, "Questions");
      await copy(p, "Questions");
      await reply(p).fill("2 by Friday");
      await p.getByText("Unmatched · 2 by Friday").waitFor();
      await shot(p, "390-quantity");
      await p.getByLabel("Choose a question").selectOption({ index: 2 });
      await click(p, "Approve answer");
      await p.reload();
      await p
        .locator(".reply article")
        .getByText("2 by Friday", { exact: false })
        .first()
        .waitFor();
    } finally {
      await p.close();
    }
  });
  await review("editor history", async (p) => {
    await click(p, "Questions");
    await click(p, "Brief");
    await p.goBack();
    await reply(p).waitFor();
    const field = p.getByLabel("Question 1");
    const editQuestion = () => click(p, "Edit question");
    const dialogs = [];
    let leave = false;
    p.on("dialog", (d) => {
      dialogs.push(d.message());
      return leave ? d.accept() : d.dismiss();
    });
    await editQuestion();
    await p.goBack();
    await button(p, "Go to brief").waitFor();
    assert.equal(dialogs.length, 0);
    await p.goForward();
    await editQuestion();
    await field.fill("Which paper stock?");
    await p.evaluate(() => scrollTo(0, 100));
    const y = await p.evaluate(() => scrollY);
    for (const direction of ["goBack", "goForward"]) {
      await p[direction]();
      await p.waitForFunction(() => history.state.briefTab === "Questions");
      assert.equal(
        dialogs.pop(),
        "Leave this editor and discard your unsaved changes?",
      );
      assert.equal(await field.inputValue(), "Which paper stock?");
      assert.equal(await p.evaluate(() => scrollY), y);
    }
    await shot(p, "390-editor");
    leave = true;
    await p.goForward();
    await p.getByRole("heading", { name: "Brief", exact: true }).waitFor();
    await p.goBack();
    await reply(p).waitFor();
    assert.equal(await field.count(), 0);
    await editQuestion();
    await field.fill("Changed");
    await p.goBack();
    await button(p, "Go to brief").waitFor();
    assert.equal(dialogs.length, 2);
  });
  await review("deadline", async (p) => {
    await click(p, "Questions");
    await click(p, "Remove");
    await copy(p, "Questions");
    for (const text of ["1 by Friday", "Q1 by Friday", "1. by Friday"]) {
      await reply(p).fill(text);
      await button(p, "Approve answer").waitFor();
    }
  });
  await review(1, async (p) => {
    await edit(p, "phones");
    await p.getByLabel("Wording").fill("Works on phones and native iOS app");
    await click(p, "Save item");
    await click(p, "Approve all");
    await item(p, "phones")
      .getByText("You changed this wording. Check it still matches the quote.")
      .waitFor();
    await click(p, "Brief");
    assert.ok((await copy(p, "Brief")).includes("(your wording)"));
  });
  await review(2, async (p) => {
    await click(p, "Questions");
    await copy(p, "Questions");
    await p.locator("#question-q2").getByText("Edit question").click();
    await p.getByLabel("Option B").fill("Tomorrow");
    await click(p, "Save question");
    await click(p, "Remove");
    await reply(p).fill("1A, 2B, 3A");
    await p
      .locator(".reply")
      .getByText("In 2 to 3 weeks", { exact: false })
      .waitFor();
    await p
      .getByText(
        "Changed since you copied. Replies still match the copied version.",
      )
      .waitFor();
    await click(p, "Review");
    await edit(p, "goal");
    await item(p, "goal").getByText("Delete").click();
    await click(p, "Questions");
    await click(p, "Restore item");
    await click(p, "Approve answer");
    await click(p, "Brief");
    await p.getByText("Reply: “1A”").waitFor();
  });
  await review(3, async (p) => {
    await click(p, "Questions");
    await reply(p).fill("2C, 1C, 1A maybe, 9A");
    assert.equal(await p.getByLabel("Choose a question").count(), 0);
    await p.getByText("Not a clear answer", { exact: false }).waitFor();
    await reply(p).fill("2 weeks");
    await p.getByLabel("Choose a question").selectOption("q2");
    await click(p, "Approve answer");
  });
  await review(4, async (p) => {
    await click(p, "Approve all");
    await click(p, "Brief");
    assert.ok((await copy(p, "Brief")).includes('client said "quickly"'));
    await click(p, "Checklist");
    assert.ok((await copy(p, "Checklist")).includes("[S2]"));
    await p.getByText("[S2]", { exact: false }).waitFor();
  });
  await review(5, async (p) => {
    await click(p, "Questions");
    await reply(p).fill(
      "1A and 2B\n1. C - only 1 b\n1C\nQ1 A, Q2 B\n1. option B",
    );
    assert.equal(await p.locator(".reply article").count(), 6);
    await p
      .getByText("Client answered: “only 1 b”", { exact: false })
      .waitFor();
  });
  await review(6, async (p) => {
    const other = await page(390, p.context());
    await other.goto(url);
    await item(other, "pages").waitFor();
    await edit(p, "pages");
    await item(p, "pages").getByText("Delete").click();
    await item(other, "pages").waitFor({ state: "detached" });
    await item(other, "phones").getByText("Approve", { exact: true }).click();
    await p.reload();
    await item(p, "phones").waitFor();
    assert.equal(await item(p, "pages").count(), 0);
    await edit(p, "phones");
    await item(other, "project").getByText("Approve", { exact: true }).click();
    await button(p, "Load other tab").click({ timeout: 5000 });
    await p.locator("form").waitFor({ state: "detached" });
  });
  await test("Report 7", async () => {
    const p = await page();
    await p.addInitScript(() => {
      for (const method of ["getItem", "setItem", "removeItem"])
        Storage.prototype[method] = () => {
          throw Error("blocked");
        };
    });
    await bakery(p);
    p.once("dialog", (d) => d.accept());
    await click(p, "Start over");
    await p.getByLabel("Client message").waitFor();
    await p.getByText(/Saving is off/).waitFor();
    await p.close();
  });
  await review(8, async (p) => {
    await edit(p, "pages");
    await item(p, "pages").getByText("Delete").click();
    await click(p, "Brief");
    assert.equal(await button(p, "Undo").count(), 0);
    await click(p, "Review");
    await click(p, "modern");
    await click(p, "Not vague");
    await click(p, "Undo");
    await click(p, "Questions");
    await click(p, "Remove");
    await click(p, "Undo");
    assert.equal(await p.locator(".question-list article").count(), 3);
  });
  await test("Report 9 and 13", async () => {
    const p = await page(1280);
    await fixture(p);
    await shot(p, "1280-chat");
    assert.ok(
      await p
        .locator(".scroll-cue")
        .evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight),
    );
    await click(p, "simple");
    await click(p, "Not vague");
    assert.equal(await p.locator(".builder").count(), 2);
    assert.equal(
      await p
        .locator('mark [role="button"]')
        .first()
        .evaluate((el) => getComputedStyle(el).minHeight),
      "0px",
    );
    await p.getByText("Scroll for more").waitFor();
    await p.close();
  });
  await review(10, async (p) => {
    await click(p, "Questions");
    assert.ok(
      await p
        .locator(".question-list")
        .evaluate(
          (el) => el.offsetTop < document.querySelector(".reply").offsetTop,
        ),
    );
    await p.getByText("Got a reply?").click();
    assert.ok(await reply(p).evaluate((el) => el === document.activeElement));
  });
  await review(11, async (p) => {
    await p.getByRole("banner").waitFor();
    await p.getByRole("link", { name: "Skip to content" }).waitFor();
    await edit(p, "phones");
    await click(p, "Cancel");
    await p.locator("#entry-phones .row button:last-child:focus").waitFor();
    assert.equal(
      await p.evaluate(() => document.activeElement.textContent),
      "Edit",
    );
    await click(p, "Checklist");
    await p.locator(".check [aria-hidden=true]").first().waitFor();
  });
  await review(12, async (p) => {
    p.once("dialog", (d) => d.dismiss());
    await click(p, "Start over");
    await item(p, "phones").waitFor();
    p.once("dialog", (d) => d.accept());
    await p.locator("footer button").click();
    await p.getByLabel("Client message").waitFor();
    assert.equal(await p.locator("footer button").count(), 0);
  });
  await review(14, async (p) => {
    await edit(p, "phones");
    await p.getByLabel("Wording").fill("Unsaved draft");
    p.once("dialog", (d) => d.dismiss());
    await click(p, "Brief");
    await p.getByLabel("Wording").waitFor();
    await click(p, "Cancel");
    await click(p, "Brief");
    await item(p, "phones").getByText("Approve", { exact: true }).click();
    await click(p, "Questions");
    await reply(p).fill("Friday");
    await p.reload();
    await click(p, "Questions");
    assert.equal(await reply(p).inputValue(), "Friday");
    p.once("dialog", (d) => d.accept());
    await click(p, "Start over");
    await p.getByLabel("Client message").fill("Draft");
    await p.reload();
    // The saved draft appears once the page has started.
    await p.waitForFunction(
      () => document.querySelector(".start textarea")?.value === "Draft",
    );
    await fixture(p, true);
    assert.equal(await p.getByText("Review ready").count(), 0);
  });
  await test("Message end and source focus", async () => {
    const p = await page();
    try {
      await fixture(p);
      const panel = p.locator(".message");
      await panel.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      await p.locator(".scroll-cue").waitFor({ state: "hidden" });
      await item(p, "site").locator(".topic").click();
      await panel.locator("mark.active [role=button]:focus").first().waitFor();
      await p.locator(".scroll-cue").waitFor();
    } finally {
      await p.close();
    }
  });
  await test("Masked sender stays private", async () => {
    const p = await page();
    try {
      let sent;
      await p.route("**/api/review", (route) => {
        sent = route.request().postDataJSON();
        return route.abort();
      });
      await p.goto(url);
      await p
        .getByLabel("Client message")
        .fill("+91 98765 43210: Need a logo.\nAsha: Sure.");
      await p.getByRole("radio", { name: "Phone 1" }).check();
      await click(p, "Review request");
      await p.getByText(/No connection/).waitFor();
      assert.deepEqual(sent, {
        text: "Phone 1: Need a logo.\nAsha: Sure.",
        client: "Phone 1",
      });
    } finally {
      await p.close();
    }
  });
  await review("copied questions and empty list", async (p) => {
    await click(p, "Questions");
    await copy(p, "Questions");
    await click(p, "Edit question");
    assert.ok(await p.getByLabel("Option C").evaluate((el) => el.readOnly));
    await p.getByLabel("Question 1").fill("What else should we do?");
    await click(p, "Save question");
    await p.getByText("Questions this reply answers").click();
    await p
      .locator(".snapshot")
      .getByText(/What should the site do/)
      .waitFor();
    for (let n = 0; n < 3; n++) await click(p, "Remove");
    assert.ok(await button(p, "Copy questions").isDisabled());
  });
  await review("mixed replies and evidence across rounds", async (p) => {
    await click(p, "Questions");
    await copy(p, "Questions");
    await reply(p).fill("1A, 2 by Friday, 3 haan");
    const rows = p.locator(".reply article");
    assert.equal(await rows.count(), 3);
    assert.match(await rows.nth(1).innerText(), /Client answered: “by Friday”/);
    assert.match(await rows.nth(2).innerText(), /Client answered: “haan”/);
    await click(p, "Approve answer");
    await click(p, "Approve answer");
    await copy(p, "Questions");
    await p.getByLabel("Reply round").selectOption("1");
    await reply(p).fill("2A");
    p.once("dialog", (d) => d.accept());
    await click(p, "Use reply");
    await p.reload();
    await click(p, "Copy changes");
    await p.getByText("Changes copied").waitFor();
    const log = await p.evaluate(() => navigator.clipboard.readText());
    assert.match(
      log,
      /Before: by Friday[\s\S]*Reply: “2 by Friday”[\s\S]*Now: Client answered: “Within 7 days”[\s\S]*Reply: “2A”/,
    );
    assert.ok(log.includes("[S1] “quickly”"));
    await click(p, "Brief");
    const text = await copy(p, "Brief");
    assert.ok(
      text.includes(
        "Client wrote: “quickly” · Client answered: “Within 7 days”",
      ),
    );
    assert.ok(!text.includes("by Friday"));
  });
  await review(
    "correct a reply without changing the client code",
    async (p) => {
      await click(p, "Questions");
      await copy(p, "Questions");
      await reply(p).fill("1B");
      await click(p, "Change match");
      await p.locator(".rematch button").nth(1).click();
      await p
        .locator(".match")
        .getByText(/In 2 to 3 weeks/)
        .waitFor();
      await click(p, "Approve answer");
      await p.reload();
      await p
        .locator(".match")
        .getByText("Approved", { exact: true })
        .waitFor();
      await p.locator(".match").getByText("2. When do you need it?").waitFor();
      await click(p, "Brief");
      const text = await copy(p, "Brief");
      assert.match(
        text,
        /Asked: When do you need it\?\nReply: “1B”\nMatched by you/,
      );
      assert.ok(!text.includes("Take orders online"));
    },
  );
  await review("copy permission resolving after a paste", async (p) => {
    await click(p, "Questions");
    await p.evaluate(() =>
      Object.defineProperty(navigator.clipboard, "writeText", {
        value: () =>
          new Promise((resolve) => {
            window.finishCopy = resolve;
          }),
      }),
    );
    await click(p, "Copy questions");
    await reply(p).fill("1B");
    await p.evaluate(() => window.finishCopy());
    await p.getByText("WhatsApp copied").waitFor();
    assert.equal(await reply(p).inputValue(), "1B");
    await p
      .locator(".match")
      .getByText(/Take orders online/)
      .waitFor();
  });
  await review("sentence links and continuous approval", async (p) => {
    await click(p, "S1");
    const related = p.locator(".sentence-action");
    await related.getByText("Deadline").click();
    await item(p, "deadline").locator(".topic:focus").waitFor();
    await item(p, "phones").locator(".topic").click();
    assert.equal(
      await p.locator(".message mark.active [role=button]:focus").textContent(),
      "work on phones",
    );
    await item(p, "project").locator(".approve").press("Enter");
    await item(p, "phones").locator(".approve:focus").waitFor();
    await p.keyboard.press("Enter");
    await p.locator(".next-step button:focus").waitFor();
    await p.keyboard.press("Enter");
    await button(p, "Copy questions").waitFor();
  });
  await review("comparison and decision", async (p) => {
    const ranges = p.locator(".range:visible");
    assert.equal(await ranges.count(), 3);
    assert.equal(await ranges.first().getAttribute("id"), "range-goal");
    await p.getByText("0 of 2 confirmed").waitFor();
    const lean = await ranges.first().locator("button").first().boundingBox();
    const ambitious = await ranges
      .first()
      .locator("button")
      .last()
      .boundingBox();
    assert.ok(lean.x < ambitious.x && Math.abs(lean.y - ambitious.y) < 2);
    await item(p, "style").getByText("Compare readings").click();
    await p.locator("#range-style.current button:focus").waitFor();
    await p
      .getByRole("button", { name: /Use Ambitious for Visual style/ })
      .click();
    assert.equal(
      await p.getByLabel("Label", { exact: true }).inputValue(),
      "decision",
    );
    await click(p, "Save item");
    await item(p, "style").getByText("Decided by you").waitFor();
    await click(p, "Brief");
    const brief = await copy(p, "Brief");
    assert.match(
      brief,
      /Custom lettering and animated illustrations .*Decided by you/,
    );
    assert.ok(!brief.includes("Simple type and a neutral palette"));
  });
  for (const width of [360, 390, 1280]) {
    await test("Compare a later request locally " + width, async () => {
      const p = await page(width);
      try {
        await bakery(p);
        await click(p, "Brief");
        assert.equal(await p.locator(".later-request").count(), 0);
        await click(p, "Review");
        await click(p, "Approve all");
        await click(p, "Brief");
        const draft = () => p.evaluate(() => localStorage.getItem("briefready.v1"));
        const before = await draft();
        const requests = [];
        p.on("request", r => requests.push(r.url()));
        await p.locator(".later-request summary").click();
        const box = p.getByLabel("Later client message");
        await box.fill("Works on phones. Remove phone support. Add a gallery.");
        await click(p, "Compare with brief");
        const panel = p.locator(".later-request");
        await panel.locator('[role="status"]:focus').waitFor();
        assert.deepEqual(await panel.locator("li strong").allTextContents(), [
          "Approved wording", "Possible change", "Possible addition",
        ]);
        assert.match(await panel.locator("li").nth(1).innerText(), /Remove phone support[\s\S]*“work on phones”/);
        await shot(p, width + "-later");
        assert.ok(!requests.some(url => url.includes("/api/")));
        assert.equal(await draft(), before);
        const copied = await copy(p, "Brief");
        assert.doesNotMatch(copied, /Add a gallery/);
        await p.emulateMedia({ media: "print" });
        assert.equal(await panel.isVisible(), false);
        await p.emulateMedia({ media: null });
        await click(p, "Clear message");
        assert.equal(await box.inputValue(), "");
        assert.equal(await panel.locator("li").count(), 0);
      } finally {
        await p.close();
      }
    });
  }
  await test("Brief prints as a clean A4 PDF with the words", async () => {
    const p = await page(794);
    await bakery(p);
    await click(p, "Brief");
    await edit(p, "style");
    await p.getByLabel("Label", { exact: true }).selectOption("decision");
    await p.getByLabel("Wording").fill("नीला रंग, साफ़ और सरल");
    await click(p, "Save item");
    await edit(p, "pages");
    await p.getByLabel("Topic", { exact: true }).fill("Mobile support");
    await click(p, "Save item");
    await edit(p, "project");
    await p.getByRole("button", { name: "Approve" }).first().click();
    await p.emulateMedia({ media: "print" });
    const shown = await p.evaluate(() =>
      [...document.querySelectorAll("button, select, input, textarea, nav, footer, [role=status]")]
        .filter((el) => getComputedStyle(el).display !== "none").length,
    );
    assert.equal(shown, 0, "controls and status lines are hidden in print");
    const words = await p.evaluate(() => document.querySelector(".brief")?.innerText ?? "");
    assert.match(words, /Confirmed|Unclear|Missing|Needs your OK|Decided by you/);
    assert.match(words, /“/);
    assert.match(words, /Not approved yet/);
    assert.equal(await p.locator(".brief .again").evaluate(el => getComputedStyle(el).opacity), "1");
    assert.doesNotMatch(words, /Settle before quoting/);
    assert.doesNotMatch(words, /Needs your OK|Check this quote/);
    assert.equal(await p.locator(".pending-confirmation").count(), (words.match(/Not approved yet/g) ?? []).length);
    // Only points still waiting for approval carry the unapproved line.
    const marks = await p.evaluate(() =>
      [...document.querySelectorAll(".brief article")].map((a) => ({
        waiting: !!a.querySelector(".stamp.pending-confirmation"),
        line: !!a.querySelector(".print-only") && getComputedStyle(a.querySelector(".print-only")).display !== "none",
      })),
    );
    assert.ok(marks.some((m) => m.waiting) && marks.some((m) => !m.waiting), "both kinds on the page");
    for (const m of marks) assert.equal(m.line, m.waiting, JSON.stringify(m));
    const pdf = await p.pdf({ format: "A4", printBackground: true });
    assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
    const pages = pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g)?.length ?? 0;
    assert.ok(pages >= 1 && pages <= 3, "pages " + pages);
    const dir = process.env.BRIEFREADY_PDF_DIR;
    if (dir) {
      mkdirSync(dir, { recursive: true });
      writeFileSync(dir + "/brief-print-sample.pdf", pdf);
      await p.screenshot({ path: dir + "/brief-print-sample.png", fullPage: true });
    }
    await p.emulateMedia({ media: null });
    await p.close();
  });

  for (const width of [360, 390, 768, 1280]) {
    await test("Round two " + width, () => roundTwo(width));
    await test("Bakery " + width, () => path(width));
  }
} finally {
  await browser?.close();
  server.kill();
}
if (errors.length) {
  console.error(errors);
  process.exitCode = 1;
}
