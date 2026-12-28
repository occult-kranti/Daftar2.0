import { chromium } from "playwright-core";

import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
p.on("pageerror", (e) => console.error(e.message));
p.setDefaultTimeout(10000);
const button = (n) =>
  p.getByRole("button", { name: n, exact: true }).first().click();
const shot = (name) =>
  p.screenshot({ path: ".sites-runtime/" + name + ".png" });
try {
  await mkdir(".sites-runtime", { recursive: true });
  assert.match(process.env.URL || "", /^http:\/\/127\.0\.0\.1:\d+$/);
  await p.goto(process.env.URL);
  await button("Assign a task");
  await p.getByLabel("Deliverable", { exact: true }).selectOption("writing");
  await p
    .getByLabel("Assignment", { exact: true })
    .fill(
      "Write a two sentence checklist for a workspace backup. Include a restore test.",
    );
  await button("Draft order");
  await p.getByText("Change owner").click();
  await p.getByLabel("Transfer to").selectOption("daisy");
  assert.ok(
    await p.getByRole("button", { name: "Transfer", exact: true }).isDisabled(),
  );
  await p.getByLabel("Handoff note").fill("Please own the backup checklist.");
  await button("Transfer");
  await p
    .getByText("Please own the backup checklist.", { exact: false })
    .first()
    .waitFor({ state: "attached" });
  await button("Approve & run");
  const delivery = p.locator(".delivery").first();
  await delivery.waitFor({ timeout: 125000 });
  const first = await delivery.textContent();
  console.log("Original", first);
  await p.getByText("Feedback and reviewer").click();
  await p
    .getByLabel("Handoff note")
    .fill("Add a reminder to check free space.");
  await button("Request revision");
  await button("Approve & run");
  await delivery.waitFor({ timeout: 125000 });
  const revised = await delivery.textContent();
  console.log("Revision", revised);
  assert.notEqual(revised, first);
  assert.match(revised, /free space|available space|disk space|storage space/i);
  assert.doesNotMatch(revised, /Please own the backup|Revision requested/i);
  const prior = p.locator("details").filter({ hasText: "Version 1 ·" }).last();
  await prior.locator("summary").click();
  if (await prior.getByText("Read previous version").count())
    await button("Read previous version");
  await prior.locator("p").waitFor();
  assert.equal((await prior.locator("p").textContent()).trim(), first.trim());
  await shot("history");
  await button("Verify artifact");
  await button("Accept work");
  await button("Release locally");
  const [file] = await Promise.all([
    p.waitForEvent("download"),
    button("Download artifact"),
  ]);
  const data = JSON.parse(
    await (await import("node:fs/promises")).readFile(await file.path()),
  );
  assert.equal(data.text.trim(), revised.trim());
  console.log("Verified", data.model, data.text.length);
} catch (e) {
  console.log(
    await p.locator("aside").innerText(),
    await p.locator("output").allTextContents(),
  );
  throw e;
} finally {
  await browser.close();
}
