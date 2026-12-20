# ApplyPilot local application runner

This is the first real browser-submission engine for supported employer application forms. It runs on your own computer so your resume and personal details do not need to be uploaded to a third-party runner.

## Setup

Requires Node.js 20+.

```bash
cd runner
npm install
npx playwright install chromium
cp .env.example .env
```

You can either set the four `APPLYPILOT_*` values in `.env` or download `applypilot-profile.json` from the ApplyPilot **Application engine** tab. Edit `resumePath` in that JSON to the absolute path of your local resume. Keep the JSON private; do not commit it.

## Run

```bash
npm run apply -- --profile ./applypilot-profile.json https://employer-application-url
```

Review mode fills common name, email, phone, and resume fields, then pauses in the visible browser. It does not submit.

With `--submit`, the runner pauses in the visible browser before submission. Complete any required fields and verify the employer, job, every answer, resume attachment and declarations in that browser, then resume the Playwright inspector. It rechecks required fields after your review and refuses to submit if any remain incomplete.

```bash
npm run apply -- --profile ./applypilot-profile.json https://employer-application-url --submit
```

The runner opens a visible browser and waits for manual review in both modes. In submission mode, it rechecks required fields after review and only then clicks submit. The runner stops when required questions remain unanswered. It does not solve CAPTCHA, bypass MFA, invent answers, or accept legal attestations. Employer forms vary; unsupported custom widgets may need manual completion. A visible success message must be verified before an application is marked submitted. Screenshot paths and the result JSON path are printed in the terminal; keep the proof images and result JSON with your application records. The dashboard proof importer requires your explicit confirmation before marking a role Applied.

## Current support

- Follows common **Apply** links from public job pages to the employer application form.
- Standard HTML text inputs, textareas, selects and file upload fields.
- Common Greenhouse-style labels for first/last/full name, email, phone and resume.
- Optional exact-label answer mapping via `answers` in the local profile JSON or `APPLYPILOT_ANSWERS`.
- Full-page PNG screenshots saved under `runner/artifacts/` for the pre-submit review and post-submit state.
- A versioned `applypilot-result-*.json` manifest is saved for review or submitted attempts. Import a `submitted` result in the ApplyPilot dashboard only after manually verifying the employer confirmation and selecting the matching application.
- A best-effort confirmation phrase detector; it is only a hint and never marks an application as submitted automatically.

This runner is not a hosted always-on service. It is intentionally local and free to run; the browser session is on your machine.
