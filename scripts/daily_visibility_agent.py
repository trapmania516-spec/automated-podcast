#!/usr/bin/env python3
"""Daily read-only SEO, indexing, keyword and directory monitor."""
import csv,json,os,re,time,urllib.error,urllib.parse,urllib.request,xml.etree.ElementTree as ET
from collections import Counter
from concurrent.futures import ThreadPoolExecutor,as_completed
from datetime import date,datetime,timedelta,timezone
from html.parser import HTMLParser
from pathlib import Path

BASE="https://casualjobskenya.co.ke"
UA="CasualJobsKenya-VisibilityMonitor/1.0 (+https://casualjobskenya.co.ke/)"
OUT=Path("visibility-report"); OUT.mkdir(exist_ok=True)
SEO=json.loads(Path("config/seo-keyword-map.json").read_text())
DIRS=json.loads(Path("config/directory-targets.json").read_text()).get("targets",[])
CORE=["/","/jobs/","/ke/","/us/","/jobs-in-nairobi/","/casual-jobs-in-kenya/","/entry-level-jobs-kenya/","/no-experience-jobs-kenya/","/delivery-driver-jobs-kenya/","/domestic-jobs-kenya/","/hospitality-jobs-kenya/","/supermarket-jobs-kenya/","/warehouse-jobs-kenya/","/how-to-check-job-adverts-kenya/","/how-we-verify-jobs/","/kenya-job-market-snapshot/","/ai-videos/","/ai-videos/learning-guide/"]

def get(url,data=None,headers=None,timeout=20,limit=3000000):
    h={"User-Agent":UA,"Accept":"text/html,application/xml,application/json,*/*"}
    if headers: h.update(headers)
    req=urllib.request.Request(url,data=data,headers=h)
    with urllib.request.urlopen(req,timeout=timeout) as r:
        body=r.read(limit+1)
        if len(body)>limit: raise RuntimeError("response exceeded safe size limit")
        return r.status,r.geturl(),r.headers.get("Content-Type",""),body

def is_local(url):
    p,b=urllib.parse.urlparse(url),urllib.parse.urlparse(BASE)
    return p.scheme=="https" and p.netloc.lower()==b.netloc.lower()

def sitemap(url,seen=None,urls=None):
    seen,urls=seen or set(),urls or []
    if url in seen or len(seen)>30 or len(urls)>=5000: return urls
    seen.add(url)
    try:
        _,_,_,body=get(url,timeout=30,limit=12000000)
        root=ET.fromstring(body); kind=root.tag.rsplit("}",1)[-1].lower()
        if kind=="sitemapindex":
            for node in root:
                loc=next((c.text for c in node if c.tag.rsplit("}",1)[-1].lower()=="loc"),None)
                if loc: sitemap(loc.strip(),seen,urls)
        elif kind=="urlset":
            for node in root:
                loc=next((c.text for c in node if c.tag.rsplit("}",1)[-1].lower()=="loc"),None)
                if loc and is_local(loc.strip()): urls.append(loc.strip())
                if len(urls)>=5000: break
    except Exception as e: print("Sitemap warning",url,str(e)[:140])
    return urls

class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.title=[]; self.h1=[]; self.text=[]; self.ld=[]; self.links=[]
        self.desc=self.robots=self.canonical=""; self.cap=None; self.buf=[]; self.ignored=0
    def handle_starttag(self,tag,attrs):
        a=dict(attrs); tag=tag.lower()
        if tag in ("script","style","noscript","svg"): self.ignored+=1
        if tag=="title": self.cap="title"
        elif tag=="h1": self.cap="h1"; self.h1.append([])
        elif tag=="meta":
            n=(a.get("name") or "").lower(); c=(a.get("content") or "").strip()
            if n=="description": self.desc=c
            if n=="robots": self.robots=c
        elif tag=="link" and "canonical" in (a.get("rel") or "").lower().split(): self.canonical=(a.get("href") or "").strip()
        elif tag=="script" and (a.get("type") or "").lower()=="application/ld+json": self.cap="ld"; self.buf=[]
        elif tag=="a" and a.get("href"): self.links.append(a["href"])
    def handle_endtag(self,tag):
        tag=tag.lower()
        if tag in ("script","style","noscript","svg"): self.ignored=max(0,self.ignored-1)
        if tag=="title" and self.cap=="title": self.cap=None
        elif tag=="h1" and self.cap=="h1": self.cap=None
        elif tag=="script" and self.cap=="ld": self.ld.append("".join(self.buf)); self.buf=[]; self.cap=None
    def handle_data(self,data):
        x=" ".join(data.split())
        if self.cap=="title": self.title.append(x)
        elif self.cap=="h1" and self.h1: self.h1[-1].append(x)
        elif self.cap=="ld": self.buf.append(data)
        if x and not self.ignored: self.text.append(x)
    def result(self):
        invalid=0
        for x in self.ld:
            try: json.loads(x)
            except Exception: invalid+=1
        return {"title":" ".join(" ".join(self.title).split()),"description":self.desc,"robots":self.robots,"canonical":self.canonical,
                "h1":[" ".join(" ".join(x).split()) for x in self.h1],"word_count":len(" ".join(self.text).split()),
                "jsonld_count":len(self.ld),"jsonld_invalid":invalid,
                "internal_links":sum(x.startswith("/") or urllib.parse.urlparse(x).netloc.lower()==urllib.parse.urlparse(BASE).netloc.lower() for x in self.links)}

