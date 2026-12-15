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
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Vary": "Origin",
    "Cache-Control": "public, max-age=60, s-maxage=60"
  };
}
function reply(data: unknown, status: number, origin: string) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors(origin), "Content-Type": "application/json" }
  });
}
function videoUrl(path: string) {
  if (!path.startsWith("r2/") || !R2_PUBLIC_URL) return "";
  return R2_PUBLIC_URL + "/" + path.split("/").map(encodeURIComponent).join("/");
}
function publicVideo(row: any) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    thumbnailUrl: row.thumbnail_url || null,
    videoUrl: videoUrl(row.storage_path),
    fileType: row.file_type,
    fileSize: row.file_size,
    createdAt: row.created_at
  };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  if (!ALLOWED_ORIGINS.has(origin)) return new Response("Forbidden", { status: 403 });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "GET") return reply({ error: "Method not allowed." }, 405, origin);
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY || !R2_PUBLIC_URL) {
    return reply({ error: "The video library is temporarily unavailable." }, 503, origin);
  }
  try {
    const url = new URL(req.url);
    const id = (url.searchParams.get("id") || "").trim();
    const fields = "id,title,description,category,storage_path,file_type,file_size,created_at,thumbnail_url";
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