import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL=Deno.env.get("SUPABASE_URL")??"";
const SERVICE_ROLE_KEY=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
const BUCKET="featured-videos";
const R2_PUBLIC_URL=(Deno.env.get("R2_PUBLIC_URL")??"").replace(/\/+$/,"");
const ALLOWED_ORIGINS=new Set([
  "https://casualjobskenya.co.ke",
  "https://www.casualjobskenya.co.ke",
  "https://workwell-764.pages.dev"
]);
const db=createClient(SUPABASE_URL,SERVICE_ROLE_KEY,{auth:{autoRefreshToken:false,persistSession:false}});

function headers(origin:string,cache="public, max-age=60, s-maxage=60"){
  return {
    "Access-Control-Allow-Origin":origin,
    "Access-Control-Allow-Methods":"GET, OPTIONS",
    "Access-Control-Allow-Headers":"apikey, authorization, content-type",
    "Vary":"Origin",
    "Cache-Control":cache
  };
}
function reply(data:unknown,status:number,origin:string){
  return new Response(JSON.stringify(data),{
    status,headers:{...headers(origin),"Content-Type":"application/json"}
  });
}
function buildVideoUrl(path:string){
  if(path.startsWith("r2/")){
    if(!R2_PUBLIC_URL)return "";
    return R2_PUBLIC_URL+"/"+path.split("/").map(encodeURIComponent).join("/");
  }
  return db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}
Deno.serve(async(req:Request)=>{
  const origin=req.headers.get("origin")||"";
  if(!ALLOWED_ORIGINS.has(origin))return new Response("Forbidden",{status:403});
  if(req.method==="OPTIONS")return new Response("ok",{headers:headers(origin,"no-store")});
  if(req.method!=="GET")return reply({error:"Method not allowed."},405,origin);
  if(!SUPABASE_URL||!SERVICE_ROLE_KEY)return reply({active:false},503,origin);
  try{
    const {data:video,error}=await db.from("featured_videos")
      .select("title,storage_path,is_active,updated_at")
      .eq("id","main").eq("is_active",true).maybeSingle();
    if(error)throw error;
    if(!video?.storage_path)return reply({active:false},200,origin);
    const videoUrl=buildVideoUrl(video.storage_path);
    if(!videoUrl)return reply({active:false},503,origin);
    return reply({active:true,title:video.title,videoUrl,updatedAt:video.updated_at},200,origin);
  }catch(error){
    console.error("Featured video public lookup failed:",error instanceof Error?error.message:String(error));
    return reply({active:false},503,origin);
  }
});
