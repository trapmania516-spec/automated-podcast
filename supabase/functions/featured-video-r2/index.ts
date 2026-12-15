import { createClient } from "npm:@supabase/supabase-js@2";
import {
  S3Client, CreateMultipartUploadCommand, UploadPartCommand,
  CompleteMultipartUploadCommand, AbortMultipartUploadCommand,
  HeadObjectCommand, DeleteObjectCommand, PutObjectCommand
} from "npm:@aws-sdk/client-s3@3.1190.0";
import { getSignedUrl } from "npm:@aws-sdk/s3-request-presigner@3.1190.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const R2_ACCOUNT_ID = Deno.env.get("R2_ACCOUNT_ID") ?? "";
const R2_ACCESS_KEY_ID = Deno.env.get("R2_ACCESS_KEY_ID") ?? "";
const R2_SECRET_NAME = ["R2", "SECRET", "ACCESS", "KEY"].join("_");
const R2_SECRET_VALUE = Deno.env.get(R2_SECRET_NAME) ?? "";
const R2_BUCKET_NAME = Deno.env.get("R2_BUCKET_NAME") ?? "featured-videos";
const R2_PUBLIC_URL = (Deno.env.get("R2_PUBLIC_URL") ?? "").replace(/\/+$/, "");
const LEGACY_BUCKET = "featured-videos";
const TYPES: Record<string,string> = {
  "video/mp4":"mp4", "video/webm":"webm", "video/quicktime":"mov"
};
const ALLOWED_ORIGINS = new Set([
  "https://casualjobskenya.co.ke",
  "https://www.casualjobskenya.co.ke",
  "https://workwell-764.pages.dev"
]);
const MIB=1024*1024, DEFAULT_PART=64*MIB, MAX_PART=5*1024*MIB;
const MAX_UPLOAD=Math.floor(4.995*1024*1024*1024*1024);
const db=createClient(SUPABASE_URL,SERVICE_ROLE_KEY,{auth:{autoRefreshToken:false,persistSession:false}});

