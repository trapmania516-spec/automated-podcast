const SUPABASE_URL = "https://alsdctyhfabyuuiephlh.supabase.co";
const SUPABASE_KEY = "sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI";
const SITE_URL = "https://casualjobskenya.co.ke";
const JOB_FIELDS = "id,title,company,location,region,country_code,is_remote,employment_type,category,currency,salary_min,salary_max,summary,responsibilities,requirements,company_info,image_url,status,created_at,source_type,source_url,source_posted_at,advertiser,listing_owner_type,source_verified,verification_note,is_premium,last_refreshed_at,expires_at,is_pinned";

function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
  });
}

function slug(value) {
  return String(value || "other").toLowerCase()
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function formatDate(value) {
  if (value == null || String(value).trim() === "") return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date);
}

function formatSalary(job) {
  if (String(job.category || "").trim().toLowerCase() === "creator earnings") return "KSh 1 / eligible view";
  if (job.salary_min == null && job.salary_max == null) return "Salary not specified";
  const format = function (amount) {
    return new Intl.NumberFormat("en", { maximumFractionDigits: 0 }).format(Number(amount));
  };
  const currency = escapeHtml(job.currency || "KES");
  if (job.salary_min != null && job.salary_max != null) return currency + " " + format(job.salary_min) + " – " + format(job.salary_max);
  if (job.salary_min != null) return currency + " " + format(job.salary_min) + "+";
  return "Up to " + currency + " " + format(job.salary_max);
}

