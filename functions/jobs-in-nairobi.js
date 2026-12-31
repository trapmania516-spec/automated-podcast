const SUPABASE_URL = "https://alsdctyhfabyuuiephlh.supabase.co";
const SUPABASE_KEY = "sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI";
const SITE_URL = "https://casualjobskenya.co.ke";
const PAGE_SEO_TITLE = "Casual Jobs in Nairobi & Other Vacancies | Today";
const PAGE_SEO_DESCRIPTION = "Find casual jobs in Nairobi, part-time vacancies and other current jobs in Nairobi. Browse cleaning, retail, warehouse, delivery and office roles. Apply free.";
const PAGE_HEADING = "Jobs in Nairobi Today: Casual, Part-Time & Other Vacancies";
const PAGE_INTRO = "Browse current jobs in Nairobi, including casual and part-time work, cleaning, retail, warehouse, delivery, sales and office roles. Check each listing’s location, requirements and salary details before applying.";

function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
  });
}
function formatDate(value) {
  if (value == null || String(value).trim() === "") return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date);
}
function formatSalary(job) {
  if (job.salary_min == null && job.salary_max == null) return "Salary not specified";
  const currency = /^[A-Z]{3}$/.test(String(job.currency || "")) ? job.currency : "KES";
  const format = value => new Intl.NumberFormat("en", { maximumFractionDigits: 0 }).format(Number(value));
  if (job.salary_min != null && job.salary_max != null) return currency + " " + format(job.salary_min) + " – " + format(job.salary_max);
  if (job.salary_min != null) return currency + " " + format(job.salary_min) + "+";
  return "Up to " + currency + " " + format(job.salary_max);
}
function renderJob(job) {
  const url = SITE_URL + "/jobs/" + encodeURIComponent(job.id);
  const image = (function () {
    try {
      const parsed = new URL(String(job.image_url || ""));
      if (parsed.protocol !== "https:") return "";
      if (parsed.hostname === "images.pexels.com") return SITE_URL + "/image-proxy?src=" + encodeURIComponent(parsed.pathname + parsed.search);
      return parsed.href;
    } catch (_) { return ""; }
  })();
  const owner = String(job.listing_owner_type || "unknown").toLowerCase();
  const company = String(job.company || "Employer details not supplied").trim();
  const advertiser = String(job.advertiser || "").trim();
  const sourceUrl = /^https:\/\//i.test(String(job.source_url || "")) ? String(job.source_url).trim() : "";
  const sameName = advertiser && company && advertiser.toLowerCase() === company.toLowerCase();
  const sourceEntity = owner === "recruiter" ? (advertiser || company) : company;
  const sourceType = String(job.source_type || "").toLowerCase();
  const externalSource = /^https:\/\//i.test(String(job.source_url || ""));
  const verified = Boolean(job.source_verified && sourceEntity && !/^(employer not specified|not specified|confidential|unknown)$/i.test(sourceEntity) && externalSource);
  const ownerConfirmedManual = String(job.source_type || "").toLowerCase() === "manual" && job.source_verified === true && ["emj limited", "pacific overseas recruits"].includes(String(job.company || "").trim().toLowerCase());
  const badge = verified
    ? '<span class="verified-badge" style="display:inline-block;margin-left:5px;padding:3px 7px;border-radius:999px;background:#eaf4ff;border:1px solid #c9e2ff;color:#1465a5;font-size:10px;font-weight:800">✓ Source linked</span>'
    : ownerConfirmedManual
      ? '<span class="verified-badge" title="Manually verified by Casual Jobs" style="display:inline-block;margin-left:5px;padding:3px 7px;border-radius:999px;background:#eaf4ff;border:1px solid #c9e2ff;color:#1465a5;font-size:10px;font-weight:800">✓ Verified by Casual Jobs</span>'
      : "";
  let ownerMarkup;
  if (owner === "recruiter") {
    ownerMarkup = '<p class="employer">Recruitment advertiser: ' + escapeHtml(advertiser || company) + " " + badge + "</p>" +
      '<p class="owner-note">' + (advertiser && company && !sameName ? "Hiring organisation named in listing: " + escapeHtml(company) : "Hiring employer not identified in the saved listing.") + "</p>";
  } else if (owner === "government") {
    ownerMarkup = '<p class="employer">Government employer: ' + escapeHtml(company) + " " + badge + "</p>";
  } else if (owner === "employer") {
    ownerMarkup = '<p class="employer">Employer: ' + escapeHtml(company) + " " + badge + "</p>" +
      (advertiser && !sameName ? '<p class="owner-note">Advertised by: ' + escapeHtml(advertiser) + "</p>" : "");
  } else {
    ownerMarkup = '<p class="employer">Listing contact: ' + escapeHtml(advertiser || company) + " " + badge + "</p>";
  }
  const evidence = [job.company_info || "", ...(Array.isArray(job.requirements) ? job.requirements : [])].join(" ").toLowerCase();
  const location = owner === "recruiter" && /(destination|end employer|work location|actual work location).{0,100}(to be confirmed|must be confirmed|not confirmed|unknown)/i.test(evidence)
    ? "Work location to be confirmed"
    : (/^kenya$/i.test(String(job.location || "").trim()) ? "Kenya (specific town not stated)" : String(job.location || "Nairobi, Kenya"));
  const tags = [job.category, job.employment_type && job.employment_type !== "To be confirmed" ? job.employment_type : "", job.is_remote ? "Remote friendly" : "On-site"].filter(Boolean);
  return '<article class="job-card">' +
    (image ? '<a class="job-image-link" href="' + escapeHtml(url) + '"><img width="640" height="360" src="' + escapeHtml(image) + '" alt="' + escapeHtml(job.title) + '" loading="lazy"></a>' : "") +
    '<div class="job-body"><p class="category">' + escapeHtml(job.category || "Job opportunity") + '</p>' +
    '<h2><a href="' + escapeHtml(url) + '">' + escapeHtml(job.title) + '</a></h2>' + ownerMarkup +
    '<p class="location">' + escapeHtml(location) + '</p>' +
    (advertiser ? '<p class="owner-note">Source / advertiser: ' + escapeHtml(advertiser) + (sourceUrl ? ' · <a href="' + escapeHtml(sourceUrl) + '" target="_blank" rel="nofollow noopener noreferrer">Original listing ↗</a>' : ' · No public vacancy link supplied') + '</p>' : "") +
    '<p class="summary">' + escapeHtml(job.summary || "Review the job responsibilities and requirements before applying.") + '</p>' +
    '<div class="tags">' + tags.map(tag => '<span>' + escapeHtml(tag) + '</span>').join("") + '</div>' +
    '<div class="card-footer"><strong>' + escapeHtml(formatSalary(job)) + '</strong><span>' +
    (job.source_posted_at ? 'Originally published ' + escapeHtml(formatDate(job.source_posted_at)) + ' · ' : '') +
    'Added ' + escapeHtml(formatDate(job.created_at)) + '</span></div>' +
    '<a class="details-link" href="' + escapeHtml(url) + '">View responsibilities, requirements and application details →</a></div></article>';
}
function collectionSchema(jobs) {
  return JSON.stringify({
    "@context":"https://schema.org",
    "@type":"CollectionPage",
    "name":PAGE_SEO_TITLE,
    "url":SITE_URL + "/jobs-in-nairobi/",
    "description":PAGE_SEO_DESCRIPTION,
    "mainEntity":{"@type":"ItemList","numberOfItems":jobs.length,
      "itemListElement":jobs.map((job,index)=>({"@type":"ListItem","position":index+1,"name":job.title,"url":SITE_URL+"/jobs/"+encodeURIComponent(job.id)}))}
  }).replace(/</g,"\\u003c");
}
function renderPage(jobs) {
  return '<!doctype html><html lang="en-KE"><head>' +
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/candidate-promotions.css?v=4"><script src="/config.js" defer></script><script src="/candidate-promotions.js?v=4" defer></script>' +
    '<meta name="robots" content="index,follow,max-image-preview:large">' +
    '<meta name="description" content="' + escapeHtml(PAGE_SEO_DESCRIPTION) + '">' +
    '<link rel="canonical" href="' + SITE_URL + '/jobs-in-nairobi/">' +
    '<meta property="og:type" content="website"><meta property="og:site_name" content="Casual Jobs"><meta property="og:locale" content="en_KE">' +
    '<meta property="og:title" content="' + escapeHtml(PAGE_SEO_TITLE) + '">' +
    '<meta property="og:description" content="' + escapeHtml(PAGE_SEO_DESCRIPTION) + '">' +
    '<meta name="twitter:card" content="summary"><meta name="twitter:title" content="' + escapeHtml(PAGE_SEO_TITLE) + '">' +
    '<meta name="twitter:description" content="' + escapeHtml(PAGE_SEO_DESCRIPTION) + '">' +
    '<title>' + escapeHtml(PAGE_SEO_TITLE) + '</title>' +
    '<script type="application/ld+json">' + collectionSchema(jobs) + '</script>' +
    '<style>*{box-sizing:border-box}body{margin:0;background:#f7f8f5;color:#172d22;font-family:Arial,Helvetica,sans-serif;line-height:1.6}a{color:inherit}.header{background:#fff;border-bottom:1px solid #e5e9e2}.header-inner{max-width:1120px;margin:auto;padding:16px 22px;display:flex;justify-content:space-between;align-items:center;gap:16px}.brand{font-weight:800;font-size:19px;text-decoration:none}.nav-link{font-weight:700;color:#31563a;text-decoration:none}main{max-width:1120px;margin:0 auto;padding:36px 22px 70px}.breadcrumbs{font-size:13px;color:#627365;margin-bottom:20px}.breadcrumbs a{color:#31563a}.hero{background:#172d22;color:#fff;border-radius:20px;padding:34px;margin-bottom:24px}.eyebrow{font-size:12px;font-weight:800;letter-spacing:1.5px;color:#c3dbad;text-transform:uppercase}.hero h1{font-size:clamp(32px,5vw,46px);line-height:1.12;letter-spacing:-1.4px;margin:10px 0}.hero p{max-width:760px;color:#e2e9df;margin:0}.count{display:inline-block;background:#d7edba;color:#203b28;border-radius:30px;padding:7px 13px;margin-top:17px;font-size:13px;font-weight:800}.market-links{display:flex;flex-wrap:wrap;gap:10px;margin:0 0 26px}.market-links a{background:#fff;border:1px solid #e2e9df;border-radius:999px;padding:9px 14px;color:#31563a;font-size:13px;font-weight:800;text-decoration:none}.job-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}.job-card{background:#fff;border:1px solid #e2e9df;border-radius:16px;overflow:hidden;display:flex;flex-direction:column;min-width:0}.job-image-link{display:block;height:155px;background:#e8ede5}.job-image-link img{display:block;width:100%;height:100%;object-fit:cover}.job-body{padding:18px;display:flex;flex:1;flex-direction:column}.category{margin:0;color:#617861;font-size:11px;font-weight:800;letter-spacing:1px;text-transform:uppercase}.job-card h2{font-size:19px;line-height:1.25;margin:7px 0}.job-card h2 a{text-decoration:none}.employer{font-weight:700;color:#425c49;margin:0}.location{font-size:13px;color:#5b6b5e;margin:5px 0 12px}.summary{font-size:14px;color:#526356;margin:0 0 13px}.tags{display:flex;flex-wrap:wrap;gap:7px;margin-bottom:15px}.tags span{background:#eef3ec;color:#3c5a42;border-radius:999px;padding:5px 10px;font-size:12px;font-weight:700}.card-footer{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:auto;border-top:1px solid #edf0eb;padding-top:12px;font-size:12px;color:#45604a}.details-link{display:block;margin-top:12px;color:#31563a;font-size:13px;font-weight:800;text-decoration:none}.empty{background:#fff;border:1px solid #e5e9e2;border-radius:16px;padding:24px;color:#516151}.note{background:#edf3e8;border-radius:12px;padding:16px 18px;color:#4c634e;font-size:14px;margin:30px 0 0}footer{text-align:center;padding:25px 15px;color:#748075;font-size:13px}@media(max-width:900px){.job-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:600px){.header-inner{padding:14px 16px}main{padding:24px 13px 50px}.hero{padding:24px 19px}.job-grid{grid-template-columns:1fr}.job-image-link{height:180px}.hero h1{font-size:34px}}</style></head><body>' +
    '<header class="header"><div class="header-inner"><a class="brand" href="/">Casual Jobs</a><a class="nav-link" href="/ke/">Browse all jobs in Kenya →</a> <a class="nav-link" href="/talent/">Browse talent</a> <a class="nav-link" href="/promote-your-skills/">Promote skills</a></div></header>' +
    '<main><nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <a href="/ke/">Jobs in Kenya</a> › Jobs in Nairobi</nav>' +
    '<section class="hero"><div class="eyebrow">NAIROBI, KENYA · CURRENT VACANCIES</div><h1>' + escapeHtml(PAGE_HEADING) + '</h1>' +
    '<p>' + escapeHtml(PAGE_INTRO) + '</p>' +
    '<span class="count">' + (jobs.length >= 60 ? "Latest 60 published Nairobi jobs" : jobs.length + ' published Nairobi ' + (jobs.length === 1 ? "job" : "jobs")) + '</span></section>' +
    '<nav class="market-links" aria-label="Related job searches">' +
    '<a href="/ke/">Latest jobs in Kenya</a>' +
    '<a href="/casual-jobs-in-kenya/">Casual and part-time jobs in Kenya</a>' +
    '<a href="/supermarket-jobs-kenya/">Supermarket and retail jobs</a>' +
    '<a href="/domestic-jobs-kenya/">Cleaning and domestic jobs</a>' +
    '<a href="/warehouse-jobs-kenya/">Warehouse and packing jobs</a>' +
    '<a href="/delivery-driver-jobs-kenya/">Driver and delivery jobs</a>' +
    '<a href="/hospitality-jobs-kenya/">Hospitality and event jobs</a>' +
    '<a href="/entry-level-jobs-kenya/">Entry-level jobs in Kenya</a>' +
    '<a href="/no-experience-jobs-kenya/">Jobs with no experience required</a>' +
    '<a href="/procurement-supply-chain-jobs-kenya/">Procurement and supply chain jobs</a>' +
    '<a href="/ict-technology-jobs-kenya/">ICT and technology jobs</a>' +
    '<a href="/sales-jobs-kenya/">Sales and business development jobs</a>' +
    '<a href="/jobs/">Browse jobs across all countries</a>' +
    '</nav>' +
    (jobs.length ? '<div class="job-grid">' + jobs.map(renderJob).join("") + '</div><div class="note"><strong>Apply safely:</strong> Applying through Casual Jobs is free. Never pay a recruitment, interview or job-placement fee.</div>' :
      '<div class="empty"><h2>No Nairobi vacancies are currently published.</h2><p>Browse the latest <a href="/ke/">jobs in Kenya</a> or return later.</p></div>') +
    '</main><footer>© ' + new Date().getFullYear() + ' Casual Jobs · Jobs in Nairobi, Kenya</footer></body></html>';
}
function htmlResponse(body,status,headers) {
  const out=new Headers(headers||{});
  out.set("Content-Type","text/html; charset=utf-8");
  out.set("X-Content-Type-Options","nosniff");
  return new Response(body,{status,headers:out});
}
export async function onRequest(context) {
  if (context.request.method !== "GET" && context.request.method !== "HEAD") return new Response("Method not allowed",{status:405,headers:{"Allow":"GET, HEAD"}});
  const url=new URL(SUPABASE_URL+"/rest/v1/jobs");
  url.search=new URLSearchParams({
    select:"id,title,company,location,region,country_code,is_remote,employment_type,category,currency,salary_min,salary_max,summary,requirements,company_info,image_url,status,created_at,source_type,source_url,source_posted_at,advertiser,listing_owner_type,source_verified,expires_at",
    status:"eq.published",category:"not.ilike.*creator earnings*",country_code:"eq.KE",location:"ilike.*Nairobi*",order:"created_at.desc",limit:"500"
  }).toString();
  try {
    const response=await fetch(url.toString(),{headers:{"apikey":SUPABASE_KEY,"Accept":"application/json"}});
    if(!response.ok) return htmlResponse("<!doctype html><title>Jobs temporarily unavailable</title><meta name=\"robots\" content=\"noindex\">Nairobi vacancies are temporarily unavailable.",503,{"Retry-After":"60","Cache-Control":"no-store"});
    const result=await response.json();
    const jobs=(Array.isArray(result)?result:[]).filter(job=>{
      const evidence=[job.company_info||"",...(Array.isArray(job.requirements)?job.requirements:[])].join(" ").toLowerCase();
      const recruiter=String(job.listing_owner_type||"").toLowerCase()==="recruiter";
      const destinationUnconfirmed=recruiter && (/(destination(?: country| location)?|end employer|actual work location|work location).{0,180}(?:did not include|not included|not supplied|not provided|not stated|to be confirmed|must be confirmed|unknown)/i.test(evidence) || /(?:did not include|not included|not supplied|not provided|not stated).{0,100}(?:destination|end employer|work location)/i.test(evidence));
      return !destinationUnconfirmed;
    }).slice(0,60);
    const page=renderPage(jobs);
    const body=jobs.length>=3?page:page.replace('<meta name="robots" content="index,follow,max-image-preview:large">','<meta name="robots" content="noindex,follow">');
    return htmlResponse(body,200,{"Cache-Control":"public, max-age=60, s-maxage=180","Vary":"Accept-Encoding"});
  } catch (_) {
    return htmlResponse("<!doctype html><title>Jobs temporarily unavailable</title><meta name=\"robots\" content=\"noindex\">Nairobi vacancies are temporarily unavailable.",503,{"Retry-After":"60","Cache-Control":"no-store"});
  }
}
