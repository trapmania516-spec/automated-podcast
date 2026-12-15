export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (url.hostname.toLowerCase() === "www.casualjobskenya.co.ke") {
    url.hostname = "casualjobskenya.co.ke";
    return new Response(null, {
      status: 301,
      headers: {
        "Location": url.toString(),
        "Cache-Control": "public, max-age=86400"
      }
    });
  }

  // Leave public HTML untouched. Do not inject third-party popunder/video
  // slider code into every page request.
  return context.next();
}
