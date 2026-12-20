# ApplyPilot

A personal job-search workspace for discovering relevant roles, reviewing matches, securely storing a resume, and tracking applications.

## Live preview

https://applypilot-prtshrmn.vercel.app

## Implemented

- Supabase email magic-link authentication.
- Cloud candidate profile and job-preference records in the existing Supabase project.
- Private resume storage in the `applypilot-resumes` bucket (PDF/DOCX, 10 MB limit).
- Greenhouse and Lever public job-board search by company slug.
- Rule-based match scoring and duplicate prevention.
- Cloud application pipeline and status updates.
- Local Playwright runner for standard application forms: identity fields, resume attachment, required-field checks, review mode, and explicit submit mode.

## Use

1. Open the live preview.
2. Select **Connect cloud account** and enter your email address.
3. Open the Supabase sign-in email in the same browser.
4. Open Profile, select your PDF/DOCX resume, and save job preferences.
5. Search a Greenhouse board token or Lever site slug; add relevant jobs to review.

## Current limitations

- The first release does not yet aggregate every employer or job board.
- Gmail acknowledgement monitoring is not connected to this web app. Gmail's connected ChatGPT account does not automatically grant this website Gmail OAuth access.
- Browser automation is local-only in this release; no always-on hosted browser is provisioned. CAPTCHA, MFA, and employer restrictions are never bypassed.
- The local runner currently supports standard form controls and common identity labels; employer-specific widgets and custom screening questions may require manual completion.
- The initial relevance score is deterministic keyword matching, not an LLM evaluation.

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
