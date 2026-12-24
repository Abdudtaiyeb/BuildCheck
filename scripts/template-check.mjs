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
  await page.setViewportSize({ width: 390, height: 850 });
  const library = control("New component template");
  const search = page.getByLabel("Search components");
  const parts = await library.locator("option").allTextContents();
  assert.equal(new Set(parts).size, 26);
  assert.equal(await library.locator("optgroup").count(), 6);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await search.fill("no-such-part");
  assert.ok(
    await page
      .getByRole("button", { name: "Add component", exact: true })
      .isDisabled(),
  );
  await click("+ Battery");
  const volts = page.locator(".portRow input").first();
  assert.equal(await volts.inputValue(), "");
  await volts.fill("7.2");
  await page.getByLabel("Component name").fill("Test pack");
  await search.fill("MOTOR");
  assert.equal(await library.inputValue(), "DC motor");
  await click("Add component");
  await click("+ Battery");
  assert.equal(await volts.inputValue(), "");
  await control("Selected component").selectOption({ index: 1 });
  assert.equal(await volts.inputValue(), "7.2");
  await page.setViewportSize({ width: 1366, height: 800 });
  await page.getByText("Connect ports", { exact: true }).click();
  await control("Output").selectOption({ index: 1 });
  await control("Input").selectOption({ index: 1 });
  await click("Connect wire");
  await page.getByText("3 parts · 1 wire").waitFor();
  for (const name of parts.filter((n) => n !== "Battery" && n !== "DC motor")) {
    await library.selectOption(name);
    await click("Add component");
  }
  const saved = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith("/revisions"),
  );
  await click("Save revision");
  const result = await saved;
  assert.equal(result.status(), 201);
  const { design } = await result.json();
  assert.equal(design.nodes.length, 27);
  assert.equal(new Set(design.nodes.map((p) => p.id)).size, 27);
  assert.equal(design.nodes[0].ports[0].voltage_v, 7.2);
  for (const part of design.nodes.slice(1)) {
    for (const port of part.ports) {
      assert.ok(["in", "out"].includes(port.direction));
      assert.ok(["power", "signal", "mechanical"].includes(port.kind));
      for (const k of [
        "voltage_v",
        "min_v",
        "max_v",
        "current_a",
        "protocol",
        "address",
      ])
        assert.equal(port[k], null);
    }
  }
  const checked = page.waitForResponse((r) => r.url().endsWith("/validate"));
  await click("Run checks");
  const report = await (await checked).json();
  assert.ok(
    report.findings.some(
      (f) => f.rule === "max_voltage" && f.status === "UNKNOWN",
    ),
  );
  assert.equal(report.counts.FAIL, 0);
  assert.equal(report.metrics.ideal_speed_m_s, undefined);
  console.log(
    "25 presets, custom part, independent battery copies, typed wiring and unknown ratings passed",
  );
  await click("‹ Projects");
  await page
    .locator(".projectRow")
    .filter({ hasText: "Bench circuit" })
    .click();
  await page.getByText("27 parts · 1 wire").waitFor();
  assert.equal(await volts.inputValue(), "7.2");
  await click("History");
  const downloading = page.waitForEvent("download");
  await click("Export for earlier V2");
  const { readFile } = await import("node:fs/promises");
  const archive = JSON.parse(
    await readFile(await (await downloading).path(), "utf8"),
  );
  const payload = JSON.parse(archive.payload);
  assert.deepEqual(payload.project, {
    name: "Bench circuit",
    domain: "generic",
  });
  assert.equal(payload.revisions[0].design.nodes.length, 27);
  console.log("Reopened 27 components and verified earlier V2 export");
  assert.deepEqual(errors, []);
} finally {
  server.kill("SIGINT");
  await browser?.close();
  await done;
}
