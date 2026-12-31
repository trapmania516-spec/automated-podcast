const SUPABASE_URL = "https://alsdctyhfabyuuiephlh.supabase.co";
const SUPABASE_KEY = "sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI";
const SITE_URL = "https://casualjobskenya.co.ke";
export const MIN_HUB_JOBS = 5;
export const HUBS = {
  "entry-level-jobs-kenya": {
    title: "Entry-Level Jobs in Kenya",
    seoTitle: "Entry-Level Jobs in Kenya | Apply Free | Casual Jobs",
    description: "Find current entry-level jobs in Kenya. Check real job titles, employer details, experience requirements and locations before applying free.",
    h1: "Entry-level jobs in Kenya",
    intro: "Explore current entry-level and beginner-friendly vacancies in Kenya, including practical roles in retail, cleaning, packing, warehousing and general work. Each listing links to its full requirements and application details. A role is labelled as requiring no previous experience only when the vacancy requirements explicitly say so.",
    terms: /\b(cleaner|cleaning|packer|packing|loader|offloader|off-loading|general worker|general labourer|labourer|shop assistant|sales assistant|warehouse assistant|steward|attendant|brand ambassador|parking attendant|day watch|housekeeper|nanny|shamba boy|kitchen assistant|shelf stacker|cashier)\b/i,
    focus: "starter roles, clear minimum requirements and opportunities where training is stated"
  },
  "no-experience-jobs-kenya": {
    title: "Jobs in Kenya That Do Not Require Previous Experience",
    seoTitle: "No Experience Jobs in Kenya | Apply Free | Casual Jobs",
    description: "Find Kenyan vacancies that explicitly state no previous experience is required. Check each recruiter, employer, location and on-the-job training details.",
    h1: "Jobs in Kenya with no previous experience required",
    intro: "These vacancies are included only when the saved job requirements explicitly state that previous experience is not required. Review the named employer or recruitment advertiser, confirmed work location, training details and other requirements before applying.",
    terms: /\b(no (previous |prior )?experience (is )?required|experience not required|without experience|0 years? experience)\b/i,
    focus: "roles whose saved requirements explicitly say no previous experience is required"
  },
  "warehouse-jobs-kenya": {
    title: "Warehouse and Packing Jobs in Kenya",
    seoTitle: "Warehouse & Packing Jobs in Kenya | Casual Jobs",
    description: "Browse current warehouse, packing, loading and general store jobs in Kenya. See locations, requirements and application details.",
    h1: "Warehouse and packing jobs in Kenya",
    intro: "Find current warehouse, packing, loading, offloading and store-support vacancies across Kenya. Check the listed town, duties, physical requirements, working arrangement and any stated pay before applying. Locations are shown as provided in each vacancy.",
    terms: /\b(warehouse|packer|packing|loader|offloader|off-loading|picker|pick(?:er|ing)|store assistant|storekeeper|stock assistant|stock controller|inventory|distribution|logistics|dispatch|forklift|goods handler|general worker)\b/i,
    focus: "warehouse assistants, packers, loaders, offloaders, stock and distribution support"
  },
  "supermarket-jobs-kenya": {
    title: "Supermarket Attendant and Retail Jobs in Kenya",
    seoTitle: "Supermarket Attendant Jobs in Kenya | Casual Jobs",
    description: "Find supermarket attendant positions in Kenya, plus line attendant, cashier, shelf-stacking and retail jobs. Check each employer and shift; apply free.",
    h1: "Supermarket attendant and retail jobs in Kenya",
    intro: "Browse current supermarket attendant positions, line attendant roles and retail vacancies in Kenya, alongside cashier, shop assistant, shelf-stacking, merchandising and shop-floor support. Review the named employer or recruiter, work location, shift details and requirements on each listing.",
    terms: /\b(supermarket attendant|line attendant|supermarket|cashier|till operator|shelf[\s-]?stack(?:er|ing)|merchandis(?:er|ing)|shop assistant|retail assistant|retail associate|sales assistant|sales attendant|shop attendant|store attendant|customer assistant|stock assistant|stock controller|receiving clerk|trolley collector|price tagger|packer|bagger|inventory clerk|bakery helper|butchery helper|kiosk attendant)\b/i,
    focus: "supermarket attendants, line attendants, cashier roles, retail floor operations and merchandising"
  },
  "hospitality-jobs-kenya": {
    title: "Hospitality and Event Jobs in Kenya",
    seoTitle: "Hospitality & Event Jobs in Kenya | Casual Jobs",
    description: "Browse current hospitality and event vacancies in Kenya, including kitchen support, stewards, waiters, event crew and restaurant roles.",
    h1: "Hospitality and event jobs in Kenya",
    intro: "Explore current hospitality, food-service and event-support roles in Kenya. Each vacancy shows the advertiser or hiring organisation recorded in the listing, the location supplied and the role requirements. Check shift details and pay only where the advert states them.",
    terms: /\b(hospitality|hotel|restaurant|waiter|waitress|steward|chef|cook|kitchen|barista|dishwasher|catering|event crew|event assistant|usher|stage hand|bar back|tent pitcher|chair arranger|butcher assistant)\b/i,
    focus: "front-of-house, kitchen support and event operations"
  },
  "domestic-jobs-kenya": {
    title: "Domestic and Cleaning Jobs in Kenya",
    seoTitle: "Domestic & Cleaning Jobs in Kenya | Casual Jobs",
    description: "Find domestic, nanny, housekeeping and cleaning jobs in Kenya, including listings tagged Nairobi. Check duties, employers and work locations before applying.",
    h1: "Domestic and cleaning jobs in Kenya",
    intro: "Browse housekeeping, nanny, home-support, facilities and cleaning roles across Kenya. See current Nairobi-tagged cleaner and housekeeping listings where available. Check the named advertiser, hiring organisation, actual work location, duties and schedule before applying.",
    terms: /\b(nanny|house help|housekeeper|housekeeping|domestic|household|caregiver|cleaner|cleaning|mama fua|compound cleaner|hospital cleaner|office cleaner|school cleaner|window cleaner|carpet cleaner|garbage collector|fumigation helper|bush clearer)\b/i,
    focus: "household, childcare, housekeeping and cleaning roles"
  },
  "delivery-driver-jobs-kenya": {
    title: "Driver, Delivery and Rider Jobs in Kenya",
    seoTitle: "Driver & Delivery Rider Jobs in Kenya | Casual Jobs",
    description: "Browse current driver, motorbike delivery and courier vacancies in Kenya. Check licence, vehicle and location requirements from the listing.",
    h1: "Driver, delivery and rider jobs in Kenya",
    intro: "Find current driver, motorbike rider, courier and delivery opportunities in Kenya. Check the stated licence class, vehicle requirements, work area, employment arrangement and compensation model before applying. Do not assume the advertiser provides a motorbike or fuel.",
    terms: /\b(driver|driving|delivery|motorbike|rider|courier|boda|taxi)\b/i,
    focus: "driver, motorbike rider, courier and delivery work"
  },
  "casual-jobs-in-kenya": {
    title: "Casual, Temporary and Part-Time Jobs in Kenya",
    seoTitle: "Casual, Temporary & Part-Time Jobs in Kenya | Casual Jobs",
    description: "Browse current casual and short-term jobs in Kenya. Check each vacancy's employer, location, terms and closing date. Applying is free.",
    h1: "Casual, temporary and part-time jobs in Kenya",
    intro: "Browse current casual, temporary and short-term work opportunities in Kenya. This page brings together eligible live vacancies and practical frontline roles. Check whether the advert describes the work as casual, temporary, part-time or contract; do not assume that the word casual means a particular pay rate or schedule.",
    terms: /\b(casual|temporary|part[\s-]?time|short[\s-]?term|weekend|seasonal|day worker)\b/i,
    focus: "casual, temporary, part-time and short-term roles, without guessing the work terms"
  },
  "procurement-supply-chain-jobs-kenya": {
    title: "Procurement and Supply Chain Jobs in Kenya",
    seoTitle: "Procurement & Supply Chain Jobs in Kenya | Casual Jobs",
    description: "Browse current procurement, purchasing, sourcing and supply chain jobs in Kenya. Review employer details, role requirements and work locations before applying free.",
    h1: "Procurement and supply chain jobs in Kenya",
    intro: "Explore current procurement and supply chain vacancies in Kenya, including procurement officers, procurement managers, purchasing, sourcing and supply chain management roles. Check each listing for its named employer, duties, qualifications and confirmed work location.",
    terms: /\b(procurement|purchasing|buyer|sourcing|supply chain)\b/i,
    focus: "procurement, purchasing, sourcing and supply chain roles"
  },
  "ict-technology-jobs-kenya": {
    title: "ICT and Technology Jobs in Kenya",
    seoTitle: "ICT & Technology Jobs in Kenya | Casual Jobs",
    description: "Find current ICT and technology jobs in Kenya, including IT support, software, data, systems and cyber security roles. Check requirements and employer details.",
    h1: "ICT and technology jobs in Kenya",
    intro: "Browse current ICT and technology vacancies in Kenya, including information technology, IT support, software, data, systems, networks and cyber security roles. Review the listed responsibilities, technical requirements, employer and work location.",
    terms: /\b(ICT|information technology|IT support|software|systems analyst|network engineer|data analyst|cyber ?security|database|developer|programmer)\b/i,
    focus: "ICT, IT support, software, data, systems, network and cyber security roles"
  },

  "sales-jobs-kenya": {
    title: "Sales Jobs in Kenya",
    seoTitle: "Sales Jobs in Kenya | Sales Representatives & Managers | Casual Jobs",
    description: "Find current sales jobs in Kenya, including sales representatives, sales managers, account managers and business development roles. Check each vacancy and apply free.",
    h1: "Sales jobs in Kenya",
    intro: "Browse current sales and business development vacancies in Kenya, including sales representatives, sales executives, sales managers, account managers and field sales roles. Review the named employer or recruitment advertiser, location, targets, experience and pay terms stated in each vacancy.",
    terms: /\\b(sales manager|sales executive|sales representative|sales officer|sales assistant|sales consultant|sales coordinator|account manager|key account|business development|territory sales|field sales|commercial sales|sales engineer)\\b/i,
    focus: "sales management, sales representatives, account management and business development roles"
  }
};

