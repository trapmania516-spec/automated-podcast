# Workwell — Job Board

A responsive job board for job seekers and employers. This repository is now dedicated to Workwell; the old podcast automation has been removed.

## Features

- Responsive job feed with keyword and location search.
- Category, employment type and remote-work filters.
- Detailed job views with responsibilities, requirements and company information.
- Email/password registration with separate job-seeker and employer accounts.
- Employer dashboard to publish and close listings and review applications.
- Job-seeker dashboard to track submitted applications.
- Supabase Postgres database with Row Level Security (RLS).
- Local preview mode with sample roles when no Supabase project is configured.

## Stack

Static HTML, CSS and JavaScript, Supabase Auth and Postgres, Cloudflare Pages hosting. No front-end build framework or npm install is required.

## 1. Database and authentication

The Workwell Supabase database has been provisioned. The schema is in `supabase/schema.sql` and is applied to the connected Supabase project.

The schema creates profiles, jobs and applications; creates a profile automatically when a user registers; and applies RLS policies so that public visitors can read published job listings, employers manage only their own listings, and applications are visible only to the applicant and the employer who owns the role.

The production website is https://workwell-764.pages.dev/. The browser configuration in `config.js` contains the Supabase project URL and publishable key. The publishable key is intentionally public and is protected by the database RLS policies. Never place a Supabase service_role key or secret key in browser code.

Set the Supabase Authentication → URL Configuration values as follows:

- Site URL: `https://workwell-764.pages.dev`
- Additional Redirect URL: `https://workwell-764.pages.dev/**`

These settings control the default destination for confirmation and recovery links. Confirm email verification and password policies before public launch.

## 2. Deploy with Cloudflare Pages

1. Open Cloudflare Dashboard → Workers & Pages → Create application → Pages → Connect to Git.
2. Connect/authorize your GitHub account if asked, and select `trapmania516-spec/automated-podcast`.
3. Set the production branch to `main`.
4. Set Build command to: `bash ./build.sh`
5. Set Build output directory to: `dist`
6. Save and deploy.

The included build script copies the website assets and public Supabase configuration into `dist`. You do not need a framework preset, package install, or private deployment secrets.

## 3. Verify the live site

After deployment:

1. Open the public website and confirm the job feed loads from Supabase.
2. Register a test job-seeker account and confirm sign-in.
3. Register a test employer account and publish a test listing.
4. Confirm the listing appears publicly.
5. Apply using the job-seeker account.
6. Confirm the employer sees the application and can update its status.
7. Confirm the job seeker sees their application in their dashboard.

## Local preview

Open `index.html` in a modern browser, or serve the repository with a static server. If you temporarily clear the Supabase settings in `config.js`, sample jobs, local posting, saved jobs and preview applications use localStorage in that browser only. They are not shared with other visitors.

## Production scope and safeguards

- Applications are stored in Supabase and visible to the applicant and the employer who owns the role. The employer dashboard lets employers update application status.
- Email notifications, file-resume uploads, employer verification, moderation workflows, payments, and legal pages are not included yet.
- Employer accounts can register and publish immediately. Add employer verification or admin moderation before allowing unrestricted public posting at scale.
- Configure Supabase email verification, password/security settings, and your privacy policy, terms and support contact before public launch.
- Never commit service-role credentials or private API keys.

## Files

- `index.html` — page layout and dialogs
- `styles.css` — responsive design
- `app.js` — search, filters, authentication, job listings, applications and dashboards
- `config.js` — public Supabase project URL and publishable browser key
- `build.sh` — creates the Cloudflare Pages deployment directory
- `supabase/schema.sql` — schema, auth trigger and RLS policies
