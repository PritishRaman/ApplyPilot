import "dotenv/config";
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const profileFlag = args.indexOf("--profile");
const profilePath = profileFlag >= 0 ? path.resolve(args[profileFlag + 1] || "") : "";
if (profileFlag >= 0 && !args[profileFlag + 1]) {
  console.error("Pass a JSON file after --profile.");
  process.exit(2);
}
let profile = {};
if (profilePath) {
  if (!fs.existsSync(profilePath)) {
    console.error("Profile JSON not found: " + profilePath);
    process.exit(2);
  }
  profile = JSON.parse(fs.readFileSync(profilePath, "utf8"));
}
const config = {
  name: process.env.APPLYPILOT_NAME || profile.name || "",
  email: process.env.APPLYPILOT_EMAIL || profile.email || "",
  phone: process.env.APPLYPILOT_PHONE || profile.phone || "",
  resume: process.env.APPLYPILOT_RESUME || profile.resumePath || ""
};
const missing = Object.entries(config).filter(([, value]) => !String(value).trim()).map(([key]) => key);
if (missing.length) {
  console.error("Missing profile values: " + missing.join(", ") + ". Edit the local profile JSON or set APPLYPILOT_* in .env.");
  process.exit(2);
}
const target = args.find((arg, index) => /^https:\/\//i.test(arg));
const doSubmit = args.includes("--submit");
const dryRun = args.includes("--dry-run");
if (!target || (!dryRun && !/^https:\\/\\//i.test(target)) || (dryRun && !/^http:\\/\\/(127\\.0\\.0\\.1|localhost)(:\\d+)?\\//i.test(target))) {
  console.error('Usage: npm run apply -- --profile ./applypilot-profile.json "https://job-application-url" [--submit]');
  process.exit(2);
}
const resumeCandidate = path.isAbsolute(config.resume)
  ? config.resume
  : path.resolve(profilePath ? path.dirname(profilePath) : process.cwd(), config.resume);
const resume = path.resolve(resumeCandidate);
if (!fs.existsSync(resume)) {
  console.error("Resume file not found: " + resume);
  process.exit(2);
}
const answersPath = process.env.APPLYPILOT_ANSWERS || profile.answersPath || "";
const answersFile = answersPath
  ? path.resolve(profilePath ? path.dirname(profilePath) : process.cwd(), answersPath)
  : "";
const answers = {
  ...(profile.answers && typeof profile.answers === "object" ? profile.answers : {}),
  ...(answersFile && fs.existsSync(answersFile) ? JSON.parse(fs.readFileSync(answersFile, "utf8")) : {})
};
const proofDir = path.resolve(process.env.APPLYPILOT_PROOF_DIR || "artifacts");
fs.mkdirSync(proofDir, { recursive: true });
async function saveProof(page, stage) {
  const file = path.join(proofDir, `applypilot-${stage}-${new Date().toISOString().replace(/[:.]/g, "-")}.png`);
  await page.screenshot({ path: file, fullPage: true });
  return file;
}
async function writeResult(payload) {
  const file = path.join(proofDir, `applypilot-result-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  await fs.promises.writeFile(file, JSON.stringify({
    schemaVersion: 1,
    createdAt: new Date().toISOString(),
    ...payload
  }, null, 2) + "\n", "utf8");
  return file;
}

const browser = await chromium.launch({ headless: dryRun ? true : false });
const context = await browser.newContext({ acceptDownloads: false });
let page = await context.newPage();
try {
  await page.goto(target, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(1500);

  const hasForm = await page.locator("form input,form textarea,form select,input[type='file']").count() > 0;
  if (!hasForm) {
    let applyControl = page.getByRole("link", { name: /apply now|apply for this job|apply to this job|apply on company website/i }).last();
    if (!(await applyControl.count())) {
      applyControl = page.getByRole("button", { name: /apply now|apply for this job|apply to this job/i }).last();
    }
    if (await applyControl.count()) {
      const popupPromise = context.waitForEvent("page", { timeout: 2500 }).catch(() => null);
      await applyControl.click();
      const popup = await popupPromise;
      if (popup) page = popup;
      await page.waitForLoadState("domcontentloaded", { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(1500);
      console.log("Opened the employer application form from the job listing.");
    }
  }

  const fields = [
    { label: /first name/i, value: config.name.split(/\s+/)[0] },
    { label: /last name/i, value: config.name.split(/\s+/).slice(1).join(" ") },
    { label: /full name|your name|^name$/i, value: config.name },
    { label: /email/i, value: config.email },
    { label: /phone|mobile/i, value: config.phone }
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
  let resumeFileIndex = -1;
  const fileCount = await fileInputs.count();
  if (fileCount) {
    for (let i = 0; i < fileCount; i++) {
      const input = fileInputs.nth(i);
      const details = await input.evaluate(node => {
        const id = node.id;
        const label = id ? document.querySelector('label[for="' + CSS.escape(id) + '"]') : null;
        return [node.name, node.getAttribute("aria-label"), label?.innerText, node.getAttribute("accept")].filter(Boolean).join(" ").toLowerCase();
      });
      if (/resume|curriculum vitae|\bcv\b/.test(details) || /application\/pdf|\.pdf/.test(details)) {
        resumeFileIndex = i;
        break;
      }
    }
    if (resumeFileIndex < 0 && fileCount === 1) resumeFileIndex = 0;
    if (resumeFileIndex >= 0) {
      await fileInputs.nth(resumeFileIndex).setInputFiles(resume);
      resumeAttached = true;
      filled.push("resume");
    }
  }

  async function inspectRequiredFields(applyKnownAnswers = false) {
    const unresolved = [];
    resumeAttached = resumeFileIndex >= 0
      ? await fileInputs.nth(resumeFileIndex).evaluate(node => Boolean(node.files && node.files.length > 0)).catch(() => false)
      : false;
    if (!resumeAttached) unresolved.push("Resume upload field not found or resume not attached");
    const inputs = page.locator("input[required],textarea[required],select[required]");
    const checkedRadioGroups = new Set();
    for (let i = 0; i < await inputs.count(); i++) {
      const el = inputs.nth(i);
      if (!(await el.isVisible().catch(() => false))) continue;
      const inputType = (await el.getAttribute("type") || "").toLowerCase();
      if (inputType === "file") continue;
      const label = await el.evaluate(node => {
        const id = node.id;
        const associated = id ? document.querySelector('label[for="' + CSS.escape(id) + '"]') : null;
        return (associated && associated.innerText) || node.getAttribute("aria-label")
          || node.name || node.placeholder || node.tagName;
      });
      if (inputType === "checkbox") {
        if (!(await el.isChecked().catch(() => false))) unresolved.push(label + " (manual checkbox decision required)");
        continue;
      }
      if (inputType === "radio") {
        const groupName = await el.getAttribute("name");
        const key = groupName || label;
        if (checkedRadioGroups.has(key)) continue;
        checkedRadioGroups.add(key);
        const group = groupName
          ? page.locator('input[type="radio"][name="' + CSS.escape(groupName) + '"]')
          : el;
        if (!(await group.evaluateAll(nodes => nodes.some(node => node.checked)))) {
          unresolved.push(label + " (manual radio choice required)");
        }
        continue;
      }
      let value = await el.inputValue().catch(() => "");
      if (!value && applyKnownAnswers && answers[label] !== undefined) {
        const tagName = await el.evaluate(node => node.tagName.toLowerCase());
        if (tagName === "select") {
          const answer = String(answers[label]);
          const selected = await el.selectOption({ label: answer }).catch(() => el.selectOption(answer));
          if (!selected?.length) unresolved.push(label);
        } else {
          await el.fill(String(answers[label])).catch(() => unresolved.push(label));
        }
        value = await el.inputValue().catch(() => "");
      }
      if (!value) unresolved.push(label);
    }
    return [...new Set(unresolved)];
  }

  let unresolved = await inspectRequiredFields(true);
  const reviewScreenshot = await saveProof(page, "review");
  console.log(JSON.stringify({ url: page.url(), filled, unresolved, reviewScreenshot }, null, 2));
  if (dryRun) {
    const resultFile = await writeResult({ stage: "review", target, finalUrl: page.url(), filled, remainingRequiredFields: unresolved, reviewScreenshot, submissionAttempted: false, dryRun: true });
    console.log(JSON.stringify({ stage: "review", remainingRequiredFields: unresolved, submissionAttempted: false, dryRun: true, resultFile }, null, 2));
    console.log("DRY_RUN_REVIEW_READY: stopped before any submit action.");
  } else if (!doSubmit) {
    console.log("Review mode: complete any highlighted required fields in the visible browser. Nothing will be submitted.");
    await page.pause();
    const remaining = await inspectRequiredFields(false);
    const finalReviewScreenshot = await saveProof(page, "final-review");
    const resultFile = await writeResult({
      stage: "review",
      target,
      finalUrl: page.url(),
      filled,
      remainingRequiredFields: remaining,
      reviewScreenshot,
      finalReviewScreenshot,
      submissionAttempted: false
    });
    console.log(JSON.stringify({ remainingRequiredFields: remaining, submissionAttempted: false, resultFile }, null, 2));
  } else {
    console.log("Submission mode is enabled. Review the employer, resume, answers and declarations in the visible browser; resume the inspector only when ready.");
    await page.pause();
    unresolved = await inspectRequiredFields(false);
    if (unresolved.length) {
      console.error("Stopped: required fields remain incomplete. Nothing submitted: " + unresolved.join("; "));
      const resultFile = await writeResult({
        stage: "blocked",
        target,
        finalUrl: page.url(),
        filled,
        remainingRequiredFields: unresolved,
        reviewScreenshot,
        submissionAttempted: false
      });
      console.log(JSON.stringify({ resultFile }, null, 2));
      process.exitCode = 3;
    } else {
      const finalReviewScreenshot = await saveProof(page, "final-review");
      const submit = page.getByRole("button", { name: /submit application|submit|apply now/i }).last();
      if (!(await submit.count()) || !(await submit.isEnabled().catch(() => false))) {
        throw new Error("No enabled recognizable submit button; stopped safely.");
      }
      console.log(JSON.stringify({ finalReviewScreenshot, readyToSubmit: true }, null, 2));
      await submit.click();
      await page.waitForTimeout(2500);
      const submittedScreenshot = await saveProof(page, "post-submit");
      const bodyText = await page.locator("body").innerText().catch(() => "");
      const confirmationDetected = /thank you|application (has been )?submitted|successfully applied|we have received your application/i.test(bodyText);
      const resultFile = await writeResult({
        stage: "submitted",
        target,
        postSubmitUrl: page.url(),
        submittedAt: new Date().toISOString(),
        submittedScreenshot,
        confirmationTextDetected: confirmationDetected,
        filled,
        warning: "Phrase detection is only a hint. Verify the employer confirmation and screenshot before importing this result into ApplyPilot."
      });
      console.log(JSON.stringify({
        postSubmitUrl: page.url(),
        submittedScreenshot,
        confirmationTextDetected: confirmationDetected,
        resultFile,
        warning: "A detected phrase is not proof of acceptance. Verify the employer confirmation manually before marking Applied."
      }, null, 2));
      await page.pause();
    }
  }
} finally {
  await browser.close();
}
