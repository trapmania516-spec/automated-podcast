const GA4_MEASUREMENT_ID = "G-HX0N89JC25";
const GA4_PUBLIC_TAG = `
<script data-casual-ga4="true">
(function () {
  var userAgent = navigator.userAgent || "";
  // Do not record synthetic browser audits or automated browser sessions as visitors.
  if (navigator.webdriver === true || /HeadlessChrome|Lighthouse|PageSpeed|GTmetrix|Pingdom/i.test(userAgent)) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  window.gtag("js", new Date());
  // The root URL immediately geo-redirects human visitors to /xx/, so record
  // the destination page view only and avoid counting the redirecting shell.
  window.gtag("config", GA4_MEASUREMENT_ID, {
    send_page_view: window.location.pathname !== "/"
  });
  var tag = document.createElement("script");
  tag.async = true;
  tag.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(GA4_MEASUREMENT_ID);
  document.head.appendChild(tag);
})();
</script>`;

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

  const response = await context.next();
  const pathname = url.pathname.toLowerCase();
  const userAgent = context.request.headers.get("user-agent") || "";
  const contentType = response.headers.get("content-type") || "";

  // Keep the private admin area and non-HTML assets out of public analytics.
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return response;
  if (response.status !== 200 || !contentType.toLowerCase().includes("text/html")) return response;

  // Avoid logging known crawlers, Lighthouse, PageSpeed and headless audit runs.
  if (/\b(?:bot|crawler|spider|slurp|headlesschrome|lighthouse|pagespeed|gtmetrix|pingdom)\b/i.test(userAgent)) return response;

  // One centrally managed first-party GA4 tag across all public HTML pages.
  // No inaccessible GTM container or unknown third-party tags are loaded.
  return new HTMLRewriter()
    .on("head", {
      element(element) {
        element.append(GA4_PUBLIC_TAG, { html: true });
      }
    })
    .transform(response);
}
