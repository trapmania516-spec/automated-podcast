# Workwell — Job Seeker Platform

An applicant-only job board. Workwell administrators maintain listings; job seekers create accounts, complete a short screening interview and track application decisions.

## Current production site

https://workwell-764.pages.dev/

## Applicant features

- Responsive public job feed, keyword and location search, and filters.
- Detailed job views with responsibilities, requirements, company information and role-specific illustrative photos.
- Optional `image_url` field for listing images; use HTTPS image URLs and avoid implying stock imagery shows the actual employer premises or staff.
- Job-seeker-only email/password registration and sign-in.
- A dedicated application interview page with four short screening questions.
- Every new application is stored with **Pending** status.
- Applicant dashboard shows Pending, Reviewing, Approved and Rejected decisions.
- Approved applications display an on-site interview invitation and no-fee reminder.
- Clear no-money/no-recruitment-fee notices across the site.

## Listing ownership and updates

Public visitors cannot register as employers or post jobs. The Workwell team controls the listings.

To add or update a listing:
1. Open the Supabase project dashboard and select **Table Editor → jobs**.
2. Insert a row or edit an existing row.
3. Set `employer_id` to `NULL` for Workwell-managed listings.
4. Fill in title, company, location, employment type, category, summary, responsibilities and requirements. Use **To be confirmed** for employment type if EMJ Limited has not supplied the contract type yet. Add `image_url` for a relevant illustrative photo. The exact location should be entered when confirmed; do not treat the current placeholder as a real worksite.
5. Set `status` to `published` to make it visible, or `closed` to remove it from the public feed.
6. Set `source_type` to `manual` for a listing added by Workwell, or `ai_assisted` for a listing discovered or assisted by AI. Add its original `source_url` when available.

AI-sourced listings need human review for accuracy, authenticity, location, deadline and whether the role remains open. The database supports labelling AI-assisted listings; an automatic discovery/import schedule is not configured yet.

## Application review

Applications are stored in Supabase under **Table Editor → applications**. The public website does not expose an employer dashboard or allow applicants to change their status.

To review an application:
1. Open the `applications` table and find the new row.
2. Read `screening_answers` and the applicant's contact information.
3. Keep `status` as `pending` while the application is waiting.
4. Change it to `reviewing` when under active review.
5. Change it to `approved` when the applicant should receive an on-site interview invitation, or `rejected` if not selected.
6. Optionally fill `decision_message` with interview details or a tailored update. This appears in the applicant's **My applications** dashboard.

Default approval message: “Your application has been approved. You are invited for an on-site interview. The interview date, time and venue will be shared with you separately. No payment is required at any stage.”

The applicant sees status and decision messages when opening or refreshing the dashboard. Automated email notifications are not configured.

## Database and security

The connected Supabase project contains `profiles`, `jobs` and `applications` tables with Row Level Security enabled.

- Anonymous visitors can read published job listings only.
- Authenticated job seekers can submit applications for published jobs and read only their own applications.
- Job listing creation/updates and application decisions are controlled by the Workwell project owner through Supabase Studio; public accounts have no write privileges for job listings or application statuses.
- Application screening answers are stored as JSON in `applications.screening_answers`.
- Never place Supabase service-role credentials or secret keys in browser code.

The original schema is in `supabase/schema.sql`; production changes are recorded in `supabase/migrations/`.

## Hosting

Cloudflare Pages is connected to the private GitHub repository `trapmania516-spec/automated-podcast`.
- Production branch: `main`
- Build command: `bash ./build.sh`
- Build output directory: `dist`
- Production URL: `https://workwell-764.pages.dev/`

## Local preview

Open `index.html` in a modern browser. Without Supabase configuration, sample roles and preview applications are stored only in localStorage in that browser.

## Remaining operational work

- Set up an AI-assisted job discovery/import source and schedule, then review discovered roles before publishing.
- Configure outbound email notifications if applicants should receive decisions by email.
- Add privacy policy, terms and a support contact before expanding recruitment operations.

## Project files

- `index.html` — layout and dialogs
- `styles.css` — responsive styling and the application interview
- `app.js` — job feed, authentication, interview submissions and applicant dashboard
- `config.js` — public Supabase URL and publishable key
- `build.sh` — Cloudflare Pages build
- `supabase/schema.sql` — original base schema
- `supabase/migrations/` — production schema updates


## Job listing images

Every job must have a relevant image URL. The database enforces `image_url` as NOT NULL, and the job feed displays image-first cards in a responsive grid rather than a text-only list. Use role-matched illustrative photos and verify the image URL before publishing.
