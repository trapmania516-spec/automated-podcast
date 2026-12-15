(() => {
"use strict";
const $=id=>document.getElementById(id),grid=$("videoGrid");if(!grid)return;
const config=window.WORKWELL_CONFIG||{SUPABASE_URL:"https://alsdctyhfabyuuiephlh.supabase.co",SUPABASE_ANON_KEY:"sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI"};
const endpoint=String(config.SUPABASE_URL||"").replace(/\/+$/,"")+"/functions/v1/ai-learning-videos";
let videos=[],activeCategory="all",searchText="";
function safe(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function date(v){if(!v)return"";const d=new Date(v);return Number.isNaN(d.getTime())?"":new Intl.DateTimeFormat("en-KE",{timeZone:"Africa/Nairobi",month:"short",day:"numeric",year:"numeric"}).format(d);}
function initials(n){return String(n||"AI Money Classroom").trim().split(/\s+/).slice(0,2).map(p=>p[0]||"").join("").toUpperCase();}
function card(v){
 const title=safe(v.title),channel=safe(v.sourceChannelName||"AI Money Classroom");
 const video=v;
 const thumb=video.thumbnailUrl?'<img class="ai-hub-thumbnail-image yt-video-thumbnail-image" src="'+safe(video.thumbnailUrl)+'" alt="" loading="lazy" decoding="async">':'<span class="yt-thumbnail-unavailable">Thumbnail unavailable</span>';
 return '<a class="yt-video-card" href="/ai-videos/watch/?v='+encodeURIComponent(v.id)+'" aria-label="Watch '+title+'"><div class="yt-video-thumbnail">'+thumb+'<span class="yt-video-play" aria-hidden="true">▶</span></div><div class="yt-video-card-meta"><span class="yt-channel-avatar" aria-hidden="true">'+safe(initials(channel))+'</span><div class="yt-video-card-copy"><h2 title="'+title+'">'+title+'</h2><p class="yt-video-channel">'+channel+'</p><p class="yt-video-date">'+safe(date(v.createdAt))+'</p></div><span class="yt-video-more" aria-hidden="true">⋮</span></div></a>';
}
function filtered(){
 let rows=videos.filter(v=>(activeCategory==="all"||String(v.category||"").toLowerCase()===activeCategory.toLowerCase())&&[v.title,v.description,v.category,v.sourceChannelName].join(" ").toLowerCase().includes(searchText));
 const sort=$("videoSort")?.value||"newest";if(sort==="oldest")rows=rows.slice().reverse();if(sort==="title")rows=rows.slice().sort((a,b)=>String(a.title).localeCompare(String(b.title)));return rows;
}
function render(){
 const rows=filtered();$("videoResultCount").textContent=rows.length+(rows.length===1?" video":" videos");grid.innerHTML=rows.map(card).join("");$("videoEmpty").hidden=rows.length>0;
 if(!rows.length){$("videoEmptyTitle").textContent=videos.length?"No matching videos":"No videos published yet";$("videoEmptyCopy").textContent=videos.length?"Try another search or choose a different category.":"Paste a YouTube video link in the admin dashboard. Its own title and thumbnail will appear here.";}
}
function category(c){
 activeCategory=c||"all";document.querySelectorAll("[data-category]").forEach(b=>{const on=String(b.dataset.category||"all").toLowerCase()===activeCategory.toLowerCase();b.classList.toggle("active",on);if(b.classList.contains("yt-chip"))b.setAttribute("aria-pressed",on?"true":"false");});render();
}
async function load(){
 try{const r=await fetch(endpoint,{method:"GET",headers:{apikey:config.SUPABASE_ANON_KEY||""}});if(!r.ok)throw new Error("The video library could not be loaded.");const data=await r.json();videos=Array.isArray(data.videos)?data.videos:[];render();}
 catch(e){grid.innerHTML="";$("videoResultCount").textContent="Videos are temporarily unavailable";$("videoEmpty").hidden=false;$("videoEmptyTitle").textContent="We could not load the videos";$("videoEmptyCopy").textContent=e.message||"Please refresh the page and try again.";}
}
document.querySelectorAll("[data-category]").forEach(b=>b.addEventListener("click",()=>{category(b.dataset.category);document.body.classList.remove("yt-sidebar-open");}));
$("videoSearch").addEventListener("input",e=>{searchText=String(e.target.value||"").trim().toLowerCase();render();});
$("videoSearchClear").addEventListener("click",()=>{$("videoSearch").value="";searchText="";render();$("videoSearch").focus();});
$("videoSort").addEventListener("change",render);
$("clearVideoFilters").addEventListener("click",()=>{$("videoSearch").value="";searchText="";category("all");});
$("ytSidebarToggle")?.addEventListener("click",()=>document.body.classList.toggle("yt-sidebar-open"));
load();
})();