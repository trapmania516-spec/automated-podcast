const SITE_URL = "https://casualjobskenya.co.ke";
const SUPABASE_URL = "https://alsdctyhfabyuuiephlh.supabase.co";
const SUPABASE_KEY = "sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI";

function escapeHtml(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
  });
}
function safeJson(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}
function slugPart(value) {
  return String(value || "ai-learning-video").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 72).replace(/-+$/g, "") || "ai-learning-video";
}
function watchUrl(video) {
  return SITE_URL + "/ai-videos/watch/" + slugPart(video.title) + "-" + String(video.id).toLowerCase() + "/";
}
function setMeta(html, attribute, key, value) {
  const pattern = new RegExp("<meta\\s+" + attribute + "=[\\\"']" + key.replace(/[.*+?^\${}()|[\\]\\\\]/g, "\\\\$&") + "[\\\"'][^>]*>", "i");
  const tag = '<meta ' + attribute + '="' + escapeHtml(key) + '" content="' + escapeHtml(value) + '">';
  return pattern.test(html) ? html.replace(pattern, tag) : html.replace("</head>", "  " + tag + "\\n</head>");
}
async function getJson(action) {
  const response = await fetch(SUPABASE_URL + "/functions/v1/" + action, {
    method: "GET",
    headers: { "apikey": SUPABASE_KEY, "Origin": SITE_URL, "Accept": "application/json" },
    cache: "no-store"
  });
  if (!response.ok) throw new Error("Public video API returned HTTP " + response.status);
  return response.json();
}
function formattedDate(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? new Intl.DateTimeFormat("en-KE", { timeZone: "Africa/Nairobi", month: "short", day: "numeric", year: "numeric" }).format(date)
    : "";
}
function renderCard(video) {
  const title = escapeHtml(video.title || "AI learning video");
  const source = escapeHtml(video.sourceChannelName || "AI Money Classroom");
  const href = watchUrl(video).replace(SITE_URL, "");
  const thumbnail = video.thumbnailUrl
    ? '<img class="ai-hub-thumbnail-image yt-video-thumbnail-image" src="' + escapeHtml(video.thumbnailUrl) + '" alt="' + title + '" loading="lazy" decoding="async">'
    : '<div class="yt-thumbnail-no-poster" aria-label="Video thumbnail unavailable"></div>';
  const badge = video.isFeatured ? '<span class="yt-featured-badge">FEATURED</span>' : "";
  return '<a class="yt-video-card" href="' + href + '" aria-label="Watch ' + title + '">' +
    '<div class="yt-video-thumbnail">' + thumbnail + badge + '<span class="yt-video-play" aria-hidden="true">▶</span></div>' +
    '<div class="yt-video-card-meta"><span class="yt-channel-avatar" aria-hidden="true">AI</span>' +
    '<div class="yt-video-card-copy"><h2 title="' + title + '">' + title + '</h2>' +
    '<p class="yt-video-channel">' + source + '</p>' +
    '<p class="yt-video-date">' + escapeHtml(formattedDate(video.createdAt || video.updatedAt)) + '</p></div>' +
    '<span class="yt-video-more" aria-hidden="true">⋮</span></div></a>';
}
function buildItemList(videos) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": SITE_URL + "/ai-videos/#video-list",
    "name": "Free AI tutorials and digital skills video lessons",
    "description": "Published practical lessons about AI tools, freelancing, content creation, automation and online business.",
    "numberOfItems": videos.length,
    "itemListElement": videos.map(function (video, index) {
      const url = watchUrl(video);
      return {
        "@type": "ListItem",
        "position": index + 1,
        "item": { "@type": "WebPage", "@id": url, "url": url, "name": String(video.title || "AI learning video") }
      };
    })
  };
}
async function loadPublishedVideos() {
  const payload = await getJson("ai-learning-videos");
  let videos = Array.isArray(payload.videos) ? payload.videos : [];
  try {
    const featured = await getJson("featured-video");
    if (featured.active && featured.videoId && featured.videoUrl) {
      const existing = videos.find(function (item) { return item.id === featured.videoId; }) || {};
      const item = {
        ...existing,
        id: featured.videoId,
        title: existing.title || featured.title || "Featured AI Money Classroom lesson",
        description: existing.description || "Featured AI Money Classroom lesson.",
        category: existing.category || "AI Side Hustles",
        videoUrl: existing.videoUrl || featured.videoUrl,
        thumbnailUrl: featured.thumbnailUrl || existing.thumbnailUrl || null,
        sourceChannelName: existing.sourceChannelName || "AI Money Classroom",
        createdAt: existing.createdAt || featured.updatedAt || null,
        isFeatured: true
      };
      videos = [item].concat(videos.filter(function (video) { return video.id !== item.id; }));
    }
  } catch (_) {
    // The library still works when no homepage video is active.
  }
  return videos.filter(function (video) {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(video.id || "")) &&
      (video.videoUrl || video.youtubeEmbedUrl);
  });
}
export async function onRequest(context) {
  if (context.request.method !== "GET" && context.request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { "Allow": "GET, HEAD" } });
  }
  const assetResponse = await context.env.ASSETS.fetch(new URL("/ai-videos/index.html", context.request.url));
  if (!assetResponse.ok) return assetResponse;
  let html = await assetResponse.text();
  try {
    const videos = await loadPublishedVideos();
    const gridStart = html.indexOf('<div id="videoGrid"');
    const emptyStart = html.indexOf('<div id="videoEmpty"', gridStart);
    if (gridStart >= 0 && emptyStart > gridStart) {
      const gridEnd = html.lastIndexOf("</div>", emptyStart) + 6;
      html = html.slice(0, gridStart) +
        '<div id="videoGrid" class="yt-video-grid" aria-live="polite">' +
        videos.map(renderCard).join("") + '</div>' +
        html.slice(gridEnd);
    }
    html = html.replace(
      /<p id="videoResultCount">[\\s\\S]*?<\\/p>/i,
      '<p id="videoResultCount">' + videos.length + (videos.length === 1 ? " published lesson" : " published lessons") + '</p>'
    );
    if (!videos.length) {
      html = html.replace(/<div id="videoEmpty"([^>]*) hidden>/i, '<div id="videoEmpty"$1>');
    }
    html = html.replace(
      /<script id="videoListStructuredData" type="application\\/ld\\+json">[\\s\\S]*?<\\/script>/i,
      '<script id="videoListStructuredData" type="application/ld+json">' + safeJson(buildItemList(videos)) + '</script>'
    );
    const firstWithThumbnail = videos.find(function (video) { return video.thumbnailUrl; });
    if (firstWithThumbnail) {
      html = setMeta(html, "property", "og:image", firstWithThumbnail.thumbnailUrl);
      html = setMeta(html, "property", "og:image:alt", firstWithThumbnail.title || "AI Money Classroom video lesson");
      html = setMeta(html, "name", "twitter:card", "summary_large_image");
      html = setMeta(html, "name", "twitter:image", firstWithThumbnail.thumbnailUrl);
    }
  } catch (error) {
    console.error("AI video library server rendering failed:", error instanceof Error ? error.message : String(error));
  }
  const headers = new Headers(assetResponse.headers);
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set("Cache-Control", "public, max-age=60, s-maxage=120, stale-while-revalidate=600");
  headers.set("X-Robots-Tag", "index, follow, max-image-preview:large, max-video-preview:-1");
  return new Response(context.request.method === "HEAD" ? null : html, { status: 200, headers });
}
