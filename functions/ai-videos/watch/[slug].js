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

function cleanDescription(value) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  return text.slice(0, 4000) || "Watch this free practical AI tutorial from Casual Jobs Kenya. Explore the tools, skills and workflow demonstrated in this lesson.";
}

export async function onRequest(context) {
  if (context.request.method !== "GET" && context.request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { "Allow": "GET, HEAD" } });
  }

  const slug = String(context.params && context.params.slug || "").replace(/\/+$/, "");
  const match = slug.match(VIDEO_ID_RE);
  if (!match) return new Response("Video not found", { status: 404, headers: { "X-Robots-Tag": "noindex" } });
  const id = match[1];

  try {
    const apiResponse = await fetch(SUPABASE_URL + "/functions/v1/ai-learning-videos?id=" + encodeURIComponent(id), {
      headers: {
        "apikey": SUPABASE_KEY,
        "Origin": SITE_URL,
        "Accept": "application/json"
      }
    });
    if (apiResponse.status === 404) return new Response("Video not found", { status: 404, headers: { "X-Robots-Tag": "noindex" } });
    if (!apiResponse.ok) {
      return new Response("Video temporarily unavailable", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "60", "Cache-Control": "no-store" }
      });
    }

    const payload = await apiResponse.json();
    const video = payload && payload.video;
    if (!video || (!video.videoUrl && !video.youtubeEmbedUrl)) {
      return new Response("Video not found", { status: 404, headers: { "X-Robots-Tag": "noindex" } });
    }

    const url = new URL(context.request.url);
    if (!url.pathname.endsWith("/")) url.pathname += "/";
    const canonical = SITE_URL + url.pathname;
    const title = String(video.title || "AI learning video").trim().slice(0, 180);
    const description = cleanDescription(video.description);
    const thumbnail = String(video.thumbnailUrl || "").trim();
    const contentUrl = String(video.videoUrl || "").trim();
    const embedUrl = String(video.youtubeEmbedUrl || "").trim();
    const uploadDate = video.createdAt && !Number.isNaN(Date.parse(video.createdAt))
      ? new Date(video.createdAt).toISOString()
      : null;

    const assetUrl = new URL("/ai-videos/watch/index.html", context.request.url);
    const assetResponse = await context.env.ASSETS.fetch(assetUrl);
    if (!assetResponse.ok) throw new Error("The watch-page template could not be loaded.");
    let html = await assetResponse.text();

    html = html.replace(/<title>[\s\S]*?<\/title>/i, "<title>" + escapeHtml(title) + " | AI Money Classroom | Casual Jobs Kenya</title>");
    html = html.replace(/<meta\s+name=["']description["'][^>]*>/i, '<meta name="description" content="' + escapeHtml(description.slice(0, 320)) + '">');
    html = html.replace(/<meta\s+name=["']robots["'][^>]*>/i, '<meta name="robots" content="index,follow,max-image-preview:large,max-video-preview:-1">');
    html = html.replace(/<link\s+rel=["']canonical["'][^>]*>/i, '<link rel="canonical" href="' + escapeHtml(canonical) + '">');

    const socialTags = [
      '<meta name="author" content="Casual Jobs Kenya">',
      '<meta property="og:type" content="video.other">',
      '<meta property="og:site_name" content="Casual Jobs Kenya">',
      '<meta property="og:title" content="' + escapeHtml(title) + '">',
      '<meta property="og:description" content="' + escapeHtml(description.slice(0, 320)) + '">',
      '<meta property="og:url" content="' + escapeHtml(canonical) + '">',
      '<meta name="twitter:card" content="summary_large_image">',
      '<meta name="twitter:title" content="' + escapeHtml(title) + '">',
      '<meta name="twitter:description" content="' + escapeHtml(description.slice(0, 320)) + '">'
    ];
    if (thumbnail) {
      socialTags.push('<meta property="og:image" content="' + escapeHtml(thumbnail) + '">');
      socialTags.push('<meta name="twitter:image" content="' + escapeHtml(thumbnail) + '">');
      socialTags.push('<link rel="preload" as="image" href="' + escapeHtml(thumbnail) + '" fetchpriority="high">');
    }
    if (contentUrl) socialTags.push('<meta property="og:video" content="' + escapeHtml(contentUrl) + '">');
    html = html.replace("</head>", socialTags.join("\n  ") + "\n</head>");

    const graph = [
      {
        "@type": "Organization",
        "@id": SITE_URL + "/#organization",
        "name": "Casual Jobs Kenya",
        "url": SITE_URL + "/"
      },
      {
        "@type": "WebPage",
        "@id": canonical + "#webpage",
        "url": canonical,
        "name": title,
        "description": description,
        "inLanguage": "en",
        "isPartOf": { "@id": SITE_URL + "/#website" },
        "breadcrumb": {
          "@type": "BreadcrumbList",
          "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": "Casual Jobs Kenya", "item": SITE_URL + "/" },
            { "@type": "ListItem", "position": 2, "name": "AI Money Classroom", "item": SITE_URL + "/ai-videos/" },
            { "@type": "ListItem", "position": 3, "name": title, "item": canonical }
          ]
        }
      }
    ];
    if (thumbnail) {
      const videoSchema = {
        "@type": "VideoObject",
        "@id": canonical + "#video",
        "name": title,
        "description": description,
        "thumbnailUrl": [thumbnail],
        "url": canonical,
        "mainEntityOfPage": canonical,
        "publisher": { "@id": SITE_URL + "/#organization" },
        "inLanguage": "en"
      };
      if (uploadDate) videoSchema.uploadDate = uploadDate;
      if (contentUrl) videoSchema.contentUrl = contentUrl;
      else if (embedUrl) videoSchema.embedUrl = embedUrl;
      if (video.category) videoSchema.genre = String(video.category);
      graph.push(videoSchema);
    }
    const schemaScript = '<script type="application/ld+json">' + safeJson({
      "@context": "https://schema.org",
      "@graph": graph
    }) + "</script>";
    html = html.replace("</head>", schemaScript + "\n</head>");

    html = html.replace(/<div id=["']watchLoading["'][^>]*>[\s\S]*?<\/div>/i,
      '<div id="watchLoading" class="ai-watch-loading" hidden></div>');
    html = html.replace(/<div id=["']watchLayout["']\s+class=["']ai-watch-layout["']\s+hidden>/i,
      '<div id="watchLayout" class="ai-watch-layout">');
    html = html.replace(/<h1 id=["']watchTitle["']><\/h1>/i,
      '<h1 id="watchTitle">' + escapeHtml(title) + '</h1>');
    html = html.replace(/<div id=["']watchDate["'] class=["']ai-watch-date["']><\/div>/i,
      '<div id="watchDate" class="ai-watch-date">' + (uploadDate ? "Published " + escapeHtml(new Intl.DateTimeFormat("en-KE", { timeZone: "Africa/Nairobi", dateStyle: "long" }).format(new Date(uploadDate))) : "") + '</div>');
    html = html.replace(/<p id=["']watchDescription["'] class=["']ai-watch-description["']><\/p>/i,
      '<p id="watchDescription" class="ai-watch-description">' + escapeHtml(description) + '</p>');

    const videoTag = '<video id="watchPlayer" controls playsinline preload="auto"' +
      (contentUrl ? ' src="' + escapeHtml(contentUrl) + '"' : "") +
      (thumbnail ? ' poster="' + escapeHtml(thumbnail) + '"' : "") +
      (embedUrl ? ' hidden' : "") + '></video>';
    html = html.replace(/<video id=["']watchPlayer["'][^>]*><\/video>/i, videoTag);

    if (embedUrl) {
      html = html.replace(/<iframe id=["']watchYoutubePlayer["'][^>]*hidden><\/iframe>/i,
        '<iframe id="watchYoutubePlayer" src="' + escapeHtml(embedUrl) + '" title="' + escapeHtml(title) + '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>');
    }

    const headers = new Headers({
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=900, stale-while-revalidate=3600",
      "X-Content-Type-Options": "nosniff"
    });
    return new Response(html, { status: 200, headers });
  } catch (error) {
    console.error("AI video watch page rendering failed:", error instanceof Error ? error.message : String(error));
    return new Response("Video page temporarily unavailable", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "60", "Cache-Control": "no-store" }
    });
  }
}
