import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const R2_PUBLIC_URL = (Deno.env.get("R2_PUBLIC_URL") ?? "").replace(/\/+$/, "");
const ALLOWED_ORIGINS = new Set([
  "https://casualjobskenya.co.ke",
  "https://www.casualjobskenya.co.ke",
  "https://workwell-764.pages.dev"
]);
const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

function cors(origin: string) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "apikey, authorization, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin",
    "Cache-Control": "public, max-age=60, s-maxage=60"
  };
}
function reply(data: unknown, status: number, origin: string, cacheControl = "public, max-age=60, s-maxage=60") {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors(origin), "Content-Type": "application/json", "Cache-Control": cacheControl }
  });
}
function videoUrl(path: string | null | undefined) {
  if (!path || !path.startsWith("r2/") || !R2_PUBLIC_URL) return "";
  return R2_PUBLIC_URL + "/" + path.split("/").map(encodeURIComponent).join("/");
}
function publicVideo(row: any) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    thumbnailUrl: row.thumbnail_url || (row.source_video_id ? "https://i.ytimg.com/vi/" + row.source_video_id + "/hqdefault.jpg" : null),
    videoUrl: videoUrl(row.storage_path) || null,
    // Imported YouTube videos have a real MP4 in R2 and must use the site's
    // own HTML5 player. Only link-only records without a stored file use embeds.
    videoType: row.source_platform === "youtube" && !row.storage_path ? "youtube" : "file",
    youtubeEmbedUrl: row.source_platform === "youtube" && !row.storage_path && /^[A-Za-z0-9_-]{11}$/.test(row.source_video_id || "")
      ? "https://www.youtube-nocookie.com/embed/" + row.source_video_id + "?rel=0&modestbranding=1"
      : null,
    sourcePlatform: row.source_platform || null,
    sourceVideoId: row.source_video_id || null,
    sourceVideoUrl: row.source_video_url || null,
    sourceChannelName: row.source_channel_name || null,
    fileType: row.file_type,
    fileSize: row.file_size,
    createdAt: row.created_at
  };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  if (!ALLOWED_ORIGINS.has(origin)) return new Response("Forbidden", { status: 403 });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    return reply({ error: "The video library is temporarily unavailable." }, 503, origin, "no-store");
  }
  if (req.method === "POST") {
    try {
      const body = await req.json().catch(() => null) as any;
      const videoId = String(body?.videoId || "").trim();
      const viewerId = String(body?.viewerId || "").trim();
      const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      if (body?.action !== "record-view" || !uuidPattern.test(videoId) || !uuidPattern.test(viewerId)) {
        return reply({ error: "Invalid video view event." }, 400, origin, "no-store");
      }
      const { data: publishedVideo, error: videoError } = await db.from("ai_learning_videos")
        .select("id").eq("id", videoId).eq("is_published", true).maybeSingle();
      if (videoError) throw videoError;
      if (!publishedVideo) return reply({ error: "Published video not found." }, 404, origin, "no-store");
      const { error: viewError } = await db.from("ai_learning_video_views").upsert({
        video_id: videoId,
        viewer_id: viewerId,
        view_day: new Date().toISOString().slice(0, 10)
      }, {
        onConflict: "video_id,viewer_id,view_day",
        ignoreDuplicates: true
      });
      if (viewError) throw viewError;
      return reply({ success: true }, 200, origin, "no-store");
    } catch (error) {
      console.error("AI learning video view event failed:", error instanceof Error ? error.message : String(error));
      return reply({ error: "The video view could not be recorded." }, 500, origin, "no-store");
    }
  }
  if (req.method !== "GET") return reply({ error: "Method not allowed." }, 405, origin, "no-store");
  try {
    const url = new URL(req.url);
    const id = (url.searchParams.get("id") || "").trim();
    const fields = "id,title,description,category,storage_path,file_type,file_size,created_at,thumbnail_url,source_platform,source_video_id,source_video_url,source_channel_name";
    if (id) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return reply({ error: "Video not found." }, 404, origin);
      const { data, error } = await db.from("ai_learning_videos")
        .select(fields).eq("id", id).eq("is_published", true).maybeSingle();
      if (error) throw error;
      if (!data) return reply({ error: "Video not found." }, 404, origin);
      return reply({ video: publicVideo(data) }, 200, origin);
    }
    const { data, error } = await db.from("ai_learning_videos")
      .select(fields).eq("is_published", true)
      .order("created_at", { ascending: false }).limit(100);
    if (error) throw error;
    return reply({ videos: (data || []).map(publicVideo) }, 200, origin);
  } catch (error) {
    console.error("AI learning video feed failed:", error instanceof Error ? error.message : String(error));
    return reply({ error: "The video library is temporarily unavailable." }, 503, origin);
  }
});