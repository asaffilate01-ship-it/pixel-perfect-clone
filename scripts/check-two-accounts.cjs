// Optional acceptance run. This must never execute in CI against live users.
// Use dedicated test accounts. A completed match can affect XP and rankings.
const assert = require("node:assert/strict");

async function checkMatch(host, guest) {
  const pages = [host, guest];
  const button = (page, name) =>
    page.getByRole("button", { name, exact: true });
  for (const page of pages) {
    page.setDefaultTimeout(14000);
    await button(page, "Create live room").waitFor();
    assert.equal(await page.locator("select").last().inputValue(), "454");
    assert.ok(
      await button(page, "Create live room").isEnabled(),
      "Use idle test accounts",
    );
  }
  await button(host, "Create live room").click();
  const invite = host.getByRole("heading", { name: /^C[A-F0-9]{8}$/ });
  const code = (await invite.innerText()).trim();
  try {
    await guest.getByLabel("Circuit code").fill(code);
    await button(guest, "Join room").click();
    const seen = new Set();
    for (let turn = 1; turn <= 3; turn++) {
      if (turn === 2) {
        await host.reload();
        await button(host, "Resume " + code).click();
      }
      const prompts = await Promise.all(
        pages.map(async (page) => {
          await page
            .getByText("Round " + turn + " of 3")
            .first()
            .waitFor();
          const prompt = page
            .locator("h2")
            .filter({ hasText: /FIFA World Cup · 2006/ });
          return prompt.innerText();
        }),
      );
      assert.equal(prompts[0], prompts[1]);
      assert.ok(!seen.has(prompts[0]), "Repeated match");
      seen.add(prompts[0]);
      // Use a visible choice only. No private solution or answer key is needed.
      const choice = host.getByRole("button", { name: /^\d+–\d+$/ }).first();
      const label = (await choice.innerText()).trim();
      await Promise.all(pages.map((page) => button(page, label).click()));
    }
    await Promise.all(
      pages.map((page) => button(page, "Back to lobby").waitFor()),
    );
    const scores = await Promise.all(
      pages.map(async (page) => {
        const mine = await page.getByText(/^You · \d+$/).innerText();
        const other = await page.getByText(/^Rival · \d+$/).innerText();
        assert.equal(mine.split(" · ")[1], other.split(" · ")[1]);
        assert.equal(
          await page
            .locator("article")
            .filter({ hasText: /FIFA World Cup · 2006/ })
            .count(),
          3,
        );
        return mine;
      }),
    );
    assert.equal(scores[0], scores[1]);
  } finally {
    const cancel = button(host, "Cancel invitation");
    if (await cancel.isVisible()) await cancel.click();
  }
}
module.exports = { checkMatch };

async function run() {
  assert.ok(
    process.argv.includes("--hosted") && !process.env.CI && process.stdin.isTTY,
    "Requires --hosted from an interactive terminal outside CI",
  );
  const { chromium, webkit } = require("playwright");
  const { createInterface } = require("node:readline/promises");
  const terminal = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const browsers = [];
  try {
    const pages = [];
    for (const engine of [chromium, webkit]) {
      const browser = await engine.launch({ headless: false });
      browsers.push(browser);
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
      });
      pages.push(page);
      await page.goto(
        "https://amerfangame.lovable.app/arcade/rooms?circuit=sprint&pack=454",
      );
    }
    const response = await terminal.question(
      "Sign in with a different dedicated Fanzeno test account in each window. This creates one live match and can affect XP. Type PLAY to start. ",
    );
    if (response !== "PLAY") return;
    await checkMatch(...pages);
    console.log(
      "Both players completed three distinct rounds and agreed on the final score.",
    );
  } finally {
    terminal.close();
    await Promise.all(browsers.map((browser) => browser.close()));
  }
}
if (require.main === module)
  run().catch(() => {
    console.error(
      "Two-account check incomplete. Check both sessions and room status.",
    );
    process.exitCode = 1;
  });
