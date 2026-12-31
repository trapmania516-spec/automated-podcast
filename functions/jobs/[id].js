const SUPABASE_URL = "https://alsdctyhfabyuuiephlh.supabase.co";
const SUPABASE_KEY = "sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI";
const SITE_URL = "https://casualjobskenya.co.ke";
const JOB_FIELDS = "id,title,company,location,region,country_code,is_remote,employment_type,category,currency,salary_min,salary_max,summary,responsibilities,requirements,company_info,image_url,status,created_at,source_type,source_url,source_posted_at,advertiser,listing_owner_type,source_verified,verification_note,is_premium,last_refreshed_at,expires_at,is_pinned";

function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
  });
}

function safeImageUrl(value) {
  try {
    const url = new URL(String(value || ""));
    if (url.protocol !== "https:") return "";
    if (url.hostname === "images.pexels.com") {
      return SITE_URL + "/image-proxy?src=" + encodeURIComponent(url.pathname + url.search);
    }
    return url.href;
  } catch (_) {
    return "";
  }
}


function postedDateLabel(value) {
  if (value == null || String(value).trim() === "") return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  }).format(date);
}

function asList(items) {
  if (!Array.isArray(items) || !items.length) {
    return "<p>Further details will be confirmed by the employer.</p>";
  }
  return "<ul>" + items.map(function (item) {
    return "<li>" + escapeHtml(item) + "</li>";
  }).join("") + "</ul>";
}

function unconfirmedRecruiterWorkLocation(job) {
  const owner = String(job.listing_owner_type || "").toLowerCase();
  const ownerConfirmedNairobi = String(job.source_type || "").toLowerCase() === "manual" && job.source_verified === true &&
    ["emj limited", "pacific overseas recruits"].includes(String(job.company || "").trim().toLowerCase()) &&
    /^nairobi, kenya$/i.test(String(job.location || "").trim());
  if (ownerConfirmedNairobi || owner !== "recruiter") return false;
  const evidence = [job.company_info || "", ...(Array.isArray(job.requirements) ? job.requirements : [])].join(" ").toLowerCase();
  return /(?:destination(?: country| location)?|end employer|actual work location|work location).{0,180}(?:did not include|not included|not supplied|not provided|not stated|to be confirmed|must be confirmed|unknown)/i.test(evidence) ||
    /(?:did not include|not included|not supplied|not provided|not stated).{0,100}(?:destination|end employer|work location)/i.test(evidence);
}

function salaryText(job) {
  if (job.salary_min == null && job.salary_max == null) return "Salary not specified";
  const format = function (amount) {
    return new Intl.NumberFormat("en", { maximumFractionDigits: 0 }).format(Number(amount));
  };
  const currency = escapeHtml(job.currency || "KES");
  if (job.salary_min != null && job.salary_max != null) {
    return currency + " " + format(job.salary_min) + " – " + format(job.salary_max);
  }
  if (job.salary_min != null) return currency + " " + format(job.salary_min) + "+";
  return "Up to " + currency + " " + format(job.salary_max);
}

function seoLocation(job, countryName) {
  if (unconfirmedRecruiterWorkLocation(job)) return "";
  const country = String(countryName || "").trim();
  const parts = String(job.location || "").split(",").map(part => part.trim()).filter(Boolean);
  while (parts.length > 1 && country && parts[parts.length - 1].toLowerCase() === country.toLowerCase()) {
    parts.pop();
  }
  const locality = parts.join(", ");
  if (!locality) return country;
  if (!country || locality.toLowerCase() === country.toLowerCase()) return locality;
  return locality + ", " + country;
}

function cleanSeoSummary(value) {
  const source = String(value || "").replace(/\s+/g, " ").trim();
  if (!source) return "";
  const sentences = source.match(/[^.!?]+(?:[.!?]+|$)/g) || [source];
  return sentences.filter(sentence => {
    const text = String(sentence || "").trim();
    const refersToUnspecifiedFact = /\b(destination|end employer|pay|salary|entry criteria|work location|actual work location|employer details)\b/i.test(text);
    const saysUnconfirmed = /\b(must be confirmed|to be confirmed|not confirmed|not supplied|not provided|not stated|unknown|will be confirmed|needs? confirmation)\b/i.test(text);
    return !(refersToUnspecifiedFact && saysUnconfirmed);
  }).join(" ").replace(/\s+/g, " ").trim();
}

