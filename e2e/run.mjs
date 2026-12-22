import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";
import { PDFDocument, StandardFonts } from "pdf-lib";
import fs from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";

const base = (process.env.E2E_BASE_URL || "").replace(/\/$/, "");
const url = process.env.SUPABASE_URL, anon = process.env.SUPABASE_ANON_KEY, service = process.env.SUPABASE_SERVICE_ROLE_KEY;
const headSha = process.env.GITHUB_HEAD_SHA;
for (const [key, value] of Object.entries({ E2E_BASE_URL: base, SUPABASE_URL: url, SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: service, GITHUB_HEAD_SHA: headSha })) {
  if (!value) throw new Error(`Missing required environment value: ${key}`);
}
const state = JSON.parse(await fs.readFile("e2e/.state.json", "utf8"));
const [primary, secondary] = state.users;
const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
const userClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
const otherClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
let browser, resumePath, applicationId, jobId;
const log = (message) => console.log(`E2E: ${message}`);
try {
  const versionResponse = await fetch(`${base}/api/version`, { redirect: "follow" });
  assert.equal(versionResponse.status, 200, "production /api/version must return 200");
  const version = await versionResponse.json();
  assert.equal(version.commitSha, headSha, `deployed SHA mismatch: deployed=${version.commitSha}, workflow=${headSha}`);
  log(`DEPLOYMENT_OK status=${versionResponse.status} commit=${version.commitSha}`);

  const { data: auth, error: authError } = await userClient.auth.signInWithPassword({ email: primary.email, password: primary.password });
  assert.ifError(authError);
  assert.ok(auth.session?.access_token, "Supabase session was not established");
  log(`AUTH_OK user=${auth.user.id} session=established`);
  const { data: otherAuth, error: otherAuthError } = await otherClient.auth.signInWithPassword({ email: secondary.email, password: secondary.password });
  assert.ifError(otherAuthError);
  assert.ok(otherAuth.session?.access_token, "Second test user session missing");

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  page.drawText("Alex E2E Candidate\nJava Spring Boot REST API SQL Bengaluru entry level software engineer", { x: 48, y: 700, size: 13, font, lineHeight: 20 });
  const pdfPath = path.resolve("e2e/artifacts/sample-resume.pdf");
  await fs.mkdir(path.dirname(pdfPath), { recursive: true });
  await fs.writeFile(pdfPath, await pdf.save());

  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ acceptDownloads: true });
  const pageUI = await context.newPage();
  const storageKey = `sb-${new URL(url).hostname.split(".")[0]}-auth-token`;
  await pageUI.addInitScript(({ key, session }) => localStorage.setItem(key, JSON.stringify(session)), { key: storageKey, session: auth.session });
  const site = await pageUI.goto(base, { waitUntil: "domcontentloaded", timeout: 60000 });
  assert.equal(site.status(), 200, "production page did not return 200");
  await pageUI.waitForFunction(() => document.querySelector("#cloudConnect")?.dataset.connected === "1", null, { timeout: 30000 });
  log("BROWSER_AUTH_OK app reports cloud session connected");

  await pageUI.locator('[data-tab="profile"]').click();
  await pageUI.locator("#resume").setInputFiles(pdfPath);
  await pageUI.waitForFunction(() => document.querySelector("#resumeStat")?.textContent === "Ready", null, { timeout: 60000 });
  const { data: resumeRow, error: resumeReadError } = await admin.schema("applypilot").from("resumes").select("id,user_id,file_path,original_filename").eq("user_id", primary.id).eq("is_primary", true).single();
  assert.ifError(resumeReadError);
  resumePath = resumeRow.file_path;
  assert.ok(resumePath.startsWith(primary.id + "/"), "resume path is not scoped to owner");
  await pageUI.reload({ waitUntil: "domcontentloaded" });
  await pageUI.waitForFunction(() => document.querySelector("#resumeStat")?.textContent === "Ready", null, { timeout: 30000 });
  log(`RESUME_OK uploaded_and_retrieved filename=${resumeRow.original_filename}`);

  const objectUrl = `${url}/storage/v1/object/authenticated/applypilot-resumes/${resumePath.split("/").map(encodeURIComponent).join("/")}`;
  const noSession = await fetch(objectUrl, { headers: { apikey: anon } });
  assert.ok([401, 403].includes(noSession.status), `unauthenticated storage read unexpectedly returned ${noSession.status}`);
  const ownerRead = await fetch(objectUrl, { headers: { apikey: anon, authorization: `Bearer ${auth.session.access_token}` } });
  assert.equal(ownerRead.status, 200, "owner could not read their resume");
  const otherRead = await fetch(objectUrl, { headers: { apikey: anon, authorization: `Bearer ${otherAuth.session.access_token}` } });
  assert.ok([401, 403].includes(otherRead.status), `second user read unexpectedly returned ${otherRead.status}`);
  log(`STORAGE_PRIVACY_OK anonymous=${noSession.status} owner=${ownerRead.status} other_user=${otherRead.status}`);

  await pageUI.locator("#profileName").fill("Alex E2E Candidate");
  await pageUI.locator("#profilePhone").fill("+919999999999");
  await pageUI.locator("#profileSkills").fill("Java, Spring Boot, REST APIs, SQL");
  await pageUI.locator("#profileEducation").fill("B.Tech Computer Science");
  await pageUI.locator("#profileExperience").fill("Entry-level Java backend project experience");
  await pageUI.locator("#saveCloudPrefs").click();
  await pageUI.waitForFunction(() => /Preferences and reviewed candidate profile saved/.test(document.querySelector("#cloudNote")?.textContent || ""), null, { timeout: 30000 });
  const { data: savedProfile, error: profileError } = await admin.schema("applypilot").from("profiles").select("full_name,phone").eq("user_id", primary.id).single();
  assert.ifError(profileError);
  assert.equal(savedProfile.full_name, "Alex E2E Candidate", "candidate profile name was not persisted");
  assert.equal(savedProfile.phone, "+919999999999", "candidate profile phone was not persisted");
  log("PROFILE_OK candidate profile persisted and verified");
  await pageUI.locator('[data-tab="discover"]').click();
  await pageUI.waitForFunction(() => document.querySelectorAll("#curatedJobs [data-curadd]").length > 0, null, { timeout: 30000 });
  const matched = pageUI.locator("#curatedJobs .job").first();
  assert.ok(await matched.locator(".badge").innerText(), "job match score was not rendered");
  log("MATCHING_OK curated job has a computed match score");

  await matched.locator("[data-curadd]").click();
  await pageUI.waitForFunction(() => /Application saved to cloud pipeline/.test(document.querySelector("#cloudNote")?.textContent || ""), null, { timeout: 30000 });
  const { data: jobs, error: jobError } = await admin.schema("applypilot").from("jobs").select("id,title,match_score").eq("user_id", primary.id).order("created_at", { ascending: false }).limit(5);
  assert.ifError(jobError);
  assert.ok(jobs.length > 0, "no matched job was persisted");
  jobId = jobs[0].id;
  assert.ok(Number.isInteger(jobs[0].match_score), "persisted job has no match score");
  const { data: apps, error: appError } = await admin.schema("applypilot").from("applications").select("id,job_id,status").eq("user_id", primary.id).eq("job_id", jobId);
  assert.ifError(appError);
  assert.equal(apps.length, 1, "application row was not persisted");
  applicationId = apps[0].id;
  await pageUI.reload({ waitUntil: "domcontentloaded" });
  await pageUI.locator('[data-tab="apps"]').click();
  await pageUI.waitForFunction(() => document.querySelectorAll("#appList [data-pack]").length > 0, null, { timeout: 30000 });
  const appCard = pageUI.locator("#appList .job").first();
  assert.ok((await appCard.innerText()).includes(jobs[0].title), "application did not reappear after reload");
  log(`PERSISTENCE_OK job_id=${jobId} application_id=${applicationId} status=${apps[0].status}`);

  const downloadPromise = pageUI.waitForEvent("download");
  await appCard.locator("[data-pack]").click();
  const download = await downloadPromise;
  const packPath = path.resolve("e2e/artifacts", download.suggestedFilename());
  await download.saveAs(packPath);
  const packText = await fs.readFile(packPath, "utf8");
  assert.ok(packText.length > 150 && packText.includes("APPLYPILOT APPLICATION PACK"), "downloaded application pack is empty or malformed");
  await pageUI.waitForFunction(async () => {
    const response = await fetch(window.location.origin + "/api/version");
    return response.ok;
  });
  const { data: material, error: materialError } = await admin.schema("applypilot").from("application_materials").select("cover_letter,answer_drafts,matched_evidence").eq("application_id", applicationId).single();
  assert.ifError(materialError);
  assert.ok(material.cover_letter.length > 40, "application pack cover letter was not persisted");
  assert.ok(Object.keys(material.answer_drafts).length > 0, "application pack answer drafts were not persisted");
  log(`APPLICATION_PACK_OK download_bytes=${packText.length} cover_letter_chars=${material.cover_letter.length} answer_drafts=${Object.keys(material.answer_drafts).length}`);

  await context.close();
  log("PRODUCTION_E2E_ALL_CHECKS_PASSED");
} finally {
  if (browser) await browser.close();
  await userClient.auth.signOut().catch(() => {});
  await otherClient.auth.signOut().catch(() => {});
}
