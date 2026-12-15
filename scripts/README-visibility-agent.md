# Daily visibility agent

This GitHub Actions workflow runs every day at 08:05 East Africa Time and can also be started manually from the Actions tab.

## What it checks

- Every URL discoverable from the production XML sitemaps, plus priority landing pages.
- HTTP status, title and meta-description presence/length, canonical URLs, robots directives, H1 count, basic JSON-LD validity, visible text length and internal-link count.
- Duplicate titles/descriptions and page-to-keyword mapping.
- Google and Bing autocomplete ideas (not search-volume metrics).
- Google Search Console query/page performance and a small rotating sample of URL Inspection results when the API is connected.
- Bing Webmaster query, page, traffic and crawl statistics when the API is connected.
- Known directory-submission queue and whether each submission page remains reachable.

Reports are uploaded as a 60-day GitHub Actions artifact. Critical HTTP/canonical/indexability problems create or update a single GitHub issue.

## Google Search Console API setup

1. In Google Cloud Console, create or choose a project and enable the Google Search Console API.
2. Create a service account and download its JSON key.
3. In Google Search Console, add the service account email as a restricted/read-only user for sc-domain:casualjobskenya.co.ke.
4. Add a GitHub Actions repository secret named GSC_SERVICE_ACCOUNT_JSON containing the complete service-account JSON.
5. Add a repository variable named GSC_SITE_URL with value sc-domain:casualjobskenya.co.ke.

The workflow queries performance data and inspects up to 30 URLs per day. It does not modify the property or request indexing.

## Bing Webmaster API setup

1. Open Bing Webmaster Tools and sign in.
2. Add/import https://casualjobskenya.co.ke/ and complete ownership verification if it is not already verified.
3. Open Settings → API Access and generate the Bing Webmaster API key.
4. Add a GitHub Actions repository secret named BING_WEBMASTER_API_KEY.

The script uses JSON/HTTP API endpoints. Microsoft announced that legacy SOAP and POX APIs retire on 31 August 2026; JSON/HTTP remains the supported protocol.

## Safeguards

- The agent audits and recommends; it does not rewrite live pages every day.
- It does not submit directory forms repeatedly, purchase promotions, select paid plans, bypass CAPTCHAs or invent contact details.
- Gmail/browser sign-in is not directly available inside GitHub Actions. Automatic mailbox verification needs a separately configured Gmail API OAuth integration and dedicated GitHub secrets.

## Keyword and directory configuration

config/seo-keyword-map.json maps one search intent to each priority landing page. Autocomplete is supplementary; Search Console/Bing query data takes priority.

config/directory-targets.json tracks the free listing already submitted and the free Basic listing still pending confirmation. Paid directories are excluded.