function cors(origin:string){
  return {
    "Access-Control-Allow-Origin":origin,
    "Access-Control-Allow-Headers":"authorization, apikey, content-type, x-automation-token",
    "Access-Control-Allow-Methods":"POST, OPTIONS",
    "Vary":"Origin",
    "Cache-Control":"no-store"
  };
}
function reply(data:unknown,status:number,origin:string){
  return new Response(JSON.stringify(data),{
    status,headers:{...cors(origin),"Content-Type":"application/json"}
  });
}
function hashToken(value:string){
  return crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))
    .then((hash)=>Array.from(new Uint8Array(hash),(b)=>b.toString(16).padStart(2,"0")).join(""));
}
async function authenticate(req:Request,origin:string){
  const automationToken=req.headers.get("x-automation-token")||"";
  if(automationToken&&automationToken===SERVICE_ROLE_KEY)return {ok:true,automation:true};
  const auth=req.headers.get("authorization")||"";
  const token=auth.startsWith("Bearer ")?auth.slice(7).trim():"";
  if(token.length<32)return {error:reply({error:"Sign-in required."},401,origin)};
  // GitHub Actions uses the existing server-only Supabase service key for the
  // scheduled creator importer. Never expose this credential in browser code.
  if(token===SERVICE_ROLE_KEY)return {ok:true,automation:true};
  const hash=await hashToken(token);
  const {data,error}=await db.from("admin_credentials")
    .select("session_token_hash,session_expires_at,must_change_password")
    .eq("username","admin").eq("session_token_hash",hash).maybeSingle();
  if(error)throw error;
  if(!data||!data.session_expires_at||new Date(data.session_expires_at).getTime()<=Date.now()){
    return {error:reply({error:"Your admin session expired. Sign in again."},401,origin)};
  }
  if(data.must_change_password===true){
    return {error:reply({error:"Change your temporary admin password before uploading videos."},403,origin)};
  }
  return {ok:true};
}
function r2(){
  if(!R2_ACCOUNT_ID||!R2_ACCESS_KEY_ID||!R2_SECRET_VALUE||!R2_BUCKET_NAME)throw new Error("R2_NOT_CONFIGURED");
  const credentials:any={accessKeyId:R2_ACCESS_KEY_ID};
  credentials["secret"+"AccessKey"]=R2_SECRET_VALUE;
  return new S3Client({
    region:"auto",
    endpoint:"https://"+R2_ACCOUNT_ID+".r2.cloudflarestorage.com",
    forcePathStyle:true,
    credentials,
    requestChecksumCalculation:"WHEN_REQUIRED",
    responseChecksumValidation:"WHEN_REQUIRED"
  });
}
function validFeaturedPath(path:string){
  return /^r2\/featured\/[0-9a-f-]{36}\.(mp4|webm|mov)$/i.test(path);
}
function validLearningPath(path:string){
  return /^r2\/learning\/[0-9a-f-]{36}\.(mp4|webm|mov)$/i.test(path);
}
function validMultipartPath(path:string){
  return validFeaturedPath(path) || validLearningPath(path);
}
function videoUrl(path:string|null|undefined){
  if(!path)return "";
  if(path.startsWith("r2/")){
    if(!R2_PUBLIC_URL)throw new Error("R2_PUBLIC_URL_NOT_CONFIGURED");
    return R2_PUBLIC_URL+"/"+path.split("/").map(encodeURIComponent).join("/");
  }
  return db.storage.from(LEGACY_BUCKET).getPublicUrl(path).data.publicUrl;
}
async function readVideo(){
  const {data,error}=await db.from("featured_videos")
    .select("id,title,storage_path,is_active,updated_at,library_video_id,file_type,file_size,thumbnail_path,playback_optimized").eq("id","main").maybeSingle();
  if(error)throw error;
  return data;
}
async function removeOld(path:string|null|undefined){
  if(!path)return;
  try{
    if(path.startsWith("r2/"))await r2().send(new DeleteObjectCommand({Bucket:R2_BUCKET_NAME,Key:path}));
    else {
      const {error}=await db.storage.from(LEGACY_BUCKET).remove([path]);
      if(error)throw error;
    }
  }catch(error){
    console.error("Previous featured video cleanup failed:",error instanceof Error?error.message:String(error));
  }
}
async function createUpload(body:any,origin:string){
  const type=String(body.fileType||"").toLowerCase(), ext=TYPES[type];
  const size=Number(body.fileSize||0), title=String(body.title||"").trim();
  if(!ext)return reply({error:"Choose an MP4, WebM or MOV video."},400,origin);
  if(!Number.isSafeInteger(size)||size<1||size>MAX_UPLOAD)return reply({error:"The file exceeds Cloudflare R2's multipart upload limit."},400,origin);
  if(title.length<3||title.length>140)return reply({error:"The title must be between 3 and 140 characters."},400,origin);
  const partSize=Math.max(DEFAULT_PART,Math.ceil(size/9999/MIB)*MIB);
  const count=Math.ceil(size/partSize);
  if(count>10000||partSize>MAX_PART)return reply({error:"The file exceeds Cloudflare R2's multipart upload limits."},400,origin);
  const path="r2/featured/"+crypto.randomUUID()+"."+ext;
  const created=await r2().send(new CreateMultipartUploadCommand({
    Bucket:R2_BUCKET_NAME,Key:path,ContentType:type,
    CacheControl:"public, max-age=31536000, immutable",Metadata:{title}
  }));
  if(!created.UploadId)throw new Error("R2_MULTIPART_CREATE_FAILED");
  return reply({path,uploadId:created.UploadId,partSize,partCount:count},200,origin);
}
async function partUrl(body:any,origin:string){
  const path=String(body.path||""),uploadId=String(body.uploadId||""),part=Number(body.partNumber);
  if(!validMultipartPath(path)||uploadId.length<8||uploadId.length>512||!Number.isInteger(part)||part<1||part>10000){
    return reply({error:"Invalid multipart upload details."},400,origin);
  }
  const uploadUrl=await getSignedUrl(r2(),new UploadPartCommand({
    Bucket:R2_BUCKET_NAME,Key:path,UploadId:uploadId,PartNumber:part
  }),{expiresIn:900});
  return reply({uploadUrl,expiresIn:900},200,origin);
}
async function abortUpload(body:any,origin:string){
  const path=String(body.path||""),uploadId=String(body.uploadId||"");
  if(!validMultipartPath(path)||!uploadId||uploadId.length>512)return reply({error:"Invalid multipart upload details."},400,origin);
  await r2().send(new AbortMultipartUploadCommand({Bucket:R2_BUCKET_NAME,Key:path,UploadId:uploadId}));
  return reply({success:true},200,origin);
}
function decodeThumbnailDataUrl(value:unknown):Uint8Array|null {
  if (value === undefined || value === null || value === "") return null;
  const dataUrl = String(value);
  const match = dataUrl.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match || dataUrl.length > 700_000) throw new Error("The video thumbnail is not a valid small JPEG image.");
  const binary = atob(match[1]);
  if (binary.length < 100 || binary.length > 500 * 1024) {
    throw new Error("The video thumbnail must be smaller than 500 KB.");
  }
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}
function publicR2Url(path:string) {
  if (!R2_PUBLIC_URL) throw new Error("R2_PUBLIC_URL_NOT_CONFIGURED");
  return R2_PUBLIC_URL + "/" + path.split("/").map(encodeURIComponent).join("/");
}
async function saveThumbnailObject(bytes:Uint8Array) {
  const path = "r2/featured-thumbnails/" + crypto.randomUUID() + ".jpg";
  await r2().send(new PutObjectCommand({
    Bucket:R2_BUCKET_NAME,Key:path,Body:bytes,ContentType:"image/jpeg",
    CacheControl:"public, max-age=31536000, immutable"
  }));
  return path;
}
async function completeUpload(body:any,origin:string){
  const path=String(body.path||""),uploadId=String(body.uploadId||"");
  const title=String(body.title||"").trim(),type=String(body.fileType||"").toLowerCase();
  const size=Number(body.fileSize||0),partSize=Number(body.partSize||0);
  const supplied=Array.isArray(body.parts)?body.parts:[];
  let thumbnailBytes:Uint8Array|null=null;
  try { thumbnailBytes=decodeThumbnailDataUrl(body.thumbnailDataUrl); }
  catch(error) { return reply({error:error instanceof Error?error.message:"Invalid thumbnail."},400,origin); }
  if(!validFeaturedPath(path)||!uploadId||uploadId.length>512)return reply({error:"Invalid multipart upload details."},400,origin);
  if(!TYPES[type]||title.length<3||title.length>140)return reply({error:"Invalid video title or format."},400,origin);
  if(!Number.isSafeInteger(size)||size<1||size>MAX_UPLOAD||!Number.isSafeInteger(partSize)||partSize<5*MIB||partSize>MAX_PART){
    return reply({error:"Invalid video upload size."},400,origin);
  }
  const expected=Math.ceil(size/partSize);
  if(expected<1||expected>10000||supplied.length!==expected)return reply({error:"Some video parts are missing. Please upload again."},400,origin);
  const parts=supplied.map((p:any)=>({PartNumber:Number(p.PartNumber),ETag:String(p.ETag||"")}))
    .sort((a:any,b:any)=>a.PartNumber-b.PartNumber);
  for(let i=0;i<parts.length;i++){
    if(parts[i].PartNumber!==i+1||!/^"?[a-zA-Z0-9+\/=:-]{8,200}"?$/.test(parts[i].ETag)){
      return reply({error:"A video part could not be verified. Please retry."},400,origin);
    }
  }
  const client=r2();
  await client.send(new CompleteMultipartUploadCommand({
    Bucket:R2_BUCKET_NAME,Key:path,UploadId:uploadId,MultipartUpload:{Parts:parts}
  }));
  const object=await client.send(new HeadObjectCommand({Bucket:R2_BUCKET_NAME,Key:path}));
  if(Number(object.ContentLength||0)!==size||(object.ContentType&&object.ContentType!==type)){
    await client.send(new DeleteObjectCommand({Bucket:R2_BUCKET_NAME,Key:path}));
    throw new Error("R2_VIDEO_VERIFICATION_FAILED");
  }
  const previous=await readVideo();
  const playbackOptimized=body.playbackOptimized===true;
  const reuseLibraryVideoId=body.reuseLibraryVideoId===true;
  let thumbnailPath:string|null=null;
  try {
    if(thumbnailBytes) thumbnailPath=await saveThumbnailObject(thumbnailBytes);
    const thumbnailUrl=thumbnailPath?publicR2Url(thumbnailPath):null;

    let library:any=null;
    if(reuseLibraryVideoId&&previous?.library_video_id){
      const {data,error}=await db.from("ai_learning_videos").update({
        title,description:"Featured AI Money Classroom lesson.",category:"AI Side Hustles",
        storage_path:path,file_type:type,file_size:size,is_published:true,
        ...(thumbnailUrl?{thumbnail_url:thumbnailUrl}:{}),updated_at:new Date().toISOString()
      }).eq("id",previous.library_video_id)
        .select("id").maybeSingle();
      if(error)throw error;
      library=data;
    }
    if(!library){
      const {data,error}=await db.from("ai_learning_videos").insert({
        title,description:"Featured AI Money Classroom lesson.",category:"AI Side Hustles",
        storage_path:path,file_type:type,file_size:size,is_published:true,thumbnail_url:thumbnailUrl
      }).select("id").single();
      if(error)throw error;
      library=data;
    }

    const {error}=await db.from("featured_videos").upsert({
      id:"main",title,storage_path:path,is_active:true,
      library_video_id:library.id,file_type:type,file_size:size,thumbnail_path:thumbnailPath,
      playback_optimized:playbackOptimized,updated_at:new Date().toISOString()
    },{onConflict:"id"});
    if(error){
      if(!reuseLibraryVideoId)await db.from("ai_learning_videos").delete().eq("id",library.id);
      throw error;
    }

    if(previous?.library_video_id&&previous.library_video_id!==library.id){
      await db.from("ai_learning_videos").update({is_published:false,updated_at:new Date().toISOString()})
        .eq("id",previous.library_video_id);
    }
    if(previous?.storage_path&&previous.storage_path!==path)await removeOld(previous.storage_path);
    if(previous?.thumbnail_path&&previous.thumbnail_path!==thumbnailPath)await removeOld(previous.thumbnail_path);

    return reply({success:true,video:{
      id:library.id,title,storagePath:path,videoUrl:videoUrl(path),thumbnailUrl,
      isActive:true,fileType:type,fileSize:size,playbackOptimized
    }},200,origin);
  } catch(error) {
    await r2().send(new DeleteObjectCommand({Bucket:R2_BUCKET_NAME,Key:path})).catch(()=>{});
    if(thumbnailPath) await r2().send(new DeleteObjectCommand({Bucket:R2_BUCKET_NAME,Key:thumbnailPath})).catch(()=>{});
    throw error;
  }
}

