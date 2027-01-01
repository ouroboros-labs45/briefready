import { chromium } from "playwright";
import assert from "node:assert/strict";
import { existsSync, globSync } from "node:fs";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { homedir } from "node:os";

// Client answer link: app -> /answer -> pasted reply -> approved brief.
const executablePath = [
  process.env.CHROMIUM_PATH,
  chromium.executablePath(),
  ...globSync(homedir() + "/.cache/ms-playwright/chromium-*/chrome-*/chrome"),
  "/usr/bin/chromium",
].find((path) => path && existsSync(path));
if (!executablePath) {
  console.log("Skipping answer link tests. Chromium was not found.");
  process.exit(0);
}
const probe = createServer().listen(0, "127.0.0.1");
await once(probe, "listening");
const port = probe.address().port;
probe.close();
const url = "http://127.0.0.1:" + port;
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
  { stdio: "inherit" },
);
let browser;
const errors = [];
async function test(name, fn) {
  try {
    await fn();
    console.log("PASS", name);
  } catch (e) {
    errors.push(name);
    console.error("FAIL", name, e.message.slice(0, 1100));
  }
}
async function newPage(width = 390, context) {
  const opts = {
    viewport: { width, height: 900 },
    permissions: ["clipboard-read", "clipboard-write"],
  };
  const c = context ?? (await browser.newContext(opts));
  const p = await c.newPage();
  p.setDefaultTimeout(4500);
  p.on("pageerror", (e) => errors.push(e.message));
  return p;
}
const click = (p, name) =>
  p.getByRole("button", { name, exact: true }).first().click();
const reply = (p) => p.getByLabel("Paste their answer");
const bakery = async (p) => {
  await p.goto(url);
  await click(p, "Try the bakery example");
  await p.locator("#entry-phones").waitFor();
  await click(p, "Questions");
};
const copyLink = async (p) => {
  await click(p, "Copy client link");
  await p.getByText("Client link copied").first().waitFor();
  const lines = (await p.evaluate(() => navigator.clipboard.readText())).split("\n");
  assert.equal(lines[0], "A few quick questions about your project:");
  assert.equal(lines.length, 2);
  return lines[1];
};
const clientPage = async (p, link) => {
  await p.goto(link);
  await p.locator("fieldset").first().waitFor();
};
const noOverflow = (p) =>
  p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const questionCount = (p) => p.locator("fieldset").count();

