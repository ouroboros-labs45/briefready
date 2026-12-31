import { chromium } from "playwright";
import assert from "node:assert/strict";
import { existsSync, globSync, mkdirSync } from "node:fs";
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
const shots = process.env.BRIEFREADY_SHOTS ?? "/tmp/briefready-shots3";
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
  await copy(p, "Questions");
  await reply(p).fill("1A, 2B, 3A");
  for (let i = 0; i < 3; i++) await click(p, "Approve answer");
  await shot(p, width + "-answers");
  for (const tab of ["Questions", "Brief", "Checklist"]) {
    await click(p, tab);
    for (const format of ["WhatsApp", "Email", "Markdown"]) {
      await p.getByLabel("Copy format").selectOption(format);
      const value = await copy(p, tab);
      assert.ok(
        value.includes(
          tab === "Questions"
            ? "What should the bakery site do?"
            : "Client answered: “I will”",
        ),
      );
      assert.ok(!value.includes("Late content"));
    }
    await shot(p, width + "-" + tab);
  }
  await p.reload();
  await click(p, "Brief");
  await p.getByText("Reply: “1A”").waitFor();
  await p.close();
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
        .locator("mark button")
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
    assert.equal(await p.getByLabel("Client message").inputValue(), "Draft");
    await fixture(p, true);
    assert.equal(await p.getByText("Review ready").count(), 0);
  });
  for (const width of [360, 390, 768, 1280])
    await test("Bakery " + width, () => path(width));
} finally {
  await browser?.close();
  server.kill();
}
if (errors.length) {
  console.error(errors);
  process.exitCode = 1;
}