def audit(url):
    row={"url":url,"status":0,"issues":[],"error":""}
    try:
        page_path=urllib.parse.urlparse(url).path or "/"
        # The homepage is geo-personalized for visitors. Googlebot gets the Kenya-first
        # server-rendered response through the edge middleware, so test it as a crawler.
        request_headers={"User-Agent":"Googlebot"} if page_path=="/" else None
        status,final,ctype,body=get(url,headers=request_headers)
        row.update({"status":status,"final_url":final,"content_type":ctype})
        if "html" not in ctype.lower(): row["issues"].append("non_html_sitemap_url"); return row
        p=Page(); p.feed(body.decode("utf-8",errors="replace")); row.update(p.result())
        row["title_length"]=len(row["title"]); row["description_length"]=len(row["description"]); row["h1_count"]=len(row["h1"])
        if status>=400: row["issues"].append("http_error")
        if not row["title"]: row["issues"].append("missing_title")
        elif not 25<=row["title_length"]<=70: row["issues"].append("title_length_review")
        if not row["description"]: row["issues"].append("missing_description")
        elif not 70<=row["description_length"]<=170: row["issues"].append("description_length_review")
        if not row["canonical"]: row["issues"].append("missing_canonical")
        elif not is_local(row["canonical"]): row["issues"].append("external_or_insecure_canonical")
        else:
            canonical_path=urllib.parse.urlparse(row["canonical"]).path.rstrip("/") or "/"
            requested_path=urllib.parse.urlparse(url).path.rstrip("/") or "/"
            # Root is a geo-personalized entry point; crawlers receive /ke/ as canonical.
            expected_root_canonical=(requested_path=="/" and canonical_path=="/ke")
            if canonical_path!=requested_path and not expected_root_canonical:
                row["issues"].append("canonical_mismatch")
            elif requested_path=="/" and not expected_root_canonical:
                row["issues"].append("root_geo_canonical_mismatch")
        if "noindex" in row["robots"].lower(): row["issues"].append("noindex_url_in_sitemap")
        if row["h1_count"]==0: row["issues"].append("missing_h1")
        elif row["h1_count"]>1: row["issues"].append("multiple_h1")
        if row["jsonld_invalid"]: row["issues"].append("invalid_jsonld")
        path=urllib.parse.urlparse(url).path
        job=bool(re.fullmatch(r"/jobs/[0-9a-f-]{36}/?",path,re.I)); country=bool(re.fullmatch(r"/[a-z]{2}/?",path,re.I))
        if path not in ("/","/jobs/") and not job and not country and row["word_count"]<100: row["issues"].append("thin_editorial_copy_review")
    except urllib.error.HTTPError as e:
        row.update({"status":e.code,"final_url":e.geturl(),"error":str(e)[:140]}); row["issues"].append("http_error")
    except Exception as e: row["error"]=str(e)[:140]; row["issues"].append("fetch_error")
    return row

def suggest(engine,seed):
    try:
        if engine=="Google": url="https://suggestqueries.google.com/complete/search?"+urllib.parse.urlencode({"client":"firefox","hl":"en","gl":"ke","q":seed})
        else: url="https://api.bing.com/osjson.aspx?"+urllib.parse.urlencode({"query":seed})
        _,_,_,body=get(url,timeout=12,limit=500000); data=json.loads(body.decode())
        return [{"seed":seed,"keyword":str(x),"source":engine+" autosuggest","volume":"not supplied"} for x in (data[1] if len(data)>1 else [])]
    except Exception: return []

