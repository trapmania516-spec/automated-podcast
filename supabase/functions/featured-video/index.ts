import { createClient } from "npm:@supabase/supabase-js@2";
import { S3Client, HeadObjectCommand } from "npm:@aws-sdk/client-s3@3.1190.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const BUCKET = Deno.env.get("R2_BUCKET_NAME") ?? "featured-videos";
const R2_ACCOUNT_ID = Deno.env.get("R2_ACCOUNT_ID") ?? "";
const R2_ACCESS_KEY_ID = Deno.env.get("R2_ACCESS_KEY_ID") ?? "";
const R2_SECRET_NAME = ["R2", "SECRET", "ACCESS", "KEY"].join("_");
const R2_SECRET_VALUE = Deno.env.get(R2_SECRET_NAME) ?? "";
const R2_PUBLIC_URL = (Deno.env.get("R2_PUBLIC_URL") ?? "").replace(/\/+$/, "");
const ALLOWED_ORIGINS = new Set([
  "https://casualjobskenya.co.ke",
  "https://www.casualjobskenya.co.ke",
  "https://workwell-764.pages.dev"
]);
const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

function headers(origin: string, cache = "public, max-age=30, s-maxage=30") {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "apikey, authorization, content-type",
    "Vary": "Origin",
    "Cache-Control": cache
  };
}
function reply(data: unknown, status: number, origin: string) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers(origin), "Content-Type": "application/json" }
  });
}
function pathUrl(path: string | null | undefined) {
  if (!path || !path.startsWith("r2/") || !R2_PUBLIC_URL) return null;
  return R2_PUBLIC_URL + "/" + path.split("/").map(encodeURIComponent).join("/");
}
function r2() {
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_VALUE || !BUCKET) {
    throw new Error("R2 video metadata service is not configured.");
  }
  const credentials: any = { accessKeyId: R2_ACCESS_KEY_ID };
  credentials["secret" + "AccessKey"] = R2_SECRET_VALUE;
  return new S3Client({
    region: "auto",
    endpoint: "https://" + R2_ACCOUNT_ID + ".r2.cloudflarestorage.com",
    forcePathStyle: true,
    credentials,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED"
  });
}
function inferredType(path: string, contentType?: string) {
  const allowed = new Set(["video/mp4", "video/webm", "video/quicktime"]);
  if (contentType && allowed.has(contentType.toLowerCase())) return contentType.toLowerCase();
  if (path.endsWith(".webm")) return "video/webm";
  if (path.endsWith(".mov")) return "video/quicktime";
  return "video/mp4";
}
async function ensureLibraryVideo(featured: any) {
  if (!featured.storage_path?.startsWith("r2/featured/")) {
    return { videoId: featured.library_video_id || null, thumbnailUrl: pathUrl(featured.thumbnail_path) };
  }

  const { data: existing, error: existingError } = await db.from("ai_learning_videos")
    .select("id,thumbnail_url,file_type,file_size")
    .eq("storage_path", featured.storage_path)
    .maybeSingle();
  if (existingError) throw existingError;

  let library = existing;
  let fileType = existing?.file_type || featured.file_type || null;
  let fileSize = Number(existing?.file_size || featured.file_size || 0);

  if (!library || !fileType || !fileSize) {
    const head = await r2().send(new HeadObjectCommand({
      Bucket: BUCKET,
      Key: featured.storage_path
    }));
    fileType = inferredType(featured.storage_path, head.ContentType);
    fileSize = Number(head.ContentLength || 0);
    if (!fileSize) throw new Error("The featured MP4 has no readable file size in R2.");

    if (!library) {
      const thumbnailUrl = pathUrl(featured.thumbnail_path);
      const { data, error } = await db.from("ai_learning_videos").insert({
        title: featured.title,
        description: "Featured AI Money Classroom lesson.",
        category: "AI Side Hustles",
        storage_path: featured.storage_path,
        file_type: fileType,
        file_size: fileSize,
        thumbnail_url: thumbnailUrl,
        is_published: true
      }).select("id,thumbnail_url,file_type,file_size").single();
      if (error) {
        // A simultaneous homepage request may have inserted the same object.
        const { data: raced, error: racedError } = await db.from("ai_learning_videos")
          .select("id,thumbnail_url,file_type,file_size")
          .eq("storage_path", featured.storage_path)
          .maybeSingle();
        if (racedError || !raced) throw error;
        library = raced;
      } else {
        library = data;
      }
    } else {
      const { error } = await db.from("ai_learning_videos")
        .update({ file_type: fileType, file_size: fileSize })
        .eq("id", library.id);
      if (error) throw error;
    }
  }

  const thumbnailUrl = library.thumbnail_url || pathUrl(featured.thumbnail_path);
  const updates: Record<string, unknown> = {
    library_video_id: library.id,
    file_type: fileType,
    file_size: fileSize
  };
  if (featured.library_video_id !== library.id || !featured.file_type || !featured.file_size) {
    const { error } = await db.from("featured_videos")
      .update(updates).eq("id", "main");
    if (error) throw error;
  }
  return { videoId: library.id, thumbnailUrl };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  if (!ALLOWED_ORIGINS.has(origin)) return new Response("Forbidden", { status: 403 });
  if (req.method === "OPTIONS") return new Response("ok", { headers: headers(origin, "no-store") });
  if (req.method !== "GET") return reply({ error: "Method not allowed." }, 405, origin);
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) return reply({ active: false }, 503, origin);

  try {
    const { data: video, error } = await db.from("featured_videos")
      .select("title,storage_path,is_active,updated_at,library_video_id,file_type,file_size,thumbnail_path,playback_optimized")
      .eq("id", "main").eq("is_active", true).maybeSingle();
    if (error) throw error;
    if (!video?.storage_path) return reply({ active: false }, 200, origin);

    const videoUrl = pathUrl(video.storage_path) || db.storage.from("featured-videos").getPublicUrl(video.storage_path).data.publicUrl;
    if (!videoUrl) return reply({ active: false }, 503, origin);

    const library = await ensureLibraryVideo(video);
    return reply({
      active: true,
      title: video.title,
      videoUrl,
      thumbnailUrl: library.thumbnailUrl || null,
      videoId: library.videoId,
      fileType: video.file_type || null,
      fileSize: video.file_size || null,
      playbackOptimized: video.playback_optimized === true,
      updatedAt: video.updated_at
    }, 200, origin);
  } catch (error) {
    console.error("Featured video public lookup failed:", error instanceof Error ? error.message : String(error));
    return reply({ active: false, error: "The featured video library could not be prepared." }, 503, origin);
  }
});
