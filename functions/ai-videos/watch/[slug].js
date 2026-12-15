const SITE_URL = "https://casualjobskenya.co.ke";
const SUPABASE_URL = "https://alsdctyhfabyuuiephlh.supabase.co";
const SUPABASE_KEY = "sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI";
const VIDEO_ID_RE = /-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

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
function videoDescription(video) {
  const text = String(video.description || "").replace(/\\s+/g, " ").trim();
  if (text) return text.slice(0, 4000);
  return "Watch " + String(video.title || "this lesson") + ", a free " +
    String(video.category || "AI learning") +
    " tutorial from AI Money Classroom by Casual Jobs Kenya. Practical educational content for learners in Kenya and beyond.";
}
function safeHttpsUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" ? url.toString() : "";
  } catch (_) {
    return "";
  }
}
function setMeta(html, attribute, key, value) {
  const marker = " " + attribute + '="' + key + '"';
  const index = html.toLowerCase().indexOf(marker.toLowerCase());
  const tag = '<meta ' + attribute + '="' + escapeHtml(key) + '" content="' + escapeHtml(value) + '">';
  if (index < 0) return html.replace("</head>", "  " + tag + "\\n</head>");
  const start = html.lastIndexOf("<meta", index);
  const end = html.indexOf(">", index);
  return start >= 0 && end >= 0 ? html.slice(0, start) + tag + html.slice(end + 1) : html;
}
function buildSchema(video, canonical, thumbnail, contentUrl, embedUrl, description, uploadDate, category, sourceName) {
  const organization = {
    "@type": "Organization",
    "@id": SITE_URL + "/#organization",
    "name": "Casual Jobs Kenya",
    "url": SITE_URL + "/"
  };
  const graph = [
    organization,
    {
      "@type": "WebPage",
      "@id": canonical + "#webpage",
      "url": canonical,
      "name": String(video.title || "AI learning video"),
      "description": description,
      "inLanguage": "en",
      "isPartOf": { "@id": SITE_URL + "/#website" },
      "publisher": { "@id": SITE_URL + "/#organization" },
      "mainEntity": { "@id": canonical + "#video" },
      "breadcrumb": { "@id": canonical + "#breadcrumb" }
    },
    {
      "@type": "BreadcrumbList",
      "@id": canonical + "#breadcrumb",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Casual Jobs Kenya", "item": SITE_URL + "/" },
        { "@type": "ListItem", "position": 2, "name": "AI Money Classroom", "item": SITE_URL + "/ai-videos/" },
        { "@type": "ListItem", "position": 3, "name": String(video.title || "Watch video"), "item": canonical }
      ]
    }
  ];
  if (thumbnail && (contentUrl || embedUrl)) {
    const videoObject = {
      "@type": "VideoObject",
      "@id": canonical + "#video",
      "name": String(video.title || "AI learning video"),
      "description": description,
      "thumbnailUrl": [thumbnail],
      "url": canonical,
      "mainEntityOfPage": canonical,
      "publisher": { "@id": SITE_URL + "/#organization" },
      "creator": sourceName && sourceName !== "AI Money Classroom"
        ? { "@type": "Organization", "name": sourceName }
        : { "@id": SITE_URL + "/#organization" },
      "isAccessibleForFree": true,
      "inLanguage": "en",
      "keywords": ["AI tutorials", "digital skills", category, "freelancing", "content creation", "online business"]
    };
    if (uploadDate) videoObject.uploadDate = uploadDate;
    if (contentUrl) videoObject.contentUrl = contentUrl;
    if (embedUrl) videoObject.embedUrl = embedUrl;
    if (category) videoObject.genre = category;
    graph.push(videoObject);
  }
  return { "@context": "https://schema.org", "@graph": graph };
}
function notFound() {
  return new Response(
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,follow"><title>Video unavailable | AI Money Classroom</title></head><body><main><h1>Video unavailable</h1><p>This lesson is not published or is no longer available.</p><a href="/ai-videos/">Browse free AI tutorials</a></main></body></html>',
    { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex, follow", "Cache-Control": "no-store" } }
  );
}
export async function onRequest(context) {
  if (context.request.method !== "GET" && context.request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { "Allow": "GET, HEAD" } });
  }
  const slug = String(context.params && context.params.slug || "").replace(/\\/+$/, "");
  const match = slug.match(VIDEO_ID_RE);
  if (!match) return notFound();
  const id = match[1].toLowerCase();

  try {
    const apiResponse = await fetch(SUPABASE_URL + "/functions/v1/ai-learning-videos?id=" + encodeURIComponent(id), {
      method: "GET",
      headers: { "apikey": SUPABASE_KEY, "Origin": SITE_URL, "Accept": "application/json" },
      cache: "no-store"
    });
    if (apiResponse.status === 404) return notFound();
    if (!apiResponse.ok) {
      return new Response("Video metadata is temporarily unavailable.", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "60", "Cache-Control": "no-store" }
      });
    }
    const payload = await apiResponse.json();
    const video = payload && payload.video;
    if (!video) return notFound();

    const title = String(video.title || "AI learning video").trim().slice(0, 140);
    const canonicalPath = "/ai-videos/watch/" + slugPart(title) + "-" + id + "/";
    const canonical = SITE_URL + canonicalPath;
    const requestUrl = new URL(context.request.url);
    const normalizedPath = requestUrl.pathname.endsWith("/") ? requestUrl.pathname : requestUrl.pathname + "/";
    if (normalizedPath !== canonicalPath) return Response.redirect(canonical, 301);

    const contentUrl = safeHttpsUrl(video.videoUrl);
    const embedUrl = safeHttpsUrl(video.youtubeEmbedUrl);
    const thumbnail = safeHttpsUrl(video.thumbnailUrl);
    if (!contentUrl && !embedUrl) return notFound();

    const category = String(video.category || "AI learning").trim().slice(0, 60);
    const sourceName = String(video.sourceChannelName || "AI Money Classroom").trim().slice(0, 120);
    const sourceUrl = safeHttpsUrl(video.sourceVideoUrl);
    const description = videoDescription(video);
    const metaDescription = description.slice(0, 300);
    const uploadDate = video.createdAt && !Number.isNaN(Date.parse(video.createdAt))
      ? new Date(video.createdAt).toISOString()
      : "";
    const pageTitle = (title.length > 58 ? title.slice(0, 58).trim() : title) + " | AI Money Classroom";

    const assetResponse = await context.env.ASSETS.fetch(new URL("/ai-videos/watch/index.html", context.request.url));
    if (!assetResponse.ok) throw new Error("Watch-page template could not be loaded.");
    let html = await assetResponse.text();

    html = html.replace(/<title>[\\s\\S]*?<\\/title>/i, "<title>" + escapeHtml(pageTitle) + "</title>");
    html = html.replace(/<link\\s+rel=["']canonical["'][^>]*>/i, '<link rel="canonical" href="' + escapeHtml(canonical) + '">');
    html = setMeta(html, "name", "robots", "index,follow,max-image-preview:large,max-video-preview:-1");
    html = setMeta(html, "name", "description", metaDescription);
    html = setMeta(html, "name", "author", "Casual Jobs Kenya");
    html = setMeta(html, "property", "og:type", "video.other");
    html = setMeta(html, "property", "og:site_name", "Casual Jobs Kenya");
    html = setMeta(html, "property", "og:title", title);
    html = setMeta(html, "property", "og:description", metaDescription);
    html = setMeta(html, "property", "og:url", canonical);
    html = setMeta(html, "name", "twitter:card", "summary_large_image");
    html = setMeta(html, "name", "twitter:title", title);
    html = setMeta(html, "name", "twitter:description", metaDescription);
    if (thumbnail) {
      html = setMeta(html, "property", "og:image", thumbnail);
      html = setMeta(html, "property", "og:image:alt", title);
      html = setMeta(html, "name", "twitter:image", thumbnail);
    }
    if (contentUrl) {
      html = setMeta(html, "property", "og:video", contentUrl);
      html = setMeta(html, "property", "og:video:secure_url", contentUrl);
      html = setMeta(html, "property", "og:video:type", String(video.fileType || "video/mp4"));
    }
    if (thumbnail) {
      html = html.replace("</head>", '<link rel="preload" as="image" href="' + escapeHtml(thumbnail) + '" fetchpriority="high">\\n</head>');
    }

    const schema = buildSchema(video, canonical, thumbnail, contentUrl, embedUrl, description, uploadDate, category, sourceName);
    const schemaScript = '<script id="videoObjectStructuredData" type="application/ld+json">' + safeJson(schema) + '</script>';
    html = html.replace("</head>", schemaScript + "\\n</head>");

    const dateText = uploadDate
      ? "Published " + new Intl.DateTimeFormat("en-KE", { timeZone: "Africa/Nairobi", dateStyle: "long" }).format(new Date(uploadDate))
      : "";
    const sourceMarkup = sourceUrl
      ? '<a href="' + escapeHtml(sourceUrl) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(sourceName) + ' (original video)</a>'
      : '<span>' + escapeHtml(sourceName) + '</span>';

    html = html.replace('<div id="watchLoading" class="ai-watch-loading">', '<div id="watchLoading" class="ai-watch-loading" hidden>');
    html = html.replace('<div id="watchLayout" class="ai-watch-layout" hidden>', '<div id="watchLayout" class="ai-watch-layout">');
    html = html.replace('<h1 id="watchTitle"></h1>', '<h1 id="watchTitle">' + escapeHtml(title) + '</h1>');
    html = html.replace('<div id="watchDate" class="ai-watch-date"></div>', '<div id="watchDate" class="ai-watch-date">' + escapeHtml(dateText) + '</div>');
    html = html.replace('<p id="watchDescription" class="ai-watch-description"></p>', '<p id="watchDescription" class="ai-watch-description">' + escapeHtml(description) + '</p>');
    html = html.replace('<span id="watchCategory"></span>', '<span id="watchCategory">' + escapeHtml(category) + '</span>');
    html = html.replace('<span id="watchSource"></span>', '<span id="watchSource">Creator/source: ' + sourceMarkup + '</span>');

    const playerTag = '<video id="watchPlayer" controls autoplay playsinline preload="auto"' +
      (thumbnail ? ' poster="' + escapeHtml(thumbnail) + '"' : "") +
      (contentUrl ? ' src="' + escapeHtml(contentUrl) + '"' : "") +
      (embedUrl ? ' hidden' : "") + '></video>';
    html = html.replace(/<video id="watchPlayer"[^>]*><\\/video>/i, playerTag);
    if (embedUrl) {
      const iframeTag = '<iframe id="watchYoutubePlayer" src="' + escapeHtml(embedUrl) +
        '" title="' + escapeHtml(title) +
        '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>';
      html = html.replace(/<iframe id="watchYoutubePlayer"[^>]*><\\/iframe>/i, iframeTag);
    }

    const headers = new Headers(assetResponse.headers);
    headers.set("Content-Type", "text/html; charset=utf-8");
    headers.set("Cache-Control", "public, max-age=120, s-maxage=300, stale-while-revalidate=1800");
    headers.set("X-Robots-Tag", "index, follow, max-image-preview:large, max-video-preview:-1");
    headers.set("Link", "<" + canonical + '>; rel="canonical"');
    return new Response(context.request.method === "HEAD" ? null : html, { status: 200, headers });
  } catch (error) {
    console.error("AI video watch page rendering failed:", error instanceof Error ? error.message : String(error));
    return new Response("Video page temporarily unavailable.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "60", "Cache-Control": "no-store" }
    });
  }
}
