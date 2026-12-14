const SUPABASE_URL = "https://alsdctyhfabyuuiephlh.supabase.co";
const SUPABASE_KEY = "sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI";
const SITE_URL = "https://casualjobskenya.co.ke";
function esc(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
}
function pct(value,total) { return total ? Math.round(value*1000/total)/10 : 0; }
function tally(rows,field) {
  const map=new Map();
  for(const row of rows) {
    const name=String(row[field]||"Not specified").trim()||"Not specified";
    map.set(name,(map.get(name)||0)+1);
  }
  return Array.from(map.entries()).sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0]));
}
function dateText(value) {
  return new Intl.DateTimeFormat("en-KE",{day:"numeric",month:"long",year:"numeric",timeZone:"Africa/Nairobi"}).format(value);
}
function sourceDomain(value) {
  try { return new URL(String(value || "")).hostname.toLowerCase().replace(/^www\\./,""); }
  catch (_) { return ""; }
}
function sourceBreakdown(rows) {
  const map = new Map();
  for (const row of rows) {
    const host = sourceDomain(row.source_url);
    if (!host) continue;
    const current = map.get(host) || {host,count:0,dated:0};
    current.count += 1;
    if (row.source_posted_at) current.dated += 1;
    map.set(host,current);
  }
  return Array.from(map.values()).sort((a,b)=>b.count-a.count || a.host.localeCompare(b.host));
}
function page(rows) {
  const now=new Date();
  const total=rows.length;
  const withSource=rows.filter(x=>String(x.source_url||"").startsWith("http")).length;
  const withOriginalDate=rows.filter(x=>x.source_posted_at).length;
  const genericLocation=rows.filter(x=>/^kenya$/i.test(String(x.location||"").trim())).length;
  const uniqueLocations=new Set(rows.map(x=>String(x.location||"").trim()).filter(Boolean)).size;
  const allCategories=tally(rows,"category");
  const categories=allCategories.slice(0,12);
  const locations=tally(rows,"location").slice(0,12);
  const sources=sourceBreakdown(rows);
  const sourceRows=sources.slice(0,12).map(x=>'<tr><th scope="row">'+esc(x.host)+'</th><td>'+x.count+'</td><td>'+x.dated+'</td></tr>').join("");
  const categoryRows=categories.map(([name,count])=>'<tr><th scope="row">'+esc(name)+'</th><td>'+count+'</td><td>'+pct(count,total)+'%</td></tr>').join("");
  const locationRows=locations.map(([name,count])=>'<tr><th scope="row">'+esc(name)+'</th><td>'+count+'</td><td>'+pct(count,total)+'%</td></tr>').join("");
  const originalRatio=pct(withOriginalDate,total);
  const sourceRatio=pct(withSource,total);
  const canonical=SITE_URL+"/kenya-job-market-snapshot/";
  const description="A live snapshot of vacancies published on Casual Jobs in Kenya, including role categories, listing locations, and source and original-date coverage.";
  const data={
    "@context":"https://schema.org",
    "@type":"Dataset",
    "name":"Casual Jobs in Kenya — live vacancy inventory snapshot",
    "description":description,
    "url":canonical,
    "creator":{"@type":"Organization","name":"Casual Jobs in Kenya","url":SITE_URL+"/"},
    "dateModified":now.toISOString(),
    "spatialCoverage":{"@type":"Place","name":"Kenya"},
    "temporalCoverage":now.toISOString().slice(0,10),
    "inLanguage":"en-KE",
    "variableMeasured":[
      {"@type":"PropertyValue","name":"Currently published Kenyan vacancies","value":total},
      {"@type":"PropertyValue","name":"Listings with a saved source URL","value":withSource},
      {"@type":"PropertyValue","name":"Listings with an original source publication date","value":withOriginalDate},
      {"@type":"PropertyValue","name":"Distinct location labels in active listings","value":uniqueLocations},
      {"@type":"PropertyValue","name":"Distinct source domains","value":sources.length}
    ],
    "measurementTechnique":"Counts of published, unexpired Kenyan vacancy rows in the Casual Jobs production database; source domains are extracted from saved source URLs."
  };
  return '<!doctype html><html lang="en-KE"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta name="robots" content="index,follow,max-image-preview:large"><meta name="description" content="'+esc(description)+'">'+
    '<link rel="canonical" href="'+canonical+'"><meta property="og:type" content="article"><meta property="og:site_name" content="Casual Jobs in Kenya"><meta property="og:locale" content="en_KE">'+
    '<meta property="og:title" content="Kenya Job Market Snapshot | Casual Jobs"><meta property="og:description" content="'+esc(description)+'"><meta property="og:url" content="'+canonical+'">'+
    '<title>Kenya Job Market Snapshot | Casual Jobs</title><script type="application/ld+json">'+JSON.stringify(data).replace(/</g,"\\u003c")+'</script>'+
    '<style>*{box-sizing:border-box}body{margin:0;background:#f7f9f6;color:#172d22;font:16px/1.65 Arial,Helvetica,sans-serif}a{color:#285c39}.header{background:#fff;border-bottom:1px solid #e5e9e2}.header-inner{max-width:1080px;margin:auto;padding:17px 22px;display:flex;justify-content:space-between;gap:16px}.brand{font-weight:800;text-decoration:none;color:#172d22}main{max-width:1080px;margin:34px auto;padding:0 22px 75px}.crumb{font-size:13px;color:#647267}.hero{background:#172d22;color:#fff;border-radius:20px;padding:34px;margin:18px 0 24px}.eyebrow{font-size:12px;letter-spacing:1.4px;font-weight:800;color:#c5dfae}.hero h1{font-size:clamp(32px,5vw,46px);line-height:1.1;margin:10px 0}.hero p{color:#e3eadf;margin:0;max-width:800px}.updated{font-size:13px;color:#c5dfae;margin-top:14px}.metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.metric{background:#fff;border:1px solid #e1e9df;border-radius:14px;padding:17px}.metric strong{display:block;font-size:29px;line-height:1.15;color:#1d432a}.metric span{display:block;color:#657268;font-size:12px;margin-top:5px}.section{background:#fff;border:1px solid #e2e9df;border-radius:16px;padding:22px;margin-top:20px}.section h2{margin:0 0 8px;font-size:22px}.section>p{color:#5d6c61;margin:0 0 15px}.split{display:grid;grid-template-columns:1fr 1fr;gap:18px}.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;border-bottom:1px solid #edf0eb;padding:10px 8px}td:last-child,th:last-child{text-align:right}.coverage{display:grid;grid-template-columns:1fr 1fr;gap:12px}.coverage article{padding:15px;border-radius:12px;background:#f4f7f1}.coverage strong{font-size:23px;display:block}.coverage span{font-size:13px;color:#617064}.bar{height:9px;background:#e5ebe1;border-radius:99px;overflow:hidden;margin-top:9px}.bar i{display:block;height:100%;background:#72a64b;border-radius:99px}.caveat{background:#fff8e8;border-left:4px solid #c79a35;padding:16px 18px;border-radius:8px;color:#5d4b25;margin-top:18px}.links{display:flex;flex-wrap:wrap;gap:9px;margin-top:20px}.links a{display:inline-block;text-decoration:none;background:#edf4e9;color:#315b3b;padding:9px 13px;border-radius:30px;font-weight:700;font-size:13px}footer{text-align:center;color:#77837a;font-size:13px;padding:20px}@media(max-width:750px){.metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.split{grid-template-columns:1fr}.coverage{grid-template-columns:1fr}main{padding:0 14px 50px}.hero{padding:25px 19px}}@media(max-width:420px){.metric strong{font-size:24px}}</style></head><body>'+
    '<header class="header"><div class="header-inner"><a class="brand" href="/">Casual Jobs in Kenya</a><a href="/ke/">Browse Kenya jobs →</a></div></header>'+
    '<main><nav class="crumb"><a href="/">Home</a> › <a href="/ke/">Jobs in Kenya</a> › Live job-market snapshot</nav>'+
    '<section class="hero"><div class="eyebrow">FIRST-PARTY PLATFORM DATA · KENYA</div><h1>Kenya job market snapshot</h1><p>A dated snapshot of Kenyan vacancies currently published on Casual Jobs. These figures describe this website’s live inventory, not every job or employer in Kenya.</p><div class="updated">Updated '+esc(dateText(now))+' · '+esc(now.toLocaleTimeString("en-KE",{hour:"2-digit",minute:"2-digit",timeZone:"Africa/Nairobi"}))+' East Africa Time</div></section>'+
    '<section class="metrics" aria-label="Live vacancy metrics">'+
    '<article class="metric"><strong>'+total+'</strong><span>Published Kenyan vacancies</span></article>'+
    '<article class="metric"><strong>'+allCategories.length+'</strong><span>Distinct category labels</span></article>'+
    '<article class="metric"><strong>'+uniqueLocations+'</strong><span>Distinct location labels</span></article>'+
    '<article class="metric"><strong>'+withSource+'</strong><span>Listings with a saved source URL</span></article>'+
    '<article class="metric"><strong>'+sources.length+'</strong><span>Distinct source domains</span></article>'+
    '</section>'+
    '<section class="section"><h2>Source and date coverage</h2><p>Source transparency is shown separately from job volume. An original source date is only displayed when a date was captured from the source record.</p>'+
    '<div class="coverage"><article><strong>'+withSource+' / '+total+' ('+sourceRatio+'%)</strong><span>Published listings with a saved source URL</span><div class="bar"><i style="width:'+sourceRatio+'%"></i></div></article>'+
    '<article><strong>'+withOriginalDate+' / '+total+' ('+originalRatio+'%)</strong><span>Published listings with an original source publication date</span><div class="bar"><i style="width:'+originalRatio+'%"></i></div></article></div>'+
    '<div class="caveat">'+genericLocation+' of '+total+' listings ('+pct(genericLocation,total)+'%) currently use the broad location label “Kenya” rather than a specific town or county. Check the individual advert for the confirmed work location; recruiter office locations may not be job locations.</div></section>'+
    '<div class="split"><section class="section"><h2>Most common job categories</h2><p>Counts use the category label saved on each currently published listing.</p><div class="table-wrap"><table><thead><tr><th>Category</th><th>Jobs</th><th>Share</th></tr></thead><tbody>'+categoryRows+'</tbody></table></div></section>'+
    '<section class="section"><h2>Locations appearing in listings</h2><p>Location labels are shown as stored. “Kenya” means the source did not provide a more specific location in the current record.</p><div class="table-wrap"><table><thead><tr><th>Location label</th><th>Jobs</th><th>Share</th></tr></thead><tbody>'+locationRows+'</tbody></table></div></section></div>'+
    '<section class="section"><h2>Source domains used for vacancy records</h2><p>These domains are extracted from saved source URLs. A source domain is the publisher or page host captured for the vacancy; it is not automatically the hiring employer. “Original dates” counts rows with an original publication date saved from that source.</p><div class="table-wrap"><table><thead><tr><th>Source domain</th><th>Listings</th><th>With original date</th></tr></thead><tbody>'+sourceRows+'</tbody></table></div><p class="note">Some live listings are manually managed and do not have a public source URL. Those records are not included in this source-domain table.</p></section>'+
    '<section class="section"><h2>How to use this snapshot</h2><p>Job seekers can use these figures to see which types of vacancies currently appear on this site. Employers and recruiters can see the site’s inventory mix. For the role itself, rely on each vacancy’s source, location, experience requirements, working terms and dates.</p>'+
    '<p>The inventory changes when new listings are published, source checks close vacancies, or closing dates pass. A listing’s “Added to Casual Jobs” date is different from the original publication date.</p></section>'+
    '<nav class="links" aria-label="Kenya job search pages"><a href="/entry-level-jobs-kenya/">Entry-level jobs</a><a href="/warehouse-jobs-kenya/">Warehouse jobs</a><a href="/supermarket-jobs-kenya/">Supermarket jobs</a><a href="/casual-jobs-in-kenya/">Casual and flexible jobs</a><a href="/how-we-verify-jobs/">How jobs are verified</a></nav>'+
    '</main><footer>Casual Jobs in Kenya · This is the platform’s vacancy inventory snapshot, not a national labour-market survey.</footer></body></html>';
}
export async function onRequest(context) {
  if (context.request.method !== "GET" && context.request.method !== "HEAD") return new Response("Method not allowed",{status:405,headers:{"Allow":"GET, HEAD"}});
  const url=new URL(SUPABASE_URL+"/rest/v1/jobs");
  url.search=new URLSearchParams({
    select:"id,title,company,advertiser,listing_owner_type,source_verified,source_url,source_posted_at,location,region,category,status,expires_at,created_at",
    status:"eq.published",country_code:"eq.KE",expires_at:"gt."+new Date().toISOString(),
    order:"last_refreshed_at.desc.nullslast,created_at.desc",limit:"1000"
  }).toString();
  try{
    const response=await fetch(url.toString(),{headers:{"apikey":SUPABASE_KEY,"Accept":"application/json"}});
    if(!response.ok) throw new Error("Could not load current Kenya vacancy data");
    const rows=await response.json();
    return new Response(page(Array.isArray(rows)?rows:[]),{status:200,headers:{
      "Content-Type":"text/html; charset=utf-8","Cache-Control":"public, max-age=300, s-maxage=900",
      "X-Content-Type-Options":"nosniff","Vary":"Accept-Encoding"
    }});
  }catch(_){
    return new Response('<!doctype html><html lang="en-KE"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Snapshot temporarily unavailable</title></head><body><main><h1>Kenya vacancy snapshot temporarily unavailable</h1><p>Please return to the <a href="/ke/">Kenya jobs page</a>.</p></main></body></html>',{status:503,headers:{"Content-Type":"text/html; charset=utf-8","Retry-After":"60","Cache-Control":"no-store"}});
  }
}