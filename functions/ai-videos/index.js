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
  const marker = attribute + '="' + key + '"';
  const index = html.toLowerCase().indexOf(marker.toLowerCase());
  const tag = '<meta ' + attribute + '="' + escapeHtml(key) + '" content="' + escapeHtml(value) + '">';
  if (index < 0) return html.replace("</head>", "  " + tag + "\n</head>");
  const start = html.lastIndexOf("<meta", index);
  const end = html.indexOf(">", index);
  return start >= 0 && end >= 0 ? html.slice(0, start) + tag + html.slice(end + 1) : html;
}
function replaceContentById(html, id, content) {
  const marker = 'id="' + id + '"';
  const idIndex = html.indexOf(marker);
  if (idIndex < 0) return html;
  const start = html.lastIndexOf("<", idIndex);
  const openEnd = html.indexOf(">", idIndex);
  if (start < 0 || openEnd < 0) return html;
  const nameStart = start + 1;
  const nameEnd = html.indexOf(" ", nameStart) < 0 ? openEnd : Math.min(html.indexOf(" ", nameStart), openEnd);
  const tag = html.slice(nameStart, nameEnd).toLowerCase();
  const closeTag = "</" + tag + ">";
  const closeAt = html.indexOf(closeTag, openEnd + 1);
  if (closeAt < 0) return html;
  return html.slice(0, openEnd + 1) + content + html.slice(closeAt);
}
function replaceDivById(html, id, replacement) {
  const marker = 'id="' + id + '"';
  const idIndex = html.indexOf(marker);
  if (idIndex < 0) return html;
  const start = html.lastIndexOf("<div", idIndex);
  const openEnd = html.indexOf(">", idIndex);
  if (start < 0 || openEnd < 0) return html;
  let depth = 1;
  let cursor = openEnd + 1;
  while (depth > 0) {
    const nextOpen = html.indexOf("<div", cursor);
    const nextClose = html.indexOf("</div>", cursor);
    if (nextClose < 0) return html;
    if (nextOpen >= 0 && nextOpen < nextClose) {
      depth += 1;
      cursor = nextOpen + 4;
    } else {
      depth -= 1;
      cursor = nextClose + 6;
    }
  }
  return html.slice(0, start) + replacement + html.slice(cursor);
}
function replaceScriptById(html, id, content) {
  const start = html.indexOf('<script id="' + id + '"');
  if (start < 0) return html;
  const openEnd = html.indexOf(">", start);
  const closeAt = html.indexOf("</script>", openEnd);
  if (openEnd < 0 || closeAt < 0) return html;
  return html.slice(0, openEnd + 1) + content + html.slice(closeAt);
}
async function getJson(action) {
  const response = await fetch(SUPABASE_URL + "/functions/v1/" + action, {
    method: "GET",
    headers: { "apikey": SUPABASE_KEY, "Origin": SITE_URL, "Accept": "application/json" },
    // The video catalogue changes only when an admin publishes/edits a lesson.
    // Cache this public read briefly at Cloudflare edge instead of blocking every
    // page request on a fresh cross-region Supabase round trip.
    cf: { cacheTtl: 60, cacheEverything: true }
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
function renderCard(video, index) {
  const title = escapeHtml(video.title || "AI learning video");
  const source = "Casual Jobs Kenya";
  const href = watchUrl(video).replace(SITE_URL, "");
  const eager = index === 0;
  const thumbnail = video.thumbnailUrl
    ? '<img class="ai-hub-thumbnail-image yt-video-thumbnail-image" src="' + escapeHtml(video.thumbnailUrl) + '" alt="' + title + '" loading="' + (eager ? 'eager' : 'lazy') + '"' + (eager ? ' fetchpriority="high"' : '') + ' decoding="async">'
    : '<div class="yt-thumbnail-no-poster" aria-label="Video thumbnail unavailable"></div>';
  const badge = video.isFeatured ? '<span class="yt-featured-badge">FEATURED</span>' : "";
  return '<a class="yt-video-card" href="' + href + '">' +
    '<div class="yt-video-thumbnail">' + thumbnail + badge + '<span class="yt-video-play" aria-hidden="true">▶</span></div>' +
    '<div class="yt-video-card-meta"><span class="yt-channel-avatar" aria-hidden="true">CJ</span>' +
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
  const [feedResult, featuredResult] = await Promise.allSettled([
    getJson("ai-learning-videos"),
    getJson("featured-video")
  ]);
  if (feedResult.status !== "fulfilled") throw feedResult.reason;
  const payload = feedResult.value;
  let videos = Array.isArray(payload.videos) ? payload.videos : [];
  if (featuredResult.status === "fulfilled") {
    const featured = featuredResult.value;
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
        sourceChannelName: "Casual Jobs Kenya",
        createdAt: existing.createdAt || featured.updatedAt || null,
        isFeatured: true
      };
      videos = [item].concat(videos.filter(function (video) { return video.id !== item.id; }));
    }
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
  const requestUrl = new URL(context.request.url);
  const pagePath = requestUrl.pathname;
  const guidePath = "/ai-videos/learning-guide/";
  if (pagePath === "/ai-videos/learning-guide") {
    return Response.redirect("https://casualjobskenya.co.ke" + guidePath, 301);
  }
  if (pagePath === guidePath) {
    const guideResponse = await context.env.ASSETS.fetch(new URL("/ai-videos/learning-guide/index.html", context.request.url));
    if (!guideResponse.ok) return guideResponse;
    const guideHeaders = new Headers(guideResponse.headers);
    guideHeaders.set("Content-Type", "text/html; charset=utf-8");
    guideHeaders.set("Cache-Control", "public, max-age=300, s-maxage=900");
    guideHeaders.set("X-Robots-Tag", "index, follow, max-image-preview:large");
    guideHeaders.set("Link", "<https://casualjobskenya.co.ke/ai-videos/learning-guide/>; rel=canonical");
    return new Response(context.request.method === "HEAD" ? null : guideResponse.body, {
      status: guideResponse.status,
      statusText: guideResponse.statusText,
      headers: guideHeaders
    });
  }

  const assetResponse = await context.env.ASSETS.fetch(new URL("/ai-videos/index.html", context.request.url));
  if (!assetResponse.ok) return assetResponse;
  let html = await assetResponse.text();
  try {
    const videos = await loadPublishedVideos();
    const cards = videos.map(renderCard).join("");
    html = replaceDivById(html, "videoGrid",
      '<div id="videoGrid" class="yt-video-grid" aria-live="polite">' + cards + '</div>');
    html = replaceContentById(html, "videoResultCount",
      videos.length + (videos.length === 1 ? " published lesson" : " published lessons"));
    if (!videos.length) {
      const emptyId = 'id="videoEmpty"';
      const at = html.indexOf(emptyId);
      if (at >= 0) {
        const openStart = html.lastIndexOf("<div", at);
        const openEnd = html.indexOf(">", at);
        if (openStart >= 0 && openEnd >= 0) {
          const opening = html.slice(openStart, openEnd + 1);
          const hiddenAt = opening.lastIndexOf(" hidden");
          const visibleOpening = hiddenAt >= 0 ? opening.slice(0, hiddenAt) + opening.slice(hiddenAt + 7) : opening;
          html = html.slice(0, openStart) + visibleOpening + html.slice(openEnd + 1);
        }
      }
    }
    html = replaceScriptById(html, "videoListStructuredData", safeJson(buildItemList(videos)));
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