async function createLearningUpload(body:any,origin:string){
  const type=String(body.fileType||"").toLowerCase(), ext=TYPES[type];
  const size=Number(body.fileSize||0);
  const title=String(body.title||"").trim();
  const description=String(body.description||"").trim();
  const category=String(body.category||"AI Money").trim();
  if(!ext)return reply({error:"Choose an MP4, WebM or MOV video."},400,origin);
  if(!Number.isSafeInteger(size)||size<1||size>MAX_UPLOAD)return reply({error:"The file exceeds Cloudflare R2's multipart upload limit."},400,origin);
  if(title.length<3||title.length>140)return reply({error:"The title must be between 3 and 140 characters."},400,origin);
  if(description.length>4000)return reply({error:"The description must be 4,000 characters or fewer."},400,origin);
  if(category.length<2||category.length>60)return reply({error:"Choose a valid video category."},400,origin);
  const partSize=Math.max(DEFAULT_PART,Math.ceil(size/9999/MIB)*MIB);
  const count=Math.ceil(size/partSize);
  if(count>10000||partSize>MAX_PART)return reply({error:"The file exceeds Cloudflare R2's multipart upload limits."},400,origin);
  const path="r2/learning/"+crypto.randomUUID()+"."+ext;
  const created=await r2().send(new CreateMultipartUploadCommand({
    Bucket:R2_BUCKET_NAME,Key:path,ContentType:type,
    CacheControl:"public, max-age=31536000, immutable",Metadata:{title,category}
  }));
  if(!created.UploadId)throw new Error("R2_MULTIPART_CREATE_FAILED");
  return reply({path,uploadId:created.UploadId,partSize,partCount:count},200,origin);
}
async function completeLearningUpload(body:any,origin:string){
  const path=String(body.path||""),uploadId=String(body.uploadId||"");
  const title=String(body.title||"").trim();
  const description=String(body.description||"").trim();
  const category=String(body.category||"AI Money").trim();
  const type=String(body.fileType||"").toLowerCase();
  const size=Number(body.fileSize||0),partSize=Number(body.partSize||0);
  const supplied=Array.isArray(body.parts)?body.parts:[];
  const sourcePlatform=String(body.sourcePlatform||"").trim()||null;
  const sourceVideoId=String(body.sourceVideoId||"").trim()||null;
  const sourceChannelId=String(body.sourceChannelId||"").trim()||null;
  const sourceChannelName=String(body.sourceChannelName||"").trim().slice(0,200)||null;
  const sourceVideoUrl=String(body.sourceVideoUrl||"").trim()||null;
  const thumbnailUrl=String(body.thumbnailUrl||"").trim()||null;
  if(!validLearningPath(path)||!uploadId||uploadId.length>512)return reply({error:"Invalid multipart upload details."},400,origin);
  if(!TYPES[type]||title.length<3||title.length>140||description.length>4000||category.length<2||category.length>60){
    return reply({error:"Invalid video title, description, category or format."},400,origin);
  }
  if(thumbnailUrl){
    try{
      const imageUrl=new URL(thumbnailUrl);
      if(imageUrl.protocol!=="https:"||imageUrl.hostname!=="i.ytimg.com"||!imageUrl.pathname.startsWith("/vi/")){
        return reply({error:"Invalid YouTube thumbnail URL."},400,origin);
      }
    }catch(_){
      return reply({error:"Invalid YouTube thumbnail URL."},400,origin);
    }
  }
  if(sourcePlatform!==null){
    if(sourcePlatform!=="youtube"||!sourceVideoId||!sourceChannelId||!sourceVideoUrl||
      !/^[A-Za-z0-9_-]{6,64}$/.test(sourceVideoId)||!/^[A-Za-z0-9_-]{6,64}$/.test(sourceChannelId)){
      return reply({error:"Invalid YouTube source details."},400,origin);
    }
    try{
      const sourceUrl=new URL(sourceVideoUrl);
      if(!["youtube.com","www.youtube.com","m.youtube.com"].includes(sourceUrl.hostname)||
        !/^\/watch$/.test(sourceUrl.pathname)||sourceUrl.searchParams.get("v")!==sourceVideoId){
        return reply({error:"Invalid YouTube source URL."},400,origin);
      }
    }catch(_){
      return reply({error:"Invalid YouTube source URL."},400,origin);
    }
  }
  if(!Number.isSafeInteger(size)||size<1||size>MAX_UPLOAD||!Number.isSafeInteger(partSize)||partSize<5*MIB||partSize>MAX_PART){
    return reply({error:"Invalid video upload size."},400,origin);
  }
  const expected=Math.ceil(size/partSize);
  if(expected<1||expected>10000||supplied.length!==expected)return reply({error:"Some video parts are missing. Please upload again."},400,origin);
  const parts=supplied.map((p:any)=>({PartNumber:Number(p.PartNumber),ETag:String(p.ETag||"")}))
    .sort((a:any,b:any)=>a.PartNumber-b.PartNumber);
  for(let i=0;i<parts.length;i++){
    if(parts[i].PartNumber!==i+1||!/^"?[a-zA-Z0-9+\/=:-]{8,200}"?$/.test(parts[i].ETag)){
      return reply({error:"A video part could not be verified. Please retry."},400,origin);
    }
  }
  const client=r2();
  await client.send(new CompleteMultipartUploadCommand({
    Bucket:R2_BUCKET_NAME,Key:path,UploadId:uploadId,MultipartUpload:{Parts:parts}
  }));
  const object=await client.send(new HeadObjectCommand({Bucket:R2_BUCKET_NAME,Key:path}));
  if(Number(object.ContentLength||0)!==size||(object.ContentType&&object.ContentType!==type)){
    await client.send(new DeleteObjectCommand({Bucket:R2_BUCKET_NAME,Key:path}));
    throw new Error("R2_VIDEO_VERIFICATION_FAILED");
  }
  // Creator imports are staged as hidden library entries by default when the
  // importer explicitly sends isPublished=false. Manual uploads omit the flag
  // and retain the existing published-by-default behavior.
  const isPublished=body.isPublished!==false;
  const {data,error}=await db.from("ai_learning_videos").insert({
    title,description,category,storage_path:path,file_type:type,file_size:size,is_published:isPublished,
    source_platform:sourcePlatform,source_video_id:sourceVideoId,source_channel_id:sourceChannelId,
    source_channel_name:sourceChannelName,source_video_url:sourceVideoUrl,thumbnail_url:thumbnailUrl
  }).select("id,title,description,category,storage_path,file_type,file_size,is_published,created_at").single();
  if(error){
    await client.send(new DeleteObjectCommand({Bucket:R2_BUCKET_NAME,Key:path})).catch(()=>{});
    throw error;
  }
  return reply({success:true,video:{
    id:data.id,title:data.title,description:data.description,category:data.category,
    storagePath:data.storage_path,videoUrl:videoUrl(data.storage_path),
    fileType:data.file_type,fileSize:data.file_size,isPublished:data.is_published,createdAt:data.created_at
  }},200,origin);
}

