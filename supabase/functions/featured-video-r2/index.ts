import { createClient } from "npm:@supabase/supabase-js@2";
import {
  S3Client, CreateMultipartUploadCommand, UploadPartCommand,
  CompleteMultipartUploadCommand, AbortMultipartUploadCommand,
  HeadObjectCommand, DeleteObjectCommand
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
    "Access-Control-Allow-Headers":"authorization, apikey, content-type",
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
  const auth=req.headers.get("authorization")||"";
  const token=auth.startsWith("Bearer ")?auth.slice(7).trim():"";
  if(token.length<32)return {error:reply({error:"Sign-in required."},401,origin)};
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
function validPath(path:string){
  return /^r2\/featured\/[0-9a-f-]{36}\.(mp4|webm|mov)$/i.test(path);
}
function videoUrl(path:string){
  if(path.startsWith("r2/")){
    if(!R2_PUBLIC_URL)throw new Error("R2_PUBLIC_URL_NOT_CONFIGURED");
    return R2_PUBLIC_URL+"/"+path.split("/").map(encodeURIComponent).join("/");
  }
  return db.storage.from(LEGACY_BUCKET).getPublicUrl(path).data.publicUrl;
}
async function readVideo(){
  const {data,error}=await db.from("featured_videos")
    .select("id,title,storage_path,is_active,updated_at").eq("id","main").maybeSingle();
  if(error)throw error;
  return data;
}
async function removeOld(path:string){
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
  if(!validPath(path)||uploadId.length<8||uploadId.length>512||!Number.isInteger(part)||part<1||part>10000){
    return reply({error:"Invalid multipart upload details."},400,origin);
  }
  const uploadUrl=await getSignedUrl(r2(),new UploadPartCommand({
    Bucket:R2_BUCKET_NAME,Key:path,UploadId:uploadId,PartNumber:part
  }),{expiresIn:900});
  return reply({uploadUrl,expiresIn:900},200,origin);
}
async function abortUpload(body:any,origin:string){
  const path=String(body.path||""),uploadId=String(body.uploadId||"");
  if(!validPath(path)||!uploadId||uploadId.length>512)return reply({error:"Invalid multipart upload details."},400,origin);
  await r2().send(new AbortMultipartUploadCommand({Bucket:R2_BUCKET_NAME,Key:path,UploadId:uploadId}));
  return reply({success:true},200,origin);
}
async function completeUpload(body:any,origin:string){
  const path=String(body.path||""),uploadId=String(body.uploadId||"");
  const title=String(body.title||"").trim(),type=String(body.fileType||"").toLowerCase();
  const size=Number(body.fileSize||0),partSize=Number(body.partSize||0);
  const supplied=Array.isArray(body.parts)?body.parts:[];
  if(!validPath(path)||!uploadId||uploadId.length>512)return reply({error:"Invalid multipart upload details."},400,origin);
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
  const {error}=await db.from("featured_videos").upsert({
    id:"main",title,storage_path:path,is_active:true,updated_at:new Date().toISOString()
  },{onConflict:"id"});
  if(error)throw error;
  if(previous?.storage_path&&previous.storage_path!==path)await removeOld(previous.storage_path);
  return reply({success:true,video:{title,storagePath:path,videoUrl:videoUrl(path),isActive:true}},200,origin);
}
async function runAction(body:any,origin:string){
  const action=String(body.action||"");
  if(action==="featured-video-details"){
    const video=await readVideo();
    if(!video)return reply({video:null},200,origin);
    return reply({video:{
      title:video.title,storagePath:video.storage_path,videoUrl:videoUrl(video.storage_path),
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
      isActive:data.is_active===true,updatedAt:data.updated_at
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
