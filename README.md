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

## 1. Create the database

1. Create a Supabase project.
2. Open SQL Editor in the Supabase dashboard.
3. Run the complete script in supabase/schema.sql.
4. In Authentication → URL Configuration, add your final website address to the allowed Site URL and Redirect URLs.

The schema creates profiles, jobs and applications; creates a profile automatically when a user registers; and applies RLS policies so that public visitors can read published job listings, employers manage only their own listings, and applications are visible only to the applicant and the employer who owns the role.

## 2. Configure Cloudflare Pages

Cloudflare Pages supports connecting private GitHub repositories.

1. Open Cloudflare Dashboard → Workers & Pages → Create application → Pages → Connect to Git.
2. Connect/authorize your GitHub account if asked, and select trapmania516-spec/automated-podcast.
3. Set the production branch to main.
4. Set Build command to: bash ./build.sh
5. Set Build output directory to: dist
6. Save and deploy.

The included build.sh copies only the website assets into dist and creates dist/config.js from the environment variables. You do not need a framework preset or package install.

## 3. Add the Supabase browser settings

In the Cloudflare Pages project, open Settings → Variables and Secrets → Build variables and add:

- SUPABASE_URL — the Supabase Project URL.
- SUPABASE_ANON_KEY — the Supabase publishable/anon browser key.

Trigger a new deployment after adding the variables. Do not use a service_role key in a browser app. The anon/publishable key is designed to be exposed to browsers; database access is controlled by the RLS policies in supabase/schema.sql.

After deployment, open the site and create a test job-seeker account and a test employer account. Confirm employer posting, listing visibility, applying, and the two dashboards.

## Local preview

Open index.html in a modern browser, or serve the repository with a static server. With no Supabase values, sample jobs, local posting, saved jobs and preview applications use localStorage in that browser only. They are not shared with other visitors.

## Production scope and safeguards

- Applications are stored in Supabase and visible to the applicant and the employer who owns the role. The employer dashboard lets employers update application status.
- Email notifications, file-resume uploads, employer verification, moderation workflows, payments, and legal pages are not included yet.
- Employer accounts can register and publish immediately. Add employer verification or admin moderation before allowing unrestricted public posting at scale.
- Configure Supabase email verification, password/security settings, and your privacy policy, terms and support contact before public launch.
- Never commit service-role credentials or private API keys.

## Files

- index.html — page layout and dialogs
- styles.css — responsive design
- app.js — search, filters, authentication, job listings, applications and dashboards
- config.js — local public configuration template
- build.sh — creates the Cloudflare Pages deployment directory and public config
- supabase/schema.sql — schema, auth trigger and RLS policies
