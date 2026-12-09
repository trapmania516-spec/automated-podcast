# Workwell — Job Board

A responsive job board for job seekers and employers. This repository is now dedicated to Workwell.

## Features

- Responsive job feed with keyword and location search.
- Category, employment type and remote-work filters.
- Detailed job pages with responsibilities, requirements and company information.
- Email/password registration and sign-in with separate job-seeker and employer account types.
- Employer dashboard to publish and close listings and review applications.
- Job-seeker dashboard to track submitted applications.
- Secure Supabase database policies for public listings, employer ownership and private applications.
- Preview mode with sample roles when Supabase has not yet been connected.

## Technology

Static HTML, CSS and JavaScript with Supabase Auth and Postgres. No local build step is required.

## Connect the live backend

1. Create a Supabase project.
2. Open the SQL Editor in that project and run the complete script in supabase/schema.sql.
3. In the Supabase project's API settings, copy the Project URL and the publishable/anon browser key. Never use a service_role key in this website.
4. In the GitHub repository, open Settings → Secrets and variables → Actions and add:
   - SUPABASE_URL
   - SUPABASE_ANON_KEY
5. Run the Deploy Workwell to GitHub Pages workflow, or push a change to main after the secrets are set.
6. In GitHub repository Settings → Pages, select GitHub Actions as the deployment source if it is not already selected.
7. In Supabase Authentication → URL Configuration, add the published website URL to the Site URL and Redirect URLs.

The deployment workflow writes the two public browser settings into config.js during deployment. The repository's committed config.js intentionally contains empty values.

## Local preview

Open index.html in a browser, or serve this folder using any static file server. With no Supabase settings, sample jobs, local posting, saved jobs and preview applications use browser localStorage. They are not shared between visitors.

## Important production notes

- Do not add a Supabase service_role key to config.js, HTML, JavaScript or GitHub Pages.
- The Supabase schema enables Row Level Security and limits job publishing to employer accounts, applications to job seekers, and application visibility to the applicant and the employer who owns the job.
- Email verification and password policies can be configured in Supabase Auth.
- The application dashboard stores applications in Supabase; email alerts, file-resume uploads, employer verification, moderation and payment features are not included in this first release.
- Add your privacy policy, terms, support contact and any jurisdiction-specific disclosures before opening registration publicly.

## Repository contents

- index.html — website layout and dialogs
- styles.css — responsive visual design
- app.js — search, filters, authentication, listings and applications
- config.js — empty public configuration template, populated during deployment
- supabase/schema.sql — database schema, trigger and Row Level Security policies
- .github/workflows/pages.yml — GitHub Pages deployment
