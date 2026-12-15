export async function onRequest(context) {
  if (context.request.method !== "GET" && context.request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { "Allow": "GET, HEAD" } });
  }
  const assetUrl = new URL("/ai-videos/watch/index.html", context.request.url);
  const response = await context.env.ASSETS.fetch(assetUrl);
  if (!response.ok) return response;
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "public, max-age=300, s-maxage=900");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
