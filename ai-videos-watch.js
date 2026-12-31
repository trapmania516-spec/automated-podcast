(() => {
"use strict";
const $=id=>document.getElementById(id),player=$("watchPlayer");if(!player)return;
const config=window.WORKWELL_CONFIG||{SUPABASE_URL:"https://alsdctyhfabyuuiephlh.supabase.co",SUPABASE_ANON_KEY:"sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI"};
const apiBase=String(config.SUPABASE_URL||"").replace(/\/+$/,""),endpoint=apiBase+"/functions/v1/ai-learning-videos",featuredEndpoint=apiBase+"/functions/v1/featured-video";
const params=new URLSearchParams(window.location.search);
const creatorVideoId=params.get("creator")||"";
const creatorEndpoint=apiBase+"/functions/v1/photo-earn";
const CREATOR_VIEWER_KEY="casualJobsPhotoViewerV1";
let creatorVideo=null;
function getCreatorViewerId(){
 try{let id=localStorage.getItem(CREATOR_VIEWER_KEY)||"";if(!/^[0-9a-f-]{36}$/i.test(id)){id=window.crypto.randomUUID();localStorage.setItem(CREATOR_VIEWER_KEY,id);}return id;}
 catch(_){return window.crypto.randomUUID();}
}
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
 const title=String(v.title||"AI learning video").trim();
 const description=String(v.description||"").trim()||"Watch this free practical AI tutorial from AI Money Classroom by Casual Jobs Kenya. Explore the tools, skills and workflow demonstrated in this lesson.";
 const category=String(v.category||"AI learning").trim();
 const sourceNode=$("watchSource");
 if(sourceNode)sourceNode.textContent=creatorVideoId?"Community creator":"Source: Casual Jobs Kenya";
 $("watchTitle").textContent=title;
 $("watchDate").textContent=v.createdAt?"Published "+date(v.createdAt):"";
 $("watchDescription").textContent=description;
 const contextPanel=document.querySelector(".ai-watch-context");if(contextPanel)contextPanel.hidden=!!creatorVideoId;
 const categoryNode=$("watchCategory");
 if(categoryNode)categoryNode.textContent=category;
 document.title=title+" | AI Money Classroom | Casual Jobs Kenya";
 const canonical=creatorVideoId
  ?window.location.origin+"/ai-videos/watch/?creator="+encodeURIComponent(creatorVideoId)
  :window.location.origin+window.location.pathname;
 const canonicalNode=document.querySelector('link[rel="canonical"]');
 if(canonicalNode)canonicalNode.href=canonical;
 const updateMeta=(selector,value)=>{const node=document.querySelector(selector);if(node)node.content=value;};
 if(creatorVideoId)updateMeta('meta[name="robots"]',"index,follow,max-image-preview:large,max-video-preview:-1");
 updateMeta('meta[name="description"]',description.slice(0,300));
 updateMeta('meta[property="og:title"]',title);
 updateMeta('meta[property="og:description"]',description.slice(0,300));
 updateMeta('meta[property="og:url"]',canonical);
 updateMeta('meta[property="og:type"]',"video.other");
 updateMeta('meta[property="og:image"]',v.thumbnailUrl||"");
 updateMeta('meta[property="og:image:alt"]',title);
 updateMeta('meta[name="twitter:title"]',title);
 updateMeta('meta[name="twitter:description"]',description.slice(0,300));
 updateMeta('meta[name="twitter:image"]',v.thumbnailUrl||"");
 updateMeta('meta[name="twitter:card"]',"summary_large_image");
 $("watchLoading").hidden=true;$("watchLayout").hidden=false;

 if(v.youtubeEmbedUrl){
  player.pause();
  if(player.hasAttribute("src")){player.removeAttribute("src");player.load();}
  player.hidden=true;frame.hidden=false;
  if(frame.src!==v.youtubeEmbedUrl)frame.src=v.youtubeEmbedUrl;
  initYoutubeViewTracking(frame);
  playerStatus("YouTube video player");
  return;
 }
 frame.hidden=true;frame.removeAttribute("src");player.hidden=false;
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
 const source=String(v.videoUrl||"");
 if((player.getAttribute("src")||"")!==source){
  player.pause();player.src=source;player.load();
 }else if(player.readyState===0){
  player.load();
 }
 const attempt=player.play();
 if(attempt&&typeof attempt.catch==="function")attempt.catch(()=>playerStatus("Tap Play to start with sound."));
}
function commentStatus(msg,ok){const n=$("commentStatus");if(n){n.textContent=msg||"";n.style.color=ok?"#317447":"";}}
function signInStatus(msg){const n=$("commentSignInStatus");if(n)n.textContent=msg||"";}
function updateAuth(_session){ /* Guest comments are enabled; no sign-in required. */ }
const COMMENT_USERNAME_KEY="ai_money_classroom_comment_username_v1";
const VIEWER_ID_KEY="casual_jobs_ai_video_viewer_v1";
let anonymousViewerId=null;
let viewTrackingComplete=false;
let viewTrackingInFlight=false;
let nativeWatchedSeconds=0;
let nativeLastTime=null;
let youtubeWatchedSeconds=0;
let youtubeWatchTimer=null;
let youtubePlayer=null;

function createViewerUuid(){
 if(window.crypto?.randomUUID)return window.crypto.randomUUID();
 const bytes=window.crypto.getRandomValues(new Uint8Array(16));
 bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const hex=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
 return hex.slice(0,8)+"-"+hex.slice(8,12)+"-"+hex.slice(12,16)+"-"+hex.slice(16,20)+"-"+hex.slice(20);
}
function getAnonymousViewerId(){
 if(anonymousViewerId)return anonymousViewerId;
 try{
  const saved=localStorage.getItem(VIEWER_ID_KEY)||"";
  if(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saved)){
   anonymousViewerId=saved;return saved;
  }
  anonymousViewerId=createViewerUuid();
  localStorage.setItem(VIEWER_ID_KEY,anonymousViewerId);
  return anonymousViewerId;
 }catch(_){
  anonymousViewerId=createViewerUuid();
  return anonymousViewerId;
 }
}
async function recordQualifiedVideoView(){
 if(!activeVideoId||viewTrackingComplete||viewTrackingInFlight)return;
 viewTrackingInFlight=true;
 try{
  if(creatorVideoId&&creatorVideo?.viewTicket){
   const headers={"apikey":config.SUPABASE_ANON_KEY||"","Content-Type":"application/json"};
   if(db){const current=await db.auth.getSession();const token=current.data?.session?.access_token;if(token)headers.Authorization="Bearer "+token;}
   const response=await fetch(creatorEndpoint,{
    method:"POST",headers,
    body:JSON.stringify({action:"record-video-view",videoId:creatorVideoId,viewerId:getCreatorViewerId(),viewTicket:creatorVideo.viewTicket}),
    cache:"no-store",keepalive:true
   });
   if(!response.ok)throw new Error("Creator view tracking returned "+response.status);
  }else{
   const response=await fetch(endpoint,{
    method:"POST",
    headers:{"apikey":config.SUPABASE_ANON_KEY||"","Content-Type":"application/json"},
    body:JSON.stringify({action:"record-view",videoId:activeVideoId,viewerId:getAnonymousViewerId()}),
    cache:"no-store",keepalive:true
   });
   if(!response.ok)throw new Error("View tracking returned "+response.status);
  }
  viewTrackingComplete=true;
 }catch(error){
  console.warn("Could not record video view:",error);
 }finally{
  viewTrackingInFlight=false;
 }
}
function initNativeViewTracking(){
 player.addEventListener("playing",()=>{nativeLastTime=player.currentTime;});
 player.addEventListener("timeupdate",()=>{
  if(player.paused||player.seeking){nativeLastTime=player.currentTime;return;}
  const now=Number(player.currentTime);
  if(nativeLastTime!==null&&Number.isFinite(now)){
   const elapsed=now-nativeLastTime;
   if(elapsed>0&&elapsed<=3)nativeWatchedSeconds+=elapsed;
  }
  nativeLastTime=now;
  if(nativeWatchedSeconds>=10)recordQualifiedVideoView();
 });
 ["pause","waiting","seeking","ended"].forEach(eventName=>{
  player.addEventListener(eventName,()=>{nativeLastTime=null;});
 });
}
function stopYoutubeViewTimer(){
 if(youtubeWatchTimer){clearInterval(youtubeWatchTimer);youtubeWatchTimer=null;}
}
function handleYoutubePlayerState(event){
 if(event.data===window.YT?.PlayerState?.PLAYING){
  if(youtubeWatchTimer)return;
  youtubeWatchTimer=setInterval(()=>{
   if(youtubePlayer?.getPlayerState?.()===window.YT.PlayerState.PLAYING){
    youtubeWatchedSeconds++;
    if(youtubeWatchedSeconds>=10)recordQualifiedVideoView();
   }else stopYoutubeViewTimer();
  },1000);
 }else{
  stopYoutubeViewTimer();
 }
}
function initYoutubeViewTracking(frame){
 try{
  const source=new URL(frame.src);
  source.searchParams.set("enablejsapi","1");
  source.searchParams.set("origin",window.location.origin);
  frame.src=source.toString();
 }catch(_){}
 const initialize=()=>{
  if(!window.YT?.Player||youtubePlayer)return;
  youtubePlayer=new window.YT.Player("watchYoutubePlayer",{
   events:{onStateChange:handleYoutubePlayerState}
  });
 };
 const previousReady=window.onYouTubeIframeAPIReady;
 window.onYouTubeIframeAPIReady=()=>{
  if(typeof previousReady==="function")previousReady();
  initialize();
 };
 if(window.YT?.Player){initialize();return;}
 if(!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')){
  const script=document.createElement("script");
  script.src="https://www.youtube.com/iframe_api";
  script.async=true;
  document.head.appendChild(script);
 }
}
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
 if(creatorVideoId||!/^[0-9a-f-]{36}$/i.test(activeVideoId)){section.hidden=true;return;}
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
 const slug=String(v.title||"ai-learning-video").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,72).replace(/-+$/g,"")||"ai-learning-video";
 const href=v.contentType==="creator"?"/ai-videos/watch/?creator="+encodeURIComponent(v.id):"/ai-videos/watch/"+slug+"-"+encodeURIComponent(v.id)+"/";
 return '<a class="ai-watch-related-card" href="'+href+'"><div class="ai-hub-thumbnail">'+thumb+'<span class="ai-hub-play" aria-hidden="true">▶</span></div><div class="ai-watch-related-copy"><strong>'+safe(v.title)+'</strong><small>'+(v.contentType==="creator"?"Community creator":"Casual Jobs Kenya")+' · '+safe(date(v.createdAt))+'</small></div></a>';
}
async function loadRelated(){
 try{
  const [lessonResult,creatorResult]=await Promise.allSettled([
   getJson(endpoint),
   getJson(creatorEndpoint+"?viewer="+encodeURIComponent(getCreatorViewerId()))
  ]);
  const lessons=lessonResult.status==="fulfilled"&&Array.isArray(lessonResult.value.videos)?lessonResult.value.videos:[];
  const creatorRows=creatorResult.status==="fulfilled"&&Array.isArray(creatorResult.value.videos)?creatorResult.value.videos.map(v=>({...v,contentType:"creator"})):[];
  const rows=lessons.concat(creatorRows).filter(v=>v.id!==activeVideoId).sort((a,b)=>new Date(b.createdAt||0)-new Date(a.createdAt||0)).slice(0,10);
  $("relatedVideos").innerHTML=rows.length?rows.map(related).join(""):'<p class="ai-watch-loading">More videos will appear here when creators publish them.</p>';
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
 if(creatorVideoId&&!/^[0-9a-f-]{36}$/i.test(creatorVideoId)){showError("This creator video link is not valid. Browse the videos and choose another clip.");return;}
 if(!creatorVideoId&&!isFeatured&&!/^[0-9a-f-]{36}$/i.test(id)){showError("This video link is not valid. Browse the videos and choose a video to watch.");return;}
 try{
  let video=null;
  if(creatorVideoId){
   const payload=await getJson(creatorEndpoint+"?viewer="+encodeURIComponent(getCreatorViewerId()));
   const row=(Array.isArray(payload.videos)?payload.videos:[]).find(item=>item.id===creatorVideoId);
   if(!row)throw new Error("Creator video not found.");
   creatorVideo=row;activeVideoId=creatorVideoId;viewTrackingComplete=false;
   video={...row,category:"Creator video",description:row.caption||"A short video shared by a community creator on Casual Jobs Kenya.",sourceChannelName:"Community creator"};
  }else if(isFeatured){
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
 }catch(_error){showError("This video is unavailable or is no longer published. Return to the video homepage to browse available videos.");}
}
initNativeViewTracking();
init();
})();