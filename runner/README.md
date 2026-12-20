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

After checking the employer, job, every answer, and any declarations:

```bash
npm run apply -- --profile ./applypilot-profile.json https://employer-application-url --submit
```

The runner stops when required questions have no supplied answer. It does not solve CAPTCHA, bypass MFA, invent answers, or accept legal attestations. Employer forms vary; unsupported custom widgets may need manual completion. A visible success message must be verified before an application is marked submitted. Screenshot paths are printed in the terminal; keep the proof images with your application records.

## Current support

- Standard HTML text inputs, textareas, selects and file upload fields.
- Common Greenhouse-style labels for first/last/full name, email, phone and resume.
- Optional exact-label answer mapping via `answers` in the local profile JSON or `APPLYPILOT_ANSWERS`.
- Full-page PNG screenshots saved under `runner/artifacts/` for the pre-submit review and post-submit state.
- A best-effort confirmation phrase detector; it is only a hint and never marks an application as submitted automatically.

This runner is not a hosted always-on service. It is intentionally local and free to run; the browser session is on your machine.