def gsc_call(token,prop,payload):
    url="https://www.googleapis.com/webmasters/v3/sites/"+urllib.parse.quote(prop,safe="")+"/searchAnalytics/query"
    req=urllib.request.Request(url,data=json.dumps(payload).encode(),headers={"Authorization":"Bearer "+token,"Content-Type":"application/json"},method="POST")
    with urllib.request.urlopen(req,timeout=35) as r: return json.loads(r.read().decode())

def google_data(urls):
    raw=os.getenv("GSC_SERVICE_ACCOUNT_JSON","").strip(); prop=os.getenv("GSC_SITE_URL","sc-domain:casualjobskenya.co.ke")
    if not raw: return {"status":"not_configured","note":"Set GSC_SERVICE_ACCOUNT_JSON and GSC_SITE_URL after granting a read-only service account access."}
    try:
        from google.oauth2 import service_account
        from google.auth.transport.requests import Request
        c=service_account.Credentials.from_service_account_info(json.loads(raw),scopes=["https://www.googleapis.com/auth/webmasters.readonly"]); c.refresh(Request())
        end=date.today()-timedelta(days=3); start=end-timedelta(days=27)
        common={"startDate":start.isoformat(),"endDate":end.isoformat(),"dataState":"final"}
        out={"status":"connected","period":{"start":common["startDate"],"end":common["endDate"]}}
        for d,k in (("query","queries"),("page","pages")): out[k]=gsc_call(c.token,prop,{**common,"dimensions":[d],"rowLimit":1000}).get("rows",[])
        out["totals"]=(gsc_call(c.token,prop,{**common,"rowLimit":1}).get("rows") or [{}])[0]
        priority=[BASE+p for p in CORE if BASE+p in urls]
        jobs=[u for u in urls if re.fullmatch(r"https://casualjobskenya\.co\.ke/jobs/[0-9a-f-]{36}/?",u,re.I)]
        offset=date.today().timetuple().tm_yday%max(1,len(jobs)); rotating=[jobs[(offset+i)%len(jobs)] for i in range(min(12,len(jobs)))] if jobs else []
        inspections=[]
        for target in list(dict.fromkeys(priority+rotating))[:30]:
            try:
                req=urllib.request.Request("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect",
                    data=json.dumps({"inspectionUrl":target,"siteUrl":prop,"languageCode":"en"}).encode(),
                    headers={"Authorization":"Bearer "+c.token,"Content-Type":"application/json"},method="POST")
                with urllib.request.urlopen(req,timeout=25) as r: idx=json.loads(r.read().decode()).get("inspectionResult",{}).get("indexStatusResult",{})
                inspections.append({"url":target,"verdict":idx.get("verdict",""),"coverageState":idx.get("coverageState",""),"indexingState":idx.get("indexingState",""),"pageFetchState":idx.get("pageFetchState",""),"robotsTxtState":idx.get("robotsTxtState",""),"googleCanonical":idx.get("googleCanonical",""),"userCanonical":idx.get("userCanonical",""),"lastCrawlTime":idx.get("lastCrawlTime","")})
            except Exception as e: inspections.append({"url":target,"error":str(e)[:140]})
            time.sleep(.15)
        out["url_inspections"]=inspections
        return out
    except Exception as e: return {"status":"configured_but_failed","error":str(e)[:180]}

def bing_call(method,key,site=None):
    q={"apikey":key}
    if site: q["siteUrl"]=site
    url="https://ssl.bing.com/webmaster/api.svc/json/"+method+"?"+urllib.parse.urlencode(q)
    _,_,_,body=get(url,timeout=30,limit=4000000)
    return json.loads(body.decode("utf-8",errors="replace"))

def bing_data():
    key=os.getenv("BING_WEBMASTER_API_KEY","").strip()
    if not key: return {"status":"not_configured","note":"Set BING_WEBMASTER_API_KEY after site verification and API key generation."}
    out={"status":"connected","site":BASE+"/"}
    for method in ("GetUserSites","GetRankAndTrafficStats","GetQueryStats","GetPageStats","GetCrawlStats","GetFeeds"):
        try: out[method]=bing_call(method,key,None if method=="GetUserSites" else BASE+"/")
        except Exception as e: out[method+"_error"]=str(e)[:140]
    return out