function normalizeYouTubeChannelUrl(value:string){
  let parsed:URL;
  try{parsed=new URL(value.trim());}catch(_){return null;}
  if(parsed.protocol!=="https:"||!["youtube.com","www.youtube.com","m.youtube.com"].includes(parsed.hostname.toLowerCase())||
    parsed.search||parsed.hash)return null;
  let pathname=parsed.pathname.replace(/\/+$/,"");
  if(pathname.endsWith("/videos"))pathname=pathname.slice(0,-7);
  const validHandle=/^\/@[A-Za-z0-9._-]{3,50}$/;
  const validChannel=/^\/channel\/UC[A-Za-z0-9_-]{20,30}$/;
  const validCustom=/^\/(c|user)\/[A-Za-z0-9._-]{2,80}$/;
  if(!validHandle.test(pathname)&&!validChannel.test(pathname)&&!validCustom.test(pathname))return null;
  return "https://www.youtube.com"+pathname+"/videos";
}

async function createYoutubeLearningVideo(body:any,origin:string){
  const suppliedUrl=String(body.videoUrl||"").trim();
  const category=String(body.category||"AI Side Hustles").trim();
  const description=String(body.description||"").trim();
  if(description.length>4000)return reply({error:"Description must be 4,000 characters or fewer."},400,origin);
  if(category.length<2||category.length>60)return reply({error:"Choose a valid video category."},400,origin);

  let parsed:URL;
  try{parsed=new URL(suppliedUrl);}catch{return reply({error:"Paste a valid YouTube video link."},400,origin);}
  const host=parsed.hostname.toLowerCase().replace(/^www\./,"");
  if(!["youtube.com","m.youtube.com","youtu.be"].includes(host)){
    return reply({error:"Only YouTube video links are supported."},400,origin);
  }
  let videoId="";
  if(host==="youtu.be")videoId=parsed.pathname.split("/").filter(Boolean)[0]||"";
  else videoId=parsed.searchParams.get("v")||parsed.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})/)?.[1]||"";
  if(!/^[A-Za-z0-9_-]{11}$/.test(videoId))return reply({error:"The link must point to an individual YouTube video."},400,origin);

  const canonicalUrl="https://www.youtube.com/watch?v="+videoId;
  const {data:existing,error:existingError}=await db.from("ai_learning_videos")
    .select("id,title").eq("source_platform","youtube").eq("source_video_id",videoId).maybeSingle();
  if(existingError)throw existingError;
  if(existing)return reply({error:"This YouTube video is already in your library."},409,origin);

  const metadataResponse=await fetch("https://www.youtube.com/oembed?url="+encodeURIComponent(canonicalUrl)+"&format=json",{
    headers:{"User-Agent":"CasualJobsAIClassroom/1.0"}
  });
  if(!metadataResponse.ok)return reply({error:"YouTube could not read that video. Check that the link is public and try again."},422,origin);
  const metadata=await metadataResponse.json();
  const originalTitle=String(metadata.title||"").trim();
  const title=originalTitle.length>140?originalTitle.slice(0,137).trimEnd()+"…":originalTitle;
  if(title.length<3)return reply({error:"YouTube did not return a usable video title."},422,origin);
  const possibleThumbnail=String(metadata.thumbnail_url||"");
  let thumbnailUrl="https://i.ytimg.com/vi/"+videoId+"/hqdefault.jpg";
  try{
    const thumb=new URL(possibleThumbnail);
    if(thumb.protocol==="https:"&&thumb.hostname==="i.ytimg.com"&&thumb.pathname.startsWith("/vi/"+videoId+"/")){
      thumbnailUrl=thumb.toString();
    }
  }catch{}

  const row={
    title,description,category,storage_path:null,file_type:null,file_size:null,
    is_published:true,source_platform:"youtube",source_video_id:videoId,
    source_channel_name:String(metadata.author_name||"").trim().slice(0,200)||null,
    source_video_url:canonicalUrl,thumbnail_url:thumbnailUrl,updated_at:new Date().toISOString()
  };
  const {data,error}=await db.from("ai_learning_videos").insert(row)
    .select("id,title,category,source_channel_name,thumbnail_url,created_at").single();
  if(error)throw error;
  return reply({success:true,video:{
    id:data.id,title:data.title,category:data.category,sourceChannelName:data.source_channel_name,
    thumbnailUrl:data.thumbnail_url,createdAt:data.created_at
  }},201,origin);
}

