const STORAGE_JOBS="workwell.jobs.v2";
const STORAGE_APPLICATIONS="workwell.applications.v2";
const STORAGE_SAVED="workwell.saved.v2";
const cfg=window.WORKWELL_CONFIG||{};
let COUNTRY_CONTEXT=window.COUNTRY_CONTEXT||null;
let COUNTRY_CATALOG=[];
const configured=Boolean(cfg.SUPABASE_URL&&cfg.SUPABASE_ANON_KEY&&window.supabase&&window.supabase.createClient);
const db=configured?window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}):null;
const demoJobs=[
{id:"sample-01",title:"Senior Product Designer",company:"Northstar Labs",location:"Nairobi, Kenya",remote:true,type:"Full-time",category:"Design",currency:"KES",salaryMin:250000,salaryMax:360000,postedAt:daysAgo(1),summary:"Shape clear, useful digital experiences with a curious team building tools for the next generation of businesses.",responsibilities:["Lead product design from discovery through to polished, accessible interfaces.","Turn complex workflows into simple, intuitive experiences.","Partner with product managers and engineers to test and refine ideas.","Contribute to design systems and raise the quality bar across the product."],requirements:["5+ years of product or digital design experience.","A portfolio showing thoughtful interaction and visual design.","Comfort working with research, prototypes and design systems.","Strong communication and a collaborative mindset."],companyInfo:"Northstar Labs builds practical software for ambitious teams. We value thoughtful craft, open feedback and people who make the people around them better."},
{id:"sample-02",title:"Frontend Engineer",company:"Brightside Digital",location:"Remote — Africa",remote:true,type:"Full-time",category:"Technology",currency:"USD",salaryMin:3200,salaryMax:4800,postedAt:daysAgo(2),summary:"Build fast, accessible web products and help turn ambitious ideas into simple experiences customers love.",responsibilities:["Build and maintain responsive user-facing product features.","Work closely with design and backend teams to ship improvements.","Write maintainable, well-tested code and improve performance."],requirements:["3+ years of modern JavaScript experience.","Experience with React and a component-based frontend stack.","Good understanding of accessibility and web performance."],companyInfo:"Brightside Digital is a remote-first product studio building useful digital services across the continent."},
{id:"sample-03",title:"Marketing & Content Lead",company:"Morrow Collective",location:"Kampala, Uganda",remote:false,type:"Full-time",category:"Marketing",currency:"USD",salaryMin:1800,salaryMax:2600,postedAt:daysAgo(3),summary:"Give a growing brand its voice, build a content engine and connect meaningful stories with the right audience.",responsibilities:["Create and own a practical content and campaign calendar.","Develop brand storytelling across digital channels.","Measure campaign performance and share clear recommendations."],requirements:["4+ years in content, communications or digital marketing.","Excellent writing and editing skills.","Experience planning campaigns and reading performance data."],companyInfo:"Morrow Collective helps mission-driven businesses communicate with clarity and grow communities."},
{id:"sample-04",title:"Finance & Operations Associate",company:"Fieldnote",location:"Nairobi, Kenya",remote:false,type:"Full-time",category:"Finance",currency:"KES",salaryMin:110000,salaryMax:160000,postedAt:daysAgo(4),summary:"Bring structure to the numbers and systems behind a fast-moving company with room to learn and grow.",responsibilities:["Support month-end reconciliations, reporting and accounts payable.","Maintain accurate financial records and supporting documents.","Help improve internal processes and operational reporting."],requirements:["A degree or diploma in finance, accounting or a related field.","2+ years in a finance or operations role.","Strong spreadsheet skills and attention to detail."],companyInfo:"Fieldnote is building a connected platform for independent businesses."},
{id:"sample-05",title:"Customer Experience Specialist",company:"Goodground",location:"Remote — East Africa",remote:true,type:"Part-time",category:"Customer Support",currency:"USD",salaryMin:900,salaryMax:1300,postedAt:daysAgo(5),summary:"Help customers get the best from a useful product through thoughtful support, clear communication and practical problem-solving.",responsibilities:["Respond to customer questions through email and chat.","Investigate issues and work with the product team on solutions.","Keep help centre content accurate and easy to understand."],requirements:["Experience in customer support or a customer-facing role.","Excellent written communication and empathy.","Comfort learning new tools and troubleshooting basic issues."],companyInfo:"Goodground makes everyday business tools easier to use."},
{id:"sample-06",title:"Business Development Executive",company:"Common Thread",location:"Dar es Salaam, Tanzania",remote:false,type:"Contract",category:"Sales",currency:"USD",salaryMin:1400,salaryMax:2200,postedAt:daysAgo(6),summary:"Build meaningful partnerships, open new conversations and help more organisations discover a better way to work.",responsibilities:["Research target organisations and build a focused prospect list.","Start and manage conversations with prospective partners.","Prepare proposals and follow-up plans."],requirements:["3+ years in business development, partnerships or B2B sales.","Confident presentation and relationship-building skills.","Able to organise a pipeline and work independently."],companyInfo:"Common Thread connects organisations with practical services."},
{id:"sample-07",title:"People & Culture Coordinator",company:"Juniper Works",location:"Kigali, Rwanda",remote:false,type:"Full-time",category:"People",currency:"USD",salaryMin:1500,salaryMax:2100,postedAt:daysAgo(7),summary:"Help create a welcoming, organised employee experience as a people-first team grows into its next chapter.",responsibilities:["Coordinate onboarding, employee records and people operations.","Support recruitment scheduling and candidate communication.","Help organise team learning and culture activities."],requirements:["2+ years in HR coordination or people operations.","Strong organisation and communication skills.","Careful handling of confidential information."],companyInfo:"Juniper Works creates reliable services for modern businesses."},
{id:"sample-08",title:"Visual Designer",company:"Studio Kito",location:"Remote",remote:true,type:"Contract",category:"Design",currency:"USD",salaryMin:1600,salaryMax:2400,postedAt:daysAgo(9),summary:"Create expressive visual work across brand, web and campaign projects for a small independent creative studio.",responsibilities:["Design visual assets for digital campaigns and brand projects.","Translate creative briefs into clear concepts and polished work.","Prepare production-ready files and maintain visual consistency."],requirements:["A strong visual design portfolio.","Proficiency with common design and prototyping tools.","Good typography, layout and composition skills."],companyInfo:"Studio Kito is an independent creative studio partnering with thoughtful brands."}
];
function daysAgo(days){return new Date(Date.now()-days*86400000).toISOString();}
function readStore(key,fallback){try{const value=localStorage.getItem(key);return value?JSON.parse(value):fallback;}catch(error){return fallback;}}
function writeStore(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true;}catch(error){toast("This browser could not save that change.");return false;}}
let jobs=configured?[]:readStore(STORAGE_JOBS,demoJobs);
let visibleJobCount=Number.MAX_SAFE_INTEGER;
let localApplications=readStore(STORAGE_APPLICATIONS,[]);
let session=null,profile=null,authMode="signin",toastTimer=null,detailJobId=null,pendingApplyJobId=null,pendingPhoneSetupReturnJobId=null;
let presenceHeartbeatTimer=null;
let visitorHeartbeatTimer=null,visitorIdCache=null;
const ADSTERRA_NATIVE_SRC="https://bauval.org/21/25639200a555a279c7d9cc80851e2df0";
const ADSTERRA_NATIVE_CONTAINER_ID="container-25639200a555a279c7d9cc80851e2df0";
let adsterraNativeSlot=document.getElementById("adsterraNativeBanner")||null;
let adsterraNativeScriptRequested=Boolean(adsterraNativeSlot&&adsterraNativeSlot.querySelector('script[src="'+ADSTERRA_NATIVE_SRC+'"]'));
let aiHasAccess=false,aiSessionId=null,aiMatches=[],aiMasterCv=null;
const $=id=>document.getElementById(id);
const detailModal=$("detailModal"),postModal=$("postModal"),authModal=$("authModal"),dashboardModal=$("dashboardModal"),aiCareerModal=$("aiCareerModal");
function esc(value){return String(value==null?"":value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function safeHref(value){try{const url=new URL(String(value));return url.protocol==="https:"||url.protocol==="http:"?url.href:"";}catch(error){return"";}}
function initials(value){return String(value||"WW").split(/\s+/).filter(Boolean).slice(0,2).map(v=>v[0].toUpperCase()).join("");}
function companyClass(value){return "c"+(Array.from(String(value||"")).reduce((n,c)=>n+c.charCodeAt(0),0)%6+1);}
function money(job){if(job.salaryMin==null&&job.salaryMax==null)return "";const currency=job.currency||COUNTRY_CONTEXT?.currency||"USD";const f=v=>new Intl.NumberFormat("en",{maximumFractionDigits:0}).format(Number(v));if(job.salaryMin!=null&&job.salaryMax!=null)return currency+" "+f(job.salaryMin)+" – "+f(job.salaryMax);return currency+" "+f(job.salaryMin!=null?job.salaryMin:job.salaryMax)+(job.salaryMin!=null?"+":"");}
function posted(date){const d=Math.floor((Date.now()-new Date(date).getTime())/86400000);if(!Number.isFinite(d)||d<=0)return "Updated today";if(d===1)return "Updated yesterday";if(d<7)return "Updated "+d+" days ago";return "Updated "+new Date(date).toLocaleDateString("en",{month:"short",day:"numeric"});}
function splitLines(value){return String(value||"").split(/\r?\n/).map(s=>s.trim()).filter(Boolean);}
function unconfirmedRecruiterLocation(row){
 const owner=String(row.listing_owner_type||"").toLowerCase();
 const ownerConfirmedNairobi=String(row.source_type||"").toLowerCase()==="manual"&&row.source_verified===true&&["emj limited","pacific overseas recruits"].includes(String(row.company||"").trim().toLowerCase())&&/^nairobi, kenya$/i.test(String(row.location||"").trim());
 if(ownerConfirmedNairobi||owner!=="recruiter")return false;
 const evidence=[row.company_info||"",...(Array.isArray(row.requirements)?row.requirements:[])].join(" ").toLowerCase();
 return /(?:destination(?: country| location)?|end employer|actual work location|work location).{0,180}(?:did not include|not included|not supplied|not provided|not stated|to be confirmed|must be confirmed|unknown)/i.test(evidence) ||
  /(?:did not include|not included|not supplied|not provided|not stated).{0,100}(?:destination|end employer|work location)/i.test(evidence);
}
function toJob(row){return{id:row.id,title:row.title,company:row.company||"",listingOwnerType:row.listing_owner_type||"unknown",sourceVerified:row.source_verified===true,sourceType:row.source_type||"",verificationNote:row.verification_note||"",location:unconfirmedRecruiterLocation(row)?"Work location to be confirmed":(/^kenya$/i.test(String(row.location||"").trim())?"Kenya (specific town not stated)":row.location),countryCode:row.country_code,countryName:(COUNTRY_CATALOG.find(x=>x.code===row.country_code)||{}).name||"",region:row.region||"",remote:row.is_remote,type:row.employment_type,category:row.category,currency:row.currency,salaryMin:row.salary_min,salaryMax:row.salary_max,postedAt:row.created_at,lastRefreshedAt:row.last_refreshed_at||row.created_at,expiresAt:row.expires_at||"",isPremium:row.is_premium===true,summary:row.summary,responsibilities:row.responsibilities||[],requirements:row.requirements||[],companyInfo:(row.company_info||"").replace(/Source:\s*[^.]+\.\s*/ig,"").replace(/Original(?: job)? listing:\s*https?:\/\/[^\s<>"']+/ig,"").trim(),imageUrl:row.image_url||"",employerId:row.employer_id,status:row.status};}
function jobOwner(job){const owner=String(job.listingOwnerType||"unknown").toLowerCase();const company=String(job.company||"").trim();if(owner==="recruiter")return{name:company&&!/^employer not specified$/i.test(company)?company:"Recruitment advertiser",label:"Recruitment advertiser",hasEmployer:!!company&&!/^employer not specified$/i.test(company)};if(owner==="government")return{name:company||"Government employer",label:"Government employer",hasEmployer:!!company};if(owner==="employer")return{name:company||"Employer details not supplied",label:"Employer",hasEmployer:!!company};return{name:company||"Listing contact",label:"Listing contact",hasEmployer:!!company};}
function verifiedTick(job){
 const namedEmployer=!!job.company&&!/^(employer not specified|not specified|confidential|unknown)$/i.test(String(job.company).trim());
 const detailsReviewed=job.sourceVerified===true&&namedEmployer;
 if(!detailsReviewed)return "";
 const ownerConfirmedManual=String(job.sourceType||"").toLowerCase()==="manual"&&["emj limited","pacific overseas recruits"].includes(String(job.company||"").trim().toLowerCase());
 const label=ownerConfirmedManual?"Verified":"Details reviewed";
 const note=ownerConfirmedManual?"This EMJ Limited or Pacific Overseas Recruits listing was manually verified by Casual Jobs. No public external source URL was supplied.":"The listing details were reviewed; a public original vacancy link is available on the server-rendered job detail page when supplied.";
 return '<span class="verified-badge" role="img" aria-label="'+esc(label)+'" title="'+esc(note)+'"><span>'+label+'</span><span class="verified-badge-check" aria-hidden="true">✓</span></span>';
}
function premiumBadge(job){return job.isPremium?'<span class="premium-badge" title="Paid premium listing">Premium</span>':"";}
function toInsert(data){return{employer_id:session.user.id,title:data.title,company:data.company,location:data.location,is_remote:data.remote,employment_type:data.type,category:data.category,currency:data.currency,salary_min:data.salaryMin,salary_max:data.salaryMax,summary:data.summary,responsibilities:data.responsibilities,requirements:data.requirements,company_info:data.companyInfo,status:"published"};}
function toast(message){const node=$("toast");node.textContent=message;node.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>node.classList.remove("show"),3200);}
function openModal(node){node.hidden=false;document.body.classList.add("modal-open");const close=node.querySelector(".modal-close");if(close)close.focus();}
function closeModal(node){node.hidden=true;if([detailModal,postModal,authModal,dashboardModal,aiCareerModal].every(m=>m.hidden))document.body.classList.remove("modal-open");}
function accountUI(){const button=$("accountAction");const hint=$("accountHint");if(!configured){button.textContent="Preview mode";button.disabled=true;hint.textContent="Website preview";return;}button.disabled=false;if(session&&profile){button.textContent="My applications";hint.textContent="Job seeker account";}else{button.textContent="Sign in";hint.textContent="For job seekers";}}
function updateModeUI(){ $("demoNotice").hidden=configured;$("dataModeLabel").textContent=configured?"Opportunities listed on Casual Jobs · Updated daily":"Sample opportunities · Preview mode";$("postFormNote").textContent="Job listings are managed by Casual Jobs. Job seekers cannot post listings.";}

async function loadProfile(){if(!db||!session){profile=null;accountUI();return;}const{data,error}=await db.from("profiles").select("id,full_name,role,company_name,preferred_country_code,phone").eq("id",session.user.id).maybeSingle();if(error){console.error(error);toast("Could not load your account profile.");profile=null;}else profile=data;accountUI();}
async function recordPresenceHeartbeat(){
 if(!db||!session?.user?.id||document.visibilityState==="hidden")return;
 const{error}=await db.from("user_presence").upsert({user_id:session.user.id},{onConflict:"user_id"});
 if(error)console.warn("Could not record active user presence",error);
}
function startPresenceHeartbeat(){
 if(presenceHeartbeatTimer)window.clearInterval(presenceHeartbeatTimer);
 presenceHeartbeatTimer=null;
 if(!db||!session?.user?.id)return;
 recordPresenceHeartbeat();
 presenceHeartbeatTimer=window.setInterval(recordPresenceHeartbeat,60000);
}
function stopPresenceHeartbeat(){
 if(presenceHeartbeatTimer)window.clearInterval(presenceHeartbeatTimer);
 presenceHeartbeatTimer=null;
}
function getVisitorId(){
 if(visitorIdCache)return visitorIdCache;
 const key="casualJobsVisitorId.v1";
 try{
  const saved=localStorage.getItem(key);
  if(saved&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saved)){visitorIdCache=saved;return visitorIdCache;}
 }catch(error){}
 if(!window.crypto||typeof window.crypto.randomUUID!=="function")return null;
 visitorIdCache=window.crypto.randomUUID();
 try{localStorage.setItem(key,visitorIdCache);}catch(error){}
 return visitorIdCache;
}
async function recordVisitorHeartbeat(){
 if(!db||document.visibilityState==="hidden")return;
 const visitorId=getVisitorId();
 if(!visitorId)return;
 try{
  const response=await fetch(cfg.SUPABASE_URL+"/functions/v1/admin-console",{
   method:"POST",
   headers:{"Content-Type":"application/json","apikey":cfg.SUPABASE_ANON_KEY},
   body:JSON.stringify({action:"visitor-heartbeat",visitorId,pagePath:window.location.pathname}),
   cache:"no-store"
  });
  if(!response.ok){const detail=await response.json().catch(()=>({}));console.warn("Could not record visitor activity",detail.error||response.status);}
 }catch(error){console.warn("Could not record visitor activity",error);}
}
function startVisitorHeartbeat(){
 if(visitorHeartbeatTimer)window.clearInterval(visitorHeartbeatTimer);
 visitorHeartbeatTimer=null;
 if(!db)return;
 recordVisitorHeartbeat();
 visitorHeartbeatTimer=window.setInterval(recordVisitorHeartbeat,60000);
}
function populateCategoryFilter(){
 const select=$("categoryFilter");
 if(!select)return;
 const previous=select.value;
 const categories=Array.from(new Set(jobs.map(job=>String(job.category||"").trim()).filter(Boolean))).sort((a,b)=>a.localeCompare(b));
 select.innerHTML='<option value="all">All categories</option>'+categories.map(value=>'<option value="'+esc(value)+'">'+esc(value)+'</option>').join("");
 select.value=categories.includes(previous)?previous:"all";
}
async function loadJobs(){
 if(!db){jobs=COUNTRY_CONTEXT?.code?[]:readStore(STORAGE_JOBS,demoJobs);populateCategoryFilter();renderJobs();return;}
 const selectedFields="id,employer_id,title,company,listing_owner_type,source_verified,source_type,verification_note,location,region,country_code,is_remote,employment_type,category,currency,salary_min,salary_max,summary,responsibilities,requirements,company_info,image_url,status,created_at,is_premium,last_refreshed_at,expires_at";
 let query=db.from("jobs").select(selectedFields).eq("status","published").gt("expires_at",new Date().toISOString()).order("last_refreshed_at",{ascending:false});
 if(COUNTRY_CONTEXT?.code)query=query.eq("country_code",COUNTRY_CONTEXT.code);
 const rows=[],pageSize=500;
 for(let offset=0;offset<50000;offset+=pageSize){
  const{data,error}=await query.range(offset,offset+pageSize-1);
  if(error){console.error(error);$("jobList").innerHTML='<div class="empty-state"><h3>We could not load the job feed</h3><p>Please refresh the page or try again in a moment.</p></div>';return;}
  if(!Array.isArray(data)||!data.length)break;
  rows.push(...data);
  if(data.length<pageSize)break;
 }
 jobs=rows.map(toJob);
 populateCategoryFilter();
 const robots=document.querySelector('meta[name="robots"]');
 if(robots&&COUNTRY_CONTEXT)robots.content=jobs.length?"index,follow,max-image-preview:large":"noindex,follow";
 renderJobs();
}
function searchFilters(){return{term:$("keywordInput").value.trim().toLowerCase(),location:$("locationInput").value.trim().toLowerCase(),category:$("categoryFilter").value,types:Array.from(document.querySelectorAll('input[name="jobType"]:checked')).map(n=>n.value),remote:$("remoteFilter").checked,sort:$("sortFilter").value};}
function filteredJobs(){const f=searchFilters();const result=jobs.filter(job=>{const words=[job.title,job.company,job.summary,job.category,job.location].join(" ").toLowerCase();return(!f.term||words.includes(f.term))&&(!f.location||String(job.location).toLowerCase().includes(f.location)||(f.location==="remote"&&job.remote))&&(f.category==="all"||job.category===f.category)&&(!f.types.length||f.types.includes(job.type))&&(!f.remote||job.remote);});if(f.sort==="oldest")result.sort((a,b)=>new Date(a.postedAt)-new Date(b.postedAt));else if(f.sort==="salary")result.sort((a,b)=>(Number(b.salaryMax)||0)-(Number(a.salaryMax)||0));else if(f.sort==="verified"){const priority=job=>job.sourceType==="manual"&&job.sourceVerified===true&&["emj limited","pacific overseas recruits"].includes(String(job.company||"").trim().toLowerCase())?0:1;result.sort((a,b)=>priority(a)-priority(b)||String(a.company||"").localeCompare(String(b.company||""))||new Date(b.postedAt)-new Date(a.postedAt));}else result.sort((a,b)=>new Date(b.postedAt)-new Date(a.postedAt));return result;}

function jobImage(job,className){
 // Unique source photos are preferred. Repeated source banners and logos are replaced with role-matched stock photos.
 const photos={
  cashier:"https://images.pexels.com/photos/36772947/pexels-photo-36772947.jpeg?auto=compress&cs=tinysrgb&w=1400",
  shop:"https://images.pexels.com/photos/7679782/pexels-photo-7679782.jpeg?auto=compress&cs=tinysrgb&w=1400",
  warehouse:"https://images.pexels.com/photos/6170405/pexels-photo-6170405.jpeg?auto=compress&cs=tinysrgb&w=1400",
  parcels:"https://images.pexels.com/photos/4487383/pexels-photo-4487383.jpeg?auto=compress&cs=tinysrgb&w=1400",
  motorbike:"https://images.pexels.com/photos/30661400/pexels-photo-30661400.jpeg?auto=compress&cs=tinysrgb&w=1400",
  nails:"https://images.pexels.com/photos/34930151/pexels-photo-34930151.jpeg?auto=compress&cs=tinysrgb&w=1400",
  nailsAlt:"https://images.pexels.com/photos/6135681/pexels-photo-6135681.jpeg?auto=compress&cs=tinysrgb&w=1400",
  cleaner:"https://images.pexels.com/photos/9462157/pexels-photo-9462157.jpeg?auto=compress&cs=tinysrgb&w=1400",
  childcare:"https://images.pexels.com/photos/6986440/pexels-photo-6986440.jpeg?auto=compress&cs=tinysrgb&w=1400",
  waiter:"https://images.pexels.com/photos/19408369/pexels-photo-19408369.jpeg?auto=compress&cs=tinysrgb&w=1400",
  barista:"https://images.pexels.com/photos/4921512/pexels-photo-4921512.jpeg?auto=compress&cs=tinysrgb&w=1400",
  guard:"https://images.pexels.com/photos/35562107/pexels-photo-35562107.jpeg?auto=compress&cs=tinysrgb&w=1400",
  gardener:"https://images.pexels.com/photos/36567301/pexels-photo-36567301.jpeg?auto=compress&cs=tinysrgb&w=1400"
 };
 const officeImages=[
  "https://images.pexels.com/photos/36765719/pexels-photo-36765719.jpeg?auto=compress&cs=tinysrgb&w=1400",
  "https://images.pexels.com/photos/29267514/pexels-photo-29267514.jpeg?auto=compress&cs=tinysrgb&w=1400",
  "https://images.pexels.com/photos/7652046/pexels-photo-7652046.jpeg?auto=compress&cs=tinysrgb&w=1400",
  "https://images.pexels.com/photos/6914343/pexels-photo-6914343.jpeg?auto=compress&cs=tinysrgb&w=1400",
  "https://images.pexels.com/photos/4344116/pexels-photo-4344116.jpeg?auto=compress&cs=tinysrgb&w=1400",
  "https://images.pexels.com/photos/4342129/pexels-photo-4342129.jpeg?auto=compress&cs=tinysrgb&w=1400",
  "https://images.pexels.com/photos/8837557/pexels-photo-8837557.jpeg?auto=compress&cs=tinysrgb&w=1400",
  "https://images.pexels.com/photos/8069749/pexels-photo-8069749.jpeg?auto=compress&cs=tinysrgb&w=1400",
  "https://images.pexels.com/photos/7792868/pexels-photo-7792868.jpeg?auto=compress&cs=tinysrgb&w=1400",
  "https://images.pexels.com/photos/7653465/pexels-photo-7653465.jpeg?auto=compress&cs=tinysrgb&w=1400",
  "https://images.pexels.com/photos/7710140/pexels-photo-7710140.jpeg?auto=compress&cs=tinysrgb&w=1400",
  "https://images.pexels.com/photos/34086079/pexels-photo-34086079.jpeg?auto=compress&cs=tinysrgb&w=1400",
  "https://images.pexels.com/photos/15141483/pexels-photo-15141483.jpeg?auto=compress&cs=tinysrgb&w=1400",
  "https://images.pexels.com/photos/8463145/pexels-photo-8463145.jpeg?auto=compress&cs=tinysrgb&w=1400"
 ];
 const categoryImages={
  "Retail & Supermarket":[photos.cashier,photos.shop],
  "Logistics & Warehouse":[photos.warehouse,photos.parcels],
  "General Labour":["https://images.pexels.com/photos/38706754/pexels-photo-38706754.jpeg?auto=compress&cs=tinysrgb&w=1400"],
  "Facilities & Cleaning":[photos.cleaner],
  "Food Service":[photos.waiter,photos.barista],
  "Security & Site Services":[photos.guard],
  "Maintenance & Repair":["https://images.pexels.com/photos/5768217/pexels-photo-5768217.jpeg?auto=compress&cs=tinysrgb&w=1400"],
  "Transport & Delivery":[photos.motorbike],
  "Beauty & Personal Care":[photos.nails,photos.nailsAlt],
  "Customer Service":["https://images.pexels.com/photos/8867427/pexels-photo-8867427.jpeg?auto=compress&cs=tinysrgb&w=1400"],
  "Household & Childcare":[photos.childcare],
  "Agriculture & Groundskeeping":[photos.gardener]
 };
 const roleRules=[
  {test:/\b(cashier|checkout|teller|supermarket|shop assistant|retail assistant|store assistant|store clerk|merchandis|line attendant|packer.?bagger)\b/i,images:[photos.cashier,photos.shop]},
  {test:/\b(warehouse|loader|offloader|packer|packing|bagger|picker|dispatch|stock controller|inventory|supply chain|procurement|logistics|clearing|forwarding)\b/i,images:[photos.warehouse,photos.parcels]},
  {test:/\b(motorbike|motorcycle|boda|delivery rider|courier|parcel delivery|driver|chauffeur|taxi|messenger|fleet)\b/i,images:[photos.motorbike]},
  {test:/\b(nail technician|nail tech|manicurist|beautician|beauty therapist|salon|hair stylist)\b/i,images:[photos.nails,photos.nailsAlt]},
  {test:/\b(cleaner|cleaning|housekeeper|janitor|custodian|maid|sanitation)\b/i,images:[photos.cleaner]},
  {test:/\b(nanny|babysitter|childcare|child care|au pair|early childhood)\b/i,images:[photos.childcare]},
  {test:/\b(security guard|watchman|watch woman|security officer|day watch|parking attendant|site security)\b/i,images:[photos.guard]},
  {test:/\b(waiter|waitress|steward|server|restaurant|food service|barista|cafe|kitchen assistant|cook|chef|catering|hotel)\b/i,images:[photos.waiter,photos.barista]},
  {test:/\b(gardener|farm|agriculture|shamba|groundskeeper|landscap|horticulture|animal health)\b/i,images:[photos.gardener]},
  {test:/\b(customer service|customer care|customer support|customer success|call centre|call center|support agent|client services|client success|receptionist)\b/i,images:["https://images.pexels.com/photos/8867427/pexels-photo-8867427.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/7709185/pexels-photo-7709185.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/7682353/pexels-photo-7682353.jpeg?auto=compress&cs=tinysrgb&w=1400"]},
  {test:/\b(recruit|human resources|\bhr\b|talent acquisition|people operations|resourcing|employee relations)\b/i,images:["https://images.pexels.com/photos/5439143/pexels-photo-5439143.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/36733328/pexels-photo-36733328.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/5439152/pexels-photo-5439152.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/5668858/pexels-photo-5668858.jpeg?auto=compress&cs=tinysrgb&w=1400"]},
  {test:/\b(accountant|accounting|finance|financial|auditor|audit|bank|banking|treasury|tax assistant|credit manager|capital markets|investment|bookkeeper)\b/i,images:["https://images.pexels.com/photos/6694492/pexels-photo-6694492.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/8297220/pexels-photo-8297220.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/33175669/pexels-photo-33175669.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/35029019/pexels-photo-35029019.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/7651738/pexels-photo-7651738.jpeg?auto=compress&cs=tinysrgb&w=1400"]},
  {test:/\b(software|developer|programmer|programming|data scientist|data analyst|data engineer|artificial intelligence|\bai\b|machine learning|devops|site reliability|systems administrator|ict|information technology|technical support|it support|network engineer|qa engineer|quality assurance engineer|cybersecurity|information security|product designer|game designer|unity developer|prompt engineer|application support)\b/i,images:["https://images.pexels.com/photos/7988086/pexels-photo-7988086.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/7988114/pexels-photo-7988114.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/5926382/pexels-photo-5926382.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/5926393/pexels-photo-5926393.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/5483075/pexels-photo-5483075.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/9553905/pexels-photo-9553905.jpeg?auto=compress&cs=tinysrgb&w=1400"]},
  {test:/\b(construction|mason|carpenter|painter|labourer|general labour|site worker|engineer|technician|mechanic|automotive|vehicle|electrician|plumber|locksmith|maintenance|repair|civil|structural)\b/i,images:["https://images.pexels.com/photos/28663713/pexels-photo-28663713.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/38706754/pexels-photo-38706754.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/5768217/pexels-photo-5768217.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/15489247/pexels-photo-15489247.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/33814735/pexels-photo-33814735.jpeg?auto=compress&cs=tinysrgb&w=1400"]},
  {test:/\b(marketing|advertising|public relations|communications|content writer|copywriter|brand ambassador|creative director|graphic designer|visual designer|design|seo content|growth manager)\b/i,images:["https://images.pexels.com/photos/41282169/pexels-photo-41282169.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/9414330/pexels-photo-9414330.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/7147708/pexels-photo-7147708.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/7015107/pexels-photo-7015107.jpeg?auto=compress&cs=tinysrgb&w=1400"]},
  {test:/\b(sales|business development|account executive|account manager|sales associate|partnership|commercial|revenue|distribution executive|sales director|client director)\b/i,images:["https://images.pexels.com/photos/8068833/pexels-photo-8068833.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/7988219/pexels-photo-7988219.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/7526590/pexels-photo-7526590.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/7433859/pexels-photo-7433859.jpeg?auto=compress&cs=tinysrgb&w=1400"]},
  {test:/\b(teacher|teaching|school|education|instructor|lecturer|trainer|tutor|vocational|professor|curriculum|ecde|internship|graduate trainee)\b/i,images:["https://images.pexels.com/photos/8617967/pexels-photo-8617967.jpeg?auto=compress&cs=tinysrgb&w=1400","https://images.pexels.com/photos/8419196/pexels-photo-8419196.jpeg?auto=compress&cs=tinysrgb&w=1400"]}
 ];
 const textToMatch=[job.title,job.category].filter(Boolean).join(" ");
 const rule=roleRules.find(item=>item.test.test(textToMatch));
 const seedText=String(job.id||job.title||"job");
 const seed=Array.from(seedText).reduce((sum,char)=>sum+char.charCodeAt(0),0);
 const rotate=items=>{const list=Array.isArray(items)?items.slice():[];if(!list.length)return[];const offset=seed%list.length;return list.slice(offset).concat(list.slice(0,offset));};
 const storedImage=safeHref(job.imageUrl);
 const sameImageCount=storedImage&&Array.isArray(jobs)?jobs.filter(item=>safeHref(item.imageUrl)===storedImage).length:0;
 const knownPlaceholder=/\/6169670\/|open-graph-image|og-default|\/logo(?:[_/-]|$)|plain-header|public-service-board|og-careers/i.test(storedImage||"");
 const uniqueListingImage=storedImage&&!knownPlaceholder&&sameImageCount<=1?storedImage:"";
 const roleCandidates=rotate(rule?rule.images:[]);
 const categoryCandidates=rotate(categoryImages[job.category]||[]);
 const defaultCandidates=rotate(officeImages);
 const imageWidth=className==="detail-job-image"?1200:640;
 const optimizedImage=value=>{
  try{
   const parsed=new URL(value);
   if(parsed.hostname==="images.pexels.com"){
    parsed.searchParams.set("auto","compress");
    parsed.searchParams.set("cs","tinysrgb");
    parsed.searchParams.set("w",String(imageWidth));
    parsed.searchParams.set("q",imageWidth>640?"80":"75");
    return "/image-proxy?src="+encodeURIComponent(parsed.pathname+parsed.search);
   }
   return parsed.href;
  }catch(_){return value;}
 };
 const candidates=Array.from(new Set([uniqueListingImage,...roleCandidates,...categoryCandidates,...defaultCandidates].map(safeHref).filter(Boolean).map(optimizedImage)));
 const primary=candidates.shift()||"";
 const fallbackChain=esc(candidates.join("|"));
 const alt=esc(job.title||"Job")+" — illustrative workplace photo";
 return '<img class="'+className+'" width="640" height="420" src="'+esc(primary)+'" data-fallbacks="'+fallbackChain+'" onerror="var list=(this.dataset.fallbacks||\'\').split(\'|\').filter(Boolean);var next=list.shift();this.dataset.fallbacks=list.join(\'|\');if(next){this.src=next}else{this.onerror=null;this.classList.add(\'image-unavailable\');this.alt=\'No matching illustrative photo is currently available for this role\'}" alt="'+alt+'" loading="lazy" decoding="async" referrerpolicy="no-referrer">';
}
function card(job){const salary=money(job);const image=jobImage(job,"job-card-image");const countryAlreadyInLocation=String(job.location||"").trim().toLowerCase().endsWith(String(job.countryName||"").trim().toLowerCase());const countryLabel=!COUNTRY_CONTEXT?.code&&job.countryName&&!countryAlreadyInLocation?'<span>'+esc(job.countryName)+'</span>':"";const owner=jobOwner(job);const tick=verifiedTick(job);const premium=premiumBadge(job);return'<article class="job-card" data-job-card="'+esc(job.id)+'" tabindex="0" aria-label="View '+esc(job.title)+' at '+esc(owner.name)+'">'+image+'<div class="card-top"><div class="company-mark '+companyClass(owner.name)+'">'+esc(initials(owner.name))+'</div><div class="job-headline"><h3 class="job-title"><a class="job-title-link" href="'+(configured?'/jobs/'+encodeURIComponent(job.id):'#')+'">'+esc(job.title)+'</a></h3><div class="company-line"><span>'+esc(owner.label)+': '+esc(owner.name)+'</span>'+tick+premium+'<span class="dot-separator">·</span><span>'+esc(job.location)+'</span>'+(countryLabel?'<span class="dot-separator">·</span>'+countryLabel:"")+'</div></div><button class="save-job" type="button" data-save-job="'+esc(job.id)+'" aria-label="Save job">♡</button></div><p class="job-summary">'+esc(job.summary)+'</p><div class="job-tags"><span class="job-tag">'+esc(job.type)+'</span><span class="job-tag">'+esc(job.category)+'</span>'+(job.remote?'<span class="job-tag remote">Remote friendly</span>':"")+'</div><div class="card-bottom"><span class="salary '+(salary?"":"muted")+'">'+(salary?esc(salary):"Salary not specified")+'</span><div class="card-actions"><span class="posted-date">'+esc(posted(job.lastRefreshedAt||job.postedAt))+'</span><button class="share-job" type="button" data-share-job="'+esc(job.id)+'" aria-label="Share job">↗ <span>Share</span></button></div></div></article>';}
const PINNED_LEARNING_CARD = '<a class="job-card pinned-learning-card" href="/ai-videos/"><div class="pinned-learning-art"><img class="pinned-learning-image" src="https://i.ytimg.com/vi/8XAN_LmliG0/hqdefault.jpg" alt="AI money-making tutorial video thumbnail" loading="eager" decoding="async" referrerpolicy="no-referrer" onerror="this.hidden=true"><span class="pinned-learning-label">FREE AI TUTORIALS</span><span class="pinned-learning-pin">★ PINNED PREMIUM</span><span class="pinned-learning-art-caption">LEARN · BUILD · EARN</span></div><div class="card-top"><div class="company-mark pinned-learning-mark">CJ</div><div class="job-headline"><h3 class="job-title">Learn how to make money using AI</h3><div class="company-line"><span>Casual Jobs Kenya</span><span class="verified-badge"><span class="verified-badge-check">✓</span> Verified</span><span class="dot-separator">·</span><span>Free tutorials</span></div></div><span class="premium-badge">Premium</span></div><p class="job-summary">Explore free, practical tutorials on AI tools, freelancing, content creation, side hustles and online business.</p><div class="job-tags"><span class="job-tag">AI tools</span><span class="job-tag">Freelancing</span><span class="job-tag">Online business</span></div><div class="card-bottom"><span class="salary">Free learning</span><span class="pinned-learning-cta">Explore free tutorials ↗</span></div></a>';

function renderStats(){ $("statJobs").textContent=String(jobs.length).padStart(2,"0");$("statRemote").textContent=String(jobs.filter(j=>j.remote).length).padStart(2,"0");$("countFull").textContent=jobs.filter(j=>j.type==="Full-time").length;$("countPart").textContent=jobs.filter(j=>j.type==="Part-time").length;$("countContract").textContent=jobs.filter(j=>j.type==="Contract").length;$("countTbc").textContent=jobs.filter(j=>j.type==="To be confirmed").length;}
function renderChips(){const f=searchFilters(),chips=[];if(f.term)chips.push(["term",f.term]);if(f.location)chips.push(["location",f.location]);if(f.category!=="all")chips.push(["category",f.category]);f.types.forEach(t=>chips.push(["type:"+t,t]));if(f.remote)chips.push(["remote","Remote only"]);$("activeFilters").innerHTML=chips.map(([k,v])=>'<span class="filter-chip">'+esc(v)+'<button type="button" data-remove-filter="'+esc(k)+'" aria-label="Remove '+esc(v)+' filter">×</button></span>').join("");}
function syncSaved(){const saved=new Set(readStore(STORAGE_SAVED,[]));document.querySelectorAll("[data-save-job]").forEach(b=>{const yes=saved.has(b.dataset.saveJob);b.classList.toggle("saved",yes);b.textContent=yes?"♥":"♡";b.setAttribute("aria-label",yes?"Remove saved job":"Save job");});}
function ensureAdsterraNativeSlot(){
  const listNode=$("jobList");
  if(!listNode)return;
  const jobCards=listNode.querySelectorAll("article[data-job-card]");
  if(jobCards.length<4)return;
  if(!adsterraNativeSlot){
    adsterraNativeSlot=document.createElement("aside");
    adsterraNativeSlot.className="adsterra-native-slot";
    adsterraNativeSlot.id="adsterraNativeBanner";
    adsterraNativeSlot.setAttribute("aria-label","Advertisement");
    adsterraNativeSlot.innerHTML='<span class="adsterra-native-label">ADVERTISEMENT</span><div id="'+ADSTERRA_NATIVE_CONTAINER_ID+'"></div>';
  }
  jobCards[3].after(adsterraNativeSlot);
  if(!adsterraNativeScriptRequested){
    const script=document.createElement("script");
    script.async=true;
    script.setAttribute("fetchpriority","high");
    script.setAttribute("data-cfasync","false");
    script.src=ADSTERRA_NATIVE_SRC;
    const container=adsterraNativeSlot.querySelector("#"+ADSTERRA_NATIVE_CONTAINER_ID);
    adsterraNativeSlot.insertBefore(script,container);
    adsterraNativeScriptRequested=true;
  }
}
function renderJobs(){const list=filteredJobs();const visible=list.slice(0,visibleJobCount);$("resultsCount").textContent=list.length+" "+(list.length===1?"job":"jobs");$("jobList").innerHTML=PINNED_LEARNING_CARD+visible.map(card).join("")+(list.length>visible.length?'<div class="job-list-more"><button class="button button-outline" type="button" data-load-more-jobs>Load '+Math.min(30,list.length-visible.length)+' more jobs</button><span>Showing '+visible.length+' of '+list.length+' opportunities</span></div>':"");ensureAdsterraNativeSlot();$("jobList").hidden=false;$("emptyState").hidden=!!list.length;renderStats();renderChips();syncSaved();if(COUNTRY_CONTEXT)applyCountryPresentation(COUNTRY_CONTEXT);}
function clearFilters(){$("keywordInput").value="";$("locationInput").value="";$("categoryFilter").value="all";$("remoteFilter").checked=false;document.querySelectorAll('input[name="jobType"]').forEach(n=>n.checked=false);$("sortFilter").value="newest";renderJobs();}
async function shareJob(id){const job=jobs.find(j=>String(j.id)===String(id));if(!job)return;const url=location.origin+"/jobs/"+encodeURIComponent(job.id);const data={title:job.title+" — "+job.company,text:"Check out this job opportunity on Casual Jobs.",url};try{if(navigator.share){await navigator.share(data);return;}if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);toast("Job link copied. Share it with anyone.");return;}const field=document.createElement("textarea");field.value=url;field.setAttribute("readonly","");field.style.position="fixed";field.style.opacity="0";document.body.appendChild(field);field.select();const copied=document.execCommand("copy");field.remove();toast(copied?"Job link copied. Share it with anyone.":"Could not copy the link. Please copy the page address.");}catch(error){if(error?.name!=="AbortError")toast("Unable to share this job right now.");}}
function saveJob(id,button){const set=new Set(readStore(STORAGE_SAVED,[]));if(set.has(id)){set.delete(id);toast("Removed from saved jobs.");}else{set.add(id);toast("Job saved on this device.");}writeStore(STORAGE_SAVED,Array.from(set));syncSaved();}
function roleDetailContext(job){const title=String(job.title||"This position").toLowerCase();const category=String(job.category||"").toLowerCase();const roles=[{terms:["nurse","midwife"],summary:"This healthcare role supports patient care, monitoring and treatment in coordination with the clinical team.",duties:["Provide appropriate patient care and monitor changes in patients’ condition.","Follow care plans and clinical procedures within the role’s scope.","Maintain accurate patient records and communicate with the healthcare team."]},{terms:["doctor","physician","medical officer","clinician"],summary:"This clinical role focuses on assessing patients, coordinating treatment and maintaining accurate patient records.",duties:["Assess clients or patients and support appropriate care or treatment plans.","Maintain accurate clinical records and follow professional and safety procedures.","Coordinate with other healthcare professionals and communicate relevant updates."]},{terms:["accountant","accounts assistant","bookkeeper","auditor","finance officer"],summary:"This finance role supports accurate financial records, transaction processing, reconciliations and reporting.",duties:["Record and organise financial transactions and supporting documents.","Assist with account reconciliations and resolve or report discrepancies.","Support preparation of financial reports and maintain accurate records."]},{terms:["driver","delivery rider","motorcycle rider"],summary:"This transport role involves moving people or goods safely, following assigned routes and schedules.",duties:["Complete assigned journeys or deliveries safely and on schedule.","Carry out basic vehicle checks and report faults or incidents.","Keep delivery, trip or handover records as required."]},{terms:["cleaner","housekeeper","janitor"],summary:"This role focuses on keeping assigned spaces clean, orderly and hygienic.",duties:["Clean and maintain assigned rooms, work areas and facilities.","Use cleaning materials and equipment safely and follow hygiene procedures.","Restock supplies and report maintenance or safety issues."]},{terms:["security guard","security officer"],summary:"This role helps protect people and property through monitoring, access control and incident reporting.",duties:["Monitor assigned premises and follow site security procedures.","Check authorised access and report suspicious activity or incidents.","Maintain occurrence books and handover information as required."]},{terms:["cashier","till operator"],summary:"This customer-facing role processes payments and supports customers during checkout.",duties:["Process cash, card or electronic payments accurately.","Issue receipts and assist customers with transaction questions.","Keep the till area organised and follow cash-handling procedures."]},{terms:["warehouse","storekeeper","stock controller","forklift operator"],summary:"This role supports the receipt, storage, movement, tracking and dispatch of goods.",duties:["Receive, check, store or move stock and materials safely.","Pick, pack or issue goods against authorised instructions.","Update stock records and report shortages, damage or equipment issues."]},{terms:["teacher","lecturer","tutor","trainer","instructor"],summary:"This education role supports learning through lesson preparation, instruction and learner assessment.",duties:["Prepare and deliver learning activities for the assigned subject or level.","Support learners and monitor their progress.","Assess work and maintain relevant learner records."]},{terms:["receptionist","front desk"],summary:"This front-office role welcomes visitors, handles enquiries and supports day-to-day administration.",duties:["Welcome visitors and direct them to the appropriate person or service.","Answer calls and respond to routine enquiries professionally.","Manage appointments, messages and front-desk records."]},{terms:["sales executive","sales representative","business development","sales agent","trade developer"],summary:"This commercial role focuses on customer relationships, product or service promotion and sales growth.",duties:["Identify and contact prospective customers or clients.","Explain products or services and respond to customer questions.","Follow up leads and maintain accurate sales activity records."]},{terms:["electrician","plumber","mechanic","technician","engineer"],summary:"This technical role involves installing, inspecting, maintaining or repairing equipment and systems.",duties:["Inspect equipment or systems and identify faults or maintenance needs.","Carry out assigned technical work in line with safety and quality procedures.","Document completed work and report issues requiring further attention."]}];const match=roles.find(r=>r.terms.some(term=>title.includes(term)));if(match)return match;const categories=[{terms:["finance","accounting","banking","insurance","audit"],summary:"This vacancy is in finance or financial services. The work may involve financial records, transactions, reporting, controls or customer financial services depending on the position.",duties:["Support the financial or service processes assigned to the role.","Maintain accurate records and handle confidential information appropriately.","Follow relevant financial controls, procedures and reporting requirements."]},{terms:["ict","computer","technology","software","data","business analysis"],summary:"This is a technology or data-related position supporting digital systems, information or business processes.",duties:["Support the systems, applications, data or technical processes assigned to the role.","Investigate issues, maintain accurate records and escalate problems when needed.","Follow information security, privacy and change-control procedures."]},{terms:["healthcare","medical","nursing","pharmacy","public health"],summary:"This vacancy is in healthcare or health services. The exact clinical or support duties depend on the advertised position.",duties:["Support the healthcare service or patient-facing work assigned to the position.","Follow relevant care, hygiene, safety and confidentiality procedures.","Maintain required records and coordinate with the relevant service team."]},{terms:["education","teaching","training"],summary:"This education vacancy supports teaching, training, learner services or education administration.",duties:["Support learning, training or education services within the assigned area.","Communicate with learners, colleagues or stakeholders as required.","Maintain relevant records and follow institutional procedures."]},{terms:["transport","logistics","supply chain","warehouse","driving"],summary:"This vacancy supports transport, logistics, inventory or supply-chain operations.",duties:["Support the movement, storage, tracking or coordination of goods and services.","Maintain operational records and communicate delays or issues.","Follow relevant safety, handling and compliance procedures."]},{terms:["sales","marketing","customer","business development"],summary:"This vacancy supports sales, marketing, customer engagement or business development.",duties:["Support customer or business relationships and respond to relevant enquiries.","Promote or deliver the organisation’s products and services as assigned.","Maintain activity records and follow up on agreed actions."]},{terms:["human resource","human resources","recruitment","hr"],summary:"This is a human-resources or recruitment position supporting people operations and employee services.",duties:["Support recruitment, onboarding or employee administration as assigned.","Maintain accurate and confidential staff or candidate records.","Assist with HR processes and communicate with employees or managers."]},{terms:["procurement","purchasing"],summary:"This procurement vacancy supports sourcing, purchasing and supplier coordination.",duties:["Support purchasing activities and process approved requests.","Communicate with suppliers and maintain procurement documentation.","Follow sourcing, approval and compliance procedures."]},{terms:["administration","administrative","office support"],summary:"This administrative vacancy supports office coordination, records and routine organisational operations.",duties:["Coordinate assigned office, diary, correspondence or record-keeping tasks.","Respond to routine enquiries and direct matters to the appropriate team.","Maintain accurate documentation and follow office procedures."]},{terms:["legal","law","regulatory","compliance"],summary:"This vacancy relates to legal, regulatory or compliance work; the exact responsibilities depend on the role.",duties:["Support legal, regulatory or compliance activities assigned to the position.","Review, prepare or maintain relevant documentation and records.","Escalate issues and follow applicable professional and organisational procedures."]},{terms:["construction","engineering","building","maintenance"],summary:"This technical or construction vacancy supports project, site, engineering or maintenance activities.",duties:["Support assigned technical, site or maintenance activities.","Follow approved specifications, quality checks and safety procedures.","Report progress, defects, risks or resource needs to the responsible team."]},{terms:["hospitality","hotel","catering","food","restaurant"],summary:"This hospitality vacancy supports guest services, food services or day-to-day hospitality operations.",duties:["Support guests or customers and deliver the service assigned to the position.","Maintain cleanliness, presentation and relevant hygiene standards.","Follow service procedures and coordinate with the team."]},{terms:["agriculture","agricultural","farm","livestock"],summary:"This agriculture vacancy supports farming, livestock, crop or related operations.",duties:["Carry out assigned crop, livestock or farm operations.","Use tools, materials and equipment safely and responsibly.","Maintain basic activity records and report operational issues."]}];const categoryMatch=categories.find(r=>r.terms.some(term=>category.includes(term)));if(categoryMatch)return categoryMatch;const name=String(job.title||"This position").trim();return{summary:"This "+(category&&category!=="general"?category+" ":"")+"vacancy is for a "+name+" role. The exact scope, daily duties and eligibility criteria depend on the employer’s official advert.",duties:["Carry out the core tasks associated with the advertised position and the duties assigned by the employer.","Follow relevant workplace procedures, service or quality standards, and health and safety requirements.","Work with the relevant team or customers and report work progress or issues as required."]};}
function detail(job,withApply){if(!job)return;detailJobId=job.id;const storedRes=(job.responsibilities||[]).filter(Boolean);const storedReq=(job.requirements||[]).filter(Boolean);const context=roleDetailContext(job);const useTypical=!storedRes.length&&context.duties.length>0;const duties=storedRes.length?storedRes:(useTypical?context.duties:[]);const res=duties.map(v=>"<li>"+esc(v)+"</li>").join("");const req=storedReq.map(v=>"<li>"+esc(v)+"</li>").join("");const salary=money(job);const image=jobImage(job,"detail-job-image");let summary=String(job.summary||"").trim();if(!summary||/review the original (posting|source)/i.test(summary)||/job listing in kenya/i.test(summary))summary=context.summary;const owner=jobOwner(job);const tick=verifiedTick(job);const premium=premiumBadge(job);const missingDetails=[!duties.length?'<p class="detail-actions-note">This listing does not provide a separate duties list. Confirm the exact role scope with the employer before applying.</p>':(useTypical?'<p class="detail-actions-note">These are typical duties for this occupation, not a confirmed list from this employer.</p>':""),!storedReq.length?'<p class="detail-actions-note"><strong>Requirements and experience:</strong> No separate qualifications or experience criteria were available in the source extract. Check the original advert before applying.</p>':""].join("");$("detailContent").innerHTML=image+'<div class="modal-kicker">'+esc(job.category)+" · "+esc(posted(job.lastRefreshedAt||job.postedAt))+'</div><h2 id="detailTitle">'+esc(job.title)+'</h2>'+(owner.name?'<div class="detail-company"><div class="company-mark '+companyClass(owner.name)+'">'+esc(initials(owner.name))+'</div><div><strong>'+esc(owner.label)+': '+esc(owner.name)+' '+tick+premium+'</strong><div class="detail-company-name">'+esc(job.location)+'</div></div></div>':'<div class="detail-company-name">'+esc(job.location)+'</div>')+'<div class="detail-meta"><span class="job-tag">'+esc(job.type)+'</span><span class="job-tag">'+esc(job.category)+'</span>'+(job.remote?'<span class="job-tag remote">Remote friendly</span>':'')+'</div>'+(summary?'<div class="detail-section"><p>'+esc(summary)+'</p></div>':'')+(res?'<div class="detail-section"><h3>'+(useTypical?"Typical responsibilities":"Key responsibilities")+'</h3>'+(useTypical?'<p class="detail-actions-note">General role guidance; the employer’s specific duties may differ.</p>':"")+'<ul>'+res+'</ul></div>':'')+(req?'<div class="detail-section"><h3>Requirements and experience</h3><ul>'+req+'</ul></div>':'')+(missingDetails?'<div class="detail-section detail-detail-note">'+missingDetails+'</div>':'')+'<div class="detail-actions"><div><div class="salary '+(salary?"":"muted")+'">'+(salary?esc(salary):"Salary not specified")+'</div><div class="detail-actions-note">Compensation details are provided by the employer.</div></div><div class="detail-action-buttons"><button class="button button-outline" type="button" data-share-job="'+esc(job.id)+'">↗ Share job</button><button class="button button-dark" type="button" data-apply-job="'+esc(job.id)+'">Apply now <span aria-hidden="true">→</span></button></div></div>'+(withApply?applyForm(job):"");}
function applyForm(job){const name=profile?.full_name||"",email=session?.user?.email||"",phone=profile?.phone||"";return'<div class="apply-card"><h3>Apply for this role</h3><p>Your application will be shared with the employer who posted this role.</p><form id="applyForm" data-job-id="'+esc(job.id)+'"><div class="apply-fields"><label class="form-field"><span>Your name *</span><input name="applicantName" required maxlength="90" value="'+esc(name)+'" autocomplete="name" placeholder="Your full name"></label><label class="form-field"><span>Email address *</span><input name="applicantEmail" required type="email" value="'+esc(email)+'"'+(configured?' readonly':'')+' autocomplete="email" placeholder="you@example.com"></label><label class="form-field wide"><span>Portfolio or LinkedIn link</span><input name="portfolio" type="url" placeholder="https://"></label><label class="form-field wide"><span>Introduction *</span><textarea name="message" required maxlength="1500" rows="4" placeholder="Tell the team why this role interests you..."></textarea></label></div><button class="button button-dark form-submit" type="submit">Send application <span aria-hidden="true">→</span></button></form></div>';}
function openJob(id){const job=jobs.find(j=>j.id===id);if(!job)return;detail(job,false);openModal(detailModal);}
function openAuth(mode){authMode=mode||"signin";renderAuthMode();$("authForm").reset();openModal(authModal);}

async function callWorkwellAi(action,extra={}){
 const {data,error}=await db.functions.invoke("workwell-ai-career-assistant",{body:{action,...extra}});
 if(error){let message=error.message||"The Career Assistant could not complete the request.";try{const detail=await error.context.json();if(detail?.error)message=detail.error;}catch(e){}throw new Error(message);}
 if(data?.error)throw new Error(data.error);return data||{};
}
function fillAiProfile(v){
 const form=$("aiProfileForm"),p=v||{};$("aiFullName").value=profile?.full_name||session?.user?.user_metadata?.full_name||"";$("aiEmail").value=session?.user?.email||"";
 ["phone","location","targetRole","profileSummary","education","workExperience","keyAchievements","skills","certifications","languages","availability","portfolio"].forEach(k=>{if(form.elements[k])form.elements[k].value=Array.isArray(p[k])?p[k].join("\n"):(p[k]||"");});
 if(!p.location)form.elements.location.value="";form.elements.canWorkInSelectedCountry.checked=p.canWorkInSelectedCountry===true;
}
async function openAiCareer(){
 if(!configured){toast("The Career Assistant is available on Casual Jobs.");return;}
 if(!session){openAuth("signin");toast("Sign in to access the AI Career Assistant.");return;}
 if(profile?.role!=="job_seeker"){toast("The AI Career Assistant is for job seekers only.");return;}
 openModal(aiCareerModal);$("aiPromoGate").hidden=false;$("aiProfileForm").hidden=true;$("aiResults").hidden=true;$("aiPromoStatus").textContent="Checking your access…";$("aiIntro").textContent="Checking your invitation access.";
 try{const data=await callWorkwellAi("status");aiHasAccess=data.hasAccess===true;$("aiPromoGate").hidden=aiHasAccess;$("aiProfileForm").hidden=!aiHasAccess;$("aiPromoStatus").textContent=aiHasAccess?"":"Enter the invitation code supplied by Casual Jobs.";$("aiIntro").textContent=aiHasAccess?"Your invitation is active. Complete or update your career profile below.":"Create a CV, discover suitable opportunities, and prepare tailored applications.";if(aiHasAccess)fillAiProfile(data.profile||{});}
 catch(error){$("aiPromoStatus").textContent=error.message;$("aiIntro").textContent="We could not check your invitation access.";}
}
function aiCvMarkup(cv){
 if(!cv)return '<p class="dashboard-empty">CV preview is not available.</p>';
 const sec=(title,values)=>Array.isArray(values)&&values.length?'<section class="ai-cv-section"><h5>'+esc(title)+'</h5><ul>'+values.map(v=>'<li>'+esc(v)+'</li>').join("")+'</ul></section>':"";
 return '<article class="ai-cv-document"><div class="ai-cv-header"><h4>'+esc(cv.name||"")+'</h4><strong>'+esc(cv.headline||"")+'</strong><p>'+[cv.email,cv.phone,cv.location].filter(Boolean).map(esc).join(" · ")+'</p></div><section class="ai-cv-section"><h5>Professional profile</h5><p>'+esc(cv.summary||"")+'</p></section>'+sec("Key skills",cv.skills)+sec("Work experience",cv.experience)+sec("Education and training",cv.education)+sec("Certifications and licences",cv.certifications)+sec("Languages",cv.languages)+(cv.portfolio?'<p class="ai-cv-portfolio">Portfolio: '+esc(cv.portfolio)+'</p>':"")+'</article>';
}
function downloadAiCv(cv,name){
 if(!cv)return;const file=String(name||"casual-jobs-kenya-cv").replace(/[^a-z0-9-]/gi,"-").toLowerCase();
 const part=k=>Array.isArray(cv[k])&&cv[k].length?'<h2>'+esc(k.charAt(0).toUpperCase()+k.slice(1))+'</h2><ul>'+cv[k].map(v=>'<li>'+esc(v)+'</li>').join("")+'</ul>':"";
 const doc='<!doctype html><html><head><meta charset="utf-8"><title>'+esc(cv.name||"Casual Jobs CV")+'</title><style>body{font-family:Arial,sans-serif;color:#24352a;max-width:820px;margin:36px auto;padding:0 28px;line-height:1.55}h1{font-size:28px;margin:0 0 6px}h2{font-size:16px;border-bottom:1px solid #dce5d9;padding-bottom:6px;margin:24px 0 8px}p,li{font-size:13px}.contact{color:#647568;font-size:12px}.headline{font-weight:bold;color:#527a43}</style></head><body><h1>'+esc(cv.name||"")+'</h1><p class="headline">'+esc(cv.headline||"")+'</p><p class="contact">'+[cv.email,cv.phone,cv.location].filter(Boolean).map(esc).join(" · ")+'</p><h2>Professional profile</h2><p>'+esc(cv.summary||"")+'</p>'+["skills","experience","education","certifications","languages"].map(part).join("")+(cv.portfolio?'<p>Portfolio: '+esc(cv.portfolio)+'</p>':"")+'</body></html>';
 const blob=new Blob([doc],{type:"text/html;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=file+".html";document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
}
function renderAiCareerResults(data){
 aiSessionId=data.sessionId;aiMatches=data.matches||[];aiMasterCv=data.masterCv||null;$("aiMasterCv").innerHTML=aiCvMarkup(aiMasterCv);
 if(!aiMatches.length){$("aiMatches").innerHTML='<div class="ai-no-matches"><strong>No suitable matches found yet.</strong><p>Your CV has been saved. Add more detail about your experience or skills and run the assessment again.</p></div>';$("aiApplySelected").disabled=true;$("aiApplyNotice").textContent="No suitable roles were identified from the information supplied.";}
 else{$("aiMatches").innerHTML=aiMatches.map(m=>{const gaps=(m.missing_requirements||[]).length?'<p class="ai-match-gaps"><strong>Not yet evidenced:</strong> '+esc(m.missing_requirements.join("; "))+'</p>':"";
 return '<article class="ai-match-card"><div class="ai-match-top"><label class="ai-match-select"><input type="checkbox" data-ai-select value="'+esc(m.job_id)+'" checked><span>Select to apply</span></label><span class="ai-match-score">'+esc(m.score)+'% match</span></div><h4>'+esc(m.job_title)+'</h4><p class="ai-match-company">'+esc(m.company)+' · '+esc(m.location)+'</p><p class="ai-match-reason">'+esc(m.reason||"Your profile includes relevant skills or experience for this role.")+'</p>'+gaps+'<details class="ai-match-details"><summary>View tailored CV and cover letter</summary>'+aiCvMarkup(m.tailored_cv)+'<div class="ai-cover-letter"><h5>Cover letter</h5><p>'+esc(m.cover_letter||"")+'</p></div></details><button class="text-button ai-download-role" type="button" data-download-ai-cv="'+esc(m.job_id)+'">Download this tailored CV</button></article>';}).join("");
 $("aiApplySelected").disabled=false;$("aiApplyNotice").textContent="Suitable jobs are selected by default. Review each tailored CV, untick any role you do not want, then apply once.";}
 $("aiProfileForm").hidden=true;$("aiPromoGate").hidden=true;$("aiResults").hidden=false;$("aiIntro").textContent="Your CV is ready. Review the opportunities the Career Assistant found for you.";
}
async function submitAiProfile(event){
 event.preventDefault();const form=$("aiProfileForm"),d=new FormData(form),p={};
 ["phone","location","targetRole","profileSummary","education","workExperience","keyAchievements","skills","certifications","languages","availability","portfolio"].forEach(k=>p[k]=String(d.get(k)||"").trim());p.canWorkInSelectedCountry=form.elements.canWorkInSelectedCountry.checked;
 p.fullName=$("aiFullName").value.trim();p.email=$("aiEmail").value.trim();
 const b=$("aiGenerateButton");b.disabled=true;b.textContent="Loading on-device AI…";$("aiGenerateStatus").textContent="The Qwen3 model runs in this browser. The first use downloads its model files and may take a while.";
 try{
  if(!window.WorkwellLocalAI||typeof window.WorkwellLocalAI.generate!=="function")throw new Error("The on-device AI module did not load. Refresh the page and try again.");
  const generated=await window.WorkwellLocalAI.generate(p,jobs,message=>{$("aiGenerateStatus").textContent=message;b.textContent=message.length>42?message.slice(0,39)+"…":message;});
  const result=await callWorkwellAi("generate",{profile:p,generated});
  renderAiCareerResults(result);
 }catch(error){$("aiGenerateStatus").textContent=error.message;toast(error.message);}
 finally{b.disabled=false;b.innerHTML='Create my CV and find matching jobs <span aria-hidden="true">→</span>';}
}
async function redeemAiPromo(event){
 event.preventDefault();const b=$("aiRedeemButton");b.disabled=true;b.textContent="Checking invitation…";$("aiPromoStatus").textContent="";
 try{await callWorkwellAi("redeem",{promoCode:$("aiPromoCode").value.trim()});aiHasAccess=true;$("aiPromoGate").hidden=true;$("aiProfileForm").hidden=false;$("aiIntro").textContent="Your invitation is active. Complete your career profile to continue.";fillAiProfile({});}
 catch(error){$("aiPromoStatus").textContent=error.message;}
 finally{b.disabled=false;b.innerHTML='Unlock AI Career Assistant <span aria-hidden="true">→</span>';}
}
async function submitAiApplications(){
 const selected=[...document.querySelectorAll("[data-ai-select]:checked")].map(n=>n.value);if(!aiSessionId||!selected.length){toast("Select at least one suitable job.");return;}
 const b=$("aiApplySelected");b.disabled=true;b.textContent="Submitting selected applications…";$("aiApplyNotice").textContent="Sending your tailored CVs and applications to our recruitment team.";
 try{const result=await callWorkwellAi("apply",{sessionId:aiSessionId,jobIds:selected});const summary=(result.results||[]).map(r=>esc(r.job_title)+": "+(r.status==="submitted"?"Submitted":r.status==="already_applied"?"Already applied":r.status==="job_unavailable"?"No longer available":r.status==="application_limit_reached"?"Application limit reached":"Not submitted")).join(" · ");$("aiApplyNotice").textContent=(result.submitted||0)+" application(s) submitted. "+summary+" You may have up to two applications awaiting a decision at a time. A slot opens when the recruitment team completes its review or seven days after submission, whichever comes first.";toast((result.submitted||0)+" application(s) submitted.");}
 catch(error){$("aiApplyNotice").textContent=error.message;toast(error.message);}
 finally{b.disabled=false;b.innerHTML='Apply to selected jobs <span aria-hidden="true">→</span>';}
}
function aiDownloadClick(event){if(event.target.closest("#aiDownloadMaster")){downloadAiCv(aiMasterCv,"casual-jobs-kenya-master-cv");return;}const btn=event.target.closest("[data-download-ai-cv]");if(btn){const m=aiMatches.find(x=>x.job_id===btn.dataset.downloadAiCv);if(m)downloadAiCv(m.tailored_cv,"casual-jobs-kenya-"+m.job_title+"-cv");}}

function renderAuthMode(){
 const signup=authMode==="signup";
 $("signupVerificationPanel").hidden=true;
 $("existingPhoneSetupPanel").hidden=true;
 $("authTabs").hidden=false;
 $("authForm").hidden=false;
 $("authFootnote").hidden=false;
 $("authTitle").textContent=signup?"Create your Casual Jobs account.":"Good things start here.";
 $("authIntro").textContent=signup?"Create a free account to apply for jobs.":"Sign in to continue to your Casual Jobs account.";
 $("signupFields").hidden=!signup;
 $("authForm").elements.fullName.required=signup;
 $("authForm").elements.phone.required=signup;
 $("signupRole").required=signup;
 $("companyNameField").hidden=!signup||$("signupRole").value!=="employer";
 $("authForm").elements.companyName.required=signup&&$("signupRole").value==="employer";
 $("authSubmit").innerHTML=(signup?"Create account":"Sign in")+' <span aria-hidden="true">→</span>';
 $("authForm").elements.password.autocomplete=signup?"new-password":"current-password";
 document.querySelectorAll("[data-auth-mode]").forEach(b=>b.classList.toggle("active",b.dataset.authMode===authMode));
}
async function submitAuth(form){
 if(!db){toast("Account sign-in is available after the site is connected to Supabase.");return;}
 const data=new FormData(form),email=String(data.get("email")).trim(),password=String(data.get("password"));$("authSubmit").disabled=true;
 try{
  const returnJobId=pendingApplyJobId||pendingApplicationRoute();
  if(authMode==="signup"){
   const fullName=String(data.get("fullName")).trim();
   const phone=String(data.get("phone")||"").trim();
   if(!/^[+0-9().\s-]{7,25}$/.test(phone)||phone.replace(/\D/g,"").length<7)throw new Error("Enter a valid mobile number, including your country code.");
   const{data:result,error}=await db.auth.signUp({email,password,options:{data:{full_name:fullName,role:"job_seeker",phone},emailRedirectTo:window.location.origin+window.location.pathname}});
   if(error)throw error;
   if(result.session){session=result.session;await loadProfile();closeModal(authModal);if(returnJobId)openApplicationPage(returnJobId,true);else toast("Your job seeker account is ready. Welcome to Casual Jobs.");}
   else{
    if(result.user?.identities&&result.user.identities.length===0)throw new Error("An account with this email may already exist. Try signing in or use password reset.");
    $("authTitle").textContent="Verify your email address.";
    $("authIntro").textContent="Your account request was received. One more step is needed before you can sign in.";
    $("authTabs").hidden=true;
    $("authForm").hidden=true;
    $("authFootnote").hidden=true;
    $("verificationEmail").textContent=email;
    $("signupVerificationPanel").hidden=false;
    $("verificationBackToSignIn").focus();
   }
  }else{
   const{data:result,error}=await db.auth.signInWithPassword({email,password});if(error)throw error;
   session=result.session;await loadProfile();
   if(!profile?.phone){
    pendingPhoneSetupReturnJobId=returnJobId||null;
    $("authTitle").textContent="Add your mobile number.";
    $("authIntro").textContent="One quick step before continuing. We only need to collect this once for your account.";
    $("authTabs").hidden=true;$("authForm").hidden=true;$("authFootnote").hidden=true;
    $("existingPhoneSetupPanel").hidden=false;$("existingPhoneInput").value="";$("existingPhoneInput").focus();
    return;
   }
   closeModal(authModal);if(returnJobId)openApplicationPage(returnJobId,true);else toast("You are signed in.");
  }
 }catch(error){toast(error.message||"We could not complete sign-in.");}
 finally{$("authSubmit").disabled=false;}
}
function postFormData(form){const d=new FormData(form),min=d.get("salaryMin")===""?null:Number(d.get("salaryMin")),max=d.get("salaryMax")===""?null:Number(d.get("salaryMax"));return{title:String(d.get("title")).trim(),company:String(d.get("company")).trim(),location:String(d.get("location")).trim(),remote:d.get("remote")==="on",type:String(d.get("type")),category:String(d.get("category")),currency:String(d.get("currency")),salaryMin:min,salaryMax:max,summary:String(d.get("summary")).trim(),responsibilities:splitLines(d.get("responsibilities")),requirements:splitLines(d.get("requirements")),companyInfo:String(d.get("companyInfo")||"").trim()};}
async function openPost(){if(configured){if(!session){openAuth("signin");toast("Sign in with an employer account to post a role.");return;}if(profile?.role!=="employer"){toast("Only employer accounts can publish job listings.");return;}}$("postJobForm").reset();if(profile?.company_name)$("postJobForm").elements.company.value=profile.company_name;openModal(postModal);}
async function submitPost(form){const data=postFormData(form);if(data.salaryMin!=null&&data.salaryMax!=null&&data.salaryMax<data.salaryMin){toast("Maximum salary must be greater than minimum salary.");return;}if(configured){if(!session||profile?.role!=="employer"){toast("An employer account is required.");return;}const{data:row,error}=await db.from("jobs").insert(toInsert(data)).select().single();if(error){toast(error.message||"Could not publish the listing.");return;}jobs.unshift(toJob(row));}else{const item={...data,id:"local-"+Date.now(),postedAt:new Date().toISOString()};jobs.unshift(item);if(!writeStore(STORAGE_JOBS,jobs))return;}closeModal(postModal);clearFilters();toast("Your job listing is published.");$("jobs").scrollIntoView({behavior:"smooth"});}

function pendingApplicationRoute(){const m=String(window.location.hash||"").match(/^#apply\/([^/?#]+)/);if(m){try{return decodeURIComponent(m[1]);}catch(error){return m[1];}}try{return sessionStorage.getItem("workwell.pendingApplyJob")||null;}catch(error){return null;}}
function clearPendingApplicationRoute(){try{sessionStorage.removeItem("workwell.pendingApplyJob");}catch(error){}if(String(window.location.hash||"").startsWith("#apply/"))history.replaceState({}, "", window.location.pathname+window.location.search+"#jobs");pendingApplyJobId=null;}
function closeApplicationPage(updateLocation=true){$("applicationPage").hidden=true;$("main").hidden=false;$("siteFooter").hidden=false;document.body.classList.remove("application-page-open");if(updateLocation&&String(window.location.hash||"").startsWith("#apply/"))history.pushState({}, "", window.location.pathname+window.location.search+"#jobs");try{sessionStorage.removeItem("workwell.pendingApplyJob");}catch(error){}pendingApplyJobId=null;}
function openApplicationPage(jobId,preserveRoute=false){
 const job=jobs.find(item=>String(item.id)===String(jobId));if(!job){toast("This job is no longer available. Please choose another listing.");closeApplicationPage();return;}
 pendingApplyJobId=job.id;try{sessionStorage.setItem("workwell.pendingApplyJob",String(job.id));}catch(error){}
 if(!preserveRoute)history.pushState({}, "", window.location.pathname+window.location.search+"#apply/"+encodeURIComponent(job.id));
 if(configured&&!session){openAuth("signin");toast("Sign in or create a job seeker account to continue.");return;}
 if(configured&&profile?.role!=="job_seeker"){toast("Only job seeker accounts can submit applications.");closeApplicationPage();return;}
 $("main").hidden=true;$("siteFooter").hidden=true;$("applicationPage").hidden=false;document.body.classList.add("application-page-open");
 const name=profile?.full_name||"",email=session?.user?.email||"";
 $("applicationPage").innerHTML=
 '<div class="application-page-inner">'+
 '<button class="application-back" type="button" data-back-to-jobs>← Back to opportunities</button>'+
 '<div class="application-eyebrow">CASUAL JOBS IN KENYA · APPLICATION INTERVIEW</div>'+
 '<div class="application-grid">'+
 '<aside class="application-role-card"><span class="application-role-label">YOU ARE APPLYING FOR</span><div class="application-company-mark">'+esc(initials(job.company))+'</div><h1>'+esc(job.title)+'</h1><p class="application-company">'+esc(job.company)+'</p><p class="application-location">'+esc(job.location)+' · '+esc(job.type)+'</p><p class="application-role-summary">'+esc(job.summary)+'</p>'+
 '<div class="application-process"><strong>What happens next?</strong><span>1. Complete this short interview</span><span>2. Your application is marked Pending</span><span>3. our recruitment team reviews your responses</span><span>4. Approved applicants receive an on-site interview invitation</span></div></aside>'+
 '<div class="application-form-panel"><aside class="ai-application-ad" aria-label="Recommended AI Career Assistant"><div class="ai-application-ad-icon" aria-hidden="true">✦</div><div class="ai-application-ad-copy"><span class="ai-application-ad-label">RECOMMENDED CAREER TOOL</span><strong>Make your next move with AI support.</strong><p>Build a professional CV and discover jobs that fit your experience.</p><small>Invitation code required for access.</small></div><button class="ai-application-ad-cta" type="button" data-open-ai-career>Explore AI <span aria-hidden="true">→</span></button></aside><div class="application-form-kicker">A FEW QUESTIONS</div><h2>Let’s get to know you.</h2><p class="application-form-intro">Answer a few brief questions so we can understand your experience and interest in this role. This should take about 3–5 minutes. Each job seeker account can submit a maximum of 2 applications.</p>'+
 '<form id="interviewForm" data-job-id="'+esc(job.id)+'" class="interview-form"><div class="interview-progress"><span>SHORT SCREENING INTERVIEW</span><span>4 questions + contact details</span></div>'+
 '<label class="form-field"><span>Your full name *</span><input name="applicantName" required minlength="2" maxlength="90" autocomplete="name" value="'+esc(name)+'" placeholder="Your full name"></label>'+
 '<label class="form-field"><span>Email address *</span><input name="applicantEmail" type="email" required autocomplete="email" value="'+esc(email)+'" '+(configured?'readonly':'')+' placeholder="you@example.com"></label>'+
 '<label class="form-field"><span>Your mobile number *</span><input name="applicantPhone" type="tel" required minlength="7" maxlength="25" pattern="[+0-9(). \\-]{7,25}" autocomplete="tel" value="'+esc(phone)+'" placeholder="+254 7XX XXX XXX"></label>'+
 '<label class="form-field"><span>1. What experience or skills make you a good fit for this role? *</span><textarea name="relevantExperience" required minlength="15" maxlength="700" rows="3" placeholder="Briefly describe your most relevant experience..."></textarea></label>'+
 '<label class="form-field"><span>2. Why are you interested in this opportunity? *</span><textarea name="motivation" required minlength="15" maxlength="700" rows="3" placeholder="What interests you about this role?"></textarea></label>'+
 '<label class="form-field"><span>3. Share one relevant task, project or achievement. *</span><textarea name="achievement" required minlength="15" maxlength="700" rows="3" placeholder="Tell us what you did and the result..."></textarea></label>'+
 '<label class="form-field"><span>4. When would you be available to start? *</span><select name="availability" required><option value="">Choose an option</option><option>Immediately</option><option>Within 2 weeks</option><option>Within 1 month</option><option>Within 1–2 months</option><option>More than 2 months</option></select></label>'+
 '<label class="form-field"><span>Portfolio or LinkedIn link (optional)</span><input name="portfolio" type="url" maxlength="500" placeholder="https://"></label>'+
 '<label class="form-field"><span>Upload CV or supporting documents (optional)</span><input name="documents" type="file" multiple accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png"><small class="field-help">Up to 5 files · PDF, DOC, DOCX, JPG or PNG · 10 MB maximum per file.</small></label>'+
 '<label class="interview-confirm"><input name="locationConfirmation" type="checkbox" value="yes" required><span>I have read the job location and work arrangement and can meet the stated requirements.</span></label>'+
 '<div class="fee-disclaimer"><strong>Application limit:</strong> You may have up to two applications awaiting a decision at a time. A slot opens when the recruitment team completes its review (approved, disapproved or needs fixing), or seven days after submission—whichever comes first. <strong>No money is required.</strong> Applying, being interviewed or being considered for a job through Casual Jobs is free. Never pay anyone to secure a job, interview or offer.</div>'+
 '<button class="button button-dark form-submit" type="submit" id="interviewSubmit">Submit application <span aria-hidden="true">→</span></button><p class="application-privacy-note">Your answers are shared only with our recruitment team for review. By submitting, you confirm that the information is accurate.</p></form></div></div></div>';
 window.scrollTo({top:0,behavior:"auto"});
}

async function submitApplication(form){
 const data=new FormData(form),jobId=form.dataset.jobId,job=jobs.find(item=>String(item.id)===String(jobId));if(!job)return;
 const screeningAnswers={relevant_experience:String(data.get("relevantExperience")).trim(),motivation:String(data.get("motivation")).trim(),achievement:String(data.get("achievement")).trim(),availability:String(data.get("availability")),location_confirmation:data.get("locationConfirmation")==="yes"};
 const portfolio=String(data.get("portfolio")||"").trim();if(portfolio&&!safeHref(portfolio)){toast("Please enter a valid portfolio or LinkedIn URL.");return;}
 const phone=String(data.get("applicantPhone")||"").trim();if(!/^[+0-9().\s-]{7,25}$/.test(phone)||phone.replace(/\D/g,"").length<7){toast("Enter a valid mobile number, including your country code.");return;}
 const files=Array.from(data.getAll("documents")||[]).filter(file=>file instanceof File&&file.size>0);
 const allowedFile=/\.(pdf|doc|docx|jpg|jpeg|png)$/i;
 if(files.length>5){toast("You can attach up to 5 documents.");return;}
 if(files.some(file=>file.size>10*1024*1024)){toast("Each document must be 10 MB or smaller.");return;}
 if(files.some(file=>!allowedFile.test(file.name))){toast("Upload PDF, DOC, DOCX, JPG or PNG files only.");return;}
 const applicationId=crypto.randomUUID();
 const application={job_id:jobId,applicant_name:String(data.get("applicantName")).trim(),applicant_email:String(data.get("applicantEmail")).trim(),applicant_phone:phone,portfolio_url:portfolio||null,message:screeningAnswers.motivation,screening_answers:screeningAnswers,status:"pending",id:applicationId};
 const uploadedPaths=[];
 const submit=$("interviewSubmit");submit.disabled=true;submit.textContent="Submitting…";
 try{
  if(configured){
   if(!session||profile?.role!=="job_seeker"){toast("Please sign in with your job seeker account.");return;}
   const activeSince=new Date(Date.now()-7*24*60*60*1000).toISOString();
   const{count:existingApplicationCount,error:countError}=await db.from("applications").select("id",{count:"exact",head:true}).eq("applicant_id",session.user.id).in("status",["pending","reviewing"]).gt("created_at",activeSince);
   if(countError)throw countError;
   if((existingApplicationCount||0)>=2)throw new Error("You currently have two applications awaiting a decision. You can apply again when one is reviewed or its seven-day window ends, whichever comes first. Check My applications for updates.");
   const{error:profileError}=await db.from("profiles").update({phone}).eq("id",session.user.id);if(profileError)throw profileError;
   const documentRecords=[];
   for(const file of files){
    const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-100)||"document";
    const path=session.user.id+"/"+applicationId+"/"+crypto.randomUUID()+"-"+safeName;
    const{error:uploadError}=await db.storage.from("application-documents").upload(path,file,{cacheControl:"3600",contentType:file.type||undefined,upsert:false});
    if(uploadError)throw new Error("Could not upload "+file.name+": "+uploadError.message);
    uploadedPaths.push(path);
    documentRecords.push({path,name:file.name,size:file.size,mime_type:file.type||null});
   }
   const{error}=await db.from("applications").insert({...application,applicant_id:session.user.id,document_paths:documentRecords});
   if(error){if(error.code==="23505")throw new Error("You have already applied for this role. You can check its status in My applications.");if(error.code==="P0001"&&String(error.message||"").includes("application_limit_reached"))throw new Error("You currently have two applications awaiting a decision. You can apply again when one is reviewed or its seven-day window ends, whichever comes first. Check My applications for updates.");throw error;}
  }else{const localApplicantEmail=application.applicant_email.toLowerCase();const localActiveSince=Date.now()-7*24*60*60*1000;const localCount=localApplications.filter(item=>String(item.applicant_email||item.applicantEmail||"").toLowerCase()===localApplicantEmail&&["pending","reviewing"].includes(String(item.status||"pending").toLowerCase())&&new Date(item.created_at||0).getTime()>localActiveSince).length;if(localCount>=2)throw new Error("You currently have two applications awaiting a decision. You can apply again when one is reviewed or its seven-day window ends, whichever comes first.");localApplications.unshift({...application,jobId,jobTitle:job.title,company:job.company,status:"pending",created_at:new Date().toISOString()});if(!writeStore(STORAGE_APPLICATIONS,localApplications))return;}
  clearPendingApplicationRoute();
  $("applicationPage").innerHTML='<div class="application-success-wrap"><div class="success-panel application-success"><div class="success-check">✓</div><div class="application-eyebrow">APPLICATION RECEIVED</div><h1>Thank you for applying.</h1><p>Your short interview has been submitted successfully. Your application status is now <strong>Pending</strong>.</p><div class="pending-confirmation"><strong>What happens next?</strong><span>Most applications are reviewed within 14 days or less. Please return to your account and check <strong>My applications</strong> regularly for status updates and messages from the recruitment team. If approved, you will receive an on-site interview invitation.</span></div><div class="fee-disclaimer"><strong>No money is required.</strong> You never need to pay to apply, attend an interview or receive a job offer.</div><button class="button button-dark form-submit" type="button" data-back-to-jobs>Return to jobs</button></div></div>';
  toast("Application submitted · Pending review.");
 }catch(error){if(configured&&uploadedPaths.length){try{await db.storage.from("application-documents").remove(uploadedPaths);}catch(cleanupError){console.warn("Could not remove orphaned application documents",cleanupError);}}console.error(error);toast(error.message||"We could not submit your application. Please try again.");}
 finally{submit.disabled=false;submit.innerHTML='Submit application <span aria-hidden="true">→</span>';}
}
async function openDashboard(){
 if(!configured){openModal(dashboardModal);$("dashboardIntro").textContent="You are viewing the local preview.";const html=localApplications.map(a=>'<article class="application-card"><div class="application-top"><strong>'+esc(a.jobTitle||"Job application")+'</strong><span class="status-pill status-pending">Pending</span></div><p class="application-date">Applied '+esc(new Date(a.created_at).toLocaleDateString())+'</p></article>').join("");$("dashboardContent").innerHTML='<div class="dashboard-section"><div class="dashboard-section-title"><h3>Your applications</h3><span>'+localApplications.length+' submitted</span></div>'+(html||'<p class="dashboard-empty">You have not applied for any roles yet.</p>')+'</div>';return;}
 if(!session){openAuth("signin");return;}if(!profile)await loadProfile();if(!profile){toast("Your profile is still being prepared. Please try again shortly.");return;}if(profile.role!=="job_seeker"){toast("Casual Jobs accounts are currently for job seekers only.");return;}
 openModal(dashboardModal);$("dashboardIntro").textContent="Signed in as "+(session.user.email||"")+" · Job seeker";$("dashboardContent").innerHTML='<p class="dashboard-loading">Loading your applications…</p>';await renderSeekerDashboard();
}
async function renderEmployerDashboard(){const{data:myJobs,error:jobError}=await db.from("jobs").select("id,title,company,location,status,created_at").eq("employer_id",session.user.id).order("created_at",{ascending:false});if(jobError){$("dashboardContent").textContent=jobError.message;return;}const{data:apps,error:appError}=await db.from("applications").select("id,job_id,applicant_name,applicant_email,portfolio_url,message,status,created_at,jobs!inner(title,employer_id)").eq("jobs.employer_id",session.user.id).order("created_at",{ascending:false});if(appError){$("dashboardContent").textContent=appError.message;return;}const jobHtml=(myJobs||[]).map(j=>'<div class="dashboard-job"><div><strong>'+esc(j.title)+'</strong><span>'+esc(j.location)+' · '+esc(j.status)+'</span></div>'+(j.status==="published"?'<button class="button button-outline button-tiny" data-close-job="'+esc(j.id)+'">Close listing</button>':'<span class="status-pill">Closed</span>')+'</div>').join("");const appHtml=(apps||[]).map(a=>'<article class="application-card"><div class="application-top"><div><strong>'+esc(a.applicant_name)+'</strong><span>'+esc(a.jobs?.title||"Job application")+' · '+esc(new Date(a.created_at).toLocaleDateString())+'</span></div><select class="status-select" data-update-application="'+esc(a.id)+'"><option value="submitted" '+(a.status==="submitted"?"selected":"")+'>New</option><option value="reviewing" '+(a.status==="reviewing"?"selected":"")+'>Reviewing</option><option value="shortlisted" '+(a.status==="shortlisted"?"selected":"")+'>Shortlisted</option><option value="rejected" '+(a.status==="rejected"?"selected":"")+'>Not selected</option></select></div><p>'+esc(a.message)+'</p><div class="applicant-links"><a href="mailto:'+encodeURIComponent(a.applicant_email)+'">'+esc(a.applicant_email)+'</a>'+(safeHref(a.portfolio_url)?' · <a href="'+safeHref(a.portfolio_url)+'" target="_blank" rel="noopener noreferrer">Portfolio / LinkedIn ↗</a>':'')+'</div></article>').join("");$("dashboardContent").innerHTML='<div class="dashboard-section"><div class="dashboard-section-title"><h3>Your job listings</h3><span>'+((myJobs||[]).length)+' total</span></div>'+(jobHtml||'<p class="dashboard-empty">You have not published any roles yet.</p>')+'</div><div class="dashboard-section"><div class="dashboard-section-title"><h3>Applications received</h3><span>'+((apps||[]).length)+' total</span></div>'+(appHtml||'<p class="dashboard-empty">Applications for your roles will appear here.</p>')+'</div><button class="button button-dark dashboard-signout" id="dashboardSignOut" type="button">Sign out</button>';}
async function renderSeekerDashboard(){
 const{data:apps,error}=await db.from("applications").select("id,job_id,status,decision_message,created_at,reviewed_at,jobs(title,company,location)").eq("applicant_id",session.user.id).order("created_at",{ascending:false});
 if(error){$("dashboardContent").textContent=error.message;return;}
 const messageFor=a=>{
  if(a.status==="needs_fixing")return (a.decision_message||"The recruitment team needs you to correct information in your application.")+" Please follow the instructions above and check this dashboard for further updates.";
  if(a.decision_message)return a.decision_message;
  if(a.status==="approved")return "Your application has been approved. You are invited for an on-site interview. The interview date, time and venue will be shared with you separately. Please keep checking this dashboard for updates. No payment is required at any stage.";
  if(a.status==="reviewing")return "Your application is now under review. Please keep checking your Casual Jobs dashboard for updates. Our usual review time is up to 14 days or less.";
  if(a.status==="rejected")return "Your application was disapproved. Thank you for your interest. Please read any message from the recruitment team. No payment is required at any stage.";
  return "Your application is pending review. Most applications are reviewed within 14 days or less. Please return to your account and check My applications regularly for updates. You do not need to pay anything at any stage.";
 };
 const labels={pending:"Pending",reviewing:"Under review",approved:"Approved · On-site interview",rejected:"Disapproved",needs_fixing:"Needs fixing"};
 const rows=(apps||[]).map(a=>'<article class="application-card"><div class="application-top"><div><strong>'+esc(a.jobs?.title||"Job listing")+'</strong><span>'+esc(a.jobs?.company||"Company")+' · '+esc(a.jobs?.location||"")+'</span></div><span class="status-pill status-'+esc(a.status)+'">'+esc(labels[a.status]||a.status)+'</span></div><p class="application-message '+(a.status==="approved"?"approved-message":"")+'">'+esc(messageFor(a))+'</p><p class="application-date">Applied '+esc(new Date(a.created_at).toLocaleDateString())+(a.reviewed_at?' · Updated '+esc(new Date(a.reviewed_at).toLocaleDateString()):"")+'</p></article>').join("");
 $("dashboardContent").innerHTML='<div class="dashboard-section"><div class="dashboard-section-title"><h3>Your applications</h3><span>'+(apps||[]).length+' total</span></div>'+(rows||'<p class="dashboard-empty">You have not applied for any roles yet. Explore the job feed to get started.</p>')+'</div><div class="fee-disclaimer"><strong>Application limit:</strong> You may have up to two applications awaiting a decision at a time. A slot opens when the recruitment team completes its review (approved, disapproved or needs fixing), or seven days after submission—whichever comes first. <strong>Remember:</strong> Casual Jobs never charges job seekers to apply or attend interviews. Keep checking your dashboard for application decisions.</div><button class="button button-dark dashboard-signout" id="dashboardSignOut" type="button">Sign out</button>';
}
async function closeJob(id){const{error}=await db.from("jobs").update({status:"closed"}).eq("id",id).eq("employer_id",session.user.id);if(error){toast(error.message);return;}toast("Listing closed.");await loadJobs();await renderEmployerDashboard();}
async function updateApplication(id,status){const{error}=await db.from("applications").update({status}).eq("id",id);if(error){toast(error.message);return;}toast("Application status updated.");}
async function signOut(){const{error}=await db.auth.signOut();if(error){toast(error.message);return;}closeModal(dashboardModal);toast("You are signed out.");}
function clearOneFilter(key){if(key==="term")$("keywordInput").value="";else if(key==="location")$("locationInput").value="";else if(key==="category")$("categoryFilter").value="all";else if(key==="remote")$("remoteFilter").checked=false;else if(key.startsWith("type:"))document.querySelectorAll('input[name="jobType"]').forEach(n=>{if(n.value===key.slice(5))n.checked=false;});renderJobs();}
function bindEvents(){
$("searchForm").addEventListener("submit",e=>{e.preventDefault();renderJobs();$("jobs").scrollIntoView({behavior:"smooth"});});
["keywordInput","locationInput"].forEach(id=>$(id).addEventListener("input",renderJobs));
["categoryFilter","sortFilter","remoteFilter"].forEach(id=>$(id).addEventListener("change",renderJobs));
document.querySelectorAll('input[name="jobType"]').forEach(n=>n.addEventListener("change",renderJobs));
$("clearFilters").addEventListener("click",clearFilters);$("emptyClear").addEventListener("click",clearFilters);$("openPostJob").addEventListener("click",openPost);
$("accountAction").addEventListener("click",()=>session?openDashboard():openAuth("signin"));
$("postJobForm").addEventListener("submit",async e=>{e.preventDefault();await submitPost(e.currentTarget);});
$("authForm").addEventListener("submit",async e=>{e.preventDefault();await submitAuth(e.currentTarget);});
$("signupRole").addEventListener("change",()=>{ $("companyNameField").hidden=$("signupRole").value!=="employer";$("authForm").elements.companyName.required=$("signupRole").value==="employer";});
document.querySelectorAll("[data-auth-mode]").forEach(b=>b.addEventListener("click",()=>{authMode=b.dataset.authMode;renderAuthMode();}));
$("verificationBackToSignIn").addEventListener("click",()=>{authMode="signin";$("authForm").reset();renderAuthMode();});
$("existingPhoneForm").addEventListener("submit",async e=>{
 e.preventDefault();
 const phone=String(new FormData(e.currentTarget).get("phone")||"").trim();
 if(!/^[+0-9().\s-]{7,25}$/.test(phone)||phone.replace(/\D/g,"").length<7){$("existingPhoneInput").setCustomValidity("Enter a valid mobile number, including your country code.");$("existingPhoneInput").reportValidity();$("existingPhoneInput").setCustomValidity("");return;}
 const button=$("saveExistingPhoneButton");button.disabled=true;button.textContent="Saving…";
 try{
  if(!session?.user?.id)throw new Error("Your sign-in session has expired. Please sign in again.");
  const{error}=await db.from("profiles").update({phone}).eq("id",session.user.id);if(error)throw error;
  await loadProfile();const returnJobId=pendingPhoneSetupReturnJobId;pendingPhoneSetupReturnJobId=null;
  closeModal(authModal);
  if(returnJobId)openApplicationPage(returnJobId,true);else toast("Your mobile number has been saved.");
 }catch(error){toast(error.message||"Could not save your mobile number.");}
 finally{button.disabled=false;button.innerHTML='Save mobile number <span aria-hidden="true">→</span>';}
});
$("openAiCareer").onclick=openAiCareer;
$("aiPromoForm").onsubmit=redeemAiPromo;
$("aiProfileForm").onsubmit=submitAiProfile;
$("aiApplySelected").onclick=submitAiApplications;
$("aiEditProfile").onclick=()=>{$("aiResults").hidden=true;$("aiProfileForm").hidden=false;$("aiIntro").textContent="Update your information and run the assessment again.";};
$("aiDownloadMaster").onclick=aiDownloadClick;$("aiMatches").onclick=aiDownloadClick;
$("aiCareerModal").onclick=e=>{if(e.target===aiCareerModal||e.target.closest("[data-close-ai]"))closeModal(aiCareerModal);};

$("detailModal").addEventListener("submit",async e=>{if(e.target.id==="applyForm"){e.preventDefault();await submitApplication(e.target);}});
document.addEventListener("submit",async e=>{if(e.target.id==="interviewForm"){e.preventDefault();await submitApplication(e.target);}});
document.addEventListener("click",async e=>{
const moreJobs=e.target.closest("[data-load-more-jobs]");if(moreJobs){e.preventDefault();visibleJobCount+=30;renderJobs();return;}
const save=e.target.closest("[data-save-job]"),share=e.target.closest("[data-share-job]"),cardNode=e.target.closest("[data-job-card]"),remove=e.target.closest("[data-remove-filter]"),apply=e.target.closest("[data-apply-job]"),close=e.target.closest("[data-close-job]"),aiOpen=e.target.closest("[data-open-ai-career]");
if(e.target.closest("[data-back-to-jobs]")){closeApplicationPage();return;}
if(aiOpen){await openAiCareer();return;}
if(save){e.stopPropagation();saveJob(save.dataset.saveJob,save);return;}
 if(share){e.preventDefault();e.stopPropagation();await shareJob(share.dataset.shareJob);return;}
if(remove){clearOneFilter(remove.dataset.removeFilter);return;}
if(apply){const job=jobs.find(j=>String(j.id)===String(apply.dataset.applyJob));if(!job)return;closeModal(detailModal);openApplicationPage(job.id);return;}
if(close){await closeJob(close.dataset.closeJob);return;}
if(e.target.closest("[data-close-modal]"))closeModal(detailModal);
if(e.target.closest("[data-close-post]"))closeModal(postModal);
if(e.target.closest("[data-close-auth]"))closeModal(authModal);
if(e.target.closest("[data-close-dashboard]"))closeModal(dashboardModal);
if(e.target.closest("#dashboardSignOut"))await signOut();
if(e.target===detailModal||e.target===postModal||e.target===authModal||e.target===dashboardModal)closeModal(e.target);
if(cardNode&&!e.target.closest("button")&&!e.target.closest("a"))openJob(cardNode.dataset.jobCard);
});
document.addEventListener("change",async e=>{const s=e.target.closest("[data-update-application]");if(s)await updateApplication(s.dataset.updateApplication,s.value);});
$("jobList").addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.matches("[data-job-card]")){e.preventDefault();openJob(e.target.dataset.jobCard);}});
document.addEventListener("keydown",e=>{if(e.key==="Escape")[detailModal,postModal,authModal,dashboardModal,aiCareerModal].forEach(m=>{if(!m.hidden)closeModal(m);});});
}
function countryCounts(values,max=5){
 const counts=new Map();for(const value of values){const label=String(value||"").trim();if(!label)continue;const key=label.toLocaleLowerCase(),item=counts.get(key)||{label,count:0};item.count++;counts.set(key,item);}
 return Array.from(counts.values()).sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label)).slice(0,max);
}
function renderCountryMarketPanel(country,localJobs){
 const root=$("countryMarketPanel");if(!root)return;
 const data=Array.isArray(localJobs)?localJobs:[];
 const name=String(country.name||"");
 const code=String(country.code||"").toUpperCase();
 const hue=(code.charCodeAt(0)*37+code.charCodeAt(1)*17)%360;
 const categories=countryCounts(data.map(job=>job.category),5);
 const locations=countryCounts(data.map(job=>job.location),5);
 const categoryHtml=categories.length?categories.map(item=>'<span class="country-market-chip">'+esc(item.label)+'</span>').join(""):'<span class="country-market-muted">Local job categories will appear as vacancies are published.</span>';
 const locationHtml=locations.length?locations.map(item=>'<span class="country-market-chip">'+esc(item.label)+'</span>').join(""):'<span class="country-market-muted">No employer locations have been published yet.</span>';
 const summary=data.length?'This page shows vacancies published specifically for '+esc(name)+'. Listings, job types and employer-provided locations are kept within this country feed.':'This is the dedicated job board for '+esc(name)+'. It will show vacancies published for this country, rather than mixing in listings from other markets.';
 root.hidden=false;root.removeAttribute("aria-hidden");root.className="country-market-section";root.style.setProperty("--country-hue",String(hue));
 root.innerHTML='<div class="country-market-inner"><div class="country-market-top"><div class="country-market-identity"><span class="country-market-flag" aria-hidden="true">'+esc(country.flag||"")+'</span><div><span class="section-kicker">'+(country.group==="Africa"?"AFRICA JOB MARKET":"LOCAL JOB MARKET")+' · '+esc(code)+'</span><h2 id="countryMarketTitle">Jobs and opportunities in '+esc(name)+'</h2><p>'+summary+'</p></div></div><div class="country-currency-card"><span>Currency reference</span><strong>'+esc(country.currency||"Not listed")+'</strong><small>Salary terms follow each employer’s listing.</small></div></div><div class="country-market-metrics"><div><span>Published local vacancies</span><strong>'+data.length+'</strong></div><div><span>Job categories listed</span><strong>'+countryCounts(data.map(job=>job.category),999).length+'</strong></div><div><span>Locations in listings</span><strong>'+countryCounts(data.map(job=>job.location),999).length+'</strong></div></div><div class="country-market-explore"><div><span class="country-market-label">ROLES IN '+esc(name.toUpperCase())+'</span><div class="country-market-chips">'+categoryHtml+'</div></div><div><span class="country-market-label">LOCATIONS IN CURRENT LISTINGS</span><div class="country-market-chips">'+locationHtml+'</div></div></div></div>';
}
function applyCountryPresentation(country){
 const code=String(country.code||"KE").toUpperCase();
 const name=String(country.name||"Kenya");
 const flag=String(country.flag||"");
 const hue=(code.charCodeAt(0)*37+code.charCodeAt(1)*17)%360;
 const data=Array.isArray(jobs)?jobs:[];
 const categories=countryCounts(data.map(job=>job.category),3).map(item=>item.label);
 const countText=data.length+" published local "+(data.length===1?"vacancy":"vacancies");
 const title=name+" Jobs & Vacancies | Casual, Part-time and Full-time Roles";
 const description=(data.length?"Explore "+data.length+" local job vacancies in "+name+"."+(categories.length?" Categories include "+categories.join(", ")+".":"")+" Applying is free.":"Find local job vacancies in "+name+". Browse casual, part-time and full-time opportunities as employers publish new roles. Applying is free.").slice(0,155);
 document.documentElement.lang="en-"+code.toLowerCase();
 document.title=title;
 const setMeta=(selector,value)=>{const node=document.querySelector(selector);if(node)node.setAttribute("content",value);};
 setMeta('meta[name="description"]',description);
 setMeta('meta[property="og:locale"]',"en_"+code);
 setMeta('meta[property="og:title"]',title);
 setMeta('meta[property="og:description"]',description);
 setMeta('meta[name="twitter:title"]',title);
 setMeta('meta[name="twitter:description"]',description);
 const canonical=document.querySelector('link[rel="canonical"]');
 if(canonical)canonical.href=window.location.origin+"/"+code.toLowerCase()+"/";
 const robots=document.querySelector('meta[name="robots"]');
 if(robots)robots.content=data.length?"index,follow,max-image-preview:large":"noindex,follow";
 const hero=document.querySelector(".hero");if(hero){hero.classList.add("country-hero");hero.style.setProperty("--country-hue",String(hue));}
 const eyebrow=document.querySelector(".hero .eyebrow");
 if(eyebrow)eyebrow.textContent=(flag?flag+" ":"")+name.toUpperCase()+" JOB MARKET";
 const heading=document.querySelector(".hero h1");
 if(heading)heading.innerHTML=data.length?"Find work in "+esc(name)+"<br><span>Explore "+data.length+" local "+(data.length===1?"vacancy.":"vacancies.")+"</span>":"Your next opportunity in "+esc(name)+"<br><span>starts with one search.</span>";
 const heroCopy=document.querySelector(".hero-copy");
 if(heroCopy)heroCopy.textContent=data.length?"Explore "+countText+" in "+name+(categories.length?", including "+categories.join(", "):"")+". Search by city, region or job title. Applying through Casual Jobs is free.":"Search the dedicated job board for "+name+". Only vacancies published for "+name+" appear here. Search by city, region or role, and apply without recruitment fees.";
 const locationInput=$("locationInput");if(locationInput)locationInput.placeholder="City, region or postcode in "+name;
 const heroFoot=document.querySelector(".hero-foot");
 if(heroFoot){const trust=heroFoot.querySelector(".hero-trust>span:last-child");if(trust)trust.textContent="Local opportunities in "+name;const note=heroFoot.querySelector(".hero-note");if(note)note.textContent=(country.currency||"Local currency")+" · local job market";}
 const decorTop=document.querySelector(".decor-card-top span:last-child");if(decorTop)decorTop.textContent="Explore jobs in "+name;
 const decorBottom=document.querySelector(".decor-card-bottom span:last-child");if(decorBottom)decorBottom.textContent=data.length+" local "+(data.length===1?"vacancy":"vacancies");
 const currencyStat=$("statCurrency");if(currencyStat)currencyStat.textContent=country.currency||"—";
 const currencyLabel=$("statCurrencyLabel");if(currencyLabel)currencyLabel.textContent="local currency reference";
 const marketKicker=document.querySelector(".jobs-section .section-kicker");if(marketKicker)marketKicker.textContent=name.toUpperCase()+" JOB BOARD";
 const marketHeading=document.querySelector(".jobs-section .section-heading h2");if(marketHeading)marketHeading.innerHTML="Find work in <span>"+esc(name)+"</span>.";
 const subtitle=document.querySelector(".section-subtitle");if(subtitle)subtitle.textContent="Explore published vacancies in "+name+". This feed is limited to local listings assigned to this country.";
 const viewNote=document.querySelector(".view-note");if(viewNote)viewNote.textContent="Local listings for "+name;
 const howKicker=document.querySelector(".how-intro .section-kicker");if(howKicker)howKicker.textContent="A LOCAL JOB SEARCH IN "+name.toUpperCase();
 const seoKicker=document.querySelector(".seo-content-section .section-kicker");if(seoKicker)seoKicker.textContent="LOCAL JOB SEARCH · "+name.toUpperCase();
 const seoHeading=$("seo-content-title");if(seoHeading)seoHeading.textContent="Find current jobs in "+name;
 const seoIntro=document.querySelector(".seo-intro");if(seoIntro)seoIntro.textContent=data.length?"Casual Jobs displays "+countText+" assigned to "+name+"."+ (categories.length?" Categories include "+categories.join(", ")+".":"")+" Search the locations shown by employers, review each role’s requirements and check the salary currency on the listing.":"This is the dedicated Casual Jobs homepage for "+name+". It displays only vacancies assigned to "+name+", with local job locations and salary details supplied by employers. New roles will appear here when published.";
 const categoryBlock=document.querySelector(".seo-category-block");if(categoryBlock){const listed=countryCounts(data.map(job=>job.category),12);categoryBlock.innerHTML='<h3>Job categories in '+esc(name)+'</h3><div class="seo-category-links">'+(listed.length?listed.map(item=>'<span class="seo-country-category">'+esc(item.label)+'</span>').join(""):'<span class="seo-country-category">Local categories will appear when vacancies are published.</span>')+'</div>';}
 document.querySelectorAll('a[href="/jobs/"]').forEach(link=>{link.href="/"+code.toLowerCase()+"/#jobs";});
 const directoryLink=document.querySelector(".seo-directory-link a");if(directoryLink){directoryLink.href="/"+code.toLowerCase()+"/#jobs";directoryLink.textContent="Browse jobs in "+name+" →";}
 const emptyHeading=$("emptyState")?.querySelector("h3");if(emptyHeading)emptyHeading.textContent="No published vacancies in "+name+" just yet";
 const emptyCopy=$("emptyState")?.querySelector("p");if(emptyCopy)emptyCopy.textContent="This is the "+name+" vacancy board. It only shows jobs assigned to "+name+". New local roles will appear here when published.";
 const aiKicker=document.querySelector("#ai-career .section-kicker");if(aiKicker)aiKicker.textContent="CASUAL JOBS IN "+name.toUpperCase()+" · AI CAREER ASSISTANT · INVITATION ONLY";
 renderCountryMarketPanel(country,data);
}
async function initCountrySelector(){
 const select=$("countrySelect");
 if(!select)return;
 try{
  const response=await fetch("/country-catalog.json",{headers:{"Accept":"application/json"}});
  if(!response.ok)throw new Error("Country directory could not be loaded.");
  const countries=await response.json();
  COUNTRY_CATALOG=countries;
  const routeMatch=window.location.pathname.match(/^\/([a-z]{2})\/?$/i);
  const routeCode=routeMatch?routeMatch[1].toUpperCase():"";
  const routeCountry=countries.find(item=>item.code===routeCode)||null;
  COUNTRY_CONTEXT=window.COUNTRY_CONTEXT||routeCountry||null;
  if(COUNTRY_CONTEXT)applyCountryPresentation(COUNTRY_CONTEXT);
  select.innerHTML="";
  const choose=document.createElement("option");choose.value="";choose.textContent="Choose country";select.appendChild(choose);
  for(const groupName of ["Africa","Other"]){
   const group=document.createElement("optgroup");group.label=groupName==="Africa"?"African countries":"Other countries and territories";
   countries.filter(x=>x.group===groupName).sort((a,b)=>a.name.localeCompare(b.name)).forEach(country=>{
    const option=document.createElement("option");option.value=country.code;option.textContent=country.flag+" "+country.name+(country.currency?" · "+country.currency:"");group.appendChild(option);
   });
   select.appendChild(group);
  }
  select.value=COUNTRY_CONTEXT?.code||"";
  select.addEventListener("change",async()=>{
   const code=select.value.toUpperCase();if(!/^[A-Z]{2}$/.test(code))return;
   try{localStorage.setItem("casualjobs.country",code);}catch(_){}
   if(db&&session){const{error}=await db.from("profiles").update({preferred_country_code:code}).eq("id",session.user.id);if(error)console.warn("Could not save preferred country",error);}
   window.location.assign("/"+code.toLowerCase()+"/");
  });
 }catch(error){console.warn("Country selector unavailable",error);select.innerHTML='<option value="">Country selector unavailable</option>';}
}
async function init(){
 $("currentYear").textContent=String(new Date().getFullYear());updateModeUI();accountUI();await initCountrySelector();bindEvents();renderJobs();
 document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"){recordPresenceHeartbeat();recordVisitorHeartbeat();}});
 if(db){
  startVisitorHeartbeat();
  db.auth.onAuthStateChange((_event,next)=>{session=next;profile=null;accountUI();setTimeout(async()=>{if(session)await loadProfile();if(session)startPresenceHeartbeat();else stopPresenceHeartbeat();await loadJobs();const routeId=pendingApplicationRoute();if(routeId)openApplicationPage(routeId,true);},0);});
  const{data,error}=await db.auth.getSession();if(error)console.error(error);session=data?.session||null;if(session){await loadProfile();startPresenceHeartbeat();}await loadJobs();accountUI();
 }
 const routeId=pendingApplicationRoute();if(routeId)openApplicationPage(routeId,true);
 window.addEventListener("popstate",()=>{const match=String(window.location.hash||"").match(/^#apply\/([^/?#]+)/);if(match){let routeId=match[1];try{routeId=decodeURIComponent(routeId);}catch(error){}openApplicationPage(routeId,true);}else if(!$("applicationPage").hidden)closeApplicationPage(false);});
}
init();