function hasNamedSourceEntity(job) {
  const owner = String(job.listing_owner_type || "unknown").toLowerCase();
  const value = owner === "recruiter" ? (job.advertiser || job.company) : job.company;
  const name = String(value || "").trim();
  return Boolean(name && !/^(employer not specified|not specified|confidential|unknown)$/i.test(name));
}
function hasTraceableVerification(job) {
  const hasExternalSource = /^https:\/\//i.test(String(job.source_url || ""));
  return Boolean(job.source_verified && hasNamedSourceEntity(job) && hasExternalSource);
}
function jobOwnerMarkup(job) {
  const owner = String(job.listing_owner_type || "unknown").toLowerCase();
  const company = String(job.company || "Employer details not supplied").trim();
  const advertiser = String(job.advertiser || "").trim();
  const sameName = advertiser && company && advertiser.toLowerCase() === company.toLowerCase();
  const manualReviewed = String(job.source_type || "").toLowerCase() === "manual" && Boolean(job.source_verified && hasNamedSourceEntity(job));
  const firstPartyCreatorProgramme = manualReviewed && owner === "publisher" && company.toLowerCase() === "casual jobs kenya";
  const ownerConfirmedManual = manualReviewed && ["emj limited", "pacific overseas recruits"].includes(String(job.company || "").trim().toLowerCase());
  const verified = !ownerConfirmedManual && hasTraceableVerification(job)
    ? '<span class="verified-badge" role="img" aria-label="Source linked" title="The saved listing has a public source URL and a recorded verification status"><span>Source linked</span><span class="verified-badge-check" aria-hidden="true">✓</span></span>' : "";
  const reviewed = !verified && manualReviewed ? (firstPartyCreatorProgramme
    ? '<span class="verified-badge" role="img" aria-label="Verified programme" title="First-party creator earnings programme operated by Casual Jobs Kenya"><span>Verified programme</span><span class="verified-badge-check" aria-hidden="true">✓</span></span>'
    : ownerConfirmedManual
      ? '<span class="verified-badge" role="img" aria-label="Verified" title="Manually verified by the website owner"><span>Verified</span><span class="verified-badge-check" aria-hidden="true">✓</span></span>'
      : '<span class="verified-badge" title="Listing details were manually reviewed; no public source URL was supplied">Details reviewed</span>') : "";
  const premium = job.is_premium ? '<span class="premium-badge" style="display:inline-block;margin-left:5px;padding:3px 7px;border-radius:999px;background:#f2f8e8;border:1px solid #d8e6bd;color:#496c25;font-size:9px;font-weight:800">Premium</span>' : "";
  if (owner === "recruiter") {
    const recruiter = advertiser || company;
    const employerLine = company && advertiser && !sameName
      ? '<span style="display:block;color:#66766a;font-size:12px;margin-top:3px">Hiring organisation named in listing: ' + escapeHtml(company) + '</span>'
      : '<span style="display:block;color:#66766a;font-size:12px;margin-top:3px">Hiring employer: not identified in the saved listing</span>';
    return '<div style="margin-bottom:5px"><p class="employer">Recruitment advertiser: ' + escapeHtml(recruiter) + ' ' + verified + reviewed + premium + '</p>' + employerLine + '</div>';
  }
  if (owner === "government") return '<p class="employer">Government employer: ' + escapeHtml(company) + ' ' + verified + reviewed + premium + '</p>';
  if (owner === "employer") {
    const advertiserLine = advertiser && !sameName ? '<span style="display:block;color:#66766a;font-size:12px;margin-top:3px">Advertised by: ' + escapeHtml(advertiser) + '</span>' : "";
    return '<div style="margin-bottom:5px"><p class="employer">Employer: ' + escapeHtml(company) + ' ' + verified + reviewed + premium + '</p>' + advertiserLine + '</div>';
  }
  if (owner === "publisher") return '<p class="employer">Programme provider: ' + escapeHtml(company) + ' ' + verified + reviewed + premium + '</p>';
  return '<p class="employer">Listing contact: ' + escapeHtml(advertiser || company) + ' ' + verified + reviewed + premium + '</p>';
}
function jobWorkLocation(job) {
  const owner = String(job.listing_owner_type || "").toLowerCase();
  const ownerConfirmedNairobi = String(job.source_type || "").toLowerCase() === "manual" && job.source_verified === true &&
    ["emj limited", "pacific overseas recruits"].includes(String(job.company || "").trim().toLowerCase()) &&
    /^nairobi, kenya$/i.test(String(job.location || "").trim());
  const evidence = [job.company_info || "", ...(Array.isArray(job.requirements) ? job.requirements : [])].join(" ").toLowerCase();
  if (!ownerConfirmedNairobi && owner === "recruiter" && (/(destination(?: country| location)?|end employer|actual work location|work location).{0,180}(?:did not include|not included|not supplied|not provided|not stated|to be confirmed|must be confirmed|unknown)/i.test(evidence) || /(?:did not include|not included|not supplied|not provided|not stated).{0,100}(?:destination|end employer|work location)/i.test(evidence))) return "Work location to be confirmed";
  const location = String(job.location || "Location to be confirmed");
  return /^kenya$/i.test(location.trim()) ? "Kenya (specific town not stated)" : location;
}
function renderListing(job) {
  const detail = job.summary || "Read the job responsibilities and requirements.";
  const countryCode = String(job.country_code || "KE").toLowerCase();
  const countryName = job.country_name || countryCode.toUpperCase();
  const workLocation = jobWorkLocation(job);
  const countryLink = String(workLocation).trim().toLowerCase().endsWith(String(countryName).trim().toLowerCase())
    ? ""
    : ' · <a href="/' + countryCode + '/">' + escapeHtml(countryName) + '</a>';
  const updated = formatDate(job.last_refreshed_at || job.created_at);
  const originalDate = formatDate(job.source_posted_at);
  const sourceLabel = String(job.advertiser || "").trim();
  const isCreatorProgramme = String(job.source_type || "").toLowerCase() === "manual" && String(job.listing_owner_type || "").toLowerCase() === "publisher" && String(job.company || "").trim().toLowerCase() === "casual jobs kenya";
  const url = isCreatorProgramme ? SITE_URL + "/earn-with-photos/" : SITE_URL + "/jobs/" + encodeURIComponent(job.id);
  const sourceUrl = /^https:\/\//i.test(String(job.source_url || "")) ? String(job.source_url).trim() : "";
  const tags = [job.category, job.employment_type && job.employment_type !== "To be confirmed" ? job.employment_type : null, job.is_remote ? "Remote friendly" : "On-site"].filter(Boolean);
  const image = (function () {
    try {
      const parsed = new URL(String(job.image_url || ""));
      if (parsed.protocol !== "https:") return "";
      if (parsed.hostname === "images.pexels.com") {
        parsed.searchParams.set("auto", "compress");
        parsed.searchParams.set("cs", "tinysrgb");
        parsed.searchParams.set("w", "640");
        parsed.searchParams.set("q", "75");
        return "/image-proxy?src=" + encodeURIComponent(parsed.pathname + parsed.search);
      }
      return parsed.href;
    } catch (_) { return ""; }
  })();
  return '<article class="job-card">' +
    (image ? '<a class="job-image-link" href="' + escapeHtml(url) + '" tabindex="-1" aria-hidden="true"><img width="640" height="360" src="' + escapeHtml(image) + '" alt="" loading="lazy" decoding="async"></a>' : "") +
    '<div class="job-card-body"><p class="category">' + escapeHtml(job.category || "Job opportunity") + (job.is_pinned ? ' <span style="display:inline-flex;align-items:center;border:1px solid #d8e6bd;border-radius:999px;padding:2px 7px;background:#f2f8e8;color:#496c25;font-size:9px;font-weight:800">★ Pinned</span>' : "") + '</p>' +
    '<h2><a href="' + escapeHtml(url) + '">' + escapeHtml(job.title) + '</a></h2>' +
    jobOwnerMarkup(job) +
    '<p class="location">' + escapeHtml(workLocation) + countryLink + '</p>' +
    (sourceLabel && !isCreatorProgramme ? '<p style="display:block;color:#66766a;font-size:12px;margin-top:3px">Source / advertiser: ' + escapeHtml(sourceLabel) + (sourceUrl ? ' · <a href="' + escapeHtml(sourceUrl) + '" target="_blank" rel="nofollow noopener noreferrer">Original listing ↗</a>' : ' · No public vacancy link supplied') + '</p>' : "") +
    '<p class="summary">' + escapeHtml(detail) + '</p>' +
    '<div class="tags">' + tags.map(function (tag) { return '<span>' + escapeHtml(tag) + '</span>'; }).join("") + '</div>' +
    '<div class="card-footer"><span>' + escapeHtml(formatSalary(job)) + '</span><span>' + (originalDate ? 'Originally published ' + escapeHtml(originalDate) + ' · ' : '') + 'Added ' + escapeHtml(formatDate(job.created_at)) + ' · checked ' + escapeHtml(updated) + '</span></div>' +
    '<a class="details-link" href="' + escapeHtml(url) + '">' + (isCreatorProgramme ? 'See how to earn and join →' : 'View responsibilities, requirements and application details →') + '</a>' +
    '</div></article>';
}

