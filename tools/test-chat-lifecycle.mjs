import { chromium } from "playwright";
import assert from "node:assert/strict";

// Only run against the already running local site. All AI requests stay in this test.
const browser = await chromium.launch({ channel: "msedge" });
try {
  for (const width of [1440, 390]) {
    const p = await browser.newPage({
      viewport: { width, height: 850 },
      serviceWorkers: "block",
    });
    p.setDefaultTimeout(8500);
    const errors = [],
      requests = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.route("**/api/auth/get-session**", (route) =>
      route.fulfill({
        json: {
          user: {
            id: "tester",
            name: "Tester",
            email: "tester@example.invalid",
          },
          session: { id: "demo", userId: "tester" },
        },
      }),
    );
    await p.route("**/api/related**", (route) =>
      route.fulfill({ json: { questions: [] } }),
    );
    await p.route("**/api/chat**", (route) => {
      requests.push(route);
    });
    const complete = async (n, text) =>
      requests[n].fulfill({
        contentType: "application/x-ndjson",
        body:
          [
            { type: "answer", data: text },
            { type: "done", data: true },
          ]
            .map((x) => JSON.stringify(x))
            .join("\n") + "\n",
      });
    const input = p.locator("#assistant textarea[data-composer]");
    const button = (name) => p.getByRole("button", { name, exact: true });
    const ask = async (text) => {
      await input.fill(text);
      const start = p.waitForRequest("**/api/chat");
      await input.press("Enter");
      await start;
      await p.getByText("Thinking", { exact: true }).waitFor();
      await input.press("Enter");
    };
    await p.goto("http://localhost:3000/classes/witch", {
      waitUntil: "networkidle",
      timeout: 24000,
    });
    await button("Open AI Assistant").click();
    await ask("Drawer test");
    await button("Minimize").click();
    await button("Open AI Assistant · Thinking…").waitFor();
    assert.equal(requests.length, 1);
    await button("Open AI Assistant · Thinking…").click();
    await p.getByText("Thinking", { exact: true }).waitFor();
    await p.keyboard.press("Escape");
    await button("Open AI Assistant · Thinking…").waitFor();
    await complete(0, "Background result");
    await button("Open AI Assistant · Reply ready").click();
    await p.getByText("Background result", { exact: true }).waitFor();
    await ask("Stop test");
    await button("Stop").click();
    await p.getByText("Stopped. Your question is saved.").waitFor();
    assert.equal(await input.inputValue(), "Stop test");
    await complete(1, "Late reply").catch(() => {});
    assert.equal(await p.getByText("Late reply").count(), 0);
    await p.goto("http://localhost:3000/#assistant", {
      waitUntil: "networkidle",
      timeout: 24000,
    });
    await p.getByText("Background result", { exact: true }).waitFor();
    await ask("Reload test");
    let warned = false;
    p.once("dialog", async (d) => {
      warned = d.type() === "beforeunload";
      await d.accept();
    });
    await p.reload({ waitUntil: "networkidle", timeout: 24000 });
    await p.getByText(/Reply interrupted/).waitFor();
    assert(warned);
    assert.equal(requests.length, 3);
    await button("Retry answer").click();
    await p.getByText("Thinking", { exact: true }).waitFor();
    await complete(3, "Recovered reply");
    await p.getByText("Recovered reply", { exact: true }).waitFor();
    assert.equal(await p.getByText("Reload test", { exact: true }).count(), 1);
    await ask("Offline test");
    await p.evaluate(() => window.dispatchEvent(new Event("offline")));
    await p.getByText(/Connection lost/).waitFor();
    assert.equal(requests.length, 5);
    assert.deepEqual(errors, []);
    await p.close();
    console.log(
      "PASS: background, stop, reload, retry, offline and duplicate Enter",
      width,
    );
  }
} finally {
  await browser.close();
}
