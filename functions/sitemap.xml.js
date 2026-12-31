import { HUBS, MIN_HUB_JOBS, matchesHubJob } from "./_kenya-hub.js";
const SUPABASE_URL = "https://alsdctyhfabyuuiephlh.supabase.co";
const SUPABASE_KEY = "sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI";
const SITE_URL = "https://casualjobskenya.co.ke";
const MIN_INDEXABLE_COUNTRY_JOBS = 10;

function xmlEscape(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[char];
  });
}

function videoSlug(title, id) {
  const slug = String(title || "ai-learning-video").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "").slice(0, 72).replace(/-+$/g, "") || "ai-learning-video";
  return slug + "-" + id;
}

function lastmod(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? "<lastmod>" + date.toISOString() + "</lastmod>" : "";
}

export async function onRequest(context) {
  if (context.request.method !== "GET" && context.request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { "Allow": "GET, HEAD" } });
  }

  try {
    const jobs = [];
    const pageSize = 500;
    for (let offset = 0; offset < 50000; offset += pageSize) {
      const url = new URL(SUPABASE_URL + "/rest/v1/jobs");
      url.search = new URLSearchParams({
        select: "id,title,category,employment_type,summary,responsibilities,requirements,company_info,created_at,last_refreshed_at,country_code,location,listing_owner_type",
        status: "eq.published",
        order: "last_refreshed_at.desc",
        limit: String(pageSize),
        offset: String(offset)
      }).toString();
      const response = await fetch(url.toString(), {
        headers: { "apikey": SUPABASE_KEY, "Accept": "application/json" }
      });
      if (!response.ok) {
        return new Response("Sitemap temporarily unavailable", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "60", "Cache-Control": "no-store" }
        });
      }
      const page = await response.json();
      if (!Array.isArray(page) || !page.length) break;
      jobs.push(...page);
      if (page.length < pageSize) break;
    }

    const latestJobDate = jobs.reduce(function (latest, job) {
      const value = job.last_refreshed_at || job.created_at;
      const date = value ? new Date(value) : null;
      return date && !Number.isNaN(date.getTime()) && (!latest || date > latest) ? date : latest;
    }, null);
    const latestLastmod = latestJobDate ? lastmod(latestJobDate.toISOString()) : "";

    const entries = [
      "<url><loc>" + SITE_URL + "/</loc>" + latestLastmod + "</url>",
      "<url><loc>" + SITE_URL + "/jobs/</loc>" + latestLastmod + "</url>",
      "<url><loc>" + SITE_URL + "/ai-videos/</loc></url>",
      "<url><loc>" + SITE_URL + "/ai-videos/learning-guide/</loc></url>"
    ];
    // Keep each jobs collection page discoverable while limiting the number of
    // listings rendered into any one page.
    const jobsPageCount = Math.ceil(jobs.length / 50);
    for (let pageNumber = 2; pageNumber <= jobsPageCount; pageNumber += 1) {
      entries.push("<url><loc>" + SITE_URL + "/jobs/?page=" + pageNumber + "</loc>" + latestLastmod + "</url>");
    }

    // Add one crawlable watch URL for each published, playable lesson.
    // The public feed only returns videos that are published.
    try {
      const videoResponse = await fetch(SUPABASE_URL + "/functions/v1/ai-learning-videos", {
        headers: { "apikey": SUPABASE_KEY, "Origin": SITE_URL, "Accept": "application/json" }
      });
      if (videoResponse.ok) {
        const videoPayload = await videoResponse.json();
        const videos = Array.isArray(videoPayload.videos) ? videoPayload.videos : [];
        for (const video of videos) {
          const id = String(video.id || "");
          if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) continue;
          if (!video.videoUrl && !video.youtubeEmbedUrl) continue;
          const watchPath = "/ai-videos/watch/" + videoSlug(video.title, id) + "/";
          entries.push("<url><loc>" + xmlEscape(SITE_URL + watchPath) + "</loc>" + lastmod(video.createdAt) + "</url>");
        }
      }
    } catch (_) {
      // Keep the main jobs sitemap available if the independent video feed is unavailable.
    }

    // Add public creator video watch pages to the same discovery sitemap.
    try {
      const viewerId = crypto.randomUUID();
      const creatorResponse = await fetch(
        SUPABASE_URL + "/functions/v1/photo-earn?viewer=" + encodeURIComponent(viewerId),
        { headers: { "apikey": SUPABASE_KEY, "Origin": SITE_URL, "Accept": "application/json" } }
      );
      if (creatorResponse.ok) {
        const creatorPayload = await creatorResponse.json();
        const creatorVideos = Array.isArray(creatorPayload.videos) ? creatorPayload.videos : [];
        for (const video of creatorVideos) {
          const id = String(video.id || "");
          if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) continue;
          const watchUrl = SITE_URL + "/ai-videos/watch/?creator=" + encodeURIComponent(id);
          entries.push("<url><loc>" + xmlEscape(watchUrl) + "</loc>" + lastmod(video.createdAt) + "</url>");
        }
      }
    } catch (_) {
      // Creator video URLs are additive; keep the main sitemap available if that feed is unavailable.
    }

    // A country page joins the indexable sitemap only after it has at least
    // ten current vacancies. Smaller feeds remain accessible but use noindex.
    const countryResponse = await context.env.ASSETS.fetch(new URL("/country-catalog.json", context.request.url));
    if (countryResponse.ok) {
      const countries = await countryResponse.json();
      const validCodes = new Set((Array.isArray(countries) ? countries : []).map(function (item) {
        return String(item.code || "").toUpperCase();
      }));
      const countryStats = new Map();
      const kenyaHubCounts = new Map(Object.keys(HUBS).map(function (slug) { return [slug, 0]; }));
      for (const job of jobs) {
        const code = String(job.country_code || "").toUpperCase();
        if (!/^[A-Z]{2}$/.test(code) || !validCodes.has(code)) continue;
        const current = countryStats.get(code) || { count: 0, latest: null, nairobiCount: 0, nairobiLatest: null };
        current.count += 1;
        const dateValue = job.last_refreshed_at || job.created_at;
        const date = dateValue ? new Date(dateValue) : null;
        if (date && !Number.isNaN(date.getTime()) && (!current.latest || date > current.latest)) current.latest = date;
        const recruiterEvidence = [job.company_info || "", ...(Array.isArray(job.requirements) ? job.requirements : [])].join(" ").toLowerCase();
        const unconfirmedRecruiterLocation = String(job.listing_owner_type || "").toLowerCase() === "recruiter" &&
          (/(destination(?: country| location)?|end employer|actual work location|work location).{0,180}(?:did not include|not included|not supplied|not provided|not stated|to be confirmed|must be confirmed|unknown)/i.test(recruiterEvidence) ||
           /(?:did not include|not included|not supplied|not provided|not stated).{0,100}(?:destination|end employer|work location)/i.test(recruiterEvidence));
        if (code === "KE" && /nairobi/i.test(String(job.location || "")) && !unconfirmedRecruiterLocation) {
          current.nairobiCount += 1;
          if (date && !Number.isNaN(date.getTime()) && (!current.nairobiLatest || date > current.nairobiLatest)) current.nairobiLatest = date;
        }
        countryStats.set(code, current);
        if (code === "KE") {
          for (const hubSlug of Object.keys(HUBS)) {
            if (matchesHubJob(job, hubSlug)) kenyaHubCounts.set(hubSlug, (kenyaHubCounts.get(hubSlug) || 0) + 1);
          }
        }
      }

      for (const entry of countryStats.entries()) {
        const code = entry[0];
        const stats = entry[1];
        if (stats.count < MIN_INDEXABLE_COUNTRY_JOBS) continue;
        entries.push(
          "<url><loc>" + SITE_URL + "/" + code.toLowerCase() + "/</loc>" +
          (stats.latest ? lastmod(stats.latest.toISOString()) : "") +
          "</url>"
        );
      }

      const kenya = countryStats.get("KE");
      if (kenya && kenya.nairobiCount >= 3) {
        entries.push(
          "<url><loc>" + SITE_URL + "/jobs-in-nairobi/</loc>" +
          (kenya.nairobiLatest ? lastmod(kenya.nairobiLatest.toISOString()) : "") +
          "</url>"
        );
      }

      // Add focused Kenya job hubs only when each has a useful live vacancy feed.
      for (const hubEntry of kenyaHubCounts.entries()) {
        if (hubEntry[1] < MIN_HUB_JOBS) continue;
        entries.push("<url><loc>" + SITE_URL + "/" + hubEntry[0] + "/</loc>" + latestLastmod + "</url>");
      }

      // The job-advert safety guide is evergreen editorial guidance with official references.
      entries.push("<url><loc>" + SITE_URL + "/how-to-check-job-adverts-kenya/</loc>" + latestLastmod + "</url>");
      entries.push("<url><loc>" + SITE_URL + "/how-we-verify-jobs/</loc>" + latestLastmod + "</url>");
      entries.push("<url><loc>" + SITE_URL + "/kenya-job-market-snapshot/</loc>" + latestLastmod + "</url>");
    }

    for (const job of jobs) {
      const id = String(job.id || "");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) continue;
      const dateValue = job.last_refreshed_at || job.created_at;
      entries.push(
        "<url><loc>" + xmlEscape(SITE_URL + "/jobs/" + id) + "</loc>" +
        lastmod(dateValue) +
        "</url>"
      );
    }

    const xml = '<?xml version="1.0" encoding="UTF-8"?>' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      entries.join("") +
      '</urlset>';

    return new Response(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, max-age=120, s-maxage=300",
        "X-Content-Type-Options": "nosniff"
      }
    });
  } catch (_) {
    return new Response("Sitemap temporarily unavailable", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "60", "Cache-Control": "no-store" }
    });
  }
}
