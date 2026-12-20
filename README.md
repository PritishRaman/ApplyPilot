# ApplyPilot

A personal job-search workspace for discovering relevant roles, reviewing matches, preparing applications, and tracking employer responses.

## Current MVP

- Candidate profile and job preferences stored in the browser for this first preview.
- Resume file selection and filename/size display. The file is not uploaded to a server yet.
- Job pipeline with review, approval, and status tracking.
- Greenhouse and Lever job-board search by company board slug.
- Duplicate prevention in the local application list.
- Application submission is deliberately not automated in this initial version. Review each application and complete employer forms through the employer's supported workflow.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Job board search

Use a Greenhouse board token or Lever site slug. These are company-specific public job boards, not a universal job search index. Search results are returned from their public postings endpoints.

## Next integration steps

1. Configure Supabase URL and publishable key for authenticated cloud persistence.
2. Add secure resume upload to the private ApplyPilot storage bucket.
3. Add Gmail OAuth consent and acknowledgement classification.
4. Add supported ATS application integrations with explicit per-application approval.

## Privacy and safety

- Do not commit resumes, credentials, tokens, or personal application data.
- Never bypass CAPTCHA, MFA, access controls, or employer restrictions.
- No bulk or indiscriminate submissions. Applications should be relevant, truthful, and user-approved.
- This project is designed to stay within free-tier limits. Provider quotas and terms still apply.
