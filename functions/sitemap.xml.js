const SUPABASE_URL = "https://alsdctyhfabyuuiephlh.supabase.co";
const SUPABASE_KEY = "sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI";
const SITE_URL = "https://casualjobskenya.co.ke";

function xmlEscape(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[char];
  });
}

export async function onRequest(context) {
  if (context.request.method !== "GET" && context.request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { "Allow": "GET, HEAD" } });
  }

  const url = new URL(SUPABASE_URL + "/rest/v1/jobs");
  url.search = new URLSearchParams({
    select: "id,created_at,country_code,location",
    status: "eq.published",
    order: "created_at.desc",
    limit: "1000"
  }).toString();

  try {
    const response = await fetch(url.toString(), {
      headers: {
        "apikey": SUPABASE_KEY,
        "Accept": "application/json"
      }
    });

    if (!response.ok) {
      return new Response("Sitemap temporarily unavailable", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "60", "Cache-Control": "no-store" }
      });
    }

    const jobs = await response.json();
    const entries = [
      '<url><loc>' + SITE_URL + '/</loc></url>',
      '<url><loc>' + SITE_URL + '/jobs/</loc></url>'
    ];

    // Submit a country landing page only after that market has at least one published vacancy.
    const countryResponse = await context.env.ASSETS.fetch(new URL("/country-catalog.json", context.request.url));
    if (countryResponse.ok) {
      const countries = await countryResponse.json();
      const validCodes = new Set((Array.isArray(countries) ? countries : []).map(item => String(item.code || "").toUpperCase()));
      const activeCodes = new Set((Array.isArray(jobs) ? jobs : []).map(job => String(job.country_code || "").toUpperCase()));
      for (const code of activeCodes) {
        if (!validCodes.has(code) || !/^[A-Z]{2}$/.test(code)) continue;
        entries.push('<url><loc>' + SITE_URL + '/' + code.toLowerCase() + '/</loc></url>');
      }
    }

    const nairobiJobs = (Array.isArray(jobs) ? jobs : []).filter(job =>
      String(job.country_code || "").toUpperCase() === "KE" && /nairobi/i.test(String(job.location || ""))
    );
    if (nairobiJobs.length >= 3) {
      const latestNairobiDate = nairobiJobs.map(job => new Date(job.created_at)).filter(date => !Number.isNaN(date.getTime())).sort((a,b) => b - a)[0];
      const lastmod = latestNairobiDate ? "<lastmod>" + latestNairobiDate.toISOString() + "</lastmod>" : "";
      entries.push("<url><loc>" + SITE_URL + "/jobs-in-nairobi/</loc>" + lastmod + "</url>");
    }

    for (const job of (Array.isArray(jobs) ? jobs : [])) {
      const id = String(job.id || "");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) continue;

      const lastmodDate = job.created_at ? new Date(job.created_at) : null;
      const lastmod = lastmodDate && !Number.isNaN(lastmodDate.getTime())
        ? '<lastmod>' + lastmodDate.toISOString() + '</lastmod>'
        : "";

      entries.push(
        '<url><loc>' + xmlEscape(SITE_URL + '/jobs/' + id) + '</loc>' + lastmod + '</url>'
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
