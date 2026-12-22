import chromium from "@sparticuz/chromium";
import { chromium as pw } from "playwright-core";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
const packaged = process.argv.includes("--release");
const launch =
  process.cwd() +
  (packaged ? "/dist/linux-v1/BuildCheck/BuildCheck" : "/BuildCheck");
const root = mkdtempSync(tmpdir() + "/bc-");
const env = { ...process.env, XDG_DATA_HOME: root };
const mode = packaged ? /Local MongoDB/ : /Temporary demo/;
const server = spawn(
  launch,
  packaged ? ["--persistent", "--browser"] : ["--browser"],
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
    packaged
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
  for (const name of ["Create project", "Save revision", "Run checks"])
    await page.getByRole("button", { name }).click();
  await page.getByText(/FAIL.*max_voltage/).waitFor();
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
  await page.getByRole("button", { name: "Measure path" }).click();
  await page.getByText(/distance_m.*5/).waitFor();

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
  await page.getByText(/observed_s.*0.5/).waitFor();
  await page.getByLabel("Compare trial").selectOption({ index: 2 });
  await page.getByText(/Distance change: -4.000/).waitFor();
  console.log("Video calibration and trial comparison passed");
  const click = (name) => page.getByRole("button", { name }).click();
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
  await click(/Disconnect Supply/);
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
  await click("Save revision");
  await click("Run checks");
  await page.getByText(/CONDITIONAL.*battery/).waitFor();
  await page.getByText(/PASS.*max_voltage/).waitFor();
  await page.getByText(/FAIL.*budget/).waitFor();
  await page.getByText(/0.3142 m.s/).waitFor();
  await page.getByLabel("Revision history").selectOption({ index: 1 });
  await click("Run checks");
  await page.getByText(/FAIL.*max_voltage/).waitFor();
  await click("Add component");
  await page.getByLabel("Component name").fill("Encoder");
  await page.getByLabel("Port type").selectOption("signal");
  await click("Add port");
  await click("Save revision");
  await page.getByText("Encoder", { exact: true }).first().waitFor();
  console.log("Editor, connection, revision and CSV checks passed");
  const exportEvent = page.waitForEvent("download");
  await click("Export saved project");
  const archive = await exportEvent;
  await page.getByText("Import project copy").click();
  await page.getByLabel("Import project file").setInputFiles({
    name: "project.json",
    mimeType: "application/json",
    buffer: await readFile(await archive.path()),
  });
  await page.getByRole("heading", { name: "Bench rover (copy)" }).waitFor();
  if (
    (await page.getByLabel("Revision history").locator("option").count()) !== 3
  )
    throw Error("Missing copied history");
  console.log("Export and non-destructive import passed");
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
