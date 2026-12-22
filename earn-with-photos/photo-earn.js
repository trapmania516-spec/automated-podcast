(() => {
"use strict";
const $=id=>document.getElementById(id);
const config=window.WORKWELL_CONFIG||{};
const apiBase=String(config.SUPABASE_URL||"").replace(/\/+$/,"");
const endpoint=apiBase+"/functions/v1/photo-earn";
const db=window.supabase?.createClient&&config.SUPABASE_URL&&config.SUPABASE_ANON_KEY
 ?window.supabase.createClient(config.SUPABASE_URL,config.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}})
 :null;
let session=null,authMode="signin",program=null,feed=[],dashboard=null,selectedFile=null,previewUrl=null,toastTimer=null;
let viewObserver=null;const activeTimers=new Map(),recordedThisSession=new Set();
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
 program=payload.program||{rewardPerViewKes:1,rewardsEnabled:false,funded:false,minimumPayoutKes:100};
 renderProgramme();renderGallery();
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
function showSharePrompt(){
 const prompt=$("sharePrompt"),message=$("sharePromptMessage");
 if(!prompt||!message)return;
 const active=!!(program?.rewardsEnabled&&program?.funded);
 message.textContent=active
  ?"Your photo is waiting for review. Once it is approved, share it with more friends and family. Every genuine, eligible view can earn you KSh 1 while creator rewards are active and funded."
  :"Your photo is waiting for review. Once it is approved, share it with friends and family to build genuine views. Each eligible view can earn KSh 1 when creator rewards are active and funded.";
 prompt.hidden=false;
}
function stopObserver(){
 if(viewObserver)viewObserver.disconnect();viewObserver=null;
 for(const timer of activeTimers.values())clearTimeout(timer);activeTimers.clear();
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
function renderGallery(){
 $("galleryCount").textContent=feed.length+(feed.length===1?" photo":" photos");
 $("photoGallery").innerHTML=feed.map(photo=>
  '<article class="photo-card" id="photo-'+safe(photo.id)+'" data-photo-id="'+safe(photo.id)+'"><div class="photo-card-image"><img src="'+safe(photo.imageUrl)+'" alt="'+safe(photo.caption||"Community photo")+'" loading="lazy" decoding="async"></div><div class="photo-card-copy"><p>'+safe(photo.caption||"Shared by a Casual Jobs creator")+'</p><div class="photo-card-meta"><strong id="viewCount-'+safe(photo.id)+'">'+Number(photo.totalViews||0).toLocaleString("en-KE")+' views</strong><button class="share-photo" type="button" data-share-photo="'+safe(photo.id)+'">Share ↗</button></div></div></article>'
 ).join("");
 $("galleryEmpty").hidden=feed.length>0;
 if(!feed.length)$("photoGallery").innerHTML="";
 initViewTracking();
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
 $("uploadButton").innerHTML=signed?"Submit photo for review <span>→</span>":"Sign in to submit photos <span>→</span>";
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
  setMsg("uploadMessage","Your photo was submitted and is waiting for review.",true);showSharePrompt();toast("Photo submitted for review.");
  $("photoForm").reset();$("captionLength").textContent="0";await choosePhoto(null);await loadDashboard();
 }catch(error){setMsg("uploadMessage",error.message||"Photo submission failed.");}
 finally{updateAuthUI();}
}
function formatStatus(v){return String(v||"").replace(/_/g," ");}
async function loadDashboard(){
 if(!session)return;
 const data=await call("my-dashboard");dashboard=data;
 const wallet=data.wallet||{};
 $("walletAvailable").textContent=money(wallet.available_balance_kes);
 $("walletLifetime").textContent=money(wallet.lifetime_earned_kes);
 $("walletPaid").textContent=money(wallet.lifetime_paid_kes);
 $("walletViews").textContent=(data.photos||[]).reduce((sum,p)=>sum+Number(p.total_views||0),0).toLocaleString("en-KE");
 $("minimumPayout").textContent=money(data.program?.minimumPayoutKes||100);
 $("payoutAmount").min=String(Number(data.program?.minimumPayoutKes||100));
 $("payoutAmount").placeholder=String(Math.ceil(Number(data.program?.minimumPayoutKes||100)));
 $("myPhotos").innerHTML=(data.photos||[]).length?(data.photos||[]).map(p=>
  '<div class="my-photo-row"><img src="'+safe(p.imageUrl)+'" alt=""><div class="my-photo-copy"><strong>'+safe(p.caption||"Your photo")+'</strong><small>'+Number(p.total_views||0).toLocaleString("en-KE")+' total views · '+Number(p.rewarded_views||0).toLocaleString("en-KE")+' rewarded views · '+safe(date(p.created_at))+'</small><small>'+safe(p.moderation_note||"")+'</small></div><div class="my-photo-controls"><span class="status-pill '+safe(p.status)+'">'+safe(formatStatus(p.status))+'</span>'+(p.status==="approved"?'<button class="share-photo owned-share" type="button" data-share-owned="'+safe(p.id)+'">Share with friends ↗</button>':'<small class="share-pending-note">Share link available after approval</small>')+'</div></div>'
 ).join(""):'<p class="empty-note">You have not submitted any photos yet.</p>';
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
 const url=window.location.origin+"/earn-with-photos/#photo-"+id;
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
function bind(){
 $("authForm").addEventListener("submit",handleAuth);document.querySelectorAll("[data-mode]").forEach(b=>b.addEventListener("click",()=>{authMode=b.dataset.mode;renderAuth();setMsg("authMessage","");}));
 $("photoFile").addEventListener("change",e=>choosePhoto(e.target.files?.[0]||null));
 $("removePhoto").addEventListener("click",()=>{$("photoFile").value="";choosePhoto(null);});
 $("photoCaption").addEventListener("input",()=>{$("captionLength").textContent=String($("photoCaption").value.length);});
 $("photoRights").addEventListener("change",updateAuthUI);
 $("photoForm").addEventListener("submit",submitPhoto);$("payoutForm").addEventListener("submit",requestPayout);
 $("signOutButton").addEventListener("click",async()=>{await db.auth.signOut();session=null;updateAuthUI();toast("You have signed out.");});
 $("photoGallery").addEventListener("click",e=>{const b=e.target.closest("[data-share-photo]");if(b)sharePhoto(b.dataset.sharePhoto);});
 $("myPhotos").addEventListener("click",e=>{
  const b=e.target.closest("[data-share-owned]");
  if(!b)return;
  const photo=(dashboard?.photos||[]).find(p=>p.id===b.dataset.shareOwned);
  sharePhoto(b.dataset.shareOwned,photo);
 });
 document.addEventListener("visibilitychange",()=>{
  if(document.visibilityState==="hidden"){for(const t of activeTimers.values())clearTimeout(t);activeTimers.clear();}
  else loadFeed().catch(error=>setMsg("galleryMessage",error.message));
 });
}
async function init(){
 $("currentYear").textContent=String(new Date().getFullYear());
 bind();renderAuth();
 if(!db){setMsg("authMessage","Account services are currently unavailable.");$("uploadButton").disabled=true;return;}
 const{data,error}=await db.auth.getSession();if(error)console.warn(error);session=data?.session||null;
 db.auth.onAuthStateChange((_event,next)=>{session=next;updateAuthUI();});
 updateAuthUI();
 try{await loadFeed();}catch(error){$("photoGallery").innerHTML='<p class="gallery-loading">The photo gallery is temporarily unavailable.</p>';setMsg("galleryMessage",error.message);}
}
init();
})();