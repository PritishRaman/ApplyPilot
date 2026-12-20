import "dotenv/config";
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const required = ["APPLYPILOT_NAME", "APPLYPILOT_EMAIL", "APPLYPILOT_PHONE", "APPLYPILOT_RESUME"];
for (const key of required) {
  if (!process.env[key]) {
    console.error(`Missing ${key}. Set it locally; never commit personal data.`);
    process.exit(2);
  }
}
const target = process.argv[2];
const doSubmit = process.argv.includes("--submit");
if (!target || !/^https:\/\//i.test(target)) {
  console.error("Usage: npm run apply -- <https-job-application-url> [--submit]");
  process.exit(2);
}
const resume = path.resolve(process.env.APPLYPILOT_RESUME);
if (!fs.existsSync(resume)) {
  console.error("Resume file not found: " + resume);
  process.exit(2);
}
const answersPath = process.env.APPLYPILOT_ANSWERS || "";
const answers = answersPath && fs.existsSync(answersPath)
  ? JSON.parse(fs.readFileSync(answersPath, "utf8")) : {};

const browser = await chromium.launch({ headless: false });
const context = await browser.newContext({ acceptDownloads: false });
const page = await context.newPage();
try {
  await page.goto(target, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(1500);

  const fields = [
    { label: /first name/i, value: process.env.APPLYPILOT_NAME.split(/\s+/)[0] },
    { label: /last name/i, value: process.env.APPLYPILOT_NAME.split(/\s+/).slice(1).join(" ") },
    { label: /full name|your name/i, value: process.env.APPLYPILOT_NAME },
    { label: /email/i, value: process.env.APPLYPILOT_EMAIL },
    { label: /phone|mobile/i, value: process.env.APPLYPILOT_PHONE }
  ];
  const filled = [];
  for (const item of fields) {
    const locator = page.getByLabel(item.label).first();
    if (await locator.count() && await locator.isVisible().catch(() => false)) {
      const tag = await locator.evaluate(el => el.tagName.toLowerCase());
      if (tag === "input" || tag === "textarea") {
        await locator.fill(item.value).catch(() => {});
        filled.push(String(item.label));
      }
    }
  }

  const fileInputs = page.locator('input[type="file"]');
  let resumeAttached = false;
  if (await fileInputs.count()) {
    await fileInputs.first().setInputFiles(resume);
    resumeAttached = true;
    filled.push("resume");
  }

  const unresolved = [];
  if (!resumeAttached) unresolved.push("Resume upload field not found; resume was not attached");
  const inputs = page.locator("input[required],textarea[required],select[required]");
  for (let i = 0; i < await inputs.count(); i++) {
    const el = inputs.nth(i);
    if (!(await el.isVisible().catch(() => false))) continue;
    const inputType = (await el.getAttribute("type") || "").toLowerCase();
    if (inputType === "file") continue;
    const label = await el.evaluate(node => {
      const id = node.id;
      return (id && document.querySelector(`label[for="${CSS.escape(id)}"]`)?.innerText)
        || node.getAttribute("aria-label") || node.name || node.placeholder || node.tagName;
    });
    if (inputType === "checkbox") {
      if (!(await el.isChecked().catch(() => false))) unresolved.push(label + " (checkbox requires manual review)");
      continue;
    }
    if (inputType === "radio") {
      const groupName = await el.getAttribute("name");
      const group = groupName ? page.locator(`input[type="radio"][name="${groupName.replace(/["\\]/g, "\\  const fileInputs = page.locator('input[type="file"]');
  if (await fileInputs.count()) {
    await fileInputs.first().setInputFiles(resume);
    filled.push("resume");
  }

  const unresolved = [];
  const inputs = page.locator("input[required],textarea[required],select[required]");
  for (let i = 0; i < await inputs.count(); i++) {
    const el = inputs.nth(i);
    if (!(await el.isVisible().catch(() => false))) continue;
    const inputType = await el.getAttribute("type");
    if (inputType === "file") continue;
    const value = await el.inputValue().catch(() => "");
    if (!value) {
      const label = await el.evaluate(node => {
        const id = node.id;
        return (id && document.querySelector(`label[for="${CSS.escape(id)}"]`)?.innerText)
          || node.getAttribute("aria-label") || node.name || node.placeholder || node.tagName;
      });
      if (answers[label] !== undefined) await el.fill(String(answers[label])).catch(() => unresolved.push(label));
      else unresolved.push(label);
    }
  }")}"]`) : el;
      if (!(await group.evaluateAll(nodes => nodes.some(node => node.checked)))) unresolved.push(label + " (radio choice requires manual review)");
      continue;
    }
    let value = await el.inputValue().catch(() => "");
    if (!value && answers[label] !== undefined) {
      await el.fill(String(answers[label])).catch(() => unresolved.push(label));
      value = await el.inputValue().catch(() => "");
    }
    if (!value) unresolved.push(label);
  }

  console.log(JSON.stringify({ url: page.url(), filled, unresolved }, null, 2));
  if (unresolved.length) {
    console.error("Stopped: required questions need verified answers. Nothing submitted.");
    await page.pause();
    process.exitCode = 3;
  } else if (!doSubmit) {
    console.log("Review mode: form populated but not submitted. Pass --submit to submit.");
    await page.pause();
  } else {
    const submit = page.getByRole("button", { name: /submit application|submit|apply now/i }).last();
    if (!(await submit.count())) throw new Error("No recognizable submit button; stopped safely.");
    console.log("Submitting application to the employer page.");
    await submit.click();
    await page.waitForTimeout(2500);
    console.log("Post-submit URL: " + page.url());
    console.log("Verify the employer confirmation on screen before recording an application as submitted.");
    await page.pause();
  }
} finally {
  await browser.close();
}