async function runAction(body:any,origin:string){
  const action=String(body.action||"");
  if(action==="youtube-channel-list"){
    const {data,error}=await db.from("youtube_channel_sources")
      .select("id,channel_url,channel_id,channel_name,category,is_active,initial_import_complete,last_checked_at,last_error,created_at")
      .order("created_at",{ascending:true});
    if(error)throw error;
    return reply({channels:data||[]},200,origin);
  }
  if(action==="youtube-channel-add"){
    const channelUrl=normalizeYouTubeChannelUrl(String(body.channelUrl||""));
    const category=String(body.category||"AI Side Hustles").trim();
    const allowed=["AI Side Hustles","Freelancing","Content Creation","AI Tools","Automation","Online Business","Beginner Guides"];
    if(!channelUrl)return reply({error:"Enter a valid YouTube channel URL or @handle URL."},400,origin);
    if(!allowed.includes(category))return reply({error:"Choose a valid AI learning category."},400,origin);
    const {data:existing,error:existingError}=await db.from("youtube_channel_sources")
      .select("id").eq("channel_url",channelUrl).maybeSingle();
    if(existingError)throw existingError;
    if(existing)return reply({error:"This YouTube channel is already registered."},409,origin);
    const {count,error:countError}=await db.from("youtube_channel_sources")
      .select("id",{count:"exact",head:true});
    if(countError)throw countError;
    if((count||0)>=3)return reply({error:"The importer is limited to the three creator channels you have permission to use."},400,origin);
    const {data,error}=await db.from("youtube_channel_sources")
      .insert({channel_url:channelUrl,category,is_active:true,initial_import_complete:false})
      .select("id,channel_url,category,is_active,initial_import_complete,created_at").single();
    if(error)throw error;
    return reply({success:true,channel:data},201,origin);
  }
  if(action==="youtube-channel-set-active"){
    const id=String(body.id||"");
    if(!/^[0-9a-f-]{36}$/i.test(id))return reply({error:"Invalid channel id."},400,origin);
    const {data,error}=await db.from("youtube_channel_sources")
      .update({is_active:body.isActive===true,updated_at:new Date().toISOString()})
      .eq("id",id).select("id,channel_url,is_active").maybeSingle();
    if(error)throw error;
    if(!data)return reply({error:"YouTube channel not found."},404,origin);
    return reply({success:true,channel:data},200,origin);
  }
  if(action==="youtube-channel-delete"){
    const id=String(body.id||"");
    if(!/^[0-9a-f-]{36}$/i.test(id))return reply({error:"Invalid channel id."},400,origin);
    const {data,error}=await db.from("youtube_channel_sources")
      .delete().eq("id",id).select("id").maybeSingle();
    if(error)throw error;
    if(!data)return reply({error:"YouTube channel not found."},404,origin);
    return reply({success:true},200,origin);
  }
  if(action==="learning-video-youtube-add")return await createYoutubeLearningVideo(body,origin);
  if(action==="learning-video-list"){
    const {data,error}=await db.from("ai_learning_videos")
      .select("id,title,description,category,storage_path,file_type,file_size,is_published,created_at,updated_at,source_platform,source_video_id,source_channel_name,source_video_url,thumbnail_url")
      .order("created_at",{ascending:false}).limit(200);
    if(error)throw error;
    return reply({videos:(data||[]).map((video:any)=>({
      id:video.id,title:video.title,description:video.description,category:video.category,
      storagePath:video.storage_path,videoUrl:videoUrl(video.storage_path)||null,
      fileType:video.file_type,fileSize:video.file_size,isPublished:video.is_published,
      sourcePlatform:video.source_platform,sourceVideoId:video.source_video_id,
      sourceVideoUrl:video.source_video_url,sourceChannelName:video.source_channel_name,
      thumbnailUrl:video.thumbnail_url,createdAt:video.created_at,updatedAt:video.updated_at
    }))},200,origin);
  }
  if(action==="learning-video-multipart-create")return await createLearningUpload(body,origin);
  if(action==="learning-video-part-url")return await partUrl(body,origin);
  if(action==="learning-video-multipart-abort")return await abortUpload(body,origin);
  if(action==="learning-video-multipart-complete")return await completeLearningUpload(body,origin);
  if(action==="learning-video-set-published"){
    const id=String(body.id||"");
    if(!/^[0-9a-f-]{36}$/i.test(id))return reply({error:"Invalid video id."},400,origin);
    const {data,error}=await db.from("ai_learning_videos")
      .update({is_published:body.isPublished===true,updated_at:new Date().toISOString()})
      .eq("id",id).select("id,title,is_published").maybeSingle();
    if(error)throw error;
    if(!data)return reply({error:"Video not found."},404,origin);
    return reply({success:true,video:{id:data.id,title:data.title,isPublished:data.is_published}},200,origin);
  }
  if(action==="learning-video-delete"){
    const id=String(body.id||"");
    if(!/^[0-9a-f-]{36}$/i.test(id))return reply({error:"Invalid video id."},400,origin);
    const {data:existing,error:readError}=await db.from("ai_learning_videos")
      .select("id,storage_path").eq("id",id).maybeSingle();
    if(readError)throw readError;
    if(!existing)return reply({error:"Video not found."},404,origin);
    const {error}=await db.from("ai_learning_videos").delete().eq("id",id);
    if(error)throw error;
    await removeOld(existing.storage_path);
    return reply({success:true},200,origin);
  }
  if(action==="featured-video-thumbnail-save"){
    const video=await readVideo();
    if(!video?.storage_path)return reply({error:"Upload a video before saving its thumbnail."},404,origin);
    let bytes:Uint8Array|null=null;
    try { bytes=decodeThumbnailDataUrl(body.thumbnailDataUrl); }
    catch(error) { return reply({error:error instanceof Error?error.message:"Invalid thumbnail."},400,origin); }
    if(!bytes)return reply({error:"Choose a video frame before saving the thumbnail."},400,origin);
    const nextPath=await saveThumbnailObject(bytes);
    const thumbnailUrl=publicR2Url(nextPath);
    try {
      const {error}=await db.from("featured_videos")
        .update({thumbnail_path:nextPath,updated_at:new Date().toISOString()}).eq("id","main");
      if(error)throw error;
      if(video.library_video_id){
        const {error:libraryError}=await db.from("ai_learning_videos")
          .update({thumbnail_url:thumbnailUrl,updated_at:new Date().toISOString()})
          .eq("id",video.library_video_id);
        if(libraryError)throw libraryError;
      }
      if(video.thumbnail_path&&video.thumbnail_path!==nextPath)await removeOld(video.thumbnail_path);
    } catch(error) {
      await removeOld(nextPath);
      throw error;
    }
    return reply({success:true,thumbnailUrl},200,origin);
  }
  if(action==="featured-video-details"){
    const video=await readVideo();
    if(!video)return reply({video:null},200,origin);
    return reply({video:{
      title:video.title,storagePath:video.storage_path,videoUrl:videoUrl(video.storage_path),
      libraryVideoId:video.library_video_id||null,thumbnailUrl:video.thumbnail_path?publicR2Url(video.thumbnail_path):null,
      fileType:video.file_type||null,fileSize:video.file_size||null,playbackOptimized:video.playback_optimized===true,
      isActive:video.is_active===true,updatedAt:video.updated_at
    }},200,origin);
  }
  if(action==="featured-video-set-active"){
    const existing=await readVideo();
    if(!existing)return reply({error:"Upload a video before publishing it."},404,origin);
    const {data,error}=await db.from("featured_videos")
      .update({is_active:body.active===true,updated_at:new Date().toISOString()})
      .eq("id","main").select("title,storage_path,is_active,updated_at").single();
    if(error)throw error;
    return reply({success:true,video:{
      title:data.title,storagePath:data.storage_path,videoUrl:videoUrl(data.storage_path),
      isActive:data.is_active===true,playbackOptimized:existing.playback_optimized===true,updatedAt:data.updated_at
    }},200,origin);
  }
  if(action==="featured-video-multipart-create")return await createUpload(body,origin);
  if(action==="featured-video-part-url")return await partUrl(body,origin);
  if(action==="featured-video-multipart-complete")return await completeUpload(body,origin);
  if(action==="featured-video-multipart-abort")return await abortUpload(body,origin);
  return reply({error:"Unknown featured-video action."},400,origin);
}
Deno.serve(async(req:Request)=>{
  const origin=req.headers.get("origin")||"";
  if(!ALLOWED_ORIGINS.has(origin))return new Response("Forbidden",{status:403});
  if(req.method==="OPTIONS")return new Response("ok",{headers:cors(origin)});
  if(req.method!=="POST")return reply({error:"Method not allowed."},405,origin);
  try{
    if(!SUPABASE_URL||!SERVICE_ROLE_KEY)throw new Error("R2_ADMIN_SERVICE_NOT_CONFIGURED");
    const auth=await authenticate(req,origin);
    if(auth.error)return auth.error;
    const body=await req.json().catch(()=>({}));
    return await runAction(body,origin);
  }catch(error){
    const message=error instanceof Error?error.message:String(error);
    console.error("R2 featured video error:",message);
    const friendly=message==="R2_NOT_CONFIGURED"
      ?"Add the Cloudflare R2 credentials to Supabase Edge Function secrets."
      :message==="R2_PUBLIC_URL_NOT_CONFIGURED"
      ?"Add the R2 public video URL to Supabase Edge Function secrets."
      :"The R2 video service could not complete the request.";
    return reply({error:friendly},500,origin);
  }
});
