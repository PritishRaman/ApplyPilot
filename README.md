# ApplyPilot

A personal job-search workspace for discovering relevant roles, reviewing matches, securely storing a resume, and tracking applications.

## Live preview

https://applypilot-prtshrmn.vercel.app

## Implemented

- Supabase email magic-link authentication.
- Cloud candidate profile and job-preference records in the existing Supabase project.
- Private resume storage in the `applypilot-resumes` bucket (PDF/DOCX, 10 MB limit).
- Hourly scheduled discovery from Remote OK and Jobicy plus a maintained list of candidate Greenhouse and Lever company boards; unavailable board slugs are skipped and each listing retains its original source link.
- Greenhouse and Lever public job-board search by company slug, plus sequential multi-board refresh from a user-maintained target list.
- Actual browser-side PDF/DOCX text extraction, editable extracted candidate fields (name, phone, skills, education, experience), and deterministic structured resume signals; scanned-PDF OCR is not included.
- Discovered job persistence separate from application creation.
- Per-application cover-letter and screening-answer draft packs, stored in a private RLS-protected Supabase table.
- Candidate-wide and job-specific Action Required checklists.
- Downloadable local Playwright profile JSON to reduce repeated runner configuration.
- Rule-based match scoring and duplicate prevention.
- Cloud application pipeline and status updates.
- Local Playwright runner for standard application forms: identity fields, resume attachment, required-field checks, review mode, and explicit submit mode.

## Use

1. Open the live preview.
2. Select **Connect cloud account** and enter your email address.
3. Open the Supabase sign-in email in the same browser.
4. Open Profile, select your PDF/DOCX resume, and save job preferences.
5. Open Discover. The scheduled Remote OK, Jobicy and validated company ATS feeds refresh hourly.
6. Search additional public Greenhouse or Lever boards using a single slug or the multi-board target list.
7. Review matched jobs, add suitable roles to Applications, and generate an application pack.
8. In Apply engine, download your local runner profile, edit its resume path, run Playwright against the job URL, then import the result JSON after verifying the employer confirmation.

## Current limitations

- Discovery is not universal: scheduled feeds cover remote listings from Remote OK and Jobicy; company career pages are searched through public Greenhouse/Lever board slugs. LinkedIn, Naukri and Indeed do not expose a general-purpose public API for unrestricted aggregation.
- Gmail acknowledgement monitoring is not connected to this web app. Gmail's connected ChatGPT account does not automatically grant this website Gmail OAuth access.
- Browser automation is local-only; no always-on hosted browser is provisioned. The runner still requires a local browser session and user verification. CAPTCHA, MFA, and employer restrictions are never bypassed.
- The local runner currently supports standard form controls and common identity labels; employer-specific widgets and custom screening questions may require manual completion.
- Resume extraction and matching are deterministic; no LLM API is currently connected. An LLM key must be used server-side or through a trusted local worker, never embedded in browser code.
- Multi-board refresh requires public Greenhouse board tokens or Lever site slugs; it is not a universal job aggregator.
- Application packs are deterministic drafts, not LLM-generated or ATS-tailored documents. Review every claim and answer. A tailored PDF/DOCX resume editor is not included.
- Playwright saves review and post-submit screenshots plus an importable result JSON locally. The dashboard requires a manual confirmation before importing a submitted result and marking an application Applied.

## Local development

Open `index.html` in a browser or run:

```bash
python -m http.server 8000
```

## Security

- Supabase publishable key only; no service-role key is included in the client.
- Resume bucket is private and storage policies restrict objects to the authenticated owner's UID folder.
- Database tables use row-level security and user ownership policies.
- Do not commit resumes, credentials, tokens, or application data.
- The app is designed for free-tier use; provider quotas and terms apply.

## Local application runner

See [runner/README.md](runner/README.md). The runner uses Playwright on the candidate's computer. It defaults to review mode and only submits when the explicit `--submit` flag is supplied. Unanswered required fields stop the run. Keep `.env`, resume files, and answer files local.
