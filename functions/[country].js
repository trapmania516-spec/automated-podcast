const SUPABASE_URL = "https://alsdctyhfabyuuiephlh.supabase.co";
const SUPABASE_KEY = "sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI";
const SITE_URL = "https://casualjobskenya.co.ke";
const JOB_FIELDS = "id,title,company,location,region,country_code,is_remote,employment_type,category,currency,salary_min,salary_max,summary,responsibilities,requirements,company_info,image_url,status,created_at";
const EMPLOYMENT = {"Full-time":"FULL_TIME","Part-time":"PART_TIME","Contract":"CONTRACTOR","Temporary":"TEMPORARY","Internship":"INTERN"};

function esc(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
}
function safeImage(value) {
  try { const url = new URL(String(value || "")); return url.protocol === "https:" ? url.href : ""; }
  catch (_) { return ""; }
}
function salary(job) {
  if (job.salary_min == null && job.salary_max == null) return "Salary not specified";
  const code = /^[A-Z]{3}$/.test(String(job.currency || "")) ? job.currency : "USD";
  const amount = value => {
    try { return new Intl.NumberFormat("en", {style:"currency",currency:code,maximumFractionDigits:0}).format(Number(value)); }
    catch (_) { return code + " " + new Intl.NumberFormat("en",{maximumFractionDigits:0}).format(Number(value)); }
  };
  if (job.salary_min != null && job.salary_max != null) return amount(job.salary_min) + " – " + amount(job.salary_max);
  if (job.salary_min != null) return amount(job.salary_min) + "+";
  return "Up to " + amount(job.salary_max);
}
function renderJob(job) {
  const url = "/jobs/" + encodeURIComponent(job.id);
  const image = safeImage(job.image_url);
  const tags = [job.category,job.employment_type,job.is_remote ? "Remote friendly" : "On-site"].filter(Boolean);
  return '<article class="job-card" data-job-card="' + esc(job.id) + '">' +
    (image ? '<a class="job-image-link" href="' + url + '"><img class="job-card-image" width="640" height="360" src="' + esc(image) + '" alt="' + esc(job.title) + '" loading="lazy"></a>' : "") +
    '<div class="job-card-body"><p class="category">' + esc(job.category || "Job opportunity") + '</p>' +
    '<h2><a href="' + url + '">' + esc(job.title) + '</a></h2>' +
    '<p class="employer">' + esc(job.company) + '</p><p class="location">' + esc(job.location || "") + '</p>' +
    '<p class="summary">' + esc(job.summary || "") + '</p><div class="tags">' + tags.map(x => '<span>' + esc(x) + '</span>').join("") + '</div>' +
    '<div class="card-footer"><span>' + esc(salary(job)) + '</span><span>' + esc(new Date(job.created_at).toLocaleDateString("en")) + '</span></div>' +
    '<a class="details-link" href="' + url + '">View responsibilities, requirements and application details →</a></div></article>';
}
function jsonLd(country, jobs, canonical) {
  const jobItems = jobs.map(job => {
    const item = {
      "@type":"JobPosting",
      "title":job.title,
      "description":job.summary || job.title,
      "datePosted":new Date(job.created_at).toISOString(),
      "hiringOrganization":{"@type":"Organization","name":job.company},
      "jobLocation":{"@type":"Place","address":{"@type":"PostalAddress","addressCountry":country.code,"addressLocality":job.location || undefined,"addressRegion":job.region || undefined}}
    };
    if (EMPLOYMENT[job.employment_type]) item.employmentType = EMPLOYMENT[job.employment_type];
    return item;
  });
  return JSON.stringify({
    "@context":"https://schema.org",
    "@graph":[
      {"@type":"CollectionPage","name":"Jobs in "+country.name,"url":canonical,"inLanguage":"en","mainEntity":{"@type":"ItemList","numberOfItems":jobs.length,"itemListElement":jobs.map((job,index)=>({"@type":"ListItem","position":index+1,"url":SITE_URL+"/jobs/"+encodeURIComponent(job.id),"name":job.title}))}},
      ...jobItems
    ]
  }).replace(/</g,"\\u003c");
}
function countryCopy(html, country, countries, activeCountryCodes) {
  const name = country.name;
  const title = "Jobs in " + name + " | Casual, Part-time & Full-time Vacancies";
  const description = ("Find current job vacancies in " + name + ". Browse casual, part-time, full-time and entry-level opportunities by city and role. Applying through Casual Jobs is free.").slice(0,155);
  const canon = SITE_URL + "/" + country.code.toLowerCase() + "/";
  const substitutions = [
    ['Find opportunities around the world<br><span>that move you forward.</span>', 'Find opportunities in ' + esc(name) + '<br><span>that move you forward.</span>'],
    ['Browse vacancies in your country, compare local opportunities and apply without recruitment fees. Choose your country to see relevant jobs, locations and salary currencies.', 'Explore current vacancies across ' + esc(name) + '. Search by city, region or job title, compare local opportunities and apply without recruitment fees.'],
    ['Explore casual, part-time and entry-level opportunities in the country you select.', 'Explore casual, part-time and entry-level job opportunities in ' + esc(name) + '.'],
    ['YOUR WORLDWIDE JOB SEARCH', 'YOUR ' + esc(name.toUpperCase()) + ' JOB SEARCH'],
    ['Find job vacancies around the world', 'Find current job vacancies in ' + esc(name)],
    ['Casual Jobs brings local and entry-level opportunities from countries across Africa and the rest of the world together in one place. Choose a country to browse vacancies, local cities and relevant salary currencies.', 'Find current job vacancies in ' + esc(name) + '. Browse opportunities by city, region and role. Job details and salaries are displayed as supplied by employers; missing information is not guessed.'],
    ['Explore jobs by category', 'Explore ' + esc(name) + ' jobs by category'],
    ['Browse all current jobs worldwide →', 'Browse all current jobs in ' + esc(name) + ' →'],
    ['compares your background with opportunities in your selected country', 'compares your background with opportunities in ' + esc(name)],
    ['I can work at the locations stated in the jobs I choose in my selected country.', 'I can work at the locations stated in the ' + esc(name) + ' jobs I choose.'],
    ['City, region or postcode', 'City, region or postcode in ' + esc(name)],
    ['Find your next opportunity anywhere in the world.', 'Find your next opportunity in ' + esc(name) + '.'],
    ['Browse jobs around the world', 'Browse jobs in ' + esc(name)]
  ];
  for (const [from,to] of substitutions) html = html.replace(from,to);
  html = html.replace('<html lang="en">','<html lang="en-' + country.code.toLowerCase() + '">');
  html = html.replace(/<meta name="description" content="[^"]*">/,'<meta name="description" content="' + esc(description) + '">');
  html = html.replace(/<link rel="canonical" href="[^"]*">/,'<link rel="canonical" href="' + canon + '">');
  html = html.replace(/<meta property="og:locale" content="[^"]*">/,'<meta property="og:locale" content="en_' + country.code + '">');
  html = html.replace(/<meta property="og:title" content="[^"]*">/,'<meta property="og:title" content="' + esc(title) + '">');
  html = html.replace(/<meta property="og:description" content="[^"]*">/,'<meta property="og:description" content="' + esc(description) + '">');
  html = html.replace(/<meta property="og:url" content="[^"]*">/,'<meta property="og:url" content="' + canon + '">');
  html = html.replace(/<meta name="twitter:title" content="[^"]*">/,'<meta name="twitter:title" content="' + esc(title) + '">');
  html = html.replace(/<meta name="twitter:description" content="[^"]*">/,'<meta name="twitter:description" content="' + esc(description) + '">');
  html = html.replace(/<title>[^<]*<\/title>/,'<title>' + esc(title) + '</title>');
  const liveCodes = Array.isArray(activeCountryCodes) ? activeCountryCodes : [];
  const hreflang = liveCodes.filter(code => /^[A-Z]{2}$/.test(String(code || ""))).map(code => '<link rel="alternate" hreflang="en-' + code + '" href="' + SITE_URL + '/' + code.toLowerCase() + '/">').join("");
  const context = {code:country.code,name:country.name,currency:country.currency,flag:country.flag,group:country.group};
  html = html.replace('<head>','<head><base href="/"><script>window.COUNTRY_CONTEXT=' + JSON.stringify(context) + ';</script>' + hreflang + '<link rel="alternate" hreflang="x-default" href="' + SITE_URL + '/">');
  return html;
}
export async function onRequest(context) {
  const request = context.request;
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed",{status:405,headers:{"Allow":"GET, HEAD"}});
  const code = String(context.params.country || "").toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return new Response("Country not found",{status:404});
  try {
    const catalogResponse = await context.env.ASSETS.fetch(new URL("/country-catalog.json",request.url));
    if (!catalogResponse.ok) throw new Error("Country directory unavailable");
    const countries = await catalogResponse.json();
    const country = countries.find(item => item.code === code);
    if (!country) return new Response("Country not found",{status:404,headers:{"Content-Type":"text/plain; charset=utf-8"}});
    const jobsUrl = new URL(SUPABASE_URL + "/rest/v1/jobs");
    jobsUrl.search = new URLSearchParams({select:JOB_FIELDS,status:"eq.published",country_code:"eq."+code,order:"created_at.desc",limit:"120"}).toString();
    const jobsResponse = await fetch(jobsUrl.toString(),{headers:{"apikey":SUPABASE_KEY,"Accept":"application/json"}});
    if (!jobsResponse.ok) throw new Error("Could not load country vacancies (" + jobsResponse.status + ")");
    const jobsData = await jobsResponse.json();
    const jobs = Array.isArray(jobsData) ? jobsData : [];
    const assetResponse = await context.env.ASSETS.fetch(new URL("/",request.url));
    if (!assetResponse.ok) throw new Error("Homepage template unavailable");
    const activeCountryCodes = Array.from(new Set(jobs.map(job => String(job.country_code || "").toUpperCase())));
    let html = countryCopy(await assetResponse.text(),country,countries,activeCountryCodes);
    if (!jobs.length) html = html.replace('<meta name="robots" content="index,follow,max-image-preview:large">', '<meta name="robots" content="noindex,follow">');
    const listHtml = jobs.length ? jobs.map(renderJob).join("") :
      '<div class="empty-state"><div class="empty-icon">⌕</div><h3>No published vacancies in ' + esc(country.name) + ' just yet</h3><p>This country page is ready. New opportunities will appear here when verified local vacancies are added.</p><a class="button button-outline" href="/' + code.toLowerCase() + '/">Check ' + esc(country.name) + ' jobs again</a></div>';
    html = html.replace('<div class="job-list" id="jobList" aria-live="polite"></div>','<div class="job-list" id="jobList" aria-live="polite">' + listHtml + '</div>');
    html = html.replace('<strong id="resultsCount">8 jobs</strong>','<strong id="resultsCount">' + jobs.length + ' ' + (jobs.length===1?"job":"jobs") + '</strong>');
    html = html.replace('<script type="application/ld+json">','<script type="application/ld+json">' + jsonLd(country,jobs,SITE_URL+"/"+code.toLowerCase()+"/") + '</script><script type="application/ld+json">');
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
