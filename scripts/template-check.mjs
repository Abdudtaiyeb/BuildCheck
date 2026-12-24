// Exercise the picker by default, or import an extracted project directory.
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { join } from "node:path";
const packaged = process.argv[2] === "--packaged";
const root = packaged ? process.argv[3] : process.argv[2];
const examples = [
  "rc-car",
  "rover",
  "quad",
  "arm",
  "pump",
  "conveyor",
  "kart",
  "irrigation",
  "boat",
  "solar-wing",
];
const server = spawn(
  root || packaged ? "dist/linux-v2/BuildCheck/BuildCheck" : "./BuildCheck",
  ["--browser"],
  { stdio: ["ignore", "pipe", "inherit"] },
);
const done = once(server, "exit");
let browser;
try {
  const url = (
    await Promise.race([
      once(server.stdout, "data"),
      done.then(() => {
        throw Error("Launcher exited early");
      }),
    ])
  )[0]
    .toString()
    .split(/\s+/)[1];
  browser = await chromium.launch({
    executablePath: "/usr/bin/google-chrome-stable",
    headless: true,
    chromiumSandbox: true,
  });
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.name));
  page.setDefaultTimeout(8000);
  await page.route("**/*", (r) =>
    r
      .request()
      .url()
      .startsWith(new URL(url).origin + "/")
      ? r.continue()
      : r.abort(),
  );
  await page.goto(url);
  await page.getByText(/Temporary demo/).waitFor();
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  for (const [i, slug] of examples.entries()) {
    await page.setViewportSize({
      width: [1366, 1024, 390][i % 3],
      height: 850,
    });
    if (root) {
      await page.getByText("Import project copy").click();
      await page
        .getByLabel("Import project file")
        .setInputFiles(join(root, slug + ".json"));
    } else {
      await page.locator(".templates summary").press("Enter");
      const select = page.getByLabel("Choose a template");
      await select.selectOption(slug);
      assert.equal(await select.locator("option").count(), 10);
      await page.locator(".templateGrid h2").waitFor();
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "Picker layout overflow",
      );
      await click("Create editable copy");
    }
    await page.getByRole("heading", { name: /\(copy\)/ }).waitFor();
    await page.locator(".canvas").waitFor();
    for (const revision of [1, 2]) {
      await click("History");
      const history = page.getByLabel("Revision history");
      assert.equal(await history.locator("option").count(), 2);
      await history.selectOption({ index: 2 - revision });
      await page
        .locator(".state b")
        .filter({ hasText: "R" + revision })
        .waitFor();
      await page.locator(".canvas").waitFor();
      const response = page.waitForResponse((r) =>
        r.url().endsWith("/validate"),
      );
      await click("Run checks");
      const run = await (await response).json();
      assert.equal(run.counts.FAIL, 2 - revision);
      await page
        .locator(
          'article[data-status="' +
            (revision === 1 ? "FAIL" : "CONDITIONAL") +
            '"]',
        )
        .first()
        .waitFor();
    }
    await click("Experiments");
    const selector = page.getByLabel("Compare trial");
    await selector.selectOption({ index: 1 });
    await click("Open recorded trial");
    await page.locator(".plots svg").first().waitFor();
    await selector.selectOption({ index: 2 });
    await page.getByText(/Distance change:/).waitFor();
    await click("‹ Projects");
    console.log(slug, "R1/R2 and trial comparison passed");
  }
  const control = (name) => page.getByRole("combobox", { name, exact: true });
  const dashboard = page.locator(".projectRow");
  await control("Filter by Domain").selectOption("Robotics");
  await page.getByText(/Page 1 · 2 shown/).waitFor();
  await control("Filter by Project type").selectOption("arm");
  await page.getByText(/Page 1 · 1 shown/).waitFor();
  assert.match(await dashboard.innerText(), /Robotics · Robotic Arm · Generic/);
  await control("Filter by Validation profile").selectOption("rover");
  await page.getByText(/No projects here/).waitFor();
  await control("Project type").selectOption("pump");
  assert.equal(await control("Domain").inputValue(), "Renewable Energy");
  assert.equal(await control("Validation profile").inputValue(), "generic");
  await control("Domain").selectOption("Mechanical");
  await page.getByLabel("Name", { exact: true }).fill("Bench circuit");
  await page.getByRole("button", { name: /Create project/ }).click();
  await page
    .locator(".classification")
    .filter({ hasText: "Mechanical · Solar Water Pump · Generic" })
    .waitFor();
  await page.getByText("0 parts · 0 wires").waitFor();
  console.log("Project choices, overrides and combined filters passed");
  assert.deepEqual(errors, []);
} finally {
  server.kill("SIGINT");
  await browser?.close();
  await done;
}
