const SUPABASE_URL = "https://alsdctyhfabyuuiephlh.supabase.co";
const SUPABASE_KEY = "sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI";
const SITE_URL = "https://casualjobskenya.co.ke";
const MIN_INDEXABLE_COUNTRY_JOBS = 10;
const JOB_FIELDS = "id,title,company,location,region,country_code,is_remote,employment_type,category,currency,salary_min,salary_max,summary,responsibilities,requirements,company_info,image_url,status,created_at,source_type,source_url,source_posted_at,advertiser,listing_owner_type,source_verified,verification_note,last_refreshed_at,expires_at,is_pinned";

function esc(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
}
function safeImage(value) {
  try {
    const url = new URL(String(value || ""));
    if (url.protocol !== "https:") return "";
    if (url.hostname === "images.pexels.com") return SITE_URL + "/image-proxy?src=" + encodeURIComponent(url.pathname + url.search);
    return url.href;
  } catch (_) { return ""; }
}
function salary(job, country) {
  if (String(job.category || "").trim().toLowerCase() === "creator earnings") return "KSh 1 / eligible view";
  if (job.salary_min == null && job.salary_max == null) return "Salary not specified";
  const code = /^[A-Z]{3}$/.test(String(job.currency || "")) ? job.currency : (country && country.currency ? country.currency : "USD");
  const amount = value => {
    try { return new Intl.NumberFormat("en", {style:"currency",currency:code,maximumFractionDigits:0}).format(Number(value)); }
    catch (_) { return code + " " + new Intl.NumberFormat("en",{maximumFractionDigits:0}).format(Number(value)); }
  };
  if (job.salary_min != null && job.salary_max != null) return amount(job.salary_min) + " – " + amount(job.salary_max);
  if (job.salary_min != null) return amount(job.salary_min) + "+";
  return "Up to " + amount(job.salary_max);
}
function renderJob(job, country) {
  const owner = String(job.listing_owner_type || "unknown").toLowerCase();
  const company = String(job.company || "Employer details not supplied").trim();
  const sourceType = String(job.source_type || "").toLowerCase();
  const isCreatorProgramme = sourceType === "manual" && job.source_verified === true && owner === "publisher" && company.toLowerCase() === "casual jobs kenya";
  const url = isCreatorProgramme ? "/earn-with-photos/" : "/jobs/" + encodeURIComponent(job.id);
  const image = safeImage(job.image_url);
  const advertiser = String(job.advertiser || "").trim();
  const sourceUrl = /^https:\/\//i.test(String(job.source_url || "")) ? String(job.source_url).trim() : "";
  const sameName = advertiser && company && advertiser.toLowerCase() === company.toLowerCase();
  const sourceEntity = owner === "recruiter" ? (advertiser || company) : company;
  const hasExternalSource = /^https:\/\//i.test(String(job.source_url || ""));
  const ownerConfirmedManual = String(job.source_type || "").toLowerCase() === "manual" && job.source_verified === true && ["emj limited", "pacific overseas recruits"].includes(String(job.company || "").trim().toLowerCase());
  const verified = !ownerConfirmedManual && Boolean(job.source_verified && sourceEntity && !/^(employer not specified|not specified|confidential|unknown)$/i.test(sourceEntity) && hasExternalSource);
  const verifiedBadge = isCreatorProgramme
    ? '<span class="verified-badge" role="img" aria-label="Verified programme" title="First-party creator earnings programme operated by Casual Jobs Kenya"><span>Verified programme</span><span class="verified-badge-check" aria-hidden="true">✓</span></span>'
    : ownerConfirmedManual
      ? '<span class="verified-badge" role="img" aria-label="Verified" title="Manually verified by the website owner"><span>Verified</span><span class="verified-badge-check" aria-hidden="true">✓</span></span>'
      : verified
        ? '<span class="verified-badge" role="img" aria-label="Source linked" title="The saved listing has a public source URL and a recorded verification status"><span>Source linked</span><span class="verified-badge-check" aria-hidden="true">✓</span></span>'
        : "";
  let ownerMarkup;
  if (owner === "recruiter") {
    ownerMarkup = '<p class="employer">Recruitment advertiser: ' + esc(advertiser || company) + ' ' + verifiedBadge + '</p>' +
      '<p class="owner-note">' + (advertiser && company && !sameName ? 'Hiring organisation named in listing: ' + esc(company) : 'Hiring employer is not identified in the saved listing.') + '</p>';
  } else if (owner === "government") {
    ownerMarkup = '<p class="employer">Government employer: ' + esc(company) + ' ' + verifiedBadge + '</p>';
  } else if (owner === "employer") {
    ownerMarkup = '<p class="employer">Employer: ' + esc(company) + ' ' + verifiedBadge + '</p>' +
      (advertiser && !sameName ? '<p class="owner-note">Advertised by: ' + esc(advertiser) + '</p>' : '');
  } else if (owner === "publisher") {
    ownerMarkup = '<p class="employer">Programme provider: ' + esc(company) + ' ' + verifiedBadge + '</p>';
  } else {
    ownerMarkup = '<p class="employer">Listing contact: ' + esc(advertiser || company) + ' ' + verifiedBadge + '</p>';
  }
  const evidence = [job.company_info || "", ...(Array.isArray(job.requirements) ? job.requirements : [])].join(" ").toLowerCase();
  const rawLocation = String(job.location || "");
  const ownerConfirmedNairobi = String(job.source_type || "").toLowerCase() === "manual" && job.source_verified === true &&
    ["emj limited", "pacific overseas recruits"].includes(String(job.company || "").trim().toLowerCase()) &&
    /^nairobi, kenya$/i.test(String(job.location || "").trim());
  const locationUnconfirmed = !ownerConfirmedNairobi && owner === "recruiter" && (/(destination(?: country| location)?|end employer|actual work location|work location).{0,180}(?:did not include|not included|not supplied|not provided|not stated|to be confirmed|must be confirmed|unknown)/i.test(evidence) || /(?:did not include|not included|not supplied|not provided|not stated).{0,100}(?:destination|end employer|work location)/i.test(evidence));
  const workLocation = locationUnconfirmed ? "Work location to be confirmed" : (/^kenya$/i.test(rawLocation.trim()) ? "Kenya (specific town not stated)" : rawLocation);
  const originalDate = job.source_posted_at ? new Date(job.source_posted_at) : null;
  const publishedLabel = originalDate && !Number.isNaN(originalDate.getTime()) ? originalDate.toLocaleDateString("en-KE") : "";
  const addedLabel = job.created_at ? new Date(job.created_at).toLocaleDateString("en-KE") : "";
  const imageHtml = image ? '<a class="job-image-link" href="' + url + '"><img class="job-card-image" width="640" height="360" src="' + esc(image) + '" alt="' + esc(job.title) + '" loading="lazy"></a>' : "";
  const tags = [job.category,job.employment_type,job.is_remote ? "Remote friendly" : "On-site"].filter(Boolean);
  const pinnedBadge = job.is_pinned ? ' <span class="pinned-job-badge" title="Pinned opportunity">★ Pinned</span>' : "";
  return '<article class="job-card" data-job-card="' + esc(job.id) + '">' + imageHtml +
    '<div class="job-card-body"><p class="category">' + esc(job.category || "Job opportunity") + pinnedBadge + '</p>' +
    '<h2><a href="' + url + '">' + esc(job.title) + '</a></h2>' + ownerMarkup +
    '<p class="location">' + esc(workLocation) + '</p>' +
    (advertiser && !isCreatorProgramme ? '<p class="owner-note">Source / advertiser: ' + esc(advertiser) + (sourceUrl ? ' · <a href="' + esc(sourceUrl) + '" target="_blank" rel="nofollow noopener noreferrer">Original listing ↗</a>' : ' · No public vacancy link supplied') + '</p>' : '') +
    '<p class="summary">' + esc(job.summary || "") + '</p><div class="tags">' + tags.map(x => '<span>' + esc(x) + '</span>').join("") + '</div>' +
    '<div class="card-footer"><span>' + esc(salary(job, country)) + '</span><span>' + (publishedLabel ? 'Originally published ' + esc(publishedLabel) + ' · ' : '') + 'Added ' + esc(addedLabel) + '</span></div>' +
    '<a class="details-link" href="' + url + '">' + (isCreatorProgramme ? 'See how to earn and join →' : 'View responsibilities, requirements and application details →') + '</a></div></article>';
}
function jsonLd(country, jobs, canonical, totalCount) {
  // Country pages are job-list pages. Google requires JobPosting markup only
  // on the individual page for one vacancy, never on a page listing many jobs.
  return JSON.stringify({
    "@context":"https://schema.org",
    "@graph":[
      {
        "@type":"CollectionPage",
        "name":"Jobs in "+country.name,
        "url":canonical,
        "inLanguage":"en",
        "mainEntity":{
          "@type":"ItemList",
          "numberOfItems":Number.isFinite(totalCount)?totalCount:jobs.length,
          "itemListElement":jobs.map((job,index)=>({
            "@type":"ListItem",
            "position":index+1,
            "url":SITE_URL+"/jobs/"+encodeURIComponent(job.id),
            "name":job.title
          }))
        }
      }
    ]
  }).replace(/</g,"\\u003c");
}
function uniqueValues(values, max = 5) {
  const counts = new Map();
  for (const value of values) {
    const label = String(value || "").trim();
    if (!label) continue;
    const key = label.toLocaleLowerCase();
    const item = counts.get(key) || {label, count:0};
    item.count += 1;
    counts.set(key,item);
  }
  return Array.from(counts.values()).sort((a,b)=>b.count-a.count || a.label.localeCompare(b.label)).slice(0,max);
}
function countryMarketPanel(country, jobs) {
  const name = esc(country.name);
  const code = String(country.code || "").toUpperCase();
  const hue = (code.charCodeAt(0) * 37 + code.charCodeAt(1) * 17) % 360;
  const categories = uniqueValues(jobs.map(job=>job.category),5);
  const locations = uniqueValues(jobs.map(job=>job.location),5);
  const categoryHtml = categories.length
    ? categories.map(item=>'<span class="country-market-chip">'+esc(item.label)+'</span>').join("")
    : '<span class="country-market-muted">Local job categories will appear as vacancies are published.</span>';
  const locationHtml = locations.length
    ? locations.map(item=>'<span class="country-market-chip">'+esc(item.label)+'</span>').join("")
    : '<span class="country-market-muted">No employer locations have been published yet.</span>';
  const localSummary = jobs.length
    ? 'This page shows vacancies published specifically for '+name+'. Listings, job types and employer-provided locations are kept within this country feed.'
    : 'This is the dedicated job board for '+name+'. It will show vacancies published for this country, rather than mixing in listings from other markets.';
  return '<section class="country-market-section" id="countryMarketPanel" aria-labelledby="countryMarketTitle" style="--country-hue:'+hue+'">' +
    '<div class="country-market-inner">' +
      '<div class="country-market-top">' +
        '<div class="country-market-identity"><span class="country-market-flag" aria-hidden="true">'+esc(country.flag || '')+'</span><div><span class="section-kicker">'+(country.group==="Africa"?"AFRICA JOB MARKET":"LOCAL JOB MARKET")+' · '+esc(code)+'</span><h2 id="countryMarketTitle">Jobs and opportunities in '+name+'</h2><p>'+localSummary+'</p></div></div>' +
        '<div class="country-currency-card"><span>Currency reference</span><strong>'+esc(country.currency || "Not listed")+'</strong><small>Salary terms follow each employer’s listing.</small></div>' +
      '</div>' +
      '<div class="country-market-metrics">' +
        '<div><span>Published local vacancies</span><strong>'+jobs.length+'</strong></div>' +
        '<div><span>Job categories listed</span><strong>'+uniqueValues(jobs.map(job=>job.category),999).length+'</strong></div>' +
        '<div><span>Locations in listings</span><strong>'+uniqueValues(jobs.map(job=>job.location),999).length+'</strong></div>' +
      '</div>' +
      '<div class="country-market-explore">' +
        '<div><span class="country-market-label">ROLES IN '+esc(country.name.toUpperCase())+'</span><div class="country-market-chips">'+categoryHtml+'</div></div>' +
        '<div><span class="country-market-label">LOCATIONS IN CURRENT LISTINGS</span><div class="country-market-chips">'+locationHtml+'</div></div>' +
      '</div>' +
    '</div>' +
  '</section>';
}
function countryCopy(html, country, countries, activeCountryCodes, jobs) {
  const data = Array.isArray(jobs) ? jobs : [];
  const code = String(country.code || "").toUpperCase();
  const name = country.name;
  const flag = country.flag || "";
  const hue = (code.charCodeAt(0) * 37 + code.charCodeAt(1) * 17) % 360;
  const categories = uniqueValues(data.map(job=>job.category),3).map(item=>item.label);
  const isKenya = code === "KE";
  const title = isKenya ? "Jobs in Kenya Today | Latest Vacancies | Casual Jobs" : name + " Jobs | Latest Vacancies | Casual Jobs";
  const categoryText = categories.length ? " Categories include " + categories.join(", ") + "." : "";
  const nairobiJobs = isKenya ? data.filter(job => /nairobi/i.test(String(job.location || ""))) : [];
  const description = (isKenya
    ? "Find jobs in Kenya today. Browse latest vacancies in Nairobi and across the counties. Explore current openings and apply free."
    : data.length
      ? "Explore " + data.length + " local job vacancies in " + name + "." + categoryText + " Applying is free."
      : "Find local job vacancies in " + name + ". Browse current opportunities as employers publish new roles. Applying is free.").slice(0,155);
  const canonical = SITE_URL + "/" + code.toLowerCase() + "/";
  const localIntro = isKenya
    ? "Browse the latest jobs in Kenya, including casual, part-time and full-time opportunities published for this market. Find jobs in Nairobi and across the counties, then review each employer’s requirements and salary details before applying."
    : data.length
      ? "Casual Jobs displays " + data.length + " published " + (data.length===1?"vacancy":"vacancies") + " assigned to " + name + "." + categoryText + " Search the locations shown by employers, review each role’s requirements and check the salary currency on the listing."
      : "This is the dedicated Casual Jobs homepage for " + name + ". It displays only vacancies assigned to " + name + ", with local job locations and salary details supplied by employers. New roles will appear here when published.";
  const heroHeading = isKenya
    ? "Find jobs in Kenya today<br><span>Explore " + data.length + " latest local " + (data.length===1?"vacancy.":"vacancies.") + "</span>"
    : data.length
      ? "Find work in " + esc(name) + "<br><span>Explore " + data.length + " local " + (data.length===1?"vacancy.":"vacancies.") + "</span>"
      : "Your next opportunity in " + esc(name) + "<br><span>starts with one search.</span>";
  const heroCopy = isKenya
    ? "Explore the latest jobs in Kenya, with current Nairobi vacancies and opportunities across the counties. Browse by role or location, check the details and apply through Casual Jobs for free."
    : data.length
      ? "Explore " + data.length + " published job " + (data.length===1?"vacancy":"vacancies") + " in " + esc(name) + (categories.length ? ", including " + esc(categories.join(", ")) : "") + ". Search by city, region or job title. Applying through Casual Jobs is free."
      : "Search the dedicated job board for " + esc(name) + ". Only vacancies published for " + esc(name) + " appear here. Search by city, region or role, and apply without recruitment fees.";
  html = html.replace('<div id="countryMarketPanel" hidden aria-hidden="true"></div>', countryMarketPanel(country,data));
  html = html.replace('<section class="hero">', '<section class="hero country-hero" style="--country-hue:'+hue+'">');
  html = html.replace('YOUR NEXT CHAPTER STARTS HERE', esc(flag) + ' ' + esc(name.toUpperCase()) + ' JOB MARKET');
  html = html.replace(/<h1>[\s\S]*?<\/h1>/, '<h1>'+heroHeading+'</h1>');
  html = html.replace(/<p class="hero-copy">[\s\S]*?<\/p>/, '<p class="hero-copy">'+heroCopy+'</p>');
  html = html.replace('placeholder="City, region or postcode"', 'placeholder="City, region or postcode in '+esc(name)+'"');
  html = html.replace('Opportunities for your next move', 'Local opportunities in '+esc(name));
  html = html.replace('Thoughtful work. Real possibilities.', (country.currency ? esc(country.currency)+' · ' : '')+'local job market');
  html = html.replace('Make your next move count', 'Explore jobs in '+esc(name));
  html = html.replace('Great opportunities, one place', data.length+' local '+(data.length===1?'vacancy':'vacancies'));
  html = html.replace('<strong id="statJobs">08</strong>', '<strong id="statJobs">'+data.length+'</strong>');
  html = html.replace('<strong id="statRemote">04</strong>', '<strong id="statRemote">'+data.filter(job=>job.is_remote).length+'</strong>');
  html = html.replace('<strong>01</strong><span>place to find your next move</span>', '<strong id="statCurrency">'+esc(country.currency || "—")+'</strong><span id="statCurrencyLabel">local currency reference</span>');
  html = html.replace('THE OPPORTUNITY BOARD', esc(name.toUpperCase())+' JOB BOARD');
  html = html.replace('Find your <span>fit.</span>', 'Find work in <span>'+esc(name)+'</span>.');
  html = html.replace('Explore casual, part-time and entry-level opportunities in the country you select.', 'Explore published vacancies in '+esc(name)+'. This feed is limited to local listings assigned to this country.');
  html = html.replace('New opportunities, updated often', 'Local listings for '+esc(name));
  html = html.replace('A MORE HUMAN JOB SEARCH', 'A LOCAL JOB SEARCH IN '+esc(name.toUpperCase()));
  html = html.replace('<div class="section-kicker">KENYA-FIRST JOB SEARCH</div>', '<div class="section-kicker">LOCAL JOB SEARCH · '+esc(name.toUpperCase())+'</div>');
  html = html.replace('<h2 id="seo-content-title">Find jobs in Kenya and selected international markets</h2>', '<h2 id="seo-content-title">Find current jobs in '+esc(name)+'</h2>');
  html = html.replace(/<p class="seo-intro">[\s\S]*?<\/p>/, '<p class="seo-intro">'+esc(localIntro)+'</p>');
  html = html.replace(/<section id="kenya-hub-discovery"[\s\S]*?<\/section>/, "");
  const categoryLink = isKenya && nairobiJobs.length >= 3 ? '<a class="seo-country-category" href="/jobs-in-nairobi/">Jobs in Nairobi (' + nairobiJobs.length + ')</a>' : "";
  const categoryMarkup = '<div class="seo-category-block"><h3>Job categories in '+esc(name)+'</h3><div class="seo-category-links">'+(categories.length ? categories.map(category=>'<span class="seo-country-category">'+esc(category)+'</span>').join("") : '<span class="seo-country-category">Local categories will appear when vacancies are published.</span>')+categoryLink+'</div></div>\n        ';
  html = html.replace(/<div class="seo-category-block">[\s\S]*?(?=<div class="seo-help-grid">)/, categoryMarkup);
  if (isKenya) {
    const hubLinks = [
      ["/entry-level-jobs-kenya/","Entry-level jobs","Beginner-friendly roles with clear requirements."],
      ["/no-experience-jobs-kenya/","No-experience jobs","Only listings that explicitly say experience is not required."],
      ["/hospitality-jobs-kenya/","Hospitality & events","Kitchen, restaurant, steward and event-support roles."],
      ["/domestic-jobs-kenya/","Domestic & cleaning","Nanny, housekeeping and cleaning roles."],
      ["/delivery-driver-jobs-kenya/","Driver & delivery","Driving, courier and motorbike rider vacancies."],
      ["/warehouse-jobs-kenya/","Warehouse & packing","Warehouse assistants, packers and loaders."],
      ["/supermarket-jobs-kenya/","Supermarket & retail","Cashier, shop assistant and merchandising roles."],
      ["/casual-jobs-in-kenya/","Casual jobs","Casual, temporary and short-term vacancies."],
      ["/how-to-check-job-adverts-kenya/","Check a job advert","Learn how to verify an employer or recruiter."],
      ["/how-we-verify-jobs/","Our verification standards","See what the blue badge and source checks mean."],
      ["/kenya-job-market-snapshot/","Kenya vacancy snapshot","Explore live listing totals, categories and source coverage."]
    ].map(item => '<a class="kenya-hub-card" href="'+item[0]+'"><strong>'+item[1]+'</strong><span>'+item[2]+'</span></a>').join("");
    const hubSection = '<section class="kenya-hub-section" aria-labelledby="kenyaHubTitle"><div class="section-kicker">KENYA JOB SEARCH</div><h2 id="kenyaHubTitle">Browse jobs by the type of work</h2><p>Go straight to current entry-level, warehouse, retail and casual vacancies, or read the job-advert safety guide.</p><div class="kenya-hub-grid">'+hubLinks+'</div></section>';
    html = html.replace('<div class="seo-help-grid">', hubSection+'<div class="seo-help-grid">');
  }
  html = html.replace('Browse current jobs in Kenya →', 'Browse jobs in '+esc(name)+' →');
  html = html.replace(/href="\/jobs\/"/g, 'href="/'+code.toLowerCase()+'/#jobs"');
  html = html.replace('CASUAL JOBS IN KENYA AI CAREER ASSISTANT · INVITATION ONLY', 'CASUAL JOBS IN '+esc(name.toUpperCase())+' · AI CAREER ASSISTANT · INVITATION ONLY');
  html = html.replace(/<html lang="en">/,'<html lang="en-'+code.toLowerCase()+'">');
  html = html.replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="'+esc(description)+'">');
  html = html.replace(/<link rel="canonical" href="[^"]*">/,'<link rel="canonical" href="'+canonical+'">');
  html = html.replace(/<meta property="og:locale" content="[^"]*">/,'<meta property="og:locale" content="en_'+code+'">');
  html = html.replace(/<meta property="og:title" content="[^"]*">/,'<meta property="og:title" content="'+esc(title)+'">');
  html = html.replace(/<meta property="og:description" content="[^"]*">/,'<meta property="og:description" content="'+esc(description)+'">');
  html = html.replace(/<meta property="og:url" content="[^"]*">/,'<meta property="og:url" content="'+canonical+'">');
  html = html.replace(/<meta name="twitter:title" content="[^"]*">/,'<meta name="twitter:title" content="'+esc(title)+'">');
  html = html.replace(/<meta name="twitter:description" content="[^"]*">/,'<meta name="twitter:description" content="'+esc(description)+'">');
  html = html.replace(/<title>[^<]*<\/title>/,'<title>'+esc(title)+'</title>');
  const liveCodes = Array.isArray(activeCountryCodes) ? activeCountryCodes : [];
  const hreflang = Array.from(new Set([code,...liveCodes])).filter(value=>/^[A-Z]{2}$/.test(String(value||""))).map(value=>'<link rel="alternate" hreflang="en-'+value+'" href="'+SITE_URL+'/'+value.toLowerCase()+'/">').join("");
  const context = {code:country.code,name:country.name,currency:country.currency,flag:country.flag,group:country.group};
  html = html.replace('<head>','<head><script>window.COUNTRY_CONTEXT='+JSON.stringify(context)+';</script>'+hreflang+'<link rel="alternate" hreflang="x-default" href="'+SITE_URL+'/">');
  return html;
}
export async function onRequestCountry(context, requestedCode) {
  const request = context.request;
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed",{status:405,headers:{"Allow":"GET, HEAD"}});
  const code = String(requestedCode || (context.params && context.params.country) || "").toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return new Response("Country not found",{status:404});
  try {
    const catalogResponse = await context.env.ASSETS.fetch(new URL("/country-catalog.json",request.url));
    if (!catalogResponse.ok) throw new Error("Country directory unavailable");
    const countries = await catalogResponse.json();
    const country = countries.find(item => item.code === code);
    if (!country) return new Response("Country not found",{status:404,headers:{"Content-Type":"text/plain; charset=utf-8"}});
    const jobs = [];
    const pageSize = 500;
    for (let offset = 0; offset < 50000; offset += pageSize) {
      const jobsUrl = new URL(SUPABASE_URL + "/rest/v1/jobs");
      jobsUrl.search = new URLSearchParams({
        select: JOB_FIELDS,
        status: "eq.published",
        country_code: "eq." + code,
        order: "is_pinned.desc,source_type.desc,company.asc,last_refreshed_at.desc,id.asc",
        limit: String(pageSize),
        offset: String(offset)
      }).toString();
      const jobsResponse = await fetch(jobsUrl.toString(), { headers: { "apikey": SUPABASE_KEY, "Accept": "application/json" } });
      if (!jobsResponse.ok) throw new Error("Could not load country vacancies (" + jobsResponse.status + ")");
      const page = await jobsResponse.json();
      if (!Array.isArray(page) || !page.length) break;
      jobs.push(...page);
      if (page.length < pageSize) break;
    }
    const assetResponse = await context.env.ASSETS.fetch(new URL("/",request.url));
    if (!assetResponse.ok) throw new Error("Homepage template unavailable");
    const activeCountryCodes = Array.from(new Set(jobs.map(job => String(job.country_code || "").toUpperCase())));
    let html = countryCopy(await assetResponse.text(),country,countries,activeCountryCodes,jobs);
    if (jobs.length < MIN_INDEXABLE_COUNTRY_JOBS) html = html.replace('<meta name="robots" content="index,follow,max-image-preview:large">', '<meta name="robots" content="noindex,follow">');
    const visibleJobs = jobs;
    const renderedCountryJobs = visibleJobs.map(job=>renderJob(job,country));
    const creatorInFeedAd = '<a href="/earn-with-photos/" class="creator-earnings-infeed-ad" aria-label="Earn money from photos and videos" style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;margin:22px 0;padding:20px 24px;border-radius:18px;background:linear-gradient(115deg,#142820,#244936);color:#fff;text-decoration:none;box-shadow:0 12px 28px rgba(20,40,32,.14)"><span style="display:grid;gap:4px;min-width:200px;flex:1"><span style="font-size:10px;font-weight:900;letter-spacing:1.5px;color:#d0f486">CREATOR EARNINGS · FREE TO JOIN</span><strong style="font-size:clamp(18px,2.6vw,25px);line-height:1.2">Earn KSh 1 per eligible view.</strong><span style="font-size:13px;line-height:1.55;color:#e1ece2">Upload original photos and videos. Get rewarded for genuine qualifying views while the programme is funded.</span></span><span style="display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:12px 18px;border-radius:999px;background:#d0f486;color:#173222;font-size:13px;font-weight:900;white-space:nowrap">Start earning →</span></a>';
    const countryJobCards = renderedCountryJobs.length > 8
      ? renderedCountryJobs.slice(0,8).join("") + creatorInFeedAd + renderedCountryJobs.slice(8).join("")
      : renderedCountryJobs.join("");
    const listHtml = jobs.length ? countryJobCards :
      '<div class="empty-state"><div class="empty-icon">⌕</div><h3>No published vacancies in ' + esc(country.name) + ' just yet</h3><p>This country page is ready. New opportunities will appear here when verified local vacancies are added.</p><a class="button button-outline" href="/' + code.toLowerCase() + '/">Check ' + esc(country.name) + ' jobs again</a></div>';
    html = html.replace('<div class="job-list" id="jobList" aria-live="polite"></div>','<div class="job-list" id="jobList" aria-live="polite">' + listHtml + '</div>');
    html = html.replace('<strong id="resultsCount">8 jobs</strong>','<strong id="resultsCount">' + jobs.length + ' ' + (jobs.length===1?"job":"jobs") + '</strong>');
    html = html.replace('<script type="application/ld+json">','<script type="application/ld+json">' + jsonLd(country,visibleJobs,SITE_URL+"/"+code.toLowerCase()+"/",jobs.length) + '</script><script type="application/ld+json">');
    return new Response(html,{status:200,headers:{
      "Content-Type":"text/html; charset=utf-8",
      "Cache-Control":"public, max-age=60, s-maxage=300",
      "Set-Cookie":"cj_country="+code+"; Path=/; Max-Age=31536000; SameSite=Lax; Secure",
      "Vary":"Accept-Encoding",
      "X-Content-Type-Options":"nosniff"
    }});
  } catch(error) {
    return new Response("Country page temporarily unavailable. Please try again shortly.",{
      status:503,headers:{"Content-Type":"text/plain; charset=utf-8","Retry-After":"60","Cache-Control":"no-store"}
    });
  }
}


export async function onRequest(context) {
  return onRequestCountry(context, context.params && context.params.country);
}
