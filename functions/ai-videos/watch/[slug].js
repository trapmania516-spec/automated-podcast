const SITE_URL = "https://casualjobskenya.co.ke";
const SUPABASE_URL = "https://alsdctyhfabyuuiephlh.supabase.co";
const SUPABASE_KEY = "sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  const supplied = String(video.description || "").replace(/\\s+/g, " ").trim();
  if (supplied) return supplied.slice(0, 4000);
  return "Watch " + String(video.title || "this lesson") + ", a free " +
    String(video.category || "AI learning") +
    " tutorial from AI Money Classroom by Casual Jobs Kenya. This practical educational video is for learners in Kenya and beyond. It does not promise a particular income or outcome.";
}
function searchSnippet(value, maxLength) {
  const clean = String(value || "").replace(/\\s+/g, " ").trim();
  if (clean.length <= maxLength) return clean;
  const cut = clean.slice(0, maxLength - 1);
  const boundary = cut.lastIndexOf(" ");
  const safeCut = boundary >= Math.floor(maxLength * 0.55) ? cut.slice(0, boundary) : cut;
  return safeCut.replace(/[ ,;:—-]+$/g, "").trimEnd() + "…";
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
  const marker = attribute + '="' + key + '"';
  const index = html.toLowerCase().indexOf(marker.toLowerCase());
  const tag = '<meta ' + attribute + '="' + escapeHtml(key) + '" content="' + escapeHtml(value) + '">';
  if (index < 0) return html.replace("</head>", "  " + tag + "\n</head>");
  const start = html.lastIndexOf("<meta", index);
  const end = html.indexOf(">", index);
  return start >= 0 && end >= 0 ? html.slice(0, start) + tag + html.slice(end + 1) : html;
}
function replaceTextById(html, id, text) {
  const marker = 'id="' + id + '"';
  const index = html.indexOf(marker);
  if (index < 0) return html;
  const start = html.lastIndexOf("<", index);
  const openEnd = html.indexOf(">", index);
  if (start < 0 || openEnd < 0) return html;
  const nameStart = start + 1;
  let nameEnd = html.indexOf(" ", nameStart);
  if (nameEnd < 0 || nameEnd > openEnd) nameEnd = openEnd;
  const tag = html.slice(nameStart, nameEnd).toLowerCase();
  const closeAt = html.indexOf("</" + tag + ">", openEnd + 1);
  if (closeAt < 0) return html;
  return html.slice(0, openEnd + 1) + text + html.slice(closeAt);
}
function notFound() {
  return new Response(
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,follow"><title>Video unavailable | AI Money Classroom</title></head><body><main><h1>Video unavailable</h1><p>This lesson is not published or is no longer available.</p><a href="/ai-videos/">Browse free AI tutorials</a></main></body></html>',
    { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex, follow", "Cache-Control": "no-store" } }
  );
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
      "mainEntity": thumbnail ? { "@id": canonical + "#video" } : canonical,
      "breadcrumb": {
        "@type": "BreadcrumbList",
        "@id": canonical + "#breadcrumb",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Casual Jobs Kenya", "item": SITE_URL + "/" },
          { "@type": "ListItem", "position": 2, "name": "AI Money Classroom", "item": SITE_URL + "/ai-videos/" },
          { "@type": "ListItem", "position": 3, "name": String(video.title || "Watch video"), "item": canonical }
        ]
      }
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
export async function onRequest(context) {
  if (context.request.method !== "GET" && context.request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { "Allow": "GET, HEAD" } });
  }
  const slug = String(context.params && context.params.slug || "");
  const id = slug.slice(-36).toLowerCase();
  if (!UUID_RE.test(id)) return notFound();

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
    const requestedPath = new URL(context.request.url).pathname;
    const normalizedPath = requestedPath.endsWith("/") ? requestedPath : requestedPath + "/";
    if (normalizedPath !== canonicalPath) return Response.redirect(canonical, 301);

    const contentUrl = safeHttpsUrl(video.videoUrl);
    const embedUrl = safeHttpsUrl(video.youtubeEmbedUrl);
    const thumbnail = safeHttpsUrl(video.thumbnailUrl);
    if (!contentUrl && !embedUrl) return notFound();

    const category = String(video.category || "AI learning").trim().slice(0, 60);
    const sourceName = "Casual Jobs Kenya";
    const description = videoDescription(video);
    const metaDescription = searchSnippet(description, 160);
    const uploadDate = video.createdAt && !Number.isNaN(Date.parse(video.createdAt))
      ? new Date(video.createdAt).toISOString()
      : "";
    const brandSuffix = " | AI Money Classroom";
    const pageTitle = searchSnippet(title, 70 - brandSuffix.length) + brandSuffix;

    const templateResponse = await context.env.ASSETS.fetch(new URL("/ai-videos/watch/index.html", context.request.url));
    if (!templateResponse.ok) throw new Error("Watch-page template could not be loaded.");
    let html = await templateResponse.text();

    html = html.replace("<title>Video Watch Template | AI Money Classroom</title>", "<title>" + escapeHtml(pageTitle) + "</title>");
    const canonicalMarker = '<link rel="canonical"';
    const canonicalStart = html.indexOf(canonicalMarker);
    if (canonicalStart >= 0) {
      const canonicalEnd = html.indexOf(">", canonicalStart);
      html = html.slice(0, canonicalStart) + '<link rel="canonical" href="' + escapeHtml(canonical) + '">' + html.slice(canonicalEnd + 1);
    }
    html = setMeta(html, "name", "robots", "index,follow,max-image-preview:large,max-video-preview:-1");
    html = setMeta(html, "name", "description", metaDescription);
    html = setMeta(html, "name", "author", "Casual Jobs Kenya");
    html = setMeta(html, "property", "og:type", "video.other");
    html = setMeta(html, "property", "og:site_name", "Casual Jobs Kenya");
    html = setMeta(html, "property", "og:title", pageTitle);
    html = setMeta(html, "property", "og:description", metaDescription);
    html = setMeta(html, "property", "og:url", canonical);
    html = setMeta(html, "name", "twitter:card", "summary_large_image");
    html = setMeta(html, "name", "twitter:title", pageTitle);
    html = setMeta(html, "name", "twitter:description", metaDescription);
    if (thumbnail) {
      html = setMeta(html, "property", "og:image", thumbnail);
      html = setMeta(html, "property", "og:image:alt", title);
      html = setMeta(html, "name", "twitter:image", thumbnail);
      html = html.replace("</head>", '<link rel="preload" as="image" href="' + escapeHtml(thumbnail) + '" fetchpriority="high">\n</head>');
    }
    if (contentUrl) {
      html = setMeta(html, "property", "og:video", contentUrl);
      html = setMeta(html, "property", "og:video:secure_url", contentUrl);
      html = setMeta(html, "property", "og:video:type", String(video.fileType || "video/mp4"));
    }

    const schema = buildSchema(video, canonical, thumbnail, contentUrl, embedUrl, description, uploadDate, category, sourceName);
    const schemaScript = '<script id="videoObjectStructuredData" type="application/ld+json">' + safeJson(schema) + '</script>';
    html = html.replace("</head>", schemaScript + "\n</head>");

    const dateText = uploadDate
      ? "Published " + new Intl.DateTimeFormat("en-KE", { timeZone: "Africa/Nairobi", dateStyle: "long" }).format(new Date(uploadDate))
      : "";
    const sourceMarkup = '<span>' + escapeHtml(sourceName) + '</span>';

    html = replaceTextById(html, "watchTitle", escapeHtml(title));
    html = replaceTextById(html, "watchDate", escapeHtml(dateText));
    html = replaceTextById(html, "watchCategory", escapeHtml(category));
    html = replaceTextById(html, "watchSource", "Source: " + sourceMarkup);
    html = replaceTextById(html, "watchDescription", escapeHtml(description));

    const playerTag = '<video id="watchPlayer" controls playsinline preload="auto"' +
      (contentUrl ? ' src="' + escapeHtml(contentUrl) + '"' : "") +
      (thumbnail ? ' poster="' + escapeHtml(thumbnail) + '"' : "") + '></video>';
    html = replaceTextById(html, "watchPlayer", "");
    const playerIndex = html.indexOf('id="watchPlayer"');
    if (playerIndex >= 0) {
      const playerStart = html.lastIndexOf("<video", playerIndex);
      const playerEnd = html.indexOf("</video>", playerIndex) + 8;
      html = html.slice(0, playerStart) + playerTag + html.slice(playerEnd);
    }
    if (embedUrl) {
      const iframeTag = '<iframe id="watchYoutubePlayer" src="' + escapeHtml(embedUrl) +
        '" title="' + escapeHtml(title) +
        '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>';
      const frameIndex = html.indexOf('id="watchYoutubePlayer"');
      if (frameIndex >= 0) {
        const frameStart = html.lastIndexOf("<iframe", frameIndex);
        const frameEnd = html.indexOf("</iframe>", frameIndex) + 9;
        html = html.slice(0, frameStart) + iframeTag + html.slice(frameEnd);
      }
    }

    html = html.replace('<div id="watchLoading" class="ai-watch-loading">', '<div id="watchLoading" class="ai-watch-loading" hidden>');
    html = html.replace('<div id="watchLayout" class="ai-watch-layout" hidden>', '<div id="watchLayout" class="ai-watch-layout">');

    const headers = new Headers(templateResponse.headers);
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
