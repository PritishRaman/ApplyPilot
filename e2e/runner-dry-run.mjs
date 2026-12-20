import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";

const root = process.cwd();
const fixture = path.resolve("e2e/artifacts/runner-resume.pdf");
await fs.mkdir(path.dirname(fixture), { recursive: true });
await fs.writeFile(fixture, Buffer.from("%PDF-1.4\n% dry-run fixture\n"));
const html = `<!doctype html><html><body><form><label>Full name <input name="name" required></label><label>Email <input name="email" type="email" required></label><label>Phone <input name="phone" required></label><label>Resume <input name="resume" type="file" accept=".pdf" required></label><button type="submit">Submit application</button></form><script>document.querySelector('form').addEventListener('submit',e=>{e.preventDefault();document.body.dataset.submitted='true';});</script></body></html>`;
const server = createServer((req,res) => { res.writeHead(200, { "content-type": "text/html" }); res.end(html); });
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const target = `http://127.0.0.1:${server.address().port}/dummy`;
try {
  const child = spawn(process.execPath, ["runner/apply.mjs", "--dry-run", "--profile", "e2e/artifacts/runner-profile.json", target], {
    cwd: root, env: { ...process.env, APPLYPILOT_PROOF_DIR: "e2e/artifacts/runner" }, stdio: ["ignore", "pipe", "pipe"]
  });
  await fs.writeFile("e2e/artifacts/runner-profile.json", JSON.stringify({ name: "Alex E2E", email: "runner@example.test", phone: "+919999999999", resumePath: fixture }));
  let stdout = "", stderr = "";
  child.stdout.on("data", chunk => { stdout += chunk.toString(); });
  child.stderr.on("data", chunk => { stderr += chunk.toString(); });
  const exitCode = await new Promise((resolve,reject) => { child.on("error",reject); child.on("close",resolve); });
  console.log(stdout);
  if (stderr) console.error(stderr);
  assert.equal(exitCode, 0, "runner dry-run process failed");
  assert.match(stdout, /DRY_RUN_REVIEW_READY/);
  const files = await fs.readdir("e2e/artifacts/runner");
  const resultFile = files.find(x => x.startsWith("applypilot-result-") && x.endsWith(".json"));
  assert.ok(resultFile, "runner did not write a result manifest");
  const result = JSON.parse(await fs.readFile(path.join("e2e/artifacts/runner", resultFile), "utf8"));
  assert.equal(result.stage, "review");
  assert.equal(result.submissionAttempted, false);
  assert.equal(result.dryRun, true);
  console.log("E2E: LOCAL_RUNNER_DRY_RUN_OK stage=review submissionAttempted=false");
} finally {
  server.close();
}
