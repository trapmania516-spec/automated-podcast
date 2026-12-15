const SITE_URL = "https://casualjobskenya.co.ke";
const SUPABASE_URL = "https://alsdctyhfabyuuiephlh.supabase.co";
const SUPABASE_KEY = "sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI";
const VIDEO_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

export async function onRequest(context) {
  if (context.request.method !== "GET" && context.request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { "Allow": "GET, HEAD" } });
  }

  try {
    const response = await fetch(SUPABASE_URL + "/functions/v1/ai-learning-videos", {
      headers: { "apikey": SUPABASE_KEY, "Origin": SITE_URL, "Accept": "application/json" }
    });
    if (!response.ok) {
      return new Response("Video sitemap temporarily unavailable", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "60", "Cache-Control": "no-store" }
      });
    }

    const payload = await response.json();
    const videos = Array.isArray(payload.videos) ? payload.videos : [];
    const entries = [];
    for (const video of videos) {
      const id = String(video.id || "");
      const thumbnail = String(video.thumbnailUrl || "").trim();
      const contentUrl = String(video.videoUrl || "").trim();
      const playerUrl = String(video.youtubeEmbedUrl || "").trim();
      if (!VIDEO_ID_RE.test(id) || !thumbnail || (!contentUrl && !playerUrl)) continue;

      const watchUrl = SITE_URL + "/ai-videos/watch/" + videoSlug(video.title, id) + "/";
      const title = String(video.title || "AI learning video").trim().slice(0, 100);
      const description = String(video.description || ("Free " + String(video.category || "AI learning") + " tutorial from AI Money Classroom by Casual Jobs Kenya.")).trim().slice(0, 2048);
      const date = video.createdAt && !Number.isNaN(Date.parse(video.createdAt))
        ? "<video:publication_date>" + new Date(video.createdAt).toISOString() + "</video:publication_date>"
        : "";
      const media = contentUrl
        ? "<video:content_loc>" + xmlEscape(contentUrl) + "</video:content_loc>"
        : "<video:player_loc>" + xmlEscape(playerUrl) + "</video:player_loc>";

      entries.push(
        "<url><loc>" + xmlEscape(watchUrl) + "</loc><video:video>" +
        "<video:thumbnail_loc>" + xmlEscape(thumbnail) + "</video:thumbnail_loc>" +
        "<video:title>" + xmlEscape(title) + "</video:title>" +
        "<video:description>" + xmlEscape(description) + "</video:description>" +
        "<video:tag>AI tutorials</video:tag>" +
        (video.category ? "<video:tag>" + xmlEscape(String(video.category).slice(0, 256)) + "</video:tag>" : "") +
        media + date +
        "</video:video></url>"
      );
    }

    const xml = '<?xml version="1.0" encoding="UTF-8"?>' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">' +
      entries.join("") +
      "</urlset>";
    return new Response(context.request.method === "HEAD" ? null : xml, {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, max-age=120, s-maxage=300",
        "X-Content-Type-Options": "nosniff"
      }
    });
  } catch (error) {
    console.error("Video sitemap generation failed:", error instanceof Error ? error.message : String(error));
    return new Response("Video sitemap temporarily unavailable", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "60", "Cache-Control": "no-store" }
    });
  }
}