export function matchesHubJob(job, slug) {
  const config = HUBS[slug];
  if (!config || !job || String(job.country_code || "").toUpperCase() !== "KE") return false;
  const jobText = [
    job.title || "", job.category || "", job.summary || "", job.company_info || "",
    job.employment_type || "",
    ...(Array.isArray(job.responsibilities) ? job.responsibilities : []),
    ...(Array.isArray(job.requirements) ? job.requirements : [])
  ].join(" ");
  if (slug === "supermarket-jobs-kenya") {
    // Match retail role titles only. Searching full advert descriptions
    // was pulling unrelated banking and management vacancies into this hub.
    return config.terms.test(String(job.title || ""));
  }
  if (slug === "sales-jobs-kenya") {
    // Match sales role titles only; do not pull jobs in which sales is merely mentioned in the advert.
    return config.terms.test(String(job.title || ""));
  }
  if (slug === "no-experience-jobs-kenya") {
    const requirements = Array.isArray(job.requirements) ? job.requirements.join(" ") : "";
    return /\b(no (previous |prior )?experience (is )?required|experience not required|without experience|0 years? experience)\b/i.test(requirements);
  }
  if (slug === "casual-jobs-in-kenya") {
    // Do not infer casual work from roles such as cleaner, packer or loader.
    // The employer/source must explicitly describe the terms as casual, temporary,
    // part-time, weekend, seasonal or short-term.
    return config.terms.test(jobText);
  }
  return config.terms.test(jobText);
}

