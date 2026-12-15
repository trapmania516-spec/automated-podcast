(() => {
"use strict";
const $=id=>document.getElementById(id),player=$("watchPlayer");if(!player)return;
const config=window.WORKWELL_CONFIG||{SUPABASE_URL:"https://alsdctyhfabyuuiephlh.supabase.co",SUPABASE_ANON_KEY:"sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI"};
const apiBase=String(config.SUPABASE_URL||"").replace(/\/+$/,""),endpoint=apiBase+"/functions/v1/ai-learning-videos",featuredEndpoint=apiBase+"/functions/v1/featured-video";
const params=new URLSearchParams(window.location.search);
const pathVideoMatch=window.location.pathname.match(/-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i);
const id=params.get("v")||pathVideoMatch?.[1]||"",isFeatured=params.get("featured")==="1";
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
 $("watchTitle").textContent=v.title||"AI learning video";
 $("watchDate").textContent=v.createdAt?"Published "+date(v.createdAt):"";
 $("watchDescription").textContent=v.description||"Watch this practical lesson and explore more AI learning videos.";
 document.title=(v.title||"Watch AI lesson")+" | AI Money Classroom | Casual Jobs Kenya";
 const meta=document.querySelector('meta[name="description"]');if(meta)meta.content=v.description||"Watch this free practical AI tutorial from Casual Jobs Kenya.";
 const ogTitle=document.querySelector('meta[property="og:title"]');if(ogTitle)ogTitle.content=v.title||"AI Money Classroom video";
 const ogDescription=document.querySelector('meta[property="og:description"]');if(ogDescription)ogDescription.content=v.description||"A free practical AI learning video from Casual Jobs Kenya.";
 const ogImage=document.querySelector('meta[property="og:image"]');if(ogImage&&v.thumbnailUrl)ogImage.content=v.thumbnailUrl;
 const twitterImage=document.querySelector('meta[name="twitter:image"]');if(twitterImage&&v.thumbnailUrl)twitterImage.content=v.thumbnailUrl;
 $("watchLoading").hidden=true;$("watchLayout").hidden=false;

 if(v.youtubeEmbedUrl){
  player.pause();player.removeAttribute("src");player.hidden=true;frame.hidden=false;frame.src=v.youtubeEmbedUrl;
  playerStatus("YouTube video player");
  return;
 }
 frame.hidden=true;frame.removeAttribute("src");player.hidden=false;
 player.pause();
 player.removeAttribute("src");
 player.preload="auto";player.autoplay=true;player.muted=false;player.defaultMuted=false;player.volume=1;player.playsInline=true;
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
 player.onplaying=()=>playerStatus("Playing with sound.");
 player.oncanplay=()=>{if(player.paused)playerStatus("Ready. Starting playback…");};
 player.src=v.videoUrl;player.load();
 const attempt=player.play();
 if(attempt&&typeof attempt.catch==="function")attempt.catch(()=>playerStatus("Tap Play to start with sound."));
}
function commentStatus(msg,ok){const n=$("commentStatus");if(n){n.textContent=msg||"";n.style.color=ok?"#317447":"";}}
function signInStatus(msg){const n=$("commentSignInStatus");if(n)n.textContent=msg||"";}
function updateAuth(_session){ /* Guest comments are enabled; no sign-in required. */ }
const COMMENT_USERNAME_KEY="ai_money_classroom_comment_username_v1";
let commentUsername="";
function validCommentUsername(value){
 const name=String(value||"").trim();
 return name.length>=2&&name.length<=40;
}
function displaySavedCommentUsername(value){
 const entry=$("commentNameEntry"),identity=$("commentIdentity"),label=$("commentIdentityLabel"),input=$("commentDisplayName");
 commentUsername=String(value||"").trim();
 if(entry)entry.hidden=true;
 if(identity)identity.hidden=false;
 if(label)label.textContent="Commenting as @"+commentUsername;
 if(input)input.value=commentUsername;
}
function initCommentUsername(){
 const input=$("commentDisplayName"),change=$("changeCommentNameButton");
 let saved="";
 try{saved=localStorage.getItem(COMMENT_USERNAME_KEY)||"";}catch(_){}
 if(validCommentUsername(saved))displaySavedCommentUsername(saved);
 else{
  const entry=$("commentNameEntry"),identity=$("commentIdentity");
  if(entry)entry.hidden=false;
  if(identity)identity.hidden=true;
 }
 input?.addEventListener("blur",()=>{
  const value=String(input.value||"").trim();
  if(!value)return;
  if(!validCommentUsername(value)){
   commentStatus("Your username must be between 2 and 40 characters.",false);
   return;
  }
  try{localStorage.setItem(COMMENT_USERNAME_KEY,value);}catch(_){}
  displaySavedCommentUsername(value);
 });
 change?.addEventListener("click",()=>{
  const entry=$("commentNameEntry"),identity=$("commentIdentity");
  if(entry)entry.hidden=false;
  if(identity)identity.hidden=true;
  if(input){input.value=commentUsername;input.focus();input.select();}
 });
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
  $("commentCompose").hidden=true;
  $("commentList").innerHTML='<p class="ai-watch-loading">Comments are temporarily unavailable.</p>';return;
 }
 initCommentUsername();
 const commentForm=$("videoCommentForm");
 if(commentForm)commentForm.addEventListener("submit",async e=>{
  e.preventDefault();
  const input=$("commentDisplayName");
  const displayName=String(commentUsername||input?.value||"").trim();
  const body=String($("videoCommentText").value||"").trim();
  if(!validCommentUsername(displayName)){commentStatus("Your username must be between 2 and 40 characters.",false);input?.focus();return;}
  if(!commentUsername){
   try{localStorage.setItem(COMMENT_USERNAME_KEY,displayName);}catch(_){}
   displaySavedCommentUsername(displayName);
  }
  if(body.length<2||body.length>1000){commentStatus("Comments must be between 2 and 1,000 characters.",false);return;}
  const b=$("postVideoCommentButton");b.disabled=true;commentStatus("Posting comment…",false);
  try{
   const sessionResult=await db.auth.getSession();
   if(sessionResult.error)throw sessionResult.error;
   const user=sessionResult.data?.session?.user||null;
   const r=await db.from("ai_learning_video_comments").insert({
    video_id:activeVideoId,user_id:user?.id||null,display_name:displayName,body
   });
   if(r.error)throw r.error;
   $("videoCommentText").value="";commentStatus("Your comment has been posted.",true);await loadComments();
  }catch(error){commentStatus(error.message||"Your comment could not be posted.",false);}
  finally{b.disabled=false;}
 });
 await loadComments();
}
function related(v){
 const thumb=v.thumbnailUrl
  ?'<img class="ai-hub-thumbnail-image" src="'+safe(v.thumbnailUrl)+'" alt="'+safe(v.title)+'" loading="lazy" decoding="async">'
  :'<div class="yt-thumbnail-no-poster"></div>';
 const slug=String(v.title||"ai-learning-video").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,72).replace(/-+$/g,"")||"ai-learning-video";
 return '<a class="ai-watch-related-card" href="/ai-videos/watch/'+slug+'-'+encodeURIComponent(v.id)+'/"><div class="ai-hub-thumbnail">'+thumb+'<span class="ai-hub-play" aria-hidden="true">▶</span></div><div class="ai-watch-related-copy"><strong>'+safe(v.title)+'</strong><small>'+safe(v.sourceChannelName||"AI Money Classroom")+' · '+safe(date(v.createdAt))+'</small></div></a>';
}
async function loadRelated(){
 try{
  const d=await getJson(endpoint),rows=(Array.isArray(d.videos)?d.videos:[]).filter(v=>v.id!==activeVideoId).slice(0,10);
  $("relatedVideos").innerHTML=rows.length?rows.map(related).join(""):'<p class="ai-watch-loading">More videos will appear here when they are published.</p>';
 }catch(_){$("relatedVideos").innerHTML='<p class="ai-watch-loading">More videos will appear here soon.</p>';}
}
function showError(message){
 const loading=$("watchLoading");if(loading)loading.hidden=true;
 const error=$("watchError");if(error){error.hidden=false;const copy=error.querySelector("p");if(copy)copy.textContent=message||"This video is unavailable or is no longer published.";}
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
}
async function init(){
 initMenu();
 if(!isFeatured&&!/^[0-9a-f-]{36}$/i.test(id)){showError("This video link is not valid. Browse the published lessons and choose a video to watch.");return;}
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
  await Promise.allSettled([loadRelated(),initComments()]);
 }catch(_error){showError("This video is unavailable or is no longer published. Return to the AI Money Classroom to browse available lessons.");}
}
init();
})();