function fitTitle(value, limit) {
  const clean = String(value || "").replace(/\s+/g, " ").trim();
  if (clean.length <= limit) return clean;
  if (limit < 2) return "";
  const cut = clean.slice(0, limit - 1);
  const punctuation = Math.max(cut.lastIndexOf("."), cut.lastIndexOf("!"), cut.lastIndexOf("?"), cut.lastIndexOf(","), cut.lastIndexOf(";"));
  if (punctuation >= Math.min(12, Math.floor(limit * 0.45))) {
    const mark = cut[punctuation];
    const phrase = cut.slice(0, punctuation).trimEnd();
    return phrase + (/[.!?]/.test(mark) ? mark : "…");
  }
  const boundary = cut.lastIndexOf(" ");
  const shortened = boundary >= Math.min(12, Math.floor(limit * 0.55)) ? cut.slice(0, boundary) : cut;
  return shortened.trimEnd().replace(/[,:;\s]+$/, "") + "…";
}

function buildJobMetaDescription(title, location, summary) {
  const prefix = String(title || "Job opportunity") + (location ? " in " + location : "") + ". ";
  const suffix = " Apply free.";
  const excerptLength = 155 - prefix.length - suffix.length;
  if (excerptLength >= 16) {
    return prefix + fitTitle(summary, excerptLength) + suffix;
  }
  const availableWithoutSuffix = 155 - prefix.length;
  if (availableWithoutSuffix > 0) {
    return prefix + fitTitle(summary, availableWithoutSuffix);
  }
  return fitTitle(String(title || "Job opportunity") + ". " + String(summary || ""), 155);
}

function seoJobTitle(job, countryName) {
  const suffix = " | Casual Jobs";
  // Keep the complete employer/job wording; "at Company" is often part of the real job title.
  const rawTitle = String(job.title || "Job opportunity").replace(/\s+/g, " ").trim();
  const normalizedLocation = seoLocation(job, countryName);
  const location = normalizedLocation.split(",")[0].trim();
  const titleAlreadyNamesLocation = Boolean(location && rawTitle.toLowerCase().includes(location.toLowerCase()));
  const locationSuffix = location && !titleAlreadyNamesLocation ? " in " + location : "";
  const maxBase = 60 - suffix.length;
  const titleLimit = Math.max(18, maxBase - locationSuffix.length);
  return fitTitle(rawTitle, titleLimit) + locationSuffix + suffix;
}

function employmentSchema(value) {
  const normalized = String(value || "").trim().toLowerCase().replace(/[\s_-]+/g, " ");
  const types = {
    "full time": "FULL_TIME",
    "permanent": "FULL_TIME",
    "part time": "PART_TIME",
    "contract": "CONTRACTOR",
    "contractor": "CONTRACTOR",
    "temporary": "TEMPORARY",
    "seasonal": "TEMPORARY",
    "internship": "INTERN",
    "intern": "INTERN",
    "volunteer": "VOLUNTEER",
    "per diem": "PER_DIEM",
    "casual": "OTHER",
    "freelance": "CONTRACTOR",
    "other": "OTHER"
  };
  // "To be confirmed" is unknown, not an OTHER employment type.
  return types[normalized] || "";
}