try {
  for (let n = 0; ; n++) {
    try {
      await fetch(url);
      break;
    } catch (e) {
      if (n > 100) throw e;
      await new Promise((done) => setTimeout(done, 200));
    }
  }
  browser = await chromium.launch({ executablePath });

  await test("Link to client page to pasted reply to approved brief", async () => {
    const p = await newPage();
    await bakery(p);
    const link = await copyLink(p);
    assert.ok(link.startsWith(url + "/answer#"), link);
    console.log("link length", link.length);
    assert.ok(!link.includes("?"), "no query string");
    assert.ok(!/Why ask|budget|Brief/i.test(link), "only the payload after #");
    const c = await newPage(390, p.context());
    await clientPage(c, link);
    assert.ok(await c.locator('meta[name="robots"][content*="noindex"]').count() === 1, "noindex");
    assert.ok(/Round 1/.test(await c.locator("main").innerText()));
    assert.ok(!/Why ask|\bBrief\b|budget/i.test(await c.locator("main").innerText()));
    await c.locator("fieldset").nth(0).getByRole("radio").nth(0).check();
    assert.equal(await c.locator("fieldset textarea").count(), 0);
    await c.locator("fieldset").nth(1).getByRole("radio").last().check();
    await c.locator("fieldset").nth(1).getByLabel("Or type your answer").fill("Friday, 12 February");
    const text = await (async () => {
      await click(c, "Copy my answers");
      await c.getByText("Copied. Paste it into your chat.").waitFor();
      return c.evaluate(() => navigator.clipboard.readText());
    })();
    assert.equal(text.split("\n")[0], "Round 1");
    assert.equal(text.split("\n")[1], "1A");
    assert.equal(text.split("\n")[2], "2. Friday, 12 February");
    assert.match(await c.innerText("body"), /1 question is still open/);
    const href = await c.getByRole("link", { name: "Send on WhatsApp" }).getAttribute("href");
    assert.equal(href, "https://wa.me/?text=" + encodeURIComponent(text));
    await c.close();
    await reply(p).fill(text);
    await click(p, "Approve answer");
    await click(p, "Approve answer");
    await p.locator(".reply").getByText("Friday, 12 February").first().waitFor();
    await click(p, "Brief");
    await click(p, "Copy brief");
    await p.getByText(/copied$/).first().waitFor();
    const brief = await p.evaluate(() => navigator.clipboard.readText());
    assert.match(brief, /Friday, 12 February/);
    await p.close();
  });

  await test("Two rounds: edited and removed questions", async () => {
    const p = await newPage();
    await bakery(p);
    const first = await copyLink(p);
    await click(p, "Edit question");
    await p.getByLabel("Question 1").fill("Which site style do you want?");
    await click(p, "Save question");
    const second = await copyLink(p);
    assert.notEqual(first, second);
    assert.ok(second.includes("#"));
    await p.getByRole("button", { name: "Remove", exact: true }).nth(1).click();
    const third = await copyLink(p);
    const c = await newPage(390, p.context());
    await clientPage(c, third);
    assert.match(await c.innerText("body"), /Round 3/);
    assert.equal(await questionCount(c), 2);
    assert.match(await c.innerText("body"), /Which site style do you want\?/);
    await c.goto(first);
    await c.locator("fieldset").first().waitFor();
    assert.match(await c.innerText("body"), /Round 1/);
    await c.close();
    await p.close();
  });

  await test("Keeping an old answer preserves typed lines and isolates later rounds", async () => {
    const p = await newPage(360);
    await bakery(p);
    await copyLink(p);
    await reply(p).fill("Round 1\n1A");
    await click(p, "Approve answer");
    const words = "2B, by Friday; 3A and 1A";
    const header = "02/01/26, 10:12 - Riya: Round 1";
    await reply(p).fill(header + "\n1B\n2. " + words);
    await click(p, "Keep current");
    assert.equal(await reply(p).inputValue(), header + "\n2. " + words);
    assert.equal(await p.locator(".match").count(), 1);
    await click(p, "Approve answer");
    await p.reload();
    await p.locator(".match").getByText("Approved", { exact: true }).waitFor();
    await reply(p).fill("Round 1\n3A\nRound 2\n1A\n2. " + words);
    await p.getByText(/Paste round 2 on its own/).waitFor();
    assert.equal(await p.locator(".match").count(), 1);
    assert.equal(await p.getByLabel("Choose a question").count(), 0);
    await click(p, "Brief");
    assert.ok((await p.locator("#entry-deadline").innerText()).includes(words));
    await p.close();
  });

  await test("Bad and cut links show one clear message", async () => {
    const p = await newPage();
    await bakery(p);
    const link = await copyLink(p);
    for (const bad of ["#", "#nonsense", link.slice(0, -3).replace(/^.*#/, "#"), link.replace(/#.*/, "") + "#v9.zz"]) {
      await p.goto(url + "/answer" + (bad.startsWith("#") ? bad : ""));
      await p.locator(".answer-error").waitFor();
      assert.ok((await p.locator(".answer-error").innerText()).length > 10);
      assert.equal(await p.locator("fieldset").count(), 0);
    }
    await p.close();
  });

  await test("Client page fits 360 wide", async () => {
    const p = await newPage(360);
    await bakery(p);
    const link = await copyLink(p);
    await clientPage(p, link);
    assert.ok(await noOverflow(p), "overflow at 360");
    assert.ok(await p.getByRole("button", { name: "Copy my answers" }).isDisabled());
    assert.equal(await p.getByRole("link", {name: "Send on WhatsApp"}).count(), 0);
    assert.ok((await p.locator(".answer-actions").boundingBox()).height < 90);
    assert.equal(await p.locator(".answer-send").evaluate(el => getComputedStyle(el).position), "static");
    await p.getByText("0 of 3 answered").waitFor();
    await p.close();
  });

  await test("Answers reset when the address changes to another link", async () => {
    const p = await newPage();
    await bakery(p);
    const first = await copyLink(p);
    await click(p, "Edit question");
    await p.getByLabel("Question 1").fill("Which site style do you want?");
    await click(p, "Save question");
    const second = await copyLink(p);
    const c = await newPage(390, p.context());
    await clientPage(c, first);
    await c.locator("fieldset").first().getByRole("radio").first().check();
    assert.equal(await c.locator('input[type="radio"]:checked').count(), 1);
    // Same tab, new link: only the fragment changes.
    await c.evaluate((hash) => {
      location.hash = hash;
    }, second.slice(second.indexOf("#")));
    await c.getByText("Which site style do you want?").waitFor();
    assert.equal(await c.locator('input[type="radio"]:checked').count(), 0, "answers kept");
    // A full visit to another link also starts clean.
    await c.locator("fieldset").first().getByRole("radio").first().check();
    await c.goto(first);
    await c.locator("fieldset").first().waitFor();
    assert.equal(await c.locator('input[type="radio"]:checked').count(), 0);
    await c.close();
    await p.close();
  });

  await test("Client page works by keyboard only", async () => {
    const p = await newPage();
    await bakery(p);
    const link = await copyLink(p);
    await clientPage(p, link);
    await p.locator("body").focus();
    // Tab until the first radio has focus, then use only the keyboard.
    for (let i = 0; i < 8; i++) {
      const isRadio = await p.evaluate(() => document.activeElement?.getAttribute("type") === "radio");
      if (isRadio) break;
      await p.keyboard.press("Tab");
    }
    assert.equal(await p.evaluate(() => document.activeElement?.getAttribute("name")), "question-0");
    await p.keyboard.press("Space");
    assert.equal(await p.evaluate(() => document.querySelector('input[type="radio"]:checked')?.name ?? ""), "question-0", "radio checked by Space");
    await p.keyboard.press("Tab");
    const textarea = await p.evaluate(() => document.activeElement?.tagName);
    assert.ok(textarea === "INPUT" || textarea === "TEXTAREA");
    await p.keyboard.press("Shift+Tab");
    await p.keyboard.press("ArrowLeft");
    await p.keyboard.press("Tab");
    assert.ok(await p.locator("fieldset textarea").evaluate(el => el === document.activeElement));
    await p.keyboard.insertText("2B, Friday\n3A");
    await p.getByText("1 of 3 answered").waitFor();
    assert.equal(await p.locator("#answer-text").inputValue(), "Round 1\n1. 2B, Friday 3A");
    await p.keyboard.press("Shift+Tab");
    await p.keyboard.press("ArrowRight");
    assert.equal(await p.locator("#answer-text").inputValue(), "Round 1\n1A");
    await p.keyboard.press("ArrowLeft");
    assert.equal(await p.locator("#answer-text").inputValue(), "Round 1\n1. 2B, Friday 3A");
    await p.close();
  });
} finally {
  await browser?.close();
  server.kill();
}
if (errors.length) {
  console.error(errors);
  process.exitCode = 1;
}