function itemListSchema(jobs, pageNumber, totalJobs, pageSize, canonical) {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "name": "Latest jobs in Kenya and worldwide" + (pageNumber > 1 ? " — page " + pageNumber : ""),
    "url": canonical,
    "description": "Browse current jobs in Kenya and international job markets. Applying through Casual Jobs is free.",
    "mainEntity": {
      "@type": "ItemList",
      "numberOfItems": totalJobs,
      "itemListElement": jobs.map(function (job, index) {
        return {
          "@type": "ListItem",
          "position": (pageNumber - 1) * pageSize + index + 1,
          "name": job.title,
          "url": SITE_URL + "/jobs/" + encodeURIComponent(job.id)
        };
      })
    }
  }).replace(/</g, "\\u003c");
}

function renderPage(jobs, pagination) {
  const categories = new Map();
  const pinnedJobs = jobs.filter(job => job.is_pinned === true);
  for (const job of jobs) {
    if (job.is_pinned === true) continue;
    const name = String(job.category || "Other");
    if (!categories.has(name)) categories.set(name, []);
    categories.get(name).push(job);
  }

  const pinnedSection = pinnedJobs.length ? '<section class="category-section pinned-opportunities"><h2>Pinned opportunities</h2><div class="job-grid">' + pinnedJobs.map(renderListing).join("") + '</div></section>' : "";
  const categoryLinks = Array.from(categories.keys()).sort().map(function (name) {
    return '<a href="#category-' + escapeHtml(slug(name)) + '">' + escapeHtml(name) + ' (' + categories.get(name).length + ')</a>';
  }).join("");

  const categorySections = Array.from(categories.entries()).sort(function (a, b) {
    return a[0].localeCompare(b[0]);
  }).map(function (entry) {
    const name = entry[0], items = entry[1];
    const cards = items.map(renderListing);
    const gridContent = cards.join("");
    return '<section class="category-section" id="category-' + escapeHtml(slug(name)) + '">' +
      '<h2>' + escapeHtml(name) + '</h2><div class="job-grid">' + gridContent + '</div></section>';
  }).join("");

  const pageNumber = pagination.page;
  const pageSize = pagination.pageSize;
  const totalJobs = pagination.total;
  const totalPages = pagination.totalPages;
  const canonical = pageNumber > 1 ? SITE_URL + "/jobs/?page=" + pageNumber : SITE_URL + "/jobs/";
  const schema = itemListSchema(jobs, pageNumber, totalJobs, pageSize, canonical);
  const keywordLinks = '<nav class="browse" aria-label="Popular Kenya job searches"><strong>Popular job searches in Kenya</strong><div class="category-links"><a href="/ke/">Latest jobs in Kenya</a><a href="/jobs-in-nairobi/">Jobs in Nairobi</a></div></nav>';
  const paginationLinks = '<nav class="pagination" aria-label="Job listing pages">' +
    (pageNumber > 1 ? '<a rel="prev" href="/jobs/' + (pageNumber - 1 > 1 ? '?page=' + (pageNumber - 1) : '') + '">← Previous</a>' : '<span aria-disabled="true">← Previous</span>') +
    '<span class="pagination-status">Page ' + pageNumber + ' of ' + totalPages + ' · ' + totalJobs + ' jobs</span>' +
    (pageNumber < totalPages ? '<a rel="next" href="/jobs/?page=' + (pageNumber + 1) + '">Next →</a>' : '<span aria-disabled="true">Next →</span>') +
    '</nav>';
  return '<!doctype html><html lang="en-KE"><head>' +
    '<meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/candidate-promotions.css?v=2"><script src="/config.js" defer></script><script src="/candidate-promotions.js?v=2" defer></script>' +
    '<meta name="robots" content="index,follow,max-image-preview:large">' +
    '<meta name="description" content="Browse jobs in Kenya today, including the latest Nairobi and county vacancies, plus selected international roles. Applying is free.">' +
    '<link rel="canonical" href="' + escapeHtml(canonical) + '">' +
    '<meta property="og:type" content="website"><meta property="og:site_name" content="Casual Jobs">' +
    '<meta property="og:locale" content="en_KE">' +
    '<meta property="og:title" content="' + escapeHtml("Latest Jobs in Kenya and Worldwide" + (pageNumber > 1 ? " — page " + pageNumber : "") + " | Casual Jobs") + '">' +
    '<meta property="og:description" content="Find the latest jobs in Kenya today, including Nairobi and county vacancies, plus international jobs.">' +
    '<meta name="twitter:card" content="summary">' +
    '<title>' + escapeHtml("Latest Jobs in Kenya and Worldwide" + (pageNumber > 1 ? " — page " + pageNumber : "") + " | Casual Jobs") + '</title>' +
    '<script type="application/ld+json">' + schema + '</script>' +
    '<style>' +
    '*{box-sizing:border-box}body{margin:0;background:#f7f8f5;color:#172d22;font-family:Arial,Helvetica,sans-serif;line-height:1.6}' +
    'a{color:inherit}.header{background:#fff;border-bottom:1px solid #e5e9e2}.header-inner{max-width:1160px;margin:auto;padding:16px 22px;display:flex;justify-content:space-between;align-items:center;gap:18px}.brand{font-size:19px;font-weight:800;text-decoration:none}.nav-link{color:#315b42;font-weight:700;text-decoration:none}' +
    'main{max-width:1160px;margin:0 auto;padding:40px 22px 70px}.breadcrumbs{font-size:13px;color:#526356;margin-bottom:20px}.breadcrumbs a{color:#315b42}.hero{background:#172d22;color:#fff;border-radius:22px;padding:38px;margin-bottom:28px}.eyebrow{text-transform:uppercase;letter-spacing:1.6px;font-size:12px;font-weight:800;color:#c3dbad}.hero h1{font-size:clamp(32px,5vw,48px);line-height:1.12;letter-spacing:-1.5px;margin:10px 0 12px}.hero p{max-width:760px;color:#e2e9df;margin:0}.count{display:inline-block;margin-top:18px;background:#d7edba;color:#203b28;border-radius:30px;padding:7px 13px;font-size:13px;font-weight:800}' +
    '.browse{background:#fff;border:1px solid #e5e9e2;border-radius:14px;padding:18px 20px;margin:0 0 32px}.browse strong{display:block;margin-bottom:10px}.category-links{display:flex;flex-wrap:wrap;gap:8px}.category-links a,.tags span{background:#eef3ec;color:#3c5a42;border-radius:999px;padding:5px 11px;font-size:12px;font-weight:700;text-decoration:none}.category-section{margin:38px 0}.category-section>h2{font-size:24px;margin:0 0 16px}.job-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}.job-card{background:#fff;border:1px solid #e5e9e2;border-radius:17px;overflow:hidden;display:flex;flex-direction:column;min-width:0}.job-image-link{display:block;height:155px;background:#e8ede5}.job-image-link img{width:100%;height:100%;object-fit:cover;display:block}.job-card-body{padding:18px;display:flex;flex-direction:column;flex:1}.category{font-size:12px;text-transform:uppercase;letter-spacing:1.1px;font-weight:800;color:#536b57;margin:0}.job-card h2{font-size:20px;line-height:1.25;margin:7px 0}.job-card h2 a{text-decoration:none}.job-card h2 a:hover,.details-link:hover{text-decoration:underline}.employer{font-weight:700;color:#425c49;margin:0}.location{font-size:13px;color:#526356;margin:2px 0 12px}.summary{font-size:14px;color:#526356;margin:0 0 13px}.tags{display:flex;flex-wrap:wrap;gap:7px;margin-bottom:16px}.card-footer{border-top:1px solid #edf0eb;padding-top:12px;margin-top:auto;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:12px;font-weight:700;color:#46604a}.details-link{display:block;margin-top:13px;color:#2e5839;font-size:13px;font-weight:800;text-decoration:none}.note{background:#edf3e8;border-radius:12px;padding:16px 18px;color:#4c634e;font-size:14px;margin:36px 0 0}.empty{background:#fff;border:1px solid #e5e9e2;border-radius:16px;padding:24px;color:#516151}.pagination{display:flex;align-items:center;justify-content:center;gap:16px;flex-wrap:wrap;margin:36px 0;padding:16px;background:#fff;border:1px solid #e5e9e2;border-radius:14px}.pagination a{color:#245b37;font-weight:800;text-decoration:none;padding:8px 12px;border-radius:8px;background:#eef3ec}.pagination span{color:#526356;font-size:13px}.pagination-status{font-weight:700}footer{text-align:center;padding:25px 15px;color:#526356;font-size:13px}' +
    '@media(max-width:900px){.job-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:600px){.header-inner{padding:14px 16px}main{padding:25px 13px 50px}.hero{padding:25px 20px}.job-grid{grid-template-columns:1fr}.job-image-link{height:180px}.hero h1{font-size:34px}.category-section>h2{font-size:21px}}' +
    '</style></head><body><header class="header"><div class="header-inner"><a class="brand" href="/">Casual Jobs</a><a class="nav-link" href="/talent/">Browse talent</a><a class="nav-link" href="/promote-your-skills/">Promote skills</a><a class="nav-link" href="/#jobs">Homepage →</a></div></header>' +
    '<main><nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">Home</a> › Jobs around the world</nav>' +
    '<section class="hero"><div class="eyebrow">KENYA-FIRST · CURRENT VACANCIES ACROSS MARKETS</div><h1>Latest jobs in Kenya and worldwide</h1>' +
    '<p>Browse jobs in Kenya today, including the latest vacancies in Nairobi and across the counties. Every listing shows its actual location and country, with international opportunities kept in their own market feeds.</p>' +
    '<span class="count">' + jobs.length + ' published ' + (jobs.length === 1 ? 'opportunity' : 'opportunities') + '</span></section>' +
    '<div id="candidatePromotionsSpotlight"><section class="candidate-promo-sales-banner-v2" aria-label="Feature your profile to employers">
  <div class="candidate-promo-sales-main">
    <div class="candidate-promo-sales-eyebrow"><span>FEATURE YOUR PROFILE</span><i>FOR JOB SEEKERS</i></div>
    <h2>Employers are browsing.<br><em>Make sure they can find you.</em></h2>
    <p>Put your skills, experience and the role you want in a featured profile employers can discover while browsing Casual Jobs.</p>
    <div class="candidate-promo-sales-points">
      <span><b>01</b> Homepage spotlight</span>
      <span><b>02</b> Visibility while people browse jobs</span>
      <span><b>03</b> Employer talent directory</span>
    </div>
  </div>
  <div class="candidate-promo-profile-preview" aria-hidden="true">
    <div class="candidate-promo-preview-top"><span>EMPLOYER VIEW</span><span>PROFILE FEATURE</span></div>
    <div class="candidate-promo-preview-person">
      <div class="candidate-promo-preview-avatar"><span>✦</span></div>
      <div><strong>YOUR PROFILE</strong><small>Your name · Your target role</small></div>
    </div>
    <div class="candidate-promo-preview-role">Skills that stand out. Experience that matters.</div>
    <div class="candidate-promo-preview-tags"><span>SKILLS</span><span>EXPERIENCE</span><span>LOCATION</span></div>
    <div class="candidate-promo-preview-foot">A CLEAR PROFILE. MORE VISIBILITY.</div>
  </div>
  <div class="candidate-promo-sales-offer-v2">
    <span class="candidate-promo-offer-kicker">ONE-TIME APPLICANT ADVERT</span>
    <div class="candidate-promo-price-v2">KSh <strong>500</strong></div>
    <p>Pay by M-Pesa. We manually check your receipt code and publish after approval, usually within 2 minutes.</p>
    <a href="/promote-your-skills/" class="candidate-promo-sales-button-v2">Feature my profile <span aria-hidden="true">→</span></a>
    <small>Applying for jobs remains free.</small>
  </div>
</section></div>' +
    keywordLinks +
    (jobs.length ? '<nav class="browse" aria-label="Browse jobs by category"><strong>Browse by job category</strong><div class="category-links">' + categoryLinks + '</div></nav>' +
      pinnedSection + categorySections + paginationLinks +
      '<div class="note"><strong>Before you apply:</strong> Review the full job details and confirm any information shown as not yet supplied by the employer. Applying through Casual Jobs is free. Never pay a recruitment fee, interview fee or job-placement fee.</div>'
      : '<div class="empty"><h2>No published vacancies at the moment</h2><p>Please check again later for new opportunities around the world.</p></div>') +
    '</main><footer>© ' + new Date().getFullYear() + ' Casual Jobs · Global job opportunities</footer></body></html>';
}