function pageJsonLd(job) {
  const listHtml = function (items) {
    if (!Array.isArray(items) || !items.length) return "";
    const validItems = items.map(item => String(item || "").trim()).filter(Boolean);
    if (!validItems.length) return "";
    return "<ul>" + validItems.map(function (item) {
      return "<li>" + escapeHtml(item) + "</li>";
    }).join("") + "</ul>";
  };

  const companyInfoForSchema = String(job.company_info || "")
    .replace(/Source:\s*[^.]+\.\s*/ig, "")
    .replace(/Original(?: job)? listing:\s*https?:\/\/[^\s<>"']+/ig, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  const responsibilities = listHtml(job.responsibilities);
  const requirements = listHtml(job.requirements);
  const descriptionParts = [
    job.summary ? "<p>" + escapeHtml(job.summary) + "</p>" : "",
    responsibilities ? "<h3>Responsibilities</h3>" + responsibilities : "",
    requirements ? "<h3>Requirements</h3>" + requirements : "",
    companyInfoForSchema ? "<h3>Additional role information</h3><p>" + escapeHtml(companyInfoForSchema) + "</p>" : ""
  ].filter(Boolean);
  const description = descriptionParts.join("");
  const descriptionEvidence = [
    String(job.summary || ""),
    ...(Array.isArray(job.responsibilities) ? job.responsibilities : []),
    ...(Array.isArray(job.requirements) ? job.requirements : []),
    companyInfoForSchema
  ].join(" ").replace(/\\s+/g, " ").trim();

  const countryCode = /^[A-Z]{2}$/.test(String(job.country_code || "").toUpperCase())
    ? String(job.country_code).toUpperCase()
    : "KE";
  const locationText = String(job.location || "").trim();
  const schemaOwnerType = String(job.listing_owner_type || "unknown").toLowerCase();
  const companyName = String(job.company || "").trim();
  const advertiserName = String(job.advertiser || "").trim();
  const invalidOrganizationName = /^(employer(?: details)? (?:not supplied|not specified)|not specified|unknown|confidential|n\/a|-)$/i;
  const hasNamedCompany = Boolean(companyName && !invalidOrganizationName.test(companyName));
  const recruiterHasNamedHiringOrganization = schemaOwnerType === "recruiter" &&
    hasNamedCompany && Boolean(advertiserName) &&
    companyName.toLowerCase() !== advertiserName.toLowerCase();
  const hiringOrganizationName = schemaOwnerType === "recruiter"
    ? (recruiterHasNamedHiringOrganization ? companyName : ((advertiserName || companyName) ? "confidential" : ""))
    : (hasNamedCompany ? companyName : ((schemaOwnerType === "employer" || schemaOwnerType === "government") ? "confidential" : ""));
  const jobPosting = {
    "@type": "JobPosting",
    "title": String(job.title || "").trim(),
    "description": description,
    "identifier": {
      "@type": "PropertyValue",
      "name": hiringOrganizationName,
      "value": job.id
    },
    "hiringOrganization": {
      "@type": "Organization",
      "name": hiringOrganizationName
    }
  };

  const type = employmentSchema(job.employment_type);
  if (type) jobPosting.employmentType = type;
  if (job.is_remote) {
    // A fully remote job is tied to the country where applicants may work,
    // not a made-up street or city address.
    jobPosting.jobLocationType = "TELECOMMUTE";
    jobPosting.applicantLocationRequirements = {
      "@type": "Country",
      "name": String(job.country_name || countryCode)
    };
  } else {
    const postalAddress = { "@type": "PostalAddress", "addressCountry": countryCode };
    const locationParts = locationText.split(",").map(part => part.trim()).filter(Boolean);
    const countryName = String(job.country_name || ({
      KE: "Kenya", US: "United States", GB: "United Kingdom", UK: "United Kingdom",
      CA: "Canada", AU: "Australia", IN: "India", AE: "United Arab Emirates"
    }[countryCode] || "")).trim().toLowerCase();
    const countryAliases = [
      countryName, countryCode.toLowerCase(),
      ...(countryCode === "US" ? ["usa", "united states of america"] : []),
      ...(countryCode === "GB" ? ["uk"] : [])
    ].filter(Boolean);
    const lastLocationPart = locationParts[locationParts.length - 1] || "";
    if (locationParts.length > 1 && countryAliases.includes(lastLocationPart.toLowerCase())) {
      locationParts.pop();
    }
    const regionName = String(job.region || "").trim();
    if (locationParts.length > 1 && regionName &&
        locationParts[locationParts.length - 1].toLowerCase() === regionName.toLowerCase()) {
      locationParts.pop();
    }
    const locality = locationParts.join(", ").trim();
    const localityIsCountryOnly = countryAliases.includes(locality.toLowerCase());
    if (locality && !localityIsCountryOnly && !/^(remote|worldwide|anywhere|work from home)$/i.test(locality)) {
      postalAddress.addressLocality = locality;
    }
    if (regionName && (!postalAddress.addressLocality ||
        regionName.toLowerCase() !== postalAddress.addressLocality.toLowerCase())) {
      postalAddress.addressRegion = regionName;
    }
    jobPosting.jobLocation = {
      "@type": "Place",
      "address": postalAddress
    };
  }

  if (job.expires_at) {
    const expiry = new Date(job.expires_at);
    if (!Number.isNaN(expiry.getTime())) jobPosting.validThrough = expiry.toISOString();
  }
  const salaryMinimum = job.salary_min == null ? null : Number(job.salary_min);
  const salaryMaximum = job.salary_max == null ? null : Number(job.salary_max);
  const salaryValue = {};
  if (salaryMinimum != null && Number.isFinite(salaryMinimum)) salaryValue.minValue = salaryMinimum;
  if (salaryMaximum != null && Number.isFinite(salaryMaximum)) salaryValue.maxValue = salaryMaximum;
  if (Object.keys(salaryValue).length) {
    if (salaryMinimum != null && salaryMaximum != null && salaryMinimum === salaryMaximum) {
      delete salaryValue.minValue;
      delete salaryValue.maxValue;
      salaryValue.value = salaryMinimum;
    }
    jobPosting.baseSalary = {
      "@type": "MonetaryAmount",
      "currency": String(job.currency || "KES"),
      "value": { "@type": "QuantitativeValue", ...salaryValue }
    };
  }

  // datePosted must reflect the original employer date whenever the source
  // provides it. For direct employer/government posts, created_at is the
  // platform publication date. Never substitute a refresh timestamp.
  const ownerType = String(job.listing_owner_type || "unknown").toLowerCase();
  const sourceType = String(job.source_type || "").toLowerCase();
  const directEmployerSubmission = sourceType === "manual" && (ownerType === "employer" || ownerType === "government");
  const postingDateValue = job.source_posted_at || (directEmployerSubmission ? job.created_at : "");
  const sourcePostedDate = postingDateValue ? new Date(postingDateValue) : null;
  const hasSourcePostedDate = Boolean(sourcePostedDate && !Number.isNaN(sourcePostedDate.getTime()) && sourcePostedDate.getTime() <= Date.now());
  if (hasSourcePostedDate) jobPosting.datePosted = sourcePostedDate.toISOString();

  const hasTitle = Boolean(String(job.title || "").trim());
  const hasHiringOrganization = Boolean(hiringOrganizationName);
  const hasFullDescription = descriptionEvidence.length >= 60;
  const hasLocation = job.is_remote
    ? Boolean(countryCode)
    : Boolean(locationText && !unconfirmedRecruiterWorkLocation(job));
  // Google requires the core job facts on the same single-job detail page.
  // Optional fields are included only when supported by the saved advert.
  const jobPostingReady = Boolean(hasTitle && hasHiringOrganization && hasFullDescription && hasSourcePostedDate && hasLocation);

  const pageUrl = SITE_URL + "/jobs/" + encodeURIComponent(job.id);
  const pageSchema = {
    "@type": "WebPage",
    "name": String(job.title || "Job opportunity") + " job in " + (job.location || ""),
    "url": pageUrl,
    "description": cleanSeoSummary(job.summary) || "",
    "inLanguage": "en"
  };

  const breadcrumb = {
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "Home", "item": SITE_URL + "/" },
      { "@type": "ListItem", "position": 2, "name": "Jobs in " + (job.country_name || "the selected country"), "item": SITE_URL + "/" + countryCode.toLowerCase() + "/" },
      { "@type": "ListItem", "position": 3, "name": job.title, "item": pageUrl }
    ]
  };

  const graph = [pageSchema, breadcrumb];
  if (jobPostingReady) graph.unshift(jobPosting);

  return JSON.stringify({
    "@context": "https://schema.org",
    "@graph": graph
  }).replace(/</g, "\\u003c");
}

