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
  if (context.request.method !== "GET" || response.status !== 200) return response;

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("text/html")) return response;

  const html = await response.clone().text();
  if (!/<\/body\s*>/i.test(html)) return response;

  // Each HilltopAds zone has its own marker so one zone cannot suppress another.
  const adSnippets = [];

  if (!html.includes("hilltopads-zone-7729601")) {
    // Zone 7729601: MultiTag Video Slider (Video Slider + Popunder).
    adSnippets.push(`<!-- hilltopads-zone-7729601 -->
<script>
(function(nchkrtk){
var d = document,
    s = d.createElement('script'),
    l = d.currentScript || d.scripts[d.scripts.length - 1];
s.settings = nchkrtk || {};
s.src = "//quarrelsomebitter.com/bSXKV.sKdyGOlK0xYMW/cg/deNm/9dujZvUQlzkgPuTec/3-Mkj/k-2QMODykxtINRzUcpyBO/TqYexzM/wG";
s.async = true;
s.referrerPolicy = 'no-referrer-when-downgrade';
l.parentNode.insertBefore(s, l);
})({})
</script>`);
  }

  if (!html.includes("hilltopads-zone-7729713")) {
    // Zone 7729713: MultiTag Banner 300x100 (mobile only; Banner + Popup).
    adSnippets.push(`<!-- hilltopads-zone-7729713 -->
<script>
(function(kgban){
var d = document,
    s = d.createElement('script'),
    l = d.currentScript || d.scripts[d.scripts.length - 1];
s.settings = kgban || {};
s.src = "//quarrelsomebitter.com/bgXxVxs.d/Gulw0uY/Wgcn/MeQmj9ouxZ-UFljkAPqTTc/3CMdjskZ3BMCTKMutoNVzjcBysOPTXc_xNNBwb";
s.async = true;
s.referrerPolicy = 'no-referrer-when-downgrade';
l.parentNode.insertBefore(s, l);
})({})
</script>`);
  }

  if (!adSnippets.length) return response;

  const updatedHtml = html.replace(/<\/body\s*>/i, adSnippets.join("\n") + "\n</body>");
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  headers.delete("content-encoding");
  headers.delete("etag");
  headers.delete("content-md5");

  return new Response(updatedHtml, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}
