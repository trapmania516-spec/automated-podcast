# Workwell Job Board

A responsive, dependency-free static job board added alongside the existing podcast automation.

## Preview locally

Open index.html in a modern browser, or serve this repository folder with any static web server. No build step or package installation is required.

## Included

- Responsive job feed with seeded example listings.
- Live keyword and location search.
- Filters for category, job type and remote roles.
- Sort by newest, oldest or highest listed salary.
- Job details with responsibilities, requirements and company information.
- Employer form to add a listing to the feed immediately.
- Job save and application form interactions.
- Accessible modal dialogs, keyboard dismissal and empty states.

## Demo data and production use

This first version is frontend-only. Job listings, saved jobs and applications are stored in the visitor's browser using localStorage. They are not shared with other visitors, and application forms do not email or transmit applicant details to employers.

For a public multi-user job board, connect a backend such as Supabase or Firebase, add employer authentication and moderation, store applications securely, and configure email notifications. Do not collect real applicant data until that backend and its privacy/security controls are in place.

## Deployment

The files index.html, styles.css and app.js are at the repository root so they can be served as a static website by a hosting provider or GitHub Pages configured to publish from the main branch root. The existing Python podcast scripts and .github/workflows/podcast.yml have not been changed.
