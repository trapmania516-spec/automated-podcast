(() => {
"use strict";
const $=id=>document.getElementById(id),player=$("watchPlayer");if(!player)return;
const config=window.WORKWELL_CONFIG||{SUPABASE_URL:"https://alsdctyhfabyuuiephlh.supabase.co",SUPABASE_ANON_KEY:"sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI"};
const apiBase=String(config.SUPABASE_URL||"").replace(/\/+$/,""),endpoint=apiBase+"/functions/v1/ai-learning-videos",featuredEndpoint=apiBase+"/functions/v1/featured-video";
const params=new URLSearchParams(window.location.search),id=params.get("v")||"",isFeatured=params.get("featured")==="1";
let activeVideoId=id;
const db=window.supabase?.createClient?window.supabase.createClient(config.SUPABASE_URL,config.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}):null;

function safe(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function initials(v){return String(v||"Member").trim().split(/\s+/).slice(0,2).map(p=>p[0]||"").join("").toUpperCase();}
function date(v){if(!v)return"";const d=new Date(v);return Number.isNaN(d.getTime())?"":new Intl.DateTimeFormat("en-KE",{timeZone:"Africa/Nairobi",dateStyle:"long"}).format(d);}
function commentDate(v){const d=new Date(v);return Number.isNaN(d.getTime())?"":new Intl.DateTimeFormat("en-KE",{timeZone:"Africa/Nairobi",month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"}).format(d);}
async function getJson(url){const r=await fetch(url,{method:"GET",headers:{apikey:config.SUPABASE_ANON_KEY||""},cache:"no-store"});if(!r.ok)throw new Error("The video service returned "+r.status+".");return r.json();}

function playerStatus(message){const node=$("watchPlaybackStatus");if(node)node.textContent=message||"";}
function showVideo(v){
 const frame=$("watchYoutubePlayer");
 $("watchCategory").textContent=v.category||"AI Money Lesson";
 $("watchTitle").textContent=v.title||"AI learning video";
 $("watchDate").textContent=v.createdAt?"Published "+date(v.createdAt):"";
 $("watchDescription").textContent=v.description||"Watch this practical lesson and explore more AI learning videos.";
 document.title=(v.title||"Watch AI lesson")+" | AI Money Classroom";
 const meta=document.querySelector('meta[name="description"]');if(meta)meta.content=v.description||v.title||"Watch free AI money tutorials.";
 $("watchLoading").hidden=true;$("watchLayout").hidden=false;

 if(v.youtubeEmbedUrl){
  player.pause();player.removeAttribute("src");player.hidden=true;frame.hidden=false;frame.src=v.youtubeEmbedUrl;
  playerStatus("YouTube video player");
  return;
 }
 frame.hidden=true;frame.removeAttribute("src");player.hidden=false;
 player.pause();
 player.removeAttribute("src");
 player.preload="auto";player.autoplay=true;player.muted=true;player.defaultMuted=true;player.playsInline=true;
 player.controls=true;
 if("fetchPriority" in player)player.fetchPriority="high";
 if(v.thumbnailUrl)player.poster=v.thumbnailUrl;else player.removeAttribute("poster");
 player.onerror=()=>{
  const code=player.error?.code;
  playerStatus(code===4
   ?"This MP4 codec is not supported by this browser. It needs an H.264/AAC-compatible version."
   :"The video could not be loaded from storage. Check the R2 video file and its range playback.");
 };
 player.onwaiting=()=>playerStatus("Buffering video…");
 player.onplaying=()=>playerStatus("Playing. Sound starts muted automatically; use the player volume control to turn it on.");
 player.oncanplay=()=>{if(player.paused)playerStatus("Ready. Starting playback…");};
 player.src=v.videoUrl;player.load();
 const attempt=player.play();
 if(attempt&&typeof attempt.catch==="function")attempt.catch(()=>playerStatus("Press Play to start. Your browser blocked automatic playback."));
}
function commentStatus(msg,ok){const n=$("commentStatus");if(n){n.textContent=msg||"";n.style.color=ok?"#317447":"";}}
function signInStatus(msg){const n=$("commentSignInStatus");if(n)n.textContent=msg||"";}
function updateAuth(session){
 const yes=Boolean(session?.user);
 $("commentSignedOut").hidden=yes;$("commentSignedIn").hidden=!yes;
 if(yes){$("commentSignedInAs").textContent="Commenting as "+(session.user.email||"your account");signInStatus("");}
}
async function loadComments(){
 if(!db||!activeVideoId)return;
 try{
  const result=await db.from("ai_learning_video_comments").select("id,display_name,body,created_at")
   .eq("video_id",activeVideoId).order("created_at",{ascending:false}).limit(100);
  if(result.error)throw result.error;
  const rows=Array.isArray(result.data)?result.data:[];
  $("commentCount").textContent=rows.length+(rows.length===1?" comment":" comments");
  $("commentList").innerHTML=rows.length?rows.map(x=>'<article class="ai-comment-item"><span class="ai-comment-avatar" aria-hidden="true">'+safe(initials(x.display_name))+'</span><div class="ai-comment-content"><strong>'+safe(x.display_name||"Member")+'</strong><time datetime="'+safe(x.created_at)+'">'+safe(commentDate(x.created_at))+'</time><p>'+safe(x.body)+'</p></div></article>').join(""):'<p class="ai-watch-loading">No comments yet. Be the first to start the conversation.</p>';
 }catch(error){
  $("commentList").innerHTML='<p class="ai-watch-loading">Comments could not be loaded right now.</p>';
  commentStatus(error.message||"Could not load comments.",false);
 }
}
async function initComments(){
 const section=$("commentsSection");if(!section)return;
 if(!/^[0-9a-f-]{36}$/i.test(activeVideoId)){section.hidden=true;return;}
 section.hidden=false;
 if(!db){
  $("commentSignedOut").hidden=false;$("commentSignedIn").hidden=true;
  signInStatus("Sign-in service unavailable. Refresh the page and try again.");
  $("commentList").innerHTML='<p class="ai-watch-loading">Comments are temporarily unavailable.</p>';return;
 }
 $("commentSignInForm").addEventListener("submit",async e=>{
  e.preventDefault();const b=$("commentSignInButton");b.disabled=true;signInStatus("Signing in…");
  try{
   const r=await db.auth.signInWithPassword({email:String($("commentEmail").value||"").trim(),password:String($("commentPassword").value||"")});
   if(r.error)throw r.error;signInStatus("");
  }catch(error){signInStatus(error.message||"Sign-in failed. Check your email and password.");}
  finally{b.disabled=false;}
 });
 $("videoCommentForm").addEventListener("submit",async e=>{
  e.preventDefault();const body=String($("videoCommentText").value||"").trim();
  if(body.length<2||body.length>1000){commentStatus("Comments must be between 2 and 1,000 characters.",false);return;}
  const b=$("postVideoCommentButton");b.disabled=true;commentStatus("Posting comment…",false);
  try{
   const u=await db.auth.getUser();if(u.error)throw u.error;if(!u.data.user)throw new Error("Sign in before posting a comment.");
   const r=await db.from("ai_learning_video_comments").insert({video_id:activeVideoId,user_id:u.data.user.id,body});
   if(r.error)throw r.error;
   $("videoCommentText").value="";commentStatus("Your comment has been posted.",true);await loadComments();
  }catch(error){commentStatus(error.message||"Your comment could not be posted.",false);}
  finally{b.disabled=false;}
 });
 const session=await db.auth.getSession();if(session.error)signInStatus(session.error.message);
 updateAuth(session.data?.session||null);
 db.auth.onAuthStateChange((_event,next)=>updateAuth(next));
 await loadComments();
}
function related(v){
 const thumb=v.thumbnailUrl
  ?'<img class="ai-hub-thumbnail-image" src="'+safe(v.thumbnailUrl)+'" alt="'+safe(v.title)+'" loading="lazy" decoding="async">'
  :'<div class="yt-thumbnail-no-poster"></div>';
 return '<a class="ai-watch-related-card" href="/ai-videos/watch/?v='+encodeURIComponent(v.id)+'"><div class="ai-hub-thumbnail">'+thumb+'<span class="ai-hub-play" aria-hidden="true">▶</span></div><div class="ai-watch-related-copy"><strong>'+safe(v.title)+'</strong><small>'+safe(v.sourceChannelName||"AI Money Classroom")+' · '+safe(date(v.createdAt))+'</small></div></a>';
}
async function loadRelated(){
 try{
  const d=await getJson(endpoint),rows=(Array.isArray(d.videos)?d.videos:[]).filter(v=>v.id!==activeVideoId).slice(0,10);
  $("relatedVideos").innerHTML=rows.length?rows.map(related).join(""):'<p class="ai-watch-loading">More videos will appear here when they are published.</p>';
 }catch(_){$("relatedVideos").innerHTML='<p class="ai-watch-loading">More videos will appear here soon.</p>';}
}
function showError(message){
 $("watchLoading").hidden=true;$("watchLayout").hidden=true;$("watchError").hidden=false;
 if(message)$("watchErrorCopy").textContent=message;
}
function initMenu(){
 const menuButton=$("ytSidebarToggle"),backdrop=$("ytSidebarBackdrop"),compact=window.matchMedia("(max-width: 920px)");
 function isOpen(){return compact.matches?document.body.classList.contains("yt-sidebar-open"):!document.body.classList.contains("yt-sidebar-collapsed");}
 function setOpen(open){
  if(compact.matches){document.body.classList.toggle("yt-sidebar-open",open);document.body.classList.remove("yt-sidebar-collapsed");}
  else{document.body.classList.toggle("yt-sidebar-collapsed",!open);document.body.classList.remove("yt-sidebar-open");}
  if(menuButton)menuButton.setAttribute("aria-expanded",open?"true":"false");
  if(backdrop)backdrop.hidden=!(compact.matches&&open);
 }
 menuButton?.addEventListener("click",()=>setOpen(!isOpen()));
 backdrop?.addEventListener("click",()=>setOpen(false));
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&isOpen())setOpen(false);});
 compact.addEventListener("change",()=>setOpen(!compact.matches));
 setOpen(!compact.matches);
 $("watchSearchForm")?.addEventListener("submit",e=>{
  e.preventDefault();
  const query=String($("watchSearch")?.value||"").trim();
  window.location.href="/ai-videos/"+(query?"?q="+encodeURIComponent(query):"");
 });
}
async function init(){
 initMenu();
 if(!isFeatured&&!/^[0-9a-f-]{36}$/i.test(id)){showError("This video link is not valid.");return;}
 try{
  let video=null;
  if(isFeatured){
   const featured=await getJson(featuredEndpoint);
   if(!featured.active||!featured.videoId)throw new Error("The featured video is not linked to the video library yet.");
   activeVideoId=featured.videoId;
   const payload=await getJson(endpoint+"?id="+encodeURIComponent(activeVideoId));
   video=payload.video;
  }else{
   const payload=await getJson(endpoint+"?id="+encodeURIComponent(activeVideoId));
   video=payload.video;
  }
  if(!video?.videoUrl&&!video?.youtubeEmbedUrl)throw new Error("The stored video file is not available.");
  showVideo(video);
  await Promise.all([loadRelated(),initComments()]);
 }catch(error){showError(error.message||"This video is unavailable.");}
}
init();
})();