function relatedJobsHtml(jobs, countryName, countryCode, relatedHeading) {
  if (!Array.isArray(jobs) || !jobs.length) return "";
  const countryUrl = "/" + String(countryCode || "KE").toLowerCase() + "/";
  const heading = relatedHeading || ("More jobs in " + countryName);
  return '<section class="related-section"><h2>' + escapeHtml(heading) + '</h2><div class="related-grid">' +
    jobs.map(function (job) {
      const url = SITE_URL + "/jobs/" + encodeURIComponent(job.id);
      return '<article><h3><a href="' + escapeHtml(url) + '">' + escapeHtml(job.title) + '</a></h3>' +
        '<p>' + escapeHtml(job.company) + ' · ' + escapeHtml(job.location || "") + '</p>' +
        '<a href="' + escapeHtml(url) + '">View job details →</a></article>';
    }).join("") +
    '</div><p class="related-all"><a href="' + countryUrl + '">Browse all jobs in ' + escapeHtml(countryName) + ' →</a></p></section>';
}

function renderJobPage(job, relatedJobs, relatedHeading) {
  const title = String(job.title || "Job opportunity");
  const company = String(job.company || "Employer");
  const location = String(job.location || "");
  const countryCode = String(job.country_code || "KE").toUpperCase();
  const countryName = String(job.country_name || (countryCode === "KE" ? "Kenya" : countryCode));
  const isNairobiJob = countryCode === "KE" && /nairobi/i.test(location) && !unconfirmedRecruiterWorkLocation(job);
  const jobsBreadcrumbUrl = isNairobiJob ? "/jobs-in-nairobi/" : "/jobs/";
  const jobsBreadcrumbLabel = isNairobiJob ? "Jobs in Nairobi" : "Jobs in " + countryName;
  const description = String(job.summary || "View this job opportunity in " + countryName + ".");
  const seoTitle = seoJobTitle(job, countryName);
  const normalizedMetaLocation = seoLocation(job, countryName);
  const primaryMetaLocality = normalizedMetaLocation.split(",")[0].trim();
  const locationForMeta = primaryMetaLocality && title.toLowerCase().includes(primaryMetaLocality.toLowerCase())
    ? "" : normalizedMetaLocation;
  const summaryForMeta = cleanSeoSummary(description) ||
    cleanSeoSummary(Array.isArray(job.responsibilities) ? job.responsibilities.find(item => String(item || "").trim()) : "") ||
    "Review the listed responsibilities and requirements before applying.";
  const metaDescription = buildJobMetaDescription(title, locationForMeta, summaryForMeta);
  const canonical = SITE_URL + "/jobs/" + encodeURIComponent(job.id);
  const image = safeImageUrl(job.image_url);
  const imageHtml = image
    ? '<img class="role-image" width="1200" height="630" src="' + escapeHtml(image) + '" alt="' + escapeHtml(title) + ' — illustrative workplace image" loading="eager">'
    : "";
  const category = job.category ? '<span class="tag">' + escapeHtml(job.category) + "</span>" : "";
  const employment = job.employment_type ? '<span class="tag">' + escapeHtml(job.employment_type) + "</span>" : "";
  const remote = job.is_remote ? '<span class="tag">Remote friendly</span>' : "";
  const pinnedTag = job.is_pinned ? '<span class="tag">Pinned opportunity</span>' : "";
  const companyInfoText = String(job.company_info || "").replace(/Source:\s*[^.]+\.\s*/ig, "").replace(/Original(?: job)? listing:\s*https?:\/\/[^\s<>"']+/ig, "").replace(/\s{2,}/g, " ").trim();
  const companyInfo = companyInfoText
    ? '<section class="content-section"><h2>About the employer and role</h2><p>' + escapeHtml(companyInfoText) + "</p></section>"
    : "";
  const ownerTypeForDisplay = String(job.listing_owner_type || "unknown").toLowerCase();
  const advertiserName = String(job.advertiser || "").trim();
  const companyName = String(job.company || "Employer details not supplied").trim();
  const sameAdvertiser = advertiserName && companyName && advertiserName.toLowerCase() === companyName.toLowerCase();
  const namedSourceEntity = ownerTypeForDisplay === "recruiter" ? (advertiserName || companyName) : companyName;
  const sourceTypeForBadge = String(job.source_type || "").toLowerCase();
  const hasExternalSourceForBadge = /^https:\/\//i.test(String(job.source_url || ""));
  const ownerConfirmedManual = String(job.source_type || "").toLowerCase() === "manual" && job.source_verified === true && (["emj limited", "pacific overseas recruits"].includes(String(job.company || "").trim().toLowerCase()));
  const traceableVerification = !ownerConfirmedManual && Boolean(job.source_verified && namedSourceEntity && !/^(employer not specified|not specified|confidential|unknown)$/i.test(namedSourceEntity) && hasExternalSourceForBadge);
  const verifiedBadge = ownerConfirmedManual
    ? '<span class="verified-badge" role="img" aria-label="Verified" title="Manually verified by the website owner"><span>Verified</span><span class="verified-badge-check" aria-hidden="true">✓</span></span>'
    : traceableVerification
      ? '<span class="verified-badge" role="img" aria-label="Source linked" title="The saved listing has a public source URL and a recorded verification status"><span>Source linked</span><span class="verified-badge-check" aria-hidden="true">✓</span></span>'
      : "";
  const premiumBadge = job.is_premium ? '<span class="premium-badge" style="display:inline-flex;margin-left:5px;padding:3px 7px;border-radius:999px;background:#f2f8e8;border:1px solid #d8e6bd;color:#496c25;font-size:9px;font-weight:800">Premium</span>' : "";
  const ownerMarkup = ownerTypeForDisplay === "recruiter"
    ? '<p class="employer">Recruitment advertiser: ' + escapeHtml(advertiserName || companyName) + " " + verifiedBadge + premiumBadge + "</p>" +
      '<p class="owner-note">' + (advertiserName && companyName && !sameAdvertiser ? "Hiring organisation named in listing: " + escapeHtml(companyName) : "Hiring employer is not identified in the saved listing.") + "</p>"
    : ownerTypeForDisplay === "government"
      ? '<p class="employer">Government employer: ' + escapeHtml(companyName) + " " + verifiedBadge + premiumBadge + "</p>"
      : ownerTypeForDisplay === "employer"
        ? '<p class="employer">Employer: ' + escapeHtml(companyName) + " " + verifiedBadge + premiumBadge + "</p>" + (advertiserName && !sameAdvertiser ? '<p class="owner-note">Advertised by: ' + escapeHtml(advertiserName) + "</p>" : "")
        : ownerTypeForDisplay === "publisher"
        ? '<p class="employer">Programme provider: ' + escapeHtml(companyName) + " " + verifiedBadge + premiumBadge + "</p>"
        : '<p class="employer">Listing contact: ' + escapeHtml(advertiserName || companyName) + " " + verifiedBadge + premiumBadge + "</p>";
  const ownerConfirmedNairobi = String(job.source_type || "").toLowerCase() === "manual" && job.source_verified === true &&
    ["emj limited", "pacific overseas recruits"].includes(String(job.company || "").trim().toLowerCase()) &&
    /^nairobi, kenya$/i.test(String(job.location || "").trim());
  const noticeMarkup = '<div class="notice"><strong>Important:</strong> Check the details shown in this listing before applying. Information not supplied by the advertiser is marked as unspecified. Applying through Casual Jobs is free. Never pay to secure a job, interview or offer. <a href="/how-we-verify-jobs/">Read how employer and source verification works.</a></div>';
  const applyActionMarkup = '<a class="button primary" href="/#apply/' + encodeURIComponent(job.id) + '">Apply for this job →</a>';
  const displayLocation = ownerConfirmedNairobi
    ? "Nairobi, Kenya"
    : (unconfirmedRecruiterWorkLocation(job)
      ? "Work location to be confirmed"
      : (/^kenya$/i.test(location.trim()) ? "Kenya (specific town not stated)" : location));

  return '<!doctype html>' +
    '<html lang="en"><head>' +
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/candidate-promotions.css?v=4"><script src="/config.js" defer></script><script src="/candidate-promotions.js?v=4" defer></script>' +
    '<meta name="theme-color" content="#172d22"><meta name="robots" content="index,follow,max-image-preview:large">' +
    '<meta name="description" content="' + escapeHtml(metaDescription) + '">' +
    '<link rel="canonical" href="' + escapeHtml(canonical) + '">' +
    '<meta property="og:type" content="website"><meta property="og:site_name" content="Casual Jobs"><meta property="og:locale" content="en_' + escapeHtml(countryCode) + '">' +
    '<meta name="twitter:card" content="' + (image ? "summary_large_image" : "summary") + '">' +
    '<meta name="twitter:title" content="' + escapeHtml(seoTitle) + '">' +
    '<meta name="twitter:description" content="' + escapeHtml(metaDescription) + '">' +
    '<meta property="og:title" content="' + escapeHtml(seoTitle) + '">' +
    '<meta property="og:description" content="' + escapeHtml(metaDescription) + '">' +
    (image ? '<meta property="og:image" content="' + escapeHtml(image) + '"><meta property="og:image:alt" content="' + escapeHtml(title + " — illustrative workplace image") + '"><meta name="twitter:image" content="' + escapeHtml(image) + '"><meta name="twitter:card" content="summary_large_image">' : "") +
    '<title>' + escapeHtml(seoTitle) + "</title>" +
    '<script type="application/ld+json">' + pageJsonLd(job) + "</script>" +
    '<style>' +
    '*{box-sizing:border-box}body{margin:0;background:#f7f8f5;color:#172d22;font-family:Arial,Helvetica,sans-serif;line-height:1.65}' +
    'a{color:inherit}.site-header{background:#fff;border-bottom:1px solid #e5e9e2}.header-inner{max-width:1080px;margin:auto;padding:18px 24px;display:flex;align-items:center;justify-content:space-between;gap:20px}' +
    '.brand{font-weight:800;font-size:19px;text-decoration:none;letter-spacing:-.5px}.header-link{font-weight:700;text-decoration:none;color:#315b42}' +
    'main{max-width:900px;margin:42px auto;padding:0 22px 70px}.back-link{display:inline-block;margin-bottom:22px;color:#55705d;font-weight:700;text-decoration:none}' +
    '.role-card{background:#fff;border:1px solid #e5e9e2;border-radius:22px;overflow:hidden;box-shadow:0 12px 40px rgba(23,45,34,.06)}' +
    '.role-image{display:block;width:100%;height:310px;object-fit:cover;background:#e8ede5}.role-body{padding:32px}' +
    '.breadcrumbs{font-size:13px;color:#526356;margin:0 0 22px}.breadcrumbs a{color:#315b42;text-decoration:none}.breadcrumbs a:hover{text-decoration:underline}' +
    '.related-section{border-top:1px solid #e8ece6;margin-top:26px;padding-top:24px}.related-section h2{font-size:22px;margin:0 0 15px}.related-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.related-grid article{background:#f7f9f5;border:1px solid #e4eae1;border-radius:12px;padding:14px}.related-grid h3{font-size:16px;margin:0 0 6px}.related-grid p{font-size:13px;color:#607163;margin:0 0 8px}.related-grid a{font-weight:700;color:#31563a;text-decoration:none}.related-all{margin:16px 0 0;font-weight:700}' +
    '.eyebrow{font-size:12px;letter-spacing:1.7px;font-weight:800;color:#66816d;text-transform:uppercase}.role-body h1{font-size:clamp(30px,5vw,46px);line-height:1.12;letter-spacing:-1.5px;margin:10px 0 8px}' +
    '.employer{font-weight:700;color:#526b58;margin:0}.owner-note{font-size:13px;color:#68796b;margin:4px 0}.facts{display:flex;flex-wrap:wrap;gap:10px 18px;margin:20px 0;color:#425c49;font-weight:700}' +
    '.tags{display:flex;flex-wrap:wrap;gap:8px}.tag{background:#eef3ec;color:#3c5a42;border-radius:999px;padding:5px 12px;font-size:13px;font-weight:700}' +
    '.summary{font-size:18px;color:#455d4b;margin:24px 0}.salary{font-weight:800;font-size:17px;margin:15px 0;color:#243d2b}' +
    '.content-section{border-top:1px solid #e8ece6;padding:22px 0 2px}.content-section h2{font-size:21px;margin:0 0 10px}.content-section p{color:#4b5e50;margin:0 0 14px}.content-section ul{padding-left:22px;color:#4b5e50}.content-section li{padding:3px 0}' +
    '.notice{background:#f4f7f1;border-radius:12px;padding:14px 16px;color:#4e6552;font-size:14px;margin-top:22px}.actions{display:flex;flex-wrap:wrap;gap:12px;margin-top:26px}' +
    '.button{display:inline-flex;align-items:center;justify-content:center;padding:13px 20px;border-radius:999px;text-decoration:none;font-weight:800}.primary{background:#172d22;color:#fff}.secondary{border:1px solid #ccd6ca;color:#31523a;background:#fff}' +
    'footer{text-align:center;padding:26px 16px;color:#526356;font-size:13px}@media(max-width:620px){.header-inner{padding:15px 17px}main{margin:22px auto;padding:0 13px 44px}.role-image{height:210px}.role-body{padding:22px 18px}.facts{display:grid;gap:5px}.role-body h1{font-size:32px}.actions{display:grid}.button{width:100%}.related-grid{grid-template-columns:1fr}}' +
    "</style></head><body>" +
    '<header class="site-header"><div class="header-inner"><a class="brand" href="/">Casual Jobs</a><a class="header-link" href="/talent/">Browse talent</a><a class="header-link" href="/promote-your-skills/">Promote skills</a><a class="header-link" href="/' + countryCode.toLowerCase() + '/">Browse jobs in ' + escapeHtml(countryName) + ' →</a></div></header>' +
    "<main><nav class=\"breadcrumbs\" aria-label=\"Breadcrumb\"><a href=\"/\">Home</a> › <a href=\"" + escapeHtml(jobsBreadcrumbUrl) + "\">" + escapeHtml(jobsBreadcrumbLabel) + "</a> › " + escapeHtml(title) + "</nav>" +
    '<article class="role-card">' + imageHtml +
    '<div class="role-body"><div class="eyebrow">Job opportunity · ' + escapeHtml(countryName) + '</div>' +
    "<h1>" + escapeHtml(title) + "</h1>" + ownerMarkup +
    '<div class="facts"><span>Work location: ' + escapeHtml(displayLocation) + "</span><span>Work arrangement: " + escapeHtml(job.is_remote ? "Remote friendly" : "On-site") + "</span>" +
    (postedDateLabel(job.source_posted_at) ? '<span>Originally published: ' + escapeHtml(postedDateLabel(job.source_posted_at)) + "</span>" : "") +
    (postedDateLabel(job.created_at) ? '<span>Added to Casual Jobs: ' + escapeHtml(postedDateLabel(job.created_at)) + "</span>" : "") +
    (postedDateLabel(job.last_refreshed_at) ? '<span>Last source check: ' + escapeHtml(postedDateLabel(job.last_refreshed_at)) + "</span>" : "") + "</div>" +
    '<div class="tags">' + category + employment + remote + pinnedTag + "</div>" +
    '<p class="salary">' + salaryText(job) + "</p>" +
    '<p class="summary">' + escapeHtml(description) + "</p>" +
    '<section class="content-section"><h2>Responsibilities</h2>' + asList(job.responsibilities) + "</section>" +
    '<section class="content-section"><h2>Requirements</h2>' + asList(job.requirements) + "</section>" +
    companyInfo + relatedJobsHtml(relatedJobs, countryName, countryCode) +
    noticeMarkup +
    '<div class="actions">' + applyActionMarkup + '<a class="button secondary" href="/#jobs">Browse more jobs</a></div>' +
    "</div></article></main><footer>© " + new Date().getFullYear() + " Casual Jobs · Applying is free.</footer></body></html>";
}

function htmlResponse(body, status, extraHeaders) {
  const headers = new Headers(extraHeaders || {});
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(body, { status: status, headers: headers });
}

export async function onRequest(context) {
  if (context.request.method !== "GET" && context.request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { "Allow": "GET, HEAD" } });
  }

  const id = String(context.params.id || "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return htmlResponse("<!doctype html><title>Job not found</title><meta name=\"robots\" content=\"noindex\">This job listing could not be found.", 404);
  }

  const url = new URL(SUPABASE_URL + "/rest/v1/jobs");
  url.search = new URLSearchParams({
    select: JOB_FIELDS,
    id: "eq." + id,
    status: "eq.published",
    category: "not.ilike.*creator earnings*",
    limit: "1"
  }).toString();

  try {
    const response = await fetch(url.toString(), {
      headers: {
        "apikey": SUPABASE_KEY,
        "Accept": "application/json"
      }
    });

    if (!response.ok) {
      return htmlResponse("<!doctype html><title>Job listing temporarily unavailable</title><meta name=\"robots\" content=\"noindex\">This job listing is temporarily unavailable. Please return to the jobs board.", 503, { "Retry-After": "60", "Cache-Control": "no-store" });
    }

    const rows = await response.json();
    const job = Array.isArray(rows) ? rows[0] : null;
    if (!job) {
      return htmlResponse("<!doctype html><title>Job not found</title><meta name=\"robots\" content=\"noindex\">This job listing is no longer available.", 404, { "Cache-Control": "no-store" });
    }

    // Resolve the country name from the bundled static catalogue, not a PostgREST table join.
    try {
      const countryResponse = await context.env.ASSETS.fetch(new URL("/country-catalog.json", context.request.url));
      if (countryResponse.ok) {
        const catalogue = await countryResponse.json();
        const market = Array.isArray(catalogue) ? catalogue.find(item => item.code === job.country_code) : null;
        if (market) job.country_name = market.name;
      }
    } catch (_) {}
    if (!job.country_name) job.country_name = job.country_code || "KE";

    let relatedJobs = [];
    let relatedHeading = "More current job opportunities";
    const fetchRelated = async function (filters) {
      const relatedUrl = new URL(SUPABASE_URL + "/rest/v1/jobs");
      relatedUrl.search = new URLSearchParams({
        select: "id,title,company,location,category,summary,country_code",
        status: "eq.published",
    
        id: "neq." + id,
        order: "last_refreshed_at.desc",
        limit: "4",
        ...filters
      }).toString();
      const relatedResponse = await fetch(relatedUrl.toString(), {
        headers: { "apikey": SUPABASE_KEY, "Accept": "application/json" }
      });
      if (!relatedResponse.ok) return [];
      const result = await relatedResponse.json();
      return Array.isArray(result) ? result : [];
    };
    try {
      // A single category lookup links thin country pages to comparable live jobs worldwide.
      if (job.category) {
        relatedJobs = await fetchRelated({category: "eq." + job.category});
        if (relatedJobs.length) relatedHeading = "More " + String(job.category) + " opportunities";
      }
      // Use one global fallback only when no same-category jobs exist.
      if (!relatedJobs.length) {
        relatedJobs = await fetchRelated({});
        if (relatedJobs.length) relatedHeading = "More current job opportunities";
      }
    } catch (_) {
      relatedJobs = [];
    }

    return htmlResponse(renderJobPage(job, relatedJobs, relatedHeading), 200, {
      "Cache-Control": "public, max-age=60, s-maxage=60",
      "Vary": "Accept-Encoding"
    });
  } catch (_) {
    return htmlResponse("<!doctype html><title>Job listing temporarily unavailable</title><meta name=\"robots\" content=\"noindex\">This job listing is temporarily unavailable. Please try again later.", 503, { "Retry-After": "60", "Cache-Control": "no-store" });
  }
}
