const SITE_URL = "https://casualjobskenya.co.ke";
const PEXELS_HOST = "images.pexels.com";
const PHOTO_PATH = /^\/photos\/[0-9]+\/pexels-photo-[0-9]+\.(?:jpe?g|webp|png)$/i;
const ALLOWED_QUERY = new Set(["auto", "cs", "w", "q", "fit"]);

function imageError(status, message) {
  return new Response(message, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

export async function onRequest(context) {
  if (context.request.method !== "GET" && context.request.method !== "HEAD") {
    return new Response("Method not allowed", {
      status: 405,
      headers: { "Allow": "GET, HEAD", "Cache-Control": "no-store" }
    });
  }

  const requestUrl = new URL(context.request.url);
  const source = requestUrl.searchParams.get("src") || "";
  let sourceUrl;

  try {
    sourceUrl = new URL(source.startsWith("/") ? "https://" + PEXELS_HOST + source : source);
  } catch (_) {
    return imageError(400, "Invalid image source.");
  }

  if (sourceUrl.protocol !== "https:" || sourceUrl.hostname !== PEXELS_HOST || sourceUrl.port || !PHOTO_PATH.test(sourceUrl.pathname)) {
    return imageError(400, "Only approved Pexels photo paths can be proxied.");
  }

  const safeQuery = new URLSearchParams();
  for (const [key, value] of sourceUrl.searchParams.entries()) {
    if (ALLOWED_QUERY.has(key)) safeQuery.set(key, value);
  }
  if (!safeQuery.has("auto")) safeQuery.set("auto", "compress");
  if (!safeQuery.has("cs")) safeQuery.set("cs", "tinysrgb");
  if (!safeQuery.has("w")) safeQuery.set("w", "640");
  if (!safeQuery.has("q")) safeQuery.set("q", "75");

  const upstreamUrl = "https://" + PEXELS_HOST + sourceUrl.pathname + "?" + safeQuery.toString();

  try {
    const upstream = await fetch(upstreamUrl, {
      method: context.request.method,
      headers: {
        "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        "Referer": "https://www.pexels.com/"
      },
      // Pexels may issue an image CDN redirect. Follow it, then validate the
      // final host before forwarding any bytes to the visitor.
      redirect: "follow"
    });
    const finalUrl = upstream.url ? new URL(upstream.url) : new URL(upstreamUrl);
    if (finalUrl.protocol !== "https:" || finalUrl.hostname !== PEXELS_HOST) {
      return imageError(502, "The image provider redirected to an unapproved host.");
    }
    if (!upstream.ok) {
      return imageError(upstream.status === 404 ? 404 : 502, "The image is temporarily unavailable.");
    }

    const contentType = upstream.headers.get("content-type") || "";
    if (!contentType.toLowerCase().startsWith("image/")) {
      return imageError(502, "The image provider returned a non-image response.");
    }

    const headers = new Headers();
    headers.set("Content-Type", contentType);
    headers.set("Cache-Control", "public, max-age=2592000, s-maxage=2592000, immutable");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Cross-Origin-Resource-Policy", "same-origin");
    const etag = upstream.headers.get("etag");
    if (etag) headers.set("ETag", etag);
    const modified = upstream.headers.get("last-modified");
    if (modified) headers.set("Last-Modified", modified);

    return new Response(context.request.method === "HEAD" ? null : upstream.body, {
      status: 200,
      headers
    });
  } catch (_) {
    return imageError(502, "The image provider could not be reached.");
  }
}
