# ApplyPilot

A personal job-search workspace for discovering relevant roles, reviewing matches, preparing applications, and tracking employer responses.

## Current preview

- Candidate job preferences and application pipeline stored in browser local storage.
- Greenhouse and Lever public job-board lookup by company board slug.
- Rule-based role relevance score and configurable match threshold.
- Duplicate prevention in the local application list.
- Application status tracking: review, ready to apply, applied, acknowledged, interview, rejected, offer.
- Resume filename selection for preview; the file bytes are not uploaded to a server.
- Applications are not submitted automatically. Review each role and complete employer forms through the employer's supported workflow.

## Run locally

Open `index.html` in a modern browser, or serve the repository with:

```bash
python -m http.server 8000
```

Then open http://localhost:8000.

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
