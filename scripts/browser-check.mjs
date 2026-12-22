import chromium from "@sparticuz/chromium";
import { chromium as pw } from "playwright-core";
import { spawn } from "node:child_process";
import { once } from "node:events";
const server = spawn(
  process.cwd() + "/.venv/bin/python",
  ["-m", "buildcheck", "--demo"],
  { cwd: "backend", stdio: ["ignore", "pipe", "inherit"] },
);
let browser;
try {
  const url = (await once(server.stdout, "data"))[0].toString().trim().slice(5);
  browser = await pw.launch({
    executablePath: await chromium.executablePath(),
    args: chromium.args,
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(4000);
  await page.route("**/*", (route) =>
    route.request().url().startsWith("http://127.0.0.1:8765/")
      ? route.continue()
      : route.abort(),
  );
  await page.goto(url);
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
  await click("Save revision");
  await click("Run checks");
  await page.getByText(/PASS.*max_voltage/).waitFor();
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
} finally {
  server.kill();
  await browser?.close();
}