function esc(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
}
function safeImage(value) {
  try {
    const u = new URL(String(value || ""));
    if (u.protocol !== "https:") return "";
    if (u.hostname === "images.pexels.com") return SITE_URL + "/image-proxy?src=" + encodeURIComponent(u.pathname + u.search);
    return u.href;
  } catch (_) { return ""; }
}
function dateLabel(value) {
  const d = value ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime())
    ? new Intl.DateTimeFormat("en-KE",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(d)
    : "";
}
function salary(job) {
  if (job.salary_min == null && job.salary_max == null) return "Salary not specified";
  const currency = /^[A-Z]{3}$/.test(String(job.currency || "")) ? job.currency : "KES";
  const fmt = n => new Intl.NumberFormat("en-KE",{maximumFractionDigits:0}).format(Number(n));
  if (job.salary_min != null && job.salary_max != null) return currency+" "+fmt(job.salary_min)+" – "+currency+" "+fmt(job.salary_max);
  if (job.salary_min != null) return currency+" "+fmt(job.salary_min)+"+";
  return "Up to "+currency+" "+fmt(job.salary_max);
}
function isNamedEntity(job) {
  const owner = String(job.listing_owner_type || "unknown").toLowerCase();
  const value = owner === "recruiter" ? (job.advertiser || job.company) : job.company;
  const name = String(value || "").trim();
  return Boolean(name && !/^(employer not specified|not specified|confidential|unknown)$/i.test(name));
}
function traceableVerified(job) {
  const sourceType = String(job.source_type || "").toLowerCase();
  const hasExternalSource = /^https:\/\//i.test(String(job.source_url || ""));
  return Boolean(job.source_verified && isNamedEntity(job) && (sourceType === "manual" || hasExternalSource));
}
function ownerMarkup(job) {
  const owner = String(job.listing_owner_type || "unknown").toLowerCase();
  const company = String(job.company || "Employer details not supplied").trim();
  const advertiser = String(job.advertiser || "").trim();
  const sameName = advertiser && company && advertiser.toLowerCase() === company.toLowerCase();
  const badge = traceableVerified(job) ? '<span class="verified">✓ Verified</span>' : '<span class="unverified">Source not linked</span>';
  if (owner === "recruiter") {
    return '<p class="employer">Recruitment advertiser: '+esc(advertiser||company)+' '+badge+'</p>'+
      '<p class="owner-note">'+(advertiser&&company&&!sameName?'Hiring organisation named: '+esc(company):'Hiring employer not identified in the saved listing.')+'</p>';
  }
  if (owner === "government") return '<p class="employer">Government employer: '+esc(company)+' '+badge+'</p>';
  if (owner === "employer") return '<p class="employer">Employer: '+esc(company)+' '+badge+'</p>'+
    (advertiser&&!sameName?'<p class="owner-note">Advertised by: '+esc(advertiser)+'</p>':"");
  return '<p class="employer">Listing contact: '+esc(advertiser||company)+' '+badge+'</p>';
}
function workLocation(job) {
  const owner=String(job.listing_owner_type||"").toLowerCase();
  const evidence=[job.company_info||"",...(Array.isArray(job.requirements)?job.requirements:[])].join(" ").toLowerCase();
  if(owner==="recruiter" && /(destination|end employer|work location|actual work location).{0,100}(to be confirmed|must be confirmed|not confirmed|unknown)/i.test(evidence)) return "Work location to be confirmed";
  const location=String(job.location||"Location not supplied");
  return /^kenya$/i.test(location.trim()) ? "Kenya (specific town not stated)" : location;
}
function renderJob(job) {
  const detailUrl = "/jobs/"+encodeURIComponent(job.id);
  const image = safeImage(job.image_url);
  const noExperience = /\b(no (previous |prior )?experience (is )?required|experience not required|without experience|0 years? experience)\b/i
    .test([...(Array.isArray(job.requirements)?job.requirements:[]),job.summary||""].join(" "));
  const noExpBadge = noExperience ? '<span class="no-exp">No experience required (stated)</span>' : "";
  return '<article class="job-card">'+
    (image?'<a class="job-image" href="'+detailUrl+'"><img src="'+esc(image)+'" alt="'+esc(job.title)+' workplace image" loading="lazy" width="640" height="360"></a>':"")+
    '<div class="job-content"><p class="job-type">'+esc(job.category||"Job opportunity")+'</p>'+
    '<h2><a href="'+detailUrl+'">'+esc(job.title)+'</a></h2>'+
    ownerMarkup(job)+
    '<p class="location">'+esc(workLocation(job))+', Kenya</p>'+
    (job.advertiser?'<p class="owner-note">Source / advertiser: '+esc(job.advertiser)+'</p>':"")+
    '<p class="summary">'+esc(job.summary||"Open the listing to review responsibilities and requirements.")+'</p>'+
    '<div class="badges">'+(job.employment_type?'<span>'+esc(job.employment_type)+'</span>':"")+
    noExpBadge+'</div><div class="job-bottom"><strong>'+esc(salary(job))+'</strong><span>'+(dateLabel(job.source_posted_at)?'Originally published '+esc(dateLabel(job.source_posted_at))+' · ':"")+'Added '+esc(dateLabel(job.created_at))+'</span></div>'+
    '<a class="details" href="'+detailUrl+'">View requirements and apply on Casual Jobs →</a></div></article>';
}
function schema(config,jobs,canonical) {
  return JSON.stringify({
    "@context":"https://schema.org",
    "@type":"CollectionPage",
    "name":config.title,
    "url":canonical,
    "description":config.description,
    "inLanguage":"en-KE",
    "isPartOf":{"@type":"WebSite","name":"Casual Jobs in Kenya","url":SITE_URL+"/"},
    "mainEntity":{"@type":"ItemList","numberOfItems":jobs.length,"itemListElement":jobs.map((job,i)=>({
      "@type":"ListItem","position":i+1,"name":job.title,"url":SITE_URL+"/jobs/"+encodeURIComponent(job.id)
    }))}
  }).replace(/</g,"\\u003c");
}
function relatedHubLinks() {
  return Object.entries(HUBS).map(([slug,hub])=>'<a href="/'+slug+'/">'+esc(hub.title)+'</a>').join("") +
    '<a href="/jobs-in-nairobi/">Jobs in Nairobi</a>';
}
function pageHtml(config,slug,jobs,indexable) {
  const canonical=SITE_URL+"/"+slug+"/";
  const count=jobs.length;
  const cards=count?jobs.map(renderJob).join(""):'<section class="empty"><h2>No matching live vacancies are currently published.</h2><p>Browse all <a href="/ke/">jobs in Kenya</a> and return to this page for new matching roles. Listings remain visible while they are published; employers do not need to supply an expiry date.</p></section>';
  const noindex=indexable?"":"<meta name=\"robots\" content=\"noindex,follow\">";
  const faq = slug==="no-experience-jobs-kenya"
     ? '<section class="answer"><h2>How do I know a job truly requires no experience?</h2><p>This page includes listings only when their saved requirements explicitly state that previous experience is not required. Read the full requirements; an entry-level title alone does not mean no experience is needed.</p></section>'
     : slug==="entry-level-jobs-kenya"
    ? '<section class="answer"><h2>Do entry-level jobs in Kenya require experience?</h2><p>Not always. Requirements differ by employer and vacancy. Only treat a role as requiring no prior experience when that exact condition appears in the job requirements. Read the listing before applying.</p></section>'
    : slug==="warehouse-jobs-kenya"
    ? '<section class="answer"><h2>What should I check before applying for warehouse work?</h2><p>Check the work location, shift, physical duties, experience and education requirements, and whether transport or protective equipment is mentioned. Do not assume these conditions when the employer has not stated them.</p></section>'
    : slug==="supermarket-jobs-kenya"
    ? '<section class="answer"><h2>Which supermarket attendant positions are listed here?</h2><p>Current retail vacancies may include supermarket attendants, line attendants, shelf stackers, shop assistants, cashiers and merchandisers. Picker roles are included here only when the advert clearly describes supermarket or retail work; general e-commerce and warehouse picking vacancies remain in their relevant categories.</p></section>'
    : '<section class="answer"><h2>What counts as a casual job?</h2><p>Employers may describe work as casual, temporary, part-time or short-term. These terms can involve different schedules and contract conditions. Check the actual advert rather than assuming a daily rate or fixed number of hours.</p></section>';
  const nairobiCleaningCount = slug === "domestic-jobs-kenya"
    ? jobs.filter(job => /nairobi/i.test(String(job.location || "")) &&
        /\b(cleaner|cleaning|housekeeper|housekeeping|mama fua|janitor|sanitation)\b/i.test(String(job.title || ""))).length
    : 0;
  const localNairobiGuide = slug === "domestic-jobs-kenya" && nairobiCleaningCount
    ? '<section class="answer"><h2>Cleaning jobs in Nairobi</h2><p>There are currently ' + nairobiCleaningCount + ' cleaning and housekeeping listings in this collection with Nairobi recorded as the location. Titles include hospital, office, school, window and post-construction cleaning, as well as housekeeping roles. Some agency-advertised vacancies may not identify the final hiring organisation or duty location, so check the full advert before applying.</p><p><a href="/jobs-in-nairobi/">Browse all jobs in Nairobi →</a></p></section>'
    : "";
  return '<!doctype html><html lang="en-KE"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/candidate-promotions.css?v=4"><script src="/config.js" defer></script><script src="/candidate-promotions.js?v=4" defer></script>'+
    '<meta name="theme-color" content="#172d22">'+noindex+
    '<meta name="description" content="'+esc(config.description)+'"><link rel="canonical" href="'+canonical+'">'+
    '<meta property="og:type" content="website"><meta property="og:site_name" content="Casual Jobs in Kenya"><meta property="og:locale" content="en_KE">'+
    '<meta property="og:title" content="'+esc(config.seoTitle)+'"><meta property="og:description" content="'+esc(config.description)+'"><meta property="og:url" content="'+canonical+'">'+
    '<meta name="twitter:card" content="summary"><meta name="twitter:title" content="'+esc(config.seoTitle)+'"><meta name="twitter:description" content="'+esc(config.description)+'">'+
    '<title>'+esc(config.seoTitle)+'</title><script type="application/ld+json">'+schema(config,jobs,canonical)+'</script>'+
    '<style>*{box-sizing:border-box}body{margin:0;background:#f7f9f6;color:#172d22;font:16px/1.65 Arial,Helvetica,sans-serif}a{color:inherit}.header{background:#fff;border-bottom:1px solid #e5e9e2}.header-inner{max-width:1160px;margin:auto;padding:16px 22px;display:flex;justify-content:space-between;align-items:center;gap:16px}.brand{font-weight:800;font-size:19px;text-decoration:none}.nav a{font-weight:700;color:#31563a;text-decoration:none;margin-left:18px}main{max-width:1160px;margin:0 auto;padding:34px 22px 72px}.crumb{font-size:13px;color:#647267;margin-bottom:18px}.crumb a{color:#31563a}.hero{background:#172d22;color:#fff;border-radius:20px;padding:34px;margin-bottom:22px}.kicker{font-size:12px;letter-spacing:1.5px;font-weight:800;color:#c5dfae;text-transform:uppercase}.hero h1{font-size:clamp(32px,5vw,48px);line-height:1.12;letter-spacing:-1.5px;margin:9px 0 12px}.hero p{max-width:850px;color:#e2e9df;margin:0}.count{display:inline-block;background:#d7edba;color:#203b28;border-radius:30px;padding:7px 13px;margin-top:17px;font-size:13px;font-weight:800}.answer{background:#fff;border:1px solid #e3eae1;border-radius:15px;padding:20px 22px;margin:20px 0}.answer h2{font-size:19px;margin:0 0 6px}.answer p{margin:0;color:#526356}.section-head{display:flex;justify-content:space-between;gap:16px;align-items:end;margin:30px 0 14px}.section-head h2{margin:0;font-size:25px}.section-head p{margin:0;color:#728075;font-size:13px}.job-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:17px}.job-card{display:flex;flex-direction:column;background:#fff;border:1px solid #e1e9df;border-radius:16px;overflow:hidden;min-width:0}.job-image{height:160px;background:#e6ece3}.job-image img{width:100%;height:100%;display:block;object-fit:cover}.job-content{padding:18px;display:flex;flex:1;flex-direction:column}.job-type{font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#71806f;font-weight:800;margin:0}.job-card h2{font-size:19px;line-height:1.25;margin:8px 0}.job-card h2 a{text-decoration:none}.employer{font-size:13px;font-weight:700;color:#4c6350;margin:0}.owner-note{font-size:12px;color:#66766a;margin:4px 0}.verified,.unverified,.no-exp,.badges span{display:inline-block;border-radius:30px;padding:4px 8px;font-size:10px;font-weight:800;margin:4px 3px 0 0}.verified{background:#eaf4ff;color:#1465a5;border:1px solid #c9e2ff}.unverified{background:#f3f3ef;color:#686f67}.location{font-size:13px;color:#6b786d;margin:8px 0}.summary{font-size:14px;color:#536256;margin:0 0 12px}.badges{margin-bottom:13px}.badges span{background:#eef3ec;color:#3c5a42}.no-exp{background:#eaf6e9;color:#326239}.job-bottom{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;border-top:1px solid #edf0eb;padding-top:11px;margin-top:auto;font-size:12px;color:#516653}.details{display:block;margin-top:12px;font-weight:800;font-size:13px;color:#31563a;text-decoration:none}.empty{background:#fff;border:1px solid #e3eae1;border-radius:15px;padding:25px;color:#526356}.empty h2{margin:0 0 8px;color:#172d22}.hub-links{display:flex;flex-wrap:wrap;gap:9px;margin-top:30px}.hub-links a{background:#fff;border:1px solid #dfe8dc;border-radius:30px;padding:8px 13px;font-size:12px;font-weight:800;text-decoration:none;color:#31563a}.safety{background:#edf4e9;border-radius:14px;padding:18px 20px;margin-top:25px;color:#4a614c}.safety a{font-weight:700}.foot{max-width:1160px;margin:0 auto;padding:20px 22px 34px;color:#758176;font-size:13px}@media(max-width:900px){.job-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:620px){.header-inner{padding:14px 16px}.nav a{margin-left:8px;font-size:12px}main{padding:23px 13px 50px}.hero{padding:24px 19px}.job-grid{grid-template-columns:1fr}.job-image{height:185px}.section-head{display:block}.section-head p{margin-top:4px}}</style></head><body>'+
    '<header class="header"><div class="header-inner"><a class="brand" href="/">Casual Jobs in Kenya</a><nav class="nav"><a href="/ke/">All Kenya jobs</a><a href="/jobs/">All countries</a><a href="/talent/">Browse talent</a><a href="/promote-your-skills/">Promote skills</a></nav></div></header>'+
    '<main><nav class="crumb"><a href="/">Home</a> › <a href="/ke/">Jobs in Kenya</a> › '+esc(config.title)+'</nav>'+
    '<section class="hero"><div class="kicker">KENYA · LIVE VACANCIES</div><h1>'+esc(config.h1)+'</h1><p>'+esc(config.intro)+'</p><span class="count">'+count+' matching active '+(count===1?"vacancy":"vacancies")+'</span></section>'+
    faq+localNairobiGuide+
    '<div class="section-head"><h2>Current matching vacancies</h2><p>Only published Kenyan jobs that have not expired are shown.</p></div>'+
    '<div class="job-grid">'+cards+'</div>'+
    '<section class="safety"><strong>Apply safely:</strong> Applying through Casual Jobs is free. Never pay a recruitment or interview fee to this platform. Check the full job details before applying.</section>'+
    '<nav class="hub-links" aria-label="Related Kenya job searches">'+relatedHubLinks()+'<a href="/how-to-check-job-adverts-kenya/">How to check a job advert in Kenya</a></nav>'+
    '</main><footer class="foot">Casual Jobs in Kenya · Vacancy information is based on the details published in each listing. “Added” dates refer to when a job was added to this website, not the employer’s original publication date.</footer></body></html>';
}
export async function onRequestKenyaHub(context,slug) {
  if (context.request.method!=="GET" && context.request.method!=="HEAD") return new Response("Method not allowed",{status:405,headers:{"Allow":"GET, HEAD"}});
  const config=HUBS[slug];
  if (!config) return new Response("Not found",{status:404});
  const query=new URL(SUPABASE_URL+"/rest/v1/jobs");
  query.search=new URLSearchParams({
    select:"id,title,company,location,country_code,is_remote,employment_type,category,currency,salary_min,salary_max,summary,requirements,responsibilities,company_info,image_url,status,created_at,source_type,source_url,source_posted_at,advertiser,listing_owner_type,source_verified,last_refreshed_at,expires_at",
    status:"eq.published",country_code:"eq.KE",
    order:"last_refreshed_at.desc.nullslast,created_at.desc",limit:"1000"
  }).toString();
  try{
    const response=await fetch(query.toString(),{headers:{"apikey":SUPABASE_KEY,"Accept":"application/json"}});
    if(!response.ok) throw new Error("Vacancy feed error "+response.status);
    const rows=await response.json();
    const all=Array.isArray(rows)?rows:[];
    const jobs=all.filter(job=>!((String(job.category||"").trim().toLowerCase()==="creator earnings")||(String(job.company||"").trim().toLowerCase()==="casual jobs kenya"&&String(job.listing_owner_type||"").toLowerCase()==="publisher"&&String(job.source_type||"").toLowerCase()==="manual"))&&matchesHubJob(job,slug)).slice(0,60);
    const indexable=jobs.length>=MIN_HUB_JOBS;
    const body=pageHtml(config,slug,jobs,indexable);
    return new Response(body,{status:200,headers:{
      "Content-Type":"text/html; charset=utf-8",
      "Cache-Control":"public, max-age=60, s-maxage=180",
      "X-Content-Type-Options":"nosniff",
      "Vary":"Accept-Encoding"
    }});
  }catch(_){
    return new Response("<!doctype html><html lang=\"en-KE\"><head><meta charset=\"utf-8\"><meta name=\"robots\" content=\"noindex\"><title>Vacancies temporarily unavailable</title></head><body><main><h1>Kenya vacancies are temporarily unavailable</h1><p>Please return to the <a href=\"/ke/\">Kenya jobs page</a>.</p></main></body></html>",{status:503,headers:{"Content-Type":"text/html; charset=utf-8","Retry-After":"60","Cache-Control":"no-store"}});
  }
}