def page_terms(url):
    path=urllib.parse.urlparse(url).path or "/"; m=SEO.get("pageTargets",{})
    if path in m: return m[path]
    c=re.fullmatch(r"/([a-z]{2})/",path,re.I)
    if c:
        names={}
        try: names={str(x["code"]).lower():str(x["name"]) for x in json.loads(Path("country-catalog.json").read_text())}
        except Exception: pass
        name=names.get(c.group(1).lower())
        if name: name={"United States":"USA","United Kingdom":"UK"}.get(name,name); return ["jobs in "+name,"job vacancies in "+name]
    return []

def write_csv(name,rows,fields):
    with (OUT/name).open("w",newline="",encoding="utf-8") as f:
        w=csv.DictWriter(f,fieldnames=fields,extrasaction="ignore"); w.writeheader()
        for r in rows: w.writerow(r)

def main():
    started=datetime.now(timezone.utc).isoformat(timespec="seconds")
    urls=[]
    for s in (BASE+"/sitemap.xml",BASE+"/video-sitemap.xml"): urls.extend(sitemap(s))
    urls=sorted(set(urls+[BASE+p for p in CORE]))[:5000]
    rows=[]
    with ThreadPoolExecutor(max_workers=10) as pool:
        for f in as_completed([pool.submit(audit,u) for u in urls]): rows.append(f.result())
    rows.sort(key=lambda x:x["url"])
    # Job detail pages legitimately repeat role titles across different vacancy IDs;
    # video watch pages can reuse a source title. Check duplicate metadata only on
    # indexable landing/editorial pages, not individual vacancy or video records.
    def duplicate_check_page(row):
        path=urllib.parse.urlparse(row["url"]).path or "/"
        if path=="/": return False  # geo-personalized entry URL canonicalizes to /ke/
        if re.fullmatch(r"/jobs/[0-9a-f-]{36}/?",path,re.I): return False
        if path.startswith("/ai-videos/watch/"): return False
        return True
    duplicate_pages=[x for x in rows if duplicate_check_page(x)]
    tc=Counter(x.get("title","").casefold() for x in duplicate_pages if x.get("title")); dc=Counter(x.get("description","").casefold() for x in duplicate_pages if x.get("description"))
    dup=[x for x,n in tc.items() if n>1]; dupd=[x for x,n in dc.items() if n>1]
    issues=Counter(i for r in rows for i in r.get("issues",[]))
    coverage=[]
    for r in rows:
        for term in page_terms(r["url"]): coverage.append({"url":r["url"],"target_keyword":term,"in_title":term.casefold() in r.get("title","").casefold(),"in_description":term.casefold() in r.get("description","").casefold(),"in_h1":term.casefold() in " ".join(r.get("h1",[])).casefold(),"word_count":r.get("word_count","")})
    keywords=[]
    for seed in SEO.get("keywordSeeds",[]):
        keywords.extend(suggest("Google",seed)); keywords.extend(suggest("Bing",seed)); time.sleep(.05)
    gsc=google_data(urls); bing=bing_data()
    dirs=[]
    for d in DIRS:
        x=dict(d)
        for field in ("submission_url","directory_url"):
            try:
                status,final,_,_=get(x[field],timeout=15,limit=700000); x[field+"_http_status"]=status; x[field+"_final_url"]=final
            except urllib.error.HTTPError as e: x[field+"_http_status"]=e.code; x[field+"_final_url"]=e.geturl()
            except Exception as e: x[field+"_error"]=str(e)[:120]
        dirs.append(x)
    critical=[r for r in rows if any(i in r.get("issues",[]) for i in ("http_error","fetch_error","noindex_url_in_sitemap","external_or_insecure_canonical","canonical_mismatch","root_geo_canonical_mismatch"))]
    summary={"run_at_utc":started,"urls_audited":len(rows),"critical_issues":len(critical),"issue_counts":dict(issues),"duplicate_titles":len(dup),"duplicate_descriptions":len(dupd),"keyword_suggestions":len(keywords),"google_search_console":gsc.get("status"),"bing_webmaster":bing.get("status")}
    write_csv("page-audit.csv",rows,["url","status","final_url","title","title_length","description","description_length","canonical","robots","h1_count","h1","word_count","internal_links","jsonld_count","jsonld_invalid","issues","error"])
    write_csv("keyword-suggestions.csv",keywords,["seed","keyword","source","volume"])
    write_csv("keyword-target-coverage.csv",coverage,["url","target_keyword","in_title","in_description","in_h1","word_count"])
    if gsc.get("queries") is not None:
        write_csv("google-search-queries.csv",gsc["queries"],["keys","clicks","impressions","ctr","position"])
        write_csv("google-search-pages.csv",gsc.get("pages",[]),["keys","clicks","impressions","ctr","position"])
        write_csv("google-url-inspections.csv",gsc.get("url_inspections",[]),["url","verdict","coverageState","indexingState","pageFetchState","robotsTxtState","googleCanonical","userCanonical","lastCrawlTime","error"])
    for name,obj in (("google-search-console.json",gsc),("bing-webmaster.json",bing),("directory-status.json",dirs),("summary.json",summary)):
        (OUT/name).write_text(json.dumps(obj,indent=2),encoding="utf-8")
    lines=["# Casual Jobs Kenya — Daily Visibility Report","","Run: "+started,"",
        "- URLs audited: **"+str(len(rows))+"**","- Critical technical issues: **"+str(len(critical))+"**",
        "- Duplicate titles: **"+str(len(dup))+"**","- Duplicate descriptions: **"+str(len(dupd))+"**",
        "- Autocomplete suggestions: **"+str(len(keywords))+"**","","## Search connections","",
        "- Google Search Console API: **"+str(gsc.get("status"))+"**","- Bing Webmaster API: **"+str(bing.get("status"))+"**","","## Technical issue counts",""]
    lines.extend("- "+k.replace("_"," ")+": **"+str(v)+"**" for k,v in sorted(issues.items()))
    lines.extend(["","## Critical URLs",""])
    lines.extend("- "+r["url"]+" — "+", ".join(r.get("issues",[])) for r in critical[:80])
    if not critical: lines.append("No critical HTTP, canonical, sitemap/noindex or fetch issue found.")
    lines.extend(["","## Duplicate titles",""]); lines.extend("- "+x[:180] for x in dup[:40])
    lines.extend(["","## Keyword research","",
        "Autocomplete suggestions are idea discovery only, not search-volume or ranking data. Search Console and Bing query data take priority. Review keyword-target-coverage.csv for gaps.",""])
    if gsc.get("status")=="connected":
        t=gsc.get("totals",{}); lines.extend(["Google Search Console period: "+str(gsc.get("period")),"- Clicks: "+str(t.get("clicks","n/a"))+"; impressions: "+str(t.get("impressions","n/a")),"","### Top Google queries"])
        for r in (gsc.get("queries") or [])[:20]: lines.append("- "+str((r.get("keys") or [""])[0])+" — "+str(r.get("clicks",0))+" clicks / "+str(r.get("impressions",0))+" impressions; position "+str(r.get("position","")))
        lines.extend(["","### URL inspections"])
        for r in gsc.get("url_inspections",[]): lines.append("- "+r.get("url","")+" — "+r.get("verdict",r.get("error","unknown"))+" / "+r.get("coverageState",""))
    else: lines.append("Connect GSC_SERVICE_ACCOUNT_JSON and GSC_SITE_URL in GitHub repository settings.")
    if bing.get("status")!="connected": lines.append("Connect BING_WEBMASTER_API_KEY after Bing site verification.")
    lines.extend(["","## Directory tracker",""])
    for r in dirs: lines.append("- **"+r.get("name","")+"** — "+r.get("fee","")+"; "+r.get("status","")+"; submission page HTTP "+str(r.get("submission_url_http_status",""))+". "+r.get("notes",""))
    lines.extend(["","## Safeguards","","- Read-only site audit; no production page rewrites.",
        "- No duplicate directory submissions, paid plans, checkout, CAPTCHA bypass or invented contact details.",
        "- Google URL inspection uses a limited rotating sample to respect quotas.",
        "- Existing IndexNow workflow continues to notify search engines after code/content changes.",
        "- Gmail browser sign-in is not available inside GitHub Actions; mailbox verification needs a separate Gmail API OAuth secret.","",
        "## Files","- page-audit.csv","- keyword-suggestions.csv","- keyword-target-coverage.csv","- Google Search Console exports when connected","- bing-webmaster.json","- directory-status.json"])
    (OUT/"daily-report.md").write_text("\n".join(lines)+"\n",encoding="utf-8")
    output=os.getenv("GITHUB_OUTPUT")
    if output:
        with open(output,"a",encoding="utf-8") as f: f.write("critical="+("true" if critical else "false")+"\n")
    print(json.dumps(summary,indent=2))
    if not rows: raise SystemExit("No pages were audited; sitemap fetch returned no URLs.")

if __name__=="__main__": main()
