function isCrawler(request) {
  const ua = request.headers.get("User-Agent") || "";
  return /googlebot|bingbot|duckduckbot|baiduspider|yandexbot|slurp|crawler|spider|facebookexternalhit|twitterbot|discordbot|whatsapp/i.test(ua);
}
function cookieValue(request, name) {
  const raw = request.headers.get("Cookie") || "";
  const item = raw.split(";").map(x => x.trim()).find(x => x.startsWith(name + "="));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : "";
}
export async function onRequest(context) {
  const request = context.request;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", {status:405,headers:{"Allow":"GET, HEAD"}});
  }
  if (isCrawler(request)) return context.env.ASSETS.fetch(request);

  let countries = [];
  try {
    const response = await context.env.ASSETS.fetch(new URL("/country-catalog.json", request.url));
    if (response.ok) countries = await response.json();
  } catch (_) {}

  const cookieCode = cookieValue(request, "cj_country").toUpperCase();
  const geoCode = String((request.cf && request.cf.country) || request.headers.get("CF-IPCountry") || "").toUpperCase();
  const requestedCode = cookieCode || geoCode || "KE";
  const country = countries.find(item => item.code === requestedCode) || countries.find(item => item.code === "KE");
  const code = country ? country.code.toLowerCase() : "ke";
  const target = new URL("/" + code + "/", request.url);
  return new Response(null, {
    status: 302,
    headers: {
      "Location": target.toString(),
      "Cache-Control": "private, no-store, max-age=0",
      "Vary": "CF-IPCountry, User-Agent, Cookie"
    }
  });
}
