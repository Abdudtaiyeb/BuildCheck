import chromium from "@sparticuz/chromium";
import { chromium as pw } from "playwright-core";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
const packaged = process.argv.includes("--release");
const persistent = packaged || process.argv.includes("--persistent");
const launch =
  process.cwd() +
  (packaged ? "/dist/linux-v2/BuildCheck/BuildCheck" : "/BuildCheck");
const root = mkdtempSync(tmpdir() + "/bc-");
const env = { ...process.env, XDG_DATA_HOME: root };
const mode = persistent ? /Local MongoDB/ : /Temporary demo/;
const server = spawn(
  launch,
  persistent ? ["--persistent", "--browser"] : ["--browser"],
  { env, stdio: ["ignore", "pipe", "inherit"] },
);
const done = once(server, "exit");
let browser;
try {
  const url = (await once(server.stdout, "data"))[0]
    .toString()
    .trim()
    .split(/\s+/)[1];
  browser = await pw.launch(
    persistent
      ? {
          executablePath: "/usr/bin/google-chrome-stable",
          headless: false,
          chromiumSandbox: true,
        }
      : {
          executablePath: await chromium.executablePath(),
          args: chromium.args,
        },
  );
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  await page.route("**/*", (route) =>
    route
      .request()
      .url()
      .startsWith(new URL(url).origin + "/")
      ? route.continue()
      : route.abort(),
  );
  await page.goto(url);
  await page.getByText(mode).waitFor();
  await page.reload();
  await page.getByText(mode).waitFor();
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await page.getByRole("alert").waitFor();
  await page.goto(url);
  await page.getByText(mode).waitFor();
  const click = (name) => page.getByRole("button", { name }).click();
  const finding = (status, rule) =>
    page
      .locator(
        'article[data-status="' + status + '"][data-rule="' + rule + '"]',
      )
      .waitFor();
  const layout = async () => {
    for (const [width, height] of [
      [1366, 768],
      [1024, 768],
      [800, 900],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => window.scrollTo(0, 0));
      const positions = await page.evaluate(() => {
        const top = (s) =>
          Math.round(document.querySelector(s).getBoundingClientRect().top);
        return {
          width: document.documentElement.scrollWidth,
          save: top(".save"),
          check: top(".actions button:last-child"),
          canvas: top(".canvas"),
        };
      });
      console.log(width, positions);
      if (
        positions.width > width + 1 ||
        positions.save > height - 50 ||
        positions.check > height - 50 ||
        positions.canvas > height - 160
      )
        throw Error("Workspace layout regression");
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      if ((await page.locator(".save").boundingBox()).y < 0)
        throw Error("Sticky actions lost");
    }
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.evaluate(() => window.scrollTo(0, 0));
  };
  if (
    await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .some((entry) => entry.name.includes("/assets/Editor-")),
    )
  )
    throw Error("Editor eagerly loaded");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: /Create project/ }).press("Enter");
  await page.locator(".react-flow__node").first().waitFor();
  if (!(await page.getByRole("button", { name: "Run checks" }).isDisabled()))
    throw Error("Unsaved revision check enabled");
  await layout();
  await page.emulateMedia({ reducedMotion: "reduce" });
  if (
    (await page
      .locator("aside")
      .evaluate((n) => getComputedStyle(n).animationName)) !== "none"
  )
    throw Error("Motion preference ignored");
  await page.locator(".save:enabled").press("Enter");
  await page.locator(".actions button:last-child:enabled").press("Enter");
  await finding("FAIL", "max_voltage");
  const waiting = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download validation report" })
    .click();
  const file = await waiting;
  const { readFile } = await import("node:fs/promises");
  const report = JSON.parse(await readFile(await file.path(), "utf8"));
  if (
    report.run.findings[0].status !== "FAIL" ||
    report.revision._id !== report.run.revision_id
  )
    throw Error("Invalid report");
  console.log("Saved revision report passed");
  await finding("UNKNOWN", "min_voltage");
  await page.getByText("How to read the models").click();
  await page.getByText(/Sum input demand/).waitFor();
  if (
    await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .some((e) => e.name.includes("/assets/Charts-")),
    )
  )
    throw Error("Charts loaded before trial");
  await click("Experiments");
  await page.getByLabel(/Setup label/).fill("bench");
  await page.getByRole("button", { name: "Measure path" }).click();
  await page.locator("dd").getByText("5", { exact: true }).first().waitFor();

  await page.getByText("Measure from video").click();
  await page.getByLabel("Local video").setInputFiles(".local/test.webm");
  const video = page.locator("video");
  await page.waitForFunction(
    () => document.querySelector("video")?.readyState >= 2,
  );
  const point = (x, y) => video.click({ position: { x, y } });
  await point(20, 20);
  await point(70, 20);
  await point(20, 30);
  await page.getByLabel("Seek (s)").fill("0.5");
  await page.waitForFunction(() => !document.querySelector("video").seeking);
  await point(70, 30);
  await page.getByRole("button", { name: "Use video samples" }).click();
  await page.getByRole("button", { name: "Measure path" }).click();
  await page.locator("dd").getByText("0.5", { exact: true }).first().waitFor();
  await page.getByLabel("Compare trial").selectOption({ index: 2 });
  await page.getByText(/Different measurement methods/).waitFor();
  await page.getByText(/Calibration · 1 m across/).waitFor();
  const input = page.getByLabel("CSV", { exact: true });
  await input.fill("t_s,x_m,y_m\n0,0,0\n1,0,4");
  await click("Measure path");
  await page.getByText(/Distance change: -1.000/).waitFor();
  await page.locator(".plots svg").last().waitFor();
  const dashed = page.locator(".plots svg [stroke-dasharray]");
  if (!(await dashed.getAttribute("d"))?.includes("M42 26H330"))
    throw Error("Wrong baseline interval");
  await input.fill("t_s,x_m,y_m\n0,0,0\n1,3,4\n3,12,8");
  await click("Measure path");
  await page.getByText(/Coverage contains gaps/).waitFor();
  await page.getByText(/Sample data · 3 rows/).click();
  await page.getByRole("cell", { name: "Gap", exact: true }).waitFor();
  await page.getByText(/33.333%/).waitFor();
  if (await page.locator(".plots svg [stroke-dasharray]").count())
    throw Error("Invalid baseline plotted");
  await page.getByText(/Sample data · 3 rows/).click();
  console.log("Coverage, gap table and compatible reference passed");
  console.log("Video calibration and trial comparison passed");
  for (const clip of ["blank", "marker"]) {
    await page
      .getByLabel("Local video")
      .setInputFiles(".local/" + clip + ".webm");
    await page.waitForFunction(
      () => document.querySelector("video")?.readyState >= 2,
    );
    await point(20, 20);
    await point(70, 20);
    await click("Track green marker");
    if (clip === "blank") {
      await page.getByText(/No automatic samples accepted/).waitFor();
      continue;
    }
    await page.getByText(/Samples: 10 /).waitFor();
    await click("Use video samples");
    const rows = (await page.getByLabel("CSV", { exact: true }).inputValue())
      .split("\n")
      .slice(1)
      .map((row) => row.split(",").map(Number));
    const width = await video.evaluate((v) => v.getBoundingClientRect().width);
    const measured = rows.at(-1)[1] - rows[0][1];
    if (Math.abs(measured - (90 * width) / 320 / 50) > 0.12)
      throw Error("Inaccurate marker displacement " + measured);
    console.log("Automatic marker and rejection checks passed");
  }
  await click(/^Checks/);
  await finding("FAIL", "max_voltage");
  await click(/^Design$/);
  await click(/Disconnect Supply/);
  await page.getByText("Connect ports", { exact: true }).click();
  for (const name of ["Output", "Input"]) {
    const box = page.getByRole("combobox", { name: new RegExp("^" + name) });
    await box.focus();
    await box.press("ArrowDown");
  }
  await page.getByRole("button", { name: "Connect wire" }).press("Enter");
  await page.getByRole("combobox", { name: /^Output/ }).press("ArrowDown");
  await page.getByText(/Disconnect its driver first/).waitFor();
  if (!(await page.getByRole("button", { name: "Connect wire" }).isDisabled()))
    throw Error("Duplicate driver allowed");
  await click(/Disconnect Supply/);
  console.log("Keyboard wiring passed");
  const wire = async () => {
    await page.locator(".canvas").scrollIntoViewIfNeeded();
    const from = await page
      .locator(".react-flow__handle.source")
      .first()
      .boundingBox();
    const to = await page
      .locator(".react-flow__handle.target")
      .first()
      .boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
      steps: 20,
    });
    await page.mouse.up();
  };
  await wire();
  await page.getByRole("button", { name: /Disconnect Supply/ }).waitFor();
  await page.getByLabel(/supply .V./i).fill("5");
  await page.getByText("Battery and power phases").click();
  await page.getByText("Design requirements").click();
  await page.getByLabel("Loaded RPM").fill("60");
  await page.getByLabel("Wheel radius (m)").fill("0.05");
  await page.getByLabel("Project budget (INR)").fill("50");
  await page.getByLabel("Item cost (INR)").fill("75");
  await click("Add battery");
  for (const [i, value] of [10, 8, 2, 4, 5, 0.8, 0.8, 3600, 4, 0].entries())
    await page.locator(".energy input").nth(i).fill(String(value));
  if (!(await page.getByRole("button", { name: "Run checks" }).isDisabled()))
    throw Error("Dirty draft check enabled");
  await page.route(
    "**/api/projects/*/revisions",
    (route) =>
      route.fulfill({ status: 409, json: { detail: "Stale test revision" } }),
    { times: 1 },
  );
  await click("Save revision");
  await page.getByRole("alert").waitFor();
  if ((await page.getByLabel(/supply .V./i).inputValue()) !== "5")
    throw Error("Draft lost after conflict");
  await click("Dismiss");
  await click(/^Checks/);
  if (
    !(await page
      .locator('article[data-rule="max_voltage"]')
      .getByRole("button", { name: "Locate meter / in" })
      .isDisabled())
  )
    throw Error("Stale link enabled");
  await click(/^Design$/);
  await click("Save revision");
  await click("Run checks");
  await finding("CONDITIONAL", "battery");
  await finding("PASS", "max_voltage");
  await finding("FAIL", "budget");
  await page.getByText(/0.3142 m.s/).waitFor();
  await click("History");
  const voltageRow = page
    .locator(".compare tr")
    .filter({ hasText: "voltage_v" });
  await voltageRow.waitFor();
  if ((await voltageRow.locator("td").allTextContents()).join(",") !== "9,5")
    throw Error("Revision comparison lost voltage");
  const pair = page.locator(".outcomes tr").filter({ hasText: "max_voltage" });
  await pair.locator('[data-status="FAIL"]').waitFor();
  await pair.locator('[data-status="PASS"]').waitFor();
  await pair.getByRole("button", { name: "R1 · meter / in" }).click();
  await page.locator('.portRow[aria-label="meter / in"]:focus').waitFor();
  await page.getByText("Viewing history", { exact: false }).first().waitFor();
  await click("History");
  await page.getByLabel("Revision history").selectOption({ index: 0 });
  await click("History");
  await page.getByLabel("Revision history").selectOption({ index: 1 });
  await click(/^Checks/);
  await click("View last saved check");
  await finding("FAIL", "max_voltage");
  await click("Run checks");
  await finding("FAIL", "max_voltage");
  await page.getByText(/Margin -4 V/).waitFor();
  await page
    .locator('fieldset:enabled article[data-rule="max_voltage"] button:enabled')
    .first()
    .waitFor();
  await page
    .locator('article[data-rule="max_voltage"]')
    .getByRole("button", { name: "Locate meter / in" })
    .press("Enter");
  await page.locator('.portRow[aria-label="meter / in"]:focus').waitFor();
  if ((await page.getByLabel("Component name").inputValue()) !== "Meter")
    throw Error("Wrong endpoint");
  await click(/^Checks/);
  await page.route(
    "**/api/revisions/*/validate",
    async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      json.engine = "1.0";
      json.findings = json.findings.map(({ rule, status, evidence }) => ({
        rule,
        status,
        evidence,
      }));
      await route.fulfill({ response, json });
    },
    { times: 1 },
  );
  await click("Run checks");
  await page
    .getByText(/Legacy result/)
    .first()
    .waitFor();
  if (await page.locator(".portLinks button").count())
    throw Error("Invented legacy link");
  console.log(
    "Stale evidence, comparison, exact keyboard focus and legacy results passed",
  );
  await click(/^Design$/);
  await click("Add component");
  await page.getByLabel("Component name").fill("Encoder");
  await page.getByLabel("Port type").selectOption("signal");
  await click("Add port");
  await click("Save as new revision");
  await page.getByText("Encoder", { exact: true }).first().waitFor();
  console.log("Editor, connection, revision and CSV checks passed");
  await click("History");
  const exportEvent = page.waitForEvent("download");
  await click("Export saved project");
  const archive = await exportEvent;
  await click(/‹ Projects/);
  await page.locator('.projectRow [data-state="Outdated"]').waitFor();
  await page.getByText(/Last checked R1/).waitFor();
  for (let i = 0; i < 12; i++) {
    const name = "Fixture " + String(i).padStart(2, "0");
    await page.getByLabel("Name", { exact: true }).fill(name);
    await click("Create project");
    await page.getByRole("heading", { name, exact: true }).waitFor();
    await click(/‹ Projects/);
  }
  await click(/^Next$/);
  await page.getByText(/Page 2 · 1 shown/).waitFor();
  await page.getByLabel("Sort projects").selectOption("oldest");
  await page.getByText(/Page 1 · 12 shown/).waitFor();
  await page
    .getByRole("combobox", { name: "Filter by Validation profile" })
    .selectOption("generic");
  await page.getByText(/No projects here/).waitFor();
  await page
    .getByRole("combobox", { name: "Filter by Validation profile" })
    .selectOption("rover");
  await page.getByLabel("Search all projects").fill("BENCH");
  await page.getByText(/Page 1 · 1 shown/).waitFor();
  await page.locator('.projectRow [data-state="Outdated"]').waitFor();
  console.log(
    "Outcome links, outdated summary, pagination, sort, filter and search passed",
  );
  await page.getByText("Import project copy").click();
  await page.getByLabel("Import project file").setInputFiles({
    name: "project.json",
    mimeType: "application/json",
    buffer: await readFile(await archive.path()),
  });
  await page.getByRole("heading", { name: "Bench rover (copy)" }).waitFor();
  await click("History");
  if (
    (await page.getByLabel("Revision history").locator("option").count()) !== 3
  )
    throw Error("Missing copied history");
  console.log("Export and non-destructive import passed");
  await click(/^Design$/);
  await page.getByText("Shared component catalog").click();
  await click("Save catalog version");
  await page
    .getByLabel("Catalog version")
    .locator("option")
    .first()
    .waitFor({ state: "attached" });
  await click("Insert catalog copy");
  await page.getByText(/Based on .*v1/).waitFor();
  console.log("Catalog insert passed");
} finally {
  server.kill("SIGINT");
  await browser?.close();
  await done;
}

if (packaged) {
  const file = root + "/workspace.bcheck";
  const run = (args, home = root) =>
    execFileSync(launch, args, {
      env: { ...env, XDG_DATA_HOME: home },
      stdio: "inherit",
      timeout: 60000,
    });
  run(["backup", file]);
  run(["check", file]);
  run(["recover", file, root + "/recovered"]);
  run(["--persistent", "--smoke"], root + "/recovered");
  console.log("Packaged backup, check, recovery and native relaunch passed");
}
