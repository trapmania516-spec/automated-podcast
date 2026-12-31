(() => {
"use strict";
const $=id=>document.getElementById(id);
const config=window.WORKWELL_CONFIG||{};
const apiBase=String(config.SUPABASE_URL||"").replace(/\/+$/,"");
const endpoint=apiBase+"/functions/v1/photo-earn";
const db=window.supabase?.createClient&&config.SUPABASE_URL&&config.SUPABASE_ANON_KEY
 ?window.supabase.createClient(config.SUPABASE_URL,config.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}})
 :null;
let session=null,authMode="signin",program=null,feed=[],videoFeed=[],dashboard=null,selectedFile=null,previewUrl=null,toastTimer=null;
let selectedVideoFile=null,videoPreviewUrl=null,selectedVideoDuration=0;
let viewObserver=null,videoObserver=null;
const activeTimers=new Map(),recordedThisSession=new Set(),activeVideoTimers=new Map(),recordedVideoViews=new Set();
const VIEWER_KEY="casualJobsPhotoViewerV1";
function uuid(){if(crypto.randomUUID)return crypto.randomUUID();const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;const h=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");return h.slice(0,8)+"-"+h.slice(8,12)+"-"+h.slice(12,16)+"-"+h.slice(16,20)+"-"+h.slice(20);}
function viewerId(){try{let id=localStorage.getItem(VIEWER_KEY)||"";if(!/^[0-9a-f-]{36}$/i.test(id)){id=uuid();localStorage.setItem(VIEWER_KEY,id);}return id;}catch(_){return uuid();}}
function safe(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function money(v){return "KSh "+Number(v||0).toLocaleString("en-KE",{maximumFractionDigits:2});}
function date(v){if(!v)return"";const d=new Date(v);return Number.isNaN(d.getTime())?"":new Intl.DateTimeFormat("en-KE",{timeZone:"Africa/Nairobi",dateStyle:"medium"}).format(d);}
function setMsg(id,msg,success=false){const n=$(id);if(!n)return;n.textContent=msg||"";n.classList.toggle("success",!!success);}
function toast(msg){const n=$("photoToast");n.textContent=msg;n.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>n.classList.remove("show"),3200);}
async function jsonFetch(url,options={}){const response=await fetch(url,{cache:"no-store",...options});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||"The photo service could not complete the request.");return data;}
async function call(action,body={}){if(!session?.access_token)throw new Error("Sign in to continue.");return jsonFetch(endpoint,{method:"POST",headers:{"apikey":config.SUPABASE_ANON_KEY,"Authorization":"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify({action,...body})});}
async function loadFeed(){
 const payload=await jsonFetch(endpoint+"?viewer="+encodeURIComponent(viewerId()),{headers:{"apikey":config.SUPABASE_ANON_KEY||""}});
 feed=Array.isArray(payload.photos)?payload.photos:[];
 videoFeed=Array.isArray(payload.videos)?payload.videos:[];
 program=payload.program||{rewardPerViewKes:1,rewardsEnabled:false,funded:false,minimumPayoutKes:100};
 renderProgramme();renderGallery();renderVideoGallery();
}
function renderProgramme(){
 const active=!!(program?.rewardsEnabled&&program?.funded);
 $("programmeStatus").textContent=active?"Creator rewards are active":"Creator rewards are currently paused";
 $("programmeCopy").textContent=active?"The programme has funds available for eligible views.":"Approved photos can still be viewed, but new views do not earn cash while rewards are paused.";
 $("programmeDot").classList.toggle("active",active);
 $("rewardRate").textContent=money(program?.rewardPerViewKes||1);
 const minimum=Number(program?.minimumPayoutKes||100);
 const minimumLabel=$("minimumPayout");
 if(minimumLabel)minimumLabel.textContent=money(minimum);
 const amountInput=$("payoutAmount");
 if(amountInput){amountInput.min=String(minimum);amountInput.placeholder=String(Math.ceil(minimum));}
}
function applyInstantPhotoPublishingCopy(){
 const photoHelp=document.querySelector("#upload-photo .upload-card-head .muted");
 if(photoHelp)photoHelp.textContent="Your photo is published immediately after upload. Share it with friends and family to reach genuine viewers.";
 const videoHelp=document.querySelector("#upload-video .upload-card-head .muted");
 if(videoHelp)videoHelp.textContent="Your video is published immediately after upload. Share it with friends and family to reach genuine viewers.";
 const photoPrompt=$("sharePromptMessage");
 if(photoPrompt)photoPrompt.textContent="Your photo is live! Share it with friends and family to reach more genuine viewers.";
 const videoPrompt=$("videoSharePromptMessage");
 if(videoPrompt)videoPrompt.textContent="Your video is live! Share it with friends and family to reach more genuine viewers.";
 const firstStep=document.querySelector(".how-section:not(#creator-faq) .steps-grid .step-card:first-child p");
 if(firstStep)firstStep.textContent="Photos and short MP4/WebM videos are published automatically immediately after a successful upload. Only share content you own or have permission to publish.";
 const rules=document.querySelector(".rules-section > div > p");
 if(rules)rules.textContent=rules.textContent.replace(/Photos are published immediately after upload, while short videos are reviewed before publication\./,"Photos and short videos are published immediately after upload.");
 const pendingPhotos=Array.from(document.querySelectorAll("#my-earnings p")).find(node=>node.textContent.includes("Pending photos are not public"));
 if(pendingPhotos)pendingPhotos.textContent="New photos are published immediately after upload and can be shared with friends and family right away.";
 const pendingVideos=Array.from(document.querySelectorAll("#my-earnings p")).find(node=>node.textContent.includes("Pending videos are private"));
 if(pendingVideos)pendingVideos.textContent="New videos are published immediately after upload and can be shared with friends and family right away.";
 const faqGrid=document.querySelector("#creator-faq .steps-grid");
 if(faqGrid){
  let item=Array.from(faqGrid.querySelectorAll(".step-card")).find(card=>card.querySelector("h3")?.textContent.trim().startsWith("Are photos"));
  if(!item){item=document.createElement("article");item.className="step-card";faqGrid.prepend(item);}
  item.dataset.instantCreatorFaq="true";
  let heading=item.querySelector("h3");
  if(!heading){heading=document.createElement("h3");item.append(heading);}
  heading.textContent="Are photos and videos published immediately?";
  let answer=item.querySelector("p");
  if(!answer){answer=document.createElement("p");item.append(answer);}
  answer.textContent="Yes. Photos and short videos are published automatically after a successful upload, so you can share them with friends and family immediately.";
 }
}
function showSharePrompt(){
 const prompt=$("sharePrompt"),message=$("sharePromptMessage");
 if(!prompt||!message)return;
 const active=!!(program?.rewardsEnabled&&program?.funded);
 message.textContent=active
  ?"Your photo is live! Share it with friends and family. Every genuine, eligible view can earn you KSh 1 while creator rewards are active and funded."
  :"Your photo is live! Share it with friends and family to build genuine views. Eligible views can earn KSh 1 when creator rewards are active and funded.";
 prompt.hidden=false;
}
function showVideoSharePrompt(){
 const prompt=$("videoSharePrompt"),message=$("videoSharePromptMessage");
 if(!prompt||!message)return;
 const active=!!(program?.rewardsEnabled&&program?.funded);
 message.textContent=active
  ?"Your video is live! Share it with friends and family. Every genuine video view that plays for at least 10 seconds while visible can earn KSh 1 while rewards are active and funded."
  :"Your video is live! Share it with friends and family to build genuine views. Each eligible 10-second video view can earn KSh 1 when the programme is active and funded.";
 prompt.hidden=false;
}
function stopObserver(){
 if(viewObserver)viewObserver.disconnect();viewObserver=null;
 for(const timer of activeTimers.values())clearTimeout(timer);activeTimers.clear();
}
function stopVideoObserver(){
 if(videoObserver)videoObserver.disconnect();videoObserver=null;
 for(const timer of activeVideoTimers.values())clearTimeout(timer);activeVideoTimers.clear();
}
async function recordView(photo){
 if(recordedThisSession.has(photo.id))return;
 recordedThisSession.add(photo.id);
 try{
  const response=await jsonFetch(endpoint,{method:"POST",headers:{"apikey":config.SUPABASE_ANON_KEY||"","Content-Type":"application/json",...(session?.access_token?{"Authorization":"Bearer "+session.access_token}:{})},body:JSON.stringify({action:"record-view",photoId:photo.id,viewerId:viewerId(),viewTicket:photo.viewTicket})});
  if(response.result?.counted){
   const item=feed.find(x=>x.id===photo.id);if(item)item.totalViews=Number(item.totalViews||0)+1;
   const count=$("viewCount-"+photo.id);if(count)count.textContent=Number(item?.totalViews||0).toLocaleString("en-KE")+" views";
  }
 }catch(error){console.warn("Photo view was not recorded:",error.message);recordedThisSession.delete(photo.id);}
}
function initViewTracking(){
 stopObserver();
 if(!("IntersectionObserver" in window))return;
 viewObserver=new IntersectionObserver(entries=>{
  for(const entry of entries){
   const id=entry.target.dataset.photoId,photo=feed.find(x=>x.id===id);if(!photo)continue;
   const existing=activeTimers.get(id);
   if(entry.isIntersecting&&entry.intersectionRatio>=.7&&document.visibilityState==="visible"){
    if(!existing&&!recordedThisSession.has(id)){
     const timer=setTimeout(()=>{
      activeTimers.delete(id);
      if(document.visibilityState==="visible")recordView(photo);
     },10000);activeTimers.set(id,timer);
    }
   }else if(existing){clearTimeout(existing);activeTimers.delete(id);}
  }
 },{threshold:[.7]});
 document.querySelectorAll("[data-photo-id]").forEach(card=>viewObserver.observe(card));
}
async function recordCreatorVideoView(video){
 if(recordedVideoViews.has(video.id))return;
 recordedVideoViews.add(video.id);
 try{
  const response=await jsonFetch(endpoint,{method:"POST",headers:{"apikey":config.SUPABASE_ANON_KEY||"","Content-Type":"application/json",...(session?.access_token?{"Authorization":"Bearer "+session.access_token}:{})},body:JSON.stringify({action:"record-video-view",videoId:video.id,viewerId:viewerId(),viewTicket:video.viewTicket})});
  if(response.result?.counted){
   const item=videoFeed.find(x=>x.id===video.id);if(item)item.totalViews=Number(item.totalViews||0)+1;
   const count=$("videoViewCount-"+video.id);if(count)count.textContent=Number(item?.totalViews||0).toLocaleString("en-KE")+" views";
  }
 }catch(error){console.warn("Creator video view was not recorded:",error.message);recordedVideoViews.delete(video.id);}
}
function scheduleCreatorVideoView(videoElement){
 const id=videoElement.dataset.videoId,video=videoFeed.find(x=>x.id===id);
 if(!id||!video||recordedVideoViews.has(id)||videoElement.paused||document.visibilityState!=="visible"||videoElement.dataset.inView!=="true"||activeVideoTimers.has(id))return;
 const timer=setTimeout(()=>{
  activeVideoTimers.delete(id);
  if(document.visibilityState==="visible"&&videoElement.dataset.inView==="true"&&!videoElement.paused&&!videoElement.seeking&&videoElement.readyState>=2)recordCreatorVideoView(video);
 },10000);
 activeVideoTimers.set(id,timer);
}
function clearCreatorVideoTimer(id){
 const timer=activeVideoTimers.get(id);
 if(timer)clearTimeout(timer);
 activeVideoTimers.delete(id);
}
function initVideoViewTracking(){
 stopVideoObserver();
 if(!("IntersectionObserver" in window))return;
 videoObserver=new IntersectionObserver(entries=>{
  for(const entry of entries){
   const video=entry.target,id=video.dataset.videoId;
   const visible=entry.isIntersecting&&entry.intersectionRatio>=.7&&document.visibilityState==="visible";
   video.dataset.inView=visible?"true":"false";
   if(visible)scheduleCreatorVideoView(video);else clearCreatorVideoTimer(id);
  }
 },{threshold:[.7]});
 document.querySelectorAll("video[data-video-id]").forEach(video=>{
  video.addEventListener("playing",()=>scheduleCreatorVideoView(video));
  video.addEventListener("canplay",()=>scheduleCreatorVideoView(video));
  video.addEventListener("waiting",()=>clearCreatorVideoTimer(video.dataset.videoId));
  video.addEventListener("stalled",()=>clearCreatorVideoTimer(video.dataset.videoId));
  video.addEventListener("pause",()=>clearCreatorVideoTimer(video.dataset.videoId));
  video.addEventListener("ended",()=>clearCreatorVideoTimer(video.dataset.videoId));
  videoObserver.observe(video);
 });
}
function renderGallery(){
 $("galleryCount").textContent=feed.length+(feed.length===1?" photo":" photos");
 $("photoGallery").innerHTML=feed.map(photo=>
  '<article class="photo-card" id="photo-'+safe(photo.id)+'" data-photo-id="'+safe(photo.id)+'"><div class="photo-card-image"><img src="'+safe(photo.imageUrl)+'" alt="'+safe(photo.caption||"Community photo")+'" loading="lazy" decoding="async"></div><div class="photo-card-copy"><p>'+safe(photo.caption||"Shared by a Casual Jobs creator")+'</p><div class="photo-card-meta"><strong id="viewCount-'+safe(photo.id)+'">'+Number(photo.totalViews||0).toLocaleString("en-KE")+' views</strong><button class="share-photo" type="button" data-share-photo="'+safe(photo.id)+'">Share ↗</button></div></div></article>'
 ).join("");
 $("galleryEmpty").hidden=feed.length>0;
 if(!feed.length)$("photoGallery").innerHTML="";
 initViewTracking();
}
function renderVideoGallery(){
 $("videoGalleryCount").textContent=videoFeed.length+(videoFeed.length===1?" video":" videos");
 $("creatorVideoGallery").innerHTML=videoFeed.map(video=>
  '<article class="creator-video-card" id="creator-video-'+safe(video.id)+'"><div class="creator-video-player"><video data-video-id="'+safe(video.id)+'" src="'+safe(video.videoUrl)+'" controls playsinline preload="metadata"></video></div><div class="creator-video-copy"><h3>'+safe(video.title||"Community video")+'</h3><p>'+safe(video.caption||"Shared by a Casual Jobs creator")+'</p><div class="photo-card-meta"><strong id="videoViewCount-'+safe(video.id)+'">'+Number(video.totalViews||0).toLocaleString("en-KE")+' views</strong><button class="share-photo" type="button" data-share-video="'+safe(video.id)+'">Share ↗</button></div></div></article>'
 ).join("");
 $("videoGalleryEmpty").hidden=videoFeed.length>0;
 if(!videoFeed.length)$("creatorVideoGallery").innerHTML="";
 initVideoViewTracking();
}
function renderAuth(){
 document.querySelectorAll("[data-mode]").forEach(b=>b.classList.toggle("active",b.dataset.mode===authMode));
 const signup=authMode==="signup";
 $("signupFields").hidden=!signup;
 $("authHeading").textContent=signup?"Create your free creator account":"Welcome back";
 $("authDescription").textContent=signup?"Use your name, mobile number and email to join the community.":"Sign in with your existing Casual Jobs Kenya account.";
 $("authSubmit").innerHTML=(signup?"Create account":"Sign in")+' <span>→</span>';
 $("authForm").elements.password.autocomplete=signup?"new-password":"current-password";
}
function updateAuthUI(){
 const signed=!!session?.user;
 $("accountStatus").textContent=signed?(session.user.email||"Signed in"):"Guest";
 $("signOutButton").hidden=!signed;
 $("authPanel").hidden=signed;
 $("uploadButton").disabled=!signed||!selectedFile;
 $("uploadButton").innerHTML=signed?"Post photo now <span>→</span>":"Sign in to post photos <span>→</span>";
 $("uploadVideoButton").disabled=!signed||!selectedVideoFile||!selectedVideoDuration||!$("videoRights").checked;
 $("uploadVideoButton").innerHTML=signed?"Post video now <span>→</span>":"Sign in to post videos <span>→</span>";
 $("earnings-section");
 $("my-earnings").hidden=!signed;
 if(signed)loadDashboard().catch(e=>setMsg("payoutMessage",e.message));
}
async function handleAuth(event){
 event.preventDefault();if(!db){setMsg("authMessage","Account service is unavailable. Please reload the page.");return;}
 const form=new FormData($("authForm")),email=String(form.get("email")||"").trim(),password=String(form.get("password")||"");
 $("authSubmit").disabled=true;setMsg("authMessage","");
 try{
  if(authMode==="signup"){
   const name=String(form.get("fullName")||"").trim(),phone=String(form.get("phone")||"").trim();
   if(name.length<2)throw new Error("Enter your full name.");
   if(!/^[+0-9().\s-]{7,25}$/.test(phone)||phone.replace(/\D/g,"").length<7)throw new Error("Enter a valid mobile number.");
   const{data,error}=await db.auth.signUp({email,password,options:{data:{full_name:name,role:"job_seeker",phone},emailRedirectTo:window.location.origin+window.location.pathname}});
   if(error)throw error;
   if(!data.session){setMsg("authMessage","Your account was created. Check your email to verify the account, then return here and sign in.",true);return;}
   session=data.session;
  }else{
   const{data,error}=await db.auth.signInWithPassword({email,password});if(error)throw error;session=data.session;
  }
  $("authForm").reset();setMsg("authMessage","Signed in successfully.",true);updateAuthUI();toast("Welcome to the photo creator community.");
 }catch(error){setMsg("authMessage",error.message||"Could not sign in.");}
 finally{$("authSubmit").disabled=false;}
}
async function compressPhoto(file){
 if(!file||!/^image\/(jpeg|png|webp)$/i.test(file.type))throw new Error("Choose a JPG, PNG or WebP image.");
 if(file.size>12*1024*1024)throw new Error("Choose an image smaller than 12 MB before optimization.");
 const bitmap=await createImageBitmap(file);
 const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));
 const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
 const ctx=canvas.getContext("2d",{alpha:false});if(!ctx)throw new Error("This browser cannot prepare the photo.");
 ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close?.();
 const blob=await new Promise((resolve,reject)=>canvas.toBlob(result=>result?resolve(result):reject(new Error("The photo could not be optimized.")),"image/webp",.82));
 if(blob.size>2*1024*1024)throw new Error("This image is too detailed to fit the 2 MB upload limit. Choose another photo.");
 return blob;
}
async function choosePhoto(file){
 if(previewUrl)URL.revokeObjectURL(previewUrl);selectedFile=null;
 if(!file){$("photoPreviewWrap").hidden=true;$("photoFileName").textContent="Choose a photo";updateAuthUI();return;}
 try{
  const blob=await compressPhoto(file);selectedFile=blob;
  previewUrl=URL.createObjectURL(blob);$("photoPreview").src=previewUrl;$("photoPreviewWrap").hidden=false;
  $("photoFileName").textContent=file.name;setMsg("uploadMessage","Photo optimized to "+(blob.size/1024).toFixed(0)+" KB.",true);
 }catch(error){$("photoFile").value="";setMsg("uploadMessage",error.message);$("photoPreviewWrap").hidden=true;}
 updateAuthUI();
}
async function submitPhoto(event){
 event.preventDefault();if(!session){setMsg("uploadMessage","Sign in before submitting a photo.");return;}
 if(!selectedFile){setMsg("uploadMessage","Choose a photo first.");return;}
 if(!$("photoRights").checked){setMsg("uploadMessage","Confirm that you have permission to share this photo.");return;}
 $("uploadButton").disabled=true;$("uploadButton").textContent="Uploading securely…";setMsg("uploadMessage","");
 try{
  const data=new FormData();data.append("action","upload-photo");data.append("caption",$("photoCaption").value.trim());data.append("viewerId",viewerId());data.append("termsAccepted","true");data.append("photo",selectedFile,"creator-photo.webp");
  const payload=await jsonFetch(endpoint,{method:"POST",headers:{"apikey":config.SUPABASE_ANON_KEY,"Authorization":"Bearer "+session.access_token},body:data});
  setMsg("uploadMessage","Your photo is now live. Share it with friends and family to reach more genuine viewers.",true);showSharePrompt();toast("Photo published! Share it now.");
  $("photoForm").reset();$("captionLength").textContent="0";await choosePhoto(null);await Promise.allSettled([loadDashboard(),loadFeed()]);
 }catch(error){setMsg("uploadMessage",error.message||"Photo submission failed.");}
 finally{updateAuthUI();}
}
function formatStatus(v){return String(v||"").replace(/_/g," ");}
async function chooseVideo(file){
 if(videoPreviewUrl)URL.revokeObjectURL(videoPreviewUrl);
 videoPreviewUrl=null;selectedVideoFile=null;selectedVideoDuration=0;
 if(!file){
  $("videoPreviewWrap").hidden=true;$("videoFileName").textContent="Choose a video";
  $("videoDurationNote").textContent="";updateAuthUI();return;
 }
 try{
  if(!/^video\/(mp4|webm)$/i.test(file.type))throw new Error("Choose an MP4 or WebM video.");
  if(file.size>40*1024*1024)throw new Error("Choose a video no larger than 40 MB.");
  videoPreviewUrl=URL.createObjectURL(file);
  const player=$("videoPreview");
  const durationPromise=new Promise((resolve,reject)=>{
   const onLoaded=()=>resolve(player.duration);
   const onError=()=>reject(new Error("This video could not be previewed. Choose another file."));
   player.addEventListener("loadedmetadata",onLoaded,{once:true});
   player.addEventListener("error",onError,{once:true});
  });
  player.src=videoPreviewUrl;player.load();
  const duration=await durationPromise;
  if(!Number.isFinite(duration)||duration<=0)throw new Error("The video duration could not be read.");
  if(duration>60)throw new Error("Videos must be 60 seconds or shorter.");
  selectedVideoFile=file;selectedVideoDuration=duration;
  $("videoPreviewWrap").hidden=false;
  $("videoFileName").textContent=file.name;
  $("videoDurationNote").textContent="Duration: "+duration.toFixed(1)+" seconds · File size: "+(file.size/1024/1024).toFixed(1)+" MB";
  setMsg("videoUploadMessage","Video ready to publish immediately.",true);
 }catch(error){
  if(videoPreviewUrl)URL.revokeObjectURL(videoPreviewUrl);
  videoPreviewUrl=null;selectedVideoFile=null;selectedVideoDuration=0;
  $("videoPreview").removeAttribute("src");$("videoPreview").load();
  $("videoPreviewWrap").hidden=true;$("videoFile").value="";
  setMsg("videoUploadMessage",error.message);
 }
 updateAuthUI();
}
async function submitVideo(event){
 event.preventDefault();
 if(!session){setMsg("videoUploadMessage","Sign in before submitting a video.");return;}
 if(!selectedVideoFile||!selectedVideoDuration){setMsg("videoUploadMessage","Choose a valid video first.");return;}
 if(!$("videoRights").checked){setMsg("videoUploadMessage","Confirm that you have permission to share this video.");return;}
 const title=$("videoTitle").value.trim(),caption=$("videoCaption").value.trim();
 if(title.length<3){setMsg("videoUploadMessage","Enter a video title with at least 3 characters.");return;}
 $("uploadVideoButton").disabled=true;$("uploadVideoButton").textContent="Preparing secure upload…";setMsg("videoUploadMessage","");
 try{
  const upload=await call("create-video-upload",{
   title,caption,fileType:selectedVideoFile.type,fileSize:selectedVideoFile.size,
   durationSeconds:selectedVideoDuration,termsAccepted:true
  });
  $("uploadVideoButton").textContent="Uploading video…";
  const {error:uploadError}=await db.storage.from(upload.bucket).uploadToSignedUrl(
   upload.path,upload.token,selectedVideoFile,
   {contentType:selectedVideoFile.type,cacheControl:"3600",upsert:false}
  );
  if(uploadError)throw uploadError;
  await call("finalize-video-upload",{
   path:upload.path,title,caption,mimeType:selectedVideoFile.type,fileSize:selectedVideoFile.size,
   durationSeconds:selectedVideoDuration,termsAccepted:true,viewerId:viewerId()
  });
  setMsg("videoUploadMessage","Your video is live! Share it with friends and family to reach more genuine viewers.",true);
  showVideoSharePrompt();toast("Video published! Share it now.");
  $("videoForm").reset();$("videoCaptionLength").textContent="0";
  await chooseVideo(null);await Promise.allSettled([loadDashboard(),loadFeed()]);
 }catch(error){setMsg("videoUploadMessage",error.message||"Video submission failed.");}
 finally{updateAuthUI();}
}
function renderAnalytics(analytics){
 const summary=$("creatorAnalyticsSummary"),chart=$("creatorAnalyticsChart");
 if(!summary||!chart)return;
 const views=Number(analytics?.views||0),eligible=Number(analytics?.eligibleViews||0),earned=Number(analytics?.earnedKes||0);
 summary.innerHTML='<article><span>Views</span><strong>'+views.toLocaleString("en-KE")+'</strong></article>'+
  '<article><span>Eligible views</span><strong>'+eligible.toLocaleString("en-KE")+'</strong></article>'+
  '<article><span>Earned</span><strong>'+money(earned)+'</strong></article>';
 const days=Array.isArray(analytics?.daily)?analytics.daily:[];
 if(!days.length){chart.innerHTML='<p class="empty-note">No recent activity yet. Your daily views will appear here.</p>';return;}
 const max=Math.max(1,...days.map(item=>Number(item.views||0)));
 chart.innerHTML=days.map((item,index)=>{
  const count=Number(item.views||0),height=count?Math.max(4,Math.round(count/max*100)):1;
  const label=(index%5===0||index===days.length-1)?new Intl.DateTimeFormat("en-KE",{timeZone:"Africa/Nairobi",day:"numeric",month:"short"}).format(new Date(item.day+"T12:00:00+03:00")):"";
  return '<div class="creator-chart-column" title="'+safe(item.day)+': '+count+' views · '+money(item.earnedKes)+' earned"><div class="creator-chart-track"><i style="height:'+height+'%"></i></div><small>'+safe(label)+'</small></div>';
 }).join("");
}
async function loadDashboard(){
 if(!session)return;
 const data=await call("my-dashboard");dashboard=data;renderAnalytics(data.analytics||{});
 const wallet=data.wallet||{};
 $("walletAvailable").textContent=money(wallet.available_balance_kes);
 $("walletLifetime").textContent=money(wallet.lifetime_earned_kes);
 $("walletPaid").textContent=money(wallet.lifetime_paid_kes);
 $("walletViews").textContent=[...(data.photos||[]),...(data.videos||[])].reduce((sum,item)=>sum+Number(item.total_views||0),0).toLocaleString("en-KE");
 $("minimumPayout").textContent=money(data.program?.minimumPayoutKes||100);
 $("payoutAmount").min=String(Number(data.program?.minimumPayoutKes||100));
 $("payoutAmount").placeholder=String(Math.ceil(Number(data.program?.minimumPayoutKes||100)));
 $("myPhotos").innerHTML=(data.photos||[]).length?(data.photos||[]).map(p=>
  '<div class="my-photo-row"><img src="'+safe(p.imageUrl)+'" alt=""><div class="my-photo-copy"><strong>'+safe(p.caption||"Your photo")+'</strong><small>'+Number(p.total_views||0).toLocaleString("en-KE")+' total views · '+Number(p.rewarded_views||0).toLocaleString("en-KE")+' rewarded views · '+safe(date(p.created_at))+'</small><small>'+safe(p.moderation_note||"")+'</small></div><div class="my-photo-controls"><span class="status-pill '+safe(p.status)+'">'+safe(formatStatus(p.status))+'</span>'+(p.status==="approved"?'<button class="share-photo owned-share" type="button" data-share-owned="'+safe(p.id)+'">Share with friends ↗</button>':'<small class="share-pending-note">Share link available after approval</small>')+'</div></div>'
 ).join(""):'<p class="empty-note">You have not submitted any photos yet.</p>';
 $("myVideos").innerHTML=(data.videos||[]).length?(data.videos||[]).map(v=>
  '<div class="my-video-row"><video src="'+safe(v.videoUrl)+'" controls playsinline preload="metadata"></video><div class="my-photo-copy"><strong>'+safe(v.title||"Your video")+'</strong><small>'+Number(v.total_views||0).toLocaleString("en-KE")+' total views · '+Number(v.rewarded_views||0).toLocaleString("en-KE")+' rewarded views · '+safe(date(v.created_at))+'</small><small>'+safe(v.moderation_note||"")+'</small></div><div class="my-photo-controls"><span class="status-pill '+safe(v.status)+'">'+safe(formatStatus(v.status))+'</span>'+(v.status==="approved"?'<button class="share-photo owned-share" type="button" data-share-owned-video="'+safe(v.id)+'">Share video ↗</button>':'<small class="share-pending-note">Share link available after approval</small>')+'</div></div>'
 ).join(""):'<p class="empty-note">You have not submitted any videos yet.</p>';
 $("payoutHistory").innerHTML=(data.payouts||[]).length?(data.payouts||[]).map(p=>
  '<div class="payout-row"><div><strong>'+money(p.amount_kes)+'</strong><small>'+safe(p.mpesa_phone)+' · '+safe(date(p.requested_at))+'</small></div><span class="status-pill '+safe(p.status)+'">'+safe(p.status)+'</span></div>'
 ).join(""):'<p class="empty-note">No withdrawal requests yet.</p>';
 if(!program||JSON.stringify(program)!==JSON.stringify(data.program)){program=data.program;renderProgramme();}
}
async function requestPayout(event){
 event.preventDefault();if(!session)return;
 const amount=Number($("payoutAmount").value);
 const minimum=Number(program?.minimumPayoutKes||100);
 if(!Number.isFinite(amount)||amount<minimum){setMsg("payoutMessage","The minimum withdrawal is "+money(minimum)+".");return;}
 $("payoutButton").disabled=true;setMsg("payoutMessage","");
 try{
  const result=await call("request-payout",{amountKes:amount,phone:$("payoutPhone").value});
  setMsg("payoutMessage","Withdrawal request received. It will be reviewed before payment is sent.",true);$("payoutForm").reset();await loadDashboard();toast("M-Pesa withdrawal requested.");
 }catch(error){setMsg("payoutMessage",error.message);}
 finally{$("payoutButton").disabled=false;}
}
async function sharePhoto(id,sourcePhoto){
 const photo=sourcePhoto||feed.find(x=>x.id===id)||(dashboard?.photos||[]).find(x=>x.id===id);
 if(!photo){toast("This photo is not ready to share yet.");return;}
 const url=window.location.origin+"/creator-studio/#photo-"+id;
 const active=!!(program?.rewardsEnabled&&program?.funded);
 const encouragement=active
  ?"Share it with more friends and family. Each genuine, eligible view can earn you KSh 1 while rewards are active and funded."
  :"Share it with friends and family to reach more people. Cash rewards are paused; eligible views can earn KSh 1 when the programme is active and funded.";
 const shareText=(photo.caption?photo.caption+" — ":"")+"See my photo on Casual Jobs Kenya. "+encouragement;
 try{
  if(navigator.share){
   await navigator.share({title:"My photo on Casual Jobs Kenya",text:shareText,url});
   toast("Thanks for sharing! Keep reaching more friends and family with your photo.");
  }else if(navigator.clipboard?.writeText){
   await navigator.clipboard.writeText(url);
   toast("Photo link copied. Share it with more friends and family to get genuine views.");
  }else{
   window.prompt("Copy this photo link and share it with friends and family:",url);
  }
 }catch(error){if(error.name!=="AbortError")toast("Could not share this photo link.");}
}
async function shareVideo(id,sourceVideo){
 const video=sourceVideo||videoFeed.find(x=>x.id===id)||(dashboard?.videos||[]).find(x=>x.id===id);
 if(!video){toast("This video is not ready to share yet.");return;}
 const url=window.location.origin+"/ai-videos/watch/?creator="+encodeURIComponent(id);
 const active=!!(program?.rewardsEnabled&&program?.funded);
 const encouragement=active
  ?"Share it with more friends and family. Each genuine view that plays for at least 10 seconds while visible can earn you KSh 1 while rewards are active and funded."
  :"Share it with friends and family to reach more people. Cash rewards are paused; eligible 10-second video views can earn KSh 1 when the programme is active and funded.";
 const shareText=(video.title?video.title+" — ":"")+"Watch my video on Casual Jobs Kenya. "+encouragement;
 try{
  if(navigator.share){
   await navigator.share({title:video.title||"My video on Casual Jobs Kenya",text:shareText,url});
   toast("Thanks for sharing! Keep reaching more friends and family with your video.");
  }else if(navigator.clipboard?.writeText){
   await navigator.clipboard.writeText(url);
   toast("Video link copied. Share it with more friends and family.");
  }else{
   window.prompt("Copy this video link and share it with friends and family:",url);
  }
 }catch(error){if(error.name!=="AbortError")toast("Could not share this video link.");}
}
function bind(){
 $("authForm").addEventListener("submit",handleAuth);document.querySelectorAll("[data-mode]").forEach(b=>b.addEventListener("click",()=>{authMode=b.dataset.mode;renderAuth();setMsg("authMessage","");}));
 $("photoFile").addEventListener("change",e=>choosePhoto(e.target.files?.[0]||null));
 $("removePhoto").addEventListener("click",()=>{$("photoFile").value="";choosePhoto(null);});
 $("photoCaption").addEventListener("input",()=>{$("captionLength").textContent=String($("photoCaption").value.length);});
 $("photoRights").addEventListener("change",updateAuthUI);
 $("photoForm").addEventListener("submit",submitPhoto);
 $("videoFile").addEventListener("change",e=>chooseVideo(e.target.files?.[0]||null));
 $("removeVideo").addEventListener("click",()=>{$("videoFile").value="";chooseVideo(null);});
 $("videoCaption").addEventListener("input",()=>{$("videoCaptionLength").textContent=String($("videoCaption").value.length);});
 $("videoRights").addEventListener("change",updateAuthUI);
 $("videoForm").addEventListener("submit",submitVideo);
 $("payoutForm").addEventListener("submit",requestPayout);
 $("signOutButton").addEventListener("click",async()=>{await db.auth.signOut();session=null;updateAuthUI();toast("You have signed out.");});
 $("photoGallery").addEventListener("click",e=>{const b=e.target.closest("[data-share-photo]");if(b)sharePhoto(b.dataset.sharePhoto);});
 $("creatorVideoGallery").addEventListener("click",e=>{const b=e.target.closest("[data-share-video]");if(b)shareVideo(b.dataset.shareVideo);});
 $("myPhotos").addEventListener("click",e=>{
  const b=e.target.closest("[data-share-owned]");
  if(!b)return;
  const photo=(dashboard?.photos||[]).find(p=>p.id===b.dataset.shareOwned);
  sharePhoto(b.dataset.shareOwned,photo);
 });
 $("myVideos").addEventListener("click",e=>{
  const b=e.target.closest("[data-share-owned-video]");
  if(!b)return;
  const video=(dashboard?.videos||[]).find(v=>v.id===b.dataset.shareOwnedVideo);
  shareVideo(b.dataset.shareOwnedVideo,video);
 });
 document.addEventListener("visibilitychange",()=>{
  if(document.visibilityState==="hidden"){
   for(const t of activeTimers.values())clearTimeout(t);activeTimers.clear();
   for(const t of activeVideoTimers.values())clearTimeout(t);activeVideoTimers.clear();
  }else loadFeed().catch(error=>setMsg("galleryMessage",error.message));
 });
}
async function init(){
 $("currentYear").textContent=String(new Date().getFullYear());
 applyInstantPhotoPublishingCopy();
 bind();renderAuth();
 if(!db){setMsg("authMessage","Account services are currently unavailable.");$("uploadButton").disabled=true;$("uploadVideoButton").disabled=true;return;}
 const{data,error}=await db.auth.getSession();if(error)console.warn(error);session=data?.session||null;
 db.auth.onAuthStateChange((_event,next)=>{session=next;updateAuthUI();});
 updateAuthUI();
 try{await loadFeed();}catch(error){
  $("photoGallery").innerHTML='<p class="gallery-loading">The photo gallery is temporarily unavailable.</p>';
  $("creatorVideoGallery").innerHTML='<p class="gallery-loading">The video gallery is temporarily unavailable.</p>';
  setMsg("galleryMessage",error.message);
 }
}
init();
})();