function htmlResponse(body, status, headers) {
  const out = new Headers(headers || {});
  out.set("Content-Type", "text/html; charset=utf-8");
  out.set("X-Content-Type-Options", "nosniff");
  return new Response(body, { status: status, headers: out });
}

export async function onRequest(context) {
  if (context.request.method !== "GET" && context.request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { "Allow": "GET, HEAD" } });
  }

  try {
    const requestUrl = new URL(context.request.url);
    const parsedPage = Number.parseInt(requestUrl.searchParams.get("page") || "1", 10);
    const pageNumber = Number.isFinite(parsedPage) ? Math.max(1, Math.min(1000, parsedPage)) : 1;
    const pageSize = 50;
    const offset = (pageNumber - 1) * pageSize;
    const url = new URL(SUPABASE_URL + "/rest/v1/jobs");
    url.search = new URLSearchParams({
      select: JOB_FIELDS,
      status: "eq.published",
      category: "not.ilike.*creator earnings*",
      order: "is_pinned.desc,source_type.desc,company.asc,last_refreshed_at.desc,id.asc",
      limit: String(pageSize),
      offset: String(offset)
    }).toString();
    const response = await fetch(url.toString(), {
      headers: { "apikey": SUPABASE_KEY, "Accept": "application/json", "Prefer": "count=exact" }
    });
    if (!response.ok) {
      return htmlResponse("<!doctype html><title>Jobs temporarily unavailable</title><meta name=\\\"robots\\\" content=\\\"noindex\\\">The jobs list is temporarily unavailable. Please return to the homepage.", 503, { "Retry-After": "60", "Cache-Control": "no-store" });
    }
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error("Jobs service returned an invalid page.");
    const contentRange = response.headers.get("content-range") || "";
    const totalPart = contentRange.split("/")[1];
    const reportedTotal = totalPart && totalPart !== "*" ? Number.parseInt(totalPart, 10) : NaN;
    const total = Number.isFinite(reportedTotal) ? reportedTotal : offset + rows.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    if (pageNumber > totalPages) {
      const target = new URL("/jobs/" + (totalPages > 1 ? "?page=" + totalPages : ""), requestUrl.origin);
      return Response.redirect(target.toString(), 301);
    }

    // Use the bundled public ISO country catalogue; do not depend on the countries table being exposed via REST.
    try {
      const countryResponse = await context.env.ASSETS.fetch(new URL("/country-catalog.json", context.request.url));
      if (countryResponse.ok) {
        const catalogue = await countryResponse.json();
        const names = new Map((Array.isArray(catalogue) ? catalogue : []).map(item => [item.code, item.name]));
        for (const job of rows) job.country_name = names.get(job.country_code) || job.country_code || "";
      }
    } catch (_) {}
    return htmlResponse(renderPage(rows, { page: pageNumber, pageSize, total, totalPages }), 200, {
      "Cache-Control": "public, max-age=60, s-maxage=180",
      "Vary": "Accept-Encoding"
    });
  } catch (_) {
    return htmlResponse("<!doctype html><title>Jobs temporarily unavailable</title><meta name=\"robots\" content=\"noindex\">The jobs list is temporarily unavailable. Please try again later.", 503, { "Retry-After": "60", "Cache-Control": "no-store" });
  }
}
