(() => {
"use strict";
const $=id=>document.getElementById(id),player=$("watchPlayer");if(!player)return;
const config=window.WORKWELL_CONFIG||{SUPABASE_URL:"https://alsdctyhfabyuuiephlh.supabase.co",SUPABASE_ANON_KEY:"sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI"};
const apiBase=String(config.SUPABASE_URL||"").replace(/\/+$/,""),endpoint=apiBase+"/functions/v1/ai-learning-videos",featuredEndpoint=apiBase+"/functions/v1/featured-video";
const params=new URLSearchParams(window.location.search),id=params.get("v")||"",isFeatured=params.get("featured")==="1";
const db=window.supabase?.createClient?window.supabase.createClient(config.SUPABASE_URL,config.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}):null;
function safe(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function initials(v){return String(v||"Member").trim().split(/\s+/).slice(0,2).map(p=>p[0]||"").join("").toUpperCase();}
function date(v){if(!v)return"";const d=new Date(v);return Number.isNaN(d.getTime())?"":new Intl.DateTimeFormat("en-KE",{timeZone:"Africa/Nairobi",dateStyle:"long"}).format(d);}
function commentDate(v){const d=new Date(v);return Number.isNaN(d.getTime())?"":new Intl.DateTimeFormat("en-KE",{timeZone:"Africa/Nairobi",month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"}).format(d);}
async function getJson(url){const r=await fetch(url,{method:"GET",headers:{apikey:config.SUPABASE_ANON_KEY||""}});if(!r.ok)throw new Error("Request failed");return r.json();}
function showVideo(v){
 const video=v;
 const frame=$("watchYoutubePlayer");
 if(v.youtubeEmbedUrl){player.pause();player.removeAttribute("src");player.hidden=true;frame.hidden=false;frame.src=v.youtubeEmbedUrl;}
 else{
  frame.hidden=true;frame.removeAttribute("src");player.hidden=false;
  player.preload="auto";player.autoplay=true;player.muted=true;player.defaultMuted=true;player.playsInline=true;
  if (video.thumbnailUrl) player.poster = video.thumbnailUrl;
  player.src=v.videoUrl;player.load();
  const playback=player.play();
  if(playback&&typeof playback.catch==="function")playback.catch(()=>{});
}
 $("watchCategory").textContent=v.category||"AI Money Lesson";$("watchTitle").textContent=v.title||"AI learning video";$("watchDate").textContent=v.createdAt?"Published "+date(v.createdAt):"";
 $("watchDescription").textContent=v.description||"Watch this practical lesson and explore more AI learning videos.";document.title=(v.title||"Watch AI lesson")+" | AI Money Videos";
 const m=document.querySelector('meta[name="description"]');if(m)m.content=v.description||v.title||"Watch free AI money tutorials.";
 $("watchLoading").hidden=true;$("watchLayout").hidden=false;
}
function commentStatus(msg,ok){const n=$("commentStatus");if(n){n.textContent=msg||"";n.style.color=ok?"#317447":"";}}
function signInStatus(msg){const n=$("commentSignInStatus");if(n)n.textContent=msg||"";}
function updateAuth(s){const yes=Boolean(s?.user);$("commentSignedOut").hidden=yes;$("commentSignedIn").hidden=!yes;if(yes){$("commentSignedInAs").textContent="Commenting as "+(s.user.email||"your account");signInStatus("");}}
async function loadComments(){
 if(!db||!id)return;
 try{
  const result=await db.from("ai_learning_video_comments").select("id,display_name,body,created_at").eq("video_id",id).order("created_at",{ascending:false}).limit(100);
  if(result.error)throw result.error;const rows=Array.isArray(result.data)?result.data:[];
  $("commentCount").textContent=rows.length+(rows.length===1?" comment":" comments");
  $("commentList").innerHTML=rows.length?rows.map(x=>'<article class="ai-comment-item"><span class="ai-comment-avatar" aria-hidden="true">'+safe(initials(x.display_name))+'</span><div class="ai-comment-content"><strong>'+safe(x.display_name||"Member")+'</strong><time datetime="'+safe(x.created_at)+'">'+safe(commentDate(x.created_at))+'</time><p>'+safe(x.body)+'</p></div></article>').join(""):'<p class="ai-watch-loading">No comments yet. Be the first to start the conversation.</p>';
 }catch(e){$("commentList").innerHTML='<p class="ai-watch-loading">Comments could not be loaded right now.</p>';commentStatus(e.message||"Could not load comments.",false);}
}
async function initComments(){
 const section=$("commentsSection");if(!section)return;if(isFeatured||!/^[0-9a-f-]{36}$/i.test(id)){section.hidden=true;return;}section.hidden=false;
 if(!db){$("commentSignedOut").hidden=false;$("commentSignedIn").hidden=true;signInStatus("Sign-in service unavailable. Refresh the page and try again.");$("commentList").innerHTML='<p class="ai-watch-loading">Comments are temporarily unavailable.</p>';return;}
 $("commentSignInForm").addEventListener("submit",async e=>{
  e.preventDefault();const b=$("commentSignInButton");b.disabled=true;signInStatus("Signing in…");
  try{const r=await db.auth.signInWithPassword({email:String($("commentEmail").value||"").trim(),password:String($("commentPassword").value||"")});if(r.error)throw r.error;signInStatus("");}
  catch(err){signInStatus(err.message||"Sign-in failed. Check your email and password.");}finally{b.disabled=false;}
 });
 $("videoCommentForm").addEventListener("submit",async e=>{
  e.preventDefault();const body=String($("videoCommentText").value||"").trim();if(body.length<2||body.length>1000){commentStatus("Comments must be between 2 and 1,000 characters.",false);return;}
  const b=$("postVideoCommentButton");b.disabled=true;commentStatus("Posting comment…",false);
  try{const u=await db.auth.getUser();if(u.error)throw u.error;if(!u.data.user)throw new Error("Sign in before posting a comment.");
   const r=await db.from("ai_learning_video_comments").insert({video_id:id,user_id:u.data.user.id,body});if(r.error)throw r.error;
   $("videoCommentText").value="";commentStatus("Your comment has been posted.",true);await loadComments();
  }catch(err){commentStatus(err.message||"Your comment could not be posted.",false);}finally{b.disabled=false;}
 });
 const s=await db.auth.getSession();if(s.error)signInStatus(s.error.message);updateAuth(s.data?.session||null);
 db.auth.onAuthStateChange((_event,session)=>updateAuth(session));await loadComments();
}
function related(v){
 const thumb=v.thumbnailUrl?'<img class="ai-hub-thumbnail-image" src="'+safe(v.thumbnailUrl)+'" alt="" loading="lazy" decoding="async">':'<span class="yt-thumbnail-unavailable">Thumbnail unavailable</span>';
 return '<a class="ai-watch-related-card" href="/ai-videos/watch/?v='+encodeURIComponent(v.id)+'"><div class="ai-hub-thumbnail">'+thumb+'<span class="ai-hub-play" aria-hidden="true">▶</span></div><div class="ai-watch-related-copy"><strong>'+safe(v.title)+'</strong><small>'+safe(v.sourceChannelName||"AI Money Classroom")+' · '+safe(date(v.createdAt))+'</small></div></a>';
}
async function loadRelated(){try{const d=await getJson(endpoint),rows=(Array.isArray(d.videos)?d.videos:[]).filter(v=>v.id!==id).slice(0,10);$("relatedVideos").innerHTML=rows.length?rows.map(related).join(""):'<p class="ai-watch-loading">More videos will appear here soon.</p>';}catch(_){$("relatedVideos").innerHTML='<p class="ai-watch-loading">More videos will appear here soon.</p>';}}
function showError(){$("watchLoading").hidden=true;$("watchLayout").hidden=true;$("watchError").hidden=false;}
async function init(){
 if(!isFeatured&&!/^[0-9a-f-]{36}$/i.test(id)){showError();return;}
 try{const payload=await getJson(isFeatured?featuredEndpoint:endpoint+"?id="+encodeURIComponent(id));
  const v=isFeatured?(payload.active&&payload.videoUrl?{title:payload.title||"Featured AI money tutorial",description:"Start with this featured lesson, then explore the rest of our free AI tutorials.",category:"Featured tutorial",createdAt:payload.updatedAt||null,videoUrl:payload.videoUrl}:null):payload.video;
  if(!v?.videoUrl&&!v?.youtubeEmbedUrl){showError();return;}showVideo(v);loadRelated();initComments();
 }catch(_){showError();}
}
init();
})();