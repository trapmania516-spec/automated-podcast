import { onRequestCountry } from "./[country].js";
function isCrawler(request) {
  const ua = request.headers.get("User-Agent") || "";
  return /googlebot|bingbot|duckduckbot|baiduspider|yandexbot|slurp|crawler|spider|facebookexternalhit|twitterbot|discordbot|whatsapp|oai-searchbot|chatgpt-user|perplexitybot|perplexity-user|claude-searchbot|claude-user/i.test(ua);
}
export async function onRequest(context) {
  const request = context.request;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", {status:405,headers:{"Allow":"GET, HEAD"}});
  }
  // Serve the real Kenya-first server-rendered landing page to search crawlers at the root URL.
  if (isCrawler(request)) return onRequestCountry(context, "KE");

  let countries = [];
  try {
    const response = await context.env.ASSETS.fetch(new URL("/country-catalog.json", request.url));
    if (response.ok) countries = await response.json();
  } catch (_) {}

  // The root URL always follows the visitor current country. A manually opened /xx/ URL is respected separately.
  const geoCode = String((request.cf && request.cf.country) || request.headers.get("CF-IPCountry") || "").toUpperCase();
  const requestedCode = geoCode || "KE";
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
