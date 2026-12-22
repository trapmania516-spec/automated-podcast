import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const PHOTO_R2_PUBLIC_URL = (Deno.env.get("R2_PUBLIC_URL") ?? "").replace(/\/+$/, "");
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
    "Access-Control-Allow-Headers": "authorization, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Cache-Control": "no-store"
  };
}
function reply(data: unknown, status: number, origin: string) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors(origin), "Content-Type": "application/json", "Cache-Control": "no-store" }
  });
}
async function hashToken(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}
async function authenticate(req: Request, origin: string) {
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (token.length < 32) return { error: reply({ error: "Admin sign-in required." }, 401, origin) };
  const { data, error } = await db.from("admin_credentials")
    .select("username,session_expires_at,must_change_password")
    .eq("username", "admin")
    .eq("session_token_hash", await hashToken(token))
    .maybeSingle();
  if (error) throw error;
  if (!data || !data.session_expires_at || new Date(data.session_expires_at).getTime() <= Date.now()) {
    return { error: reply({ error: "Your admin session has expired. Sign in again." }, 401, origin) };
  }
  if (data.must_change_password === true) {
    return { error: reply({ error: "Change your temporary admin password before using photo controls." }, 403, origin) };
  }
  return { username: data.username };
}
function photoPublicUrl(path: string) {
  if (!PHOTO_R2_PUBLIC_URL || !path.startsWith("r2/photos/")) throw new Error("PHOTO_STORAGE_URL_NOT_CONFIGURED");
  return PHOTO_R2_PUBLIC_URL + "/" + path.split("/").map(encodeURIComponent).join("/");
}
async function creatorVideoUrl(path: string) {
  if (!path.startsWith("creator/")) throw new Error("INVALID_CREATOR_VIDEO_PATH");
  const { data, error } = await db.storage.from("creator-videos").createSignedUrl(path, 60 * 60);
  if (error || !data?.signedUrl) throw error || new Error("CREATOR_VIDEO_URL_FAILED");
  return data.signedUrl;
}
async function dashboard(origin: string) {
  const [program, pending, pendingVideos, payoutQueue, totalPhotos, approvedPhotos, totalPhotoViews, creatorRows,
    totalVideos, approvedVideos, allVideos] = await Promise.all([
    db.from("photo_earn_program").select("reward_per_view_kes,funded_balance_kes,rewards_enabled,minimum_payout_kes,updated_at").eq("id", true).single(),
    db.from("photo_posts").select("id,creator_id,caption,storage_path,status,total_views,rewarded_views,created_at").eq("status", "pending").order("created_at", { ascending: true }).limit(100),
    db.from("creator_video_posts").select("id,creator_id,title,caption,storage_path,mime_type,file_size,duration_seconds,status,total_views,rewarded_views,created_at").eq("status", "pending").order("created_at", { ascending: true }).limit(100),
    db.from("photo_payout_requests").select("id,user_id,amount_kes,mpesa_phone,status,transaction_reference,admin_note,requested_at").in("status", ["requested", "processing"]).order("requested_at", { ascending: true }).limit(200),
    db.from("photo_posts").select("id", { count: "exact", head: true }),
    db.from("photo_posts").select("id", { count: "exact", head: true }).eq("status", "approved"),
    db.from("photo_views").select("id", { count: "exact", head: true }),
    db.from("photo_posts").select("creator_id"),
    db.from("creator_video_posts").select("id", { count: "exact", head: true }),
    db.from("creator_video_posts").select("id", { count: "exact", head: true }).eq("status", "approved"),
    db.from("creator_video_posts").select("creator_id,total_views")
  ]);
  for (const item of [program, pending, pendingVideos, payoutQueue, totalPhotos, approvedPhotos, totalPhotoViews, creatorRows, totalVideos, approvedVideos, allVideos]) if (item.error) throw item.error;
  const ids = Array.from(new Set([
    ...(pending.data || []).map((row: any) => row.creator_id),
    ...(pendingVideos.data || []).map((row: any) => row.creator_id),
    ...(payoutQueue.data || []).map((row: any) => row.user_id)
  ].filter(Boolean)));
  const profiles = ids.length
    ? await db.from("profiles").select("id,full_name,phone").in("id", ids)
    : { data: [], error: null };
  if (profiles.error) throw profiles.error;
  const profileMap = new Map((profiles.data || []).map((row: any) => [row.id, row]));
  const videosWithUrls = await Promise.all((pendingVideos.data || []).map(async (row: any) => ({
    ...row,
    videoUrl: await creatorVideoUrl(row.storage_path),
    creator: profileMap.get(row.creator_id) || null
  })));
  return reply({
    program: program.data,
    metrics: {
      totalPhotos: totalPhotos.count ?? 0,
      approvedPhotos: approvedPhotos.count ?? 0,
      pendingPhotos: pending.data?.length ?? 0,
      totalPhotoViews: totalPhotoViews.count ?? 0,
      totalVideos: totalVideos.count ?? 0,
      approvedVideos: approvedVideos.count ?? 0,
      pendingVideos: pendingVideos.data?.length ?? 0,
      totalVideoViews: (allVideos.data || []).reduce((sum: number, row: any) => sum + Number(row.total_views || 0), 0),
      creators: new Set([
        ...(creatorRows.data || []).map((row: any) => row.creator_id),
        ...(allVideos.data || []).map((row: any) => row.creator_id)
      ]).size
    },
    pendingPhotos: (pending.data || []).map((row: any) => ({
      ...row, imageUrl: photoPublicUrl(row.storage_path),
      creator: profileMap.get(row.creator_id) || null
    })),
    pendingVideos: videosWithUrls,
    payouts: (payoutQueue.data || []).map((row: any) => ({
      ...row, creator: profileMap.get(row.user_id) || null
    })),
    refreshedAt: new Date().toISOString()
  }, 200, origin);
}
async function moderatePhoto(body: any, origin: string) {
  const id = String(body.photoId || "");
  const status = String(body.status || "");
  const note = String(body.note || "").trim().slice(0, 500);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return reply({ error: "Invalid photo identifier." }, 400, origin);
  }
  if (!["approved", "rejected"].includes(status)) return reply({ error: "Choose approve or reject." }, 400, origin);
  if (status === "rejected" && note.length < 3) return reply({ error: "Add a short reason when rejecting a photo." }, 400, origin);
  const { data, error } = await db.from("photo_posts").update({
    status, moderation_note: note, moderated_at: new Date().toISOString()
  }).eq("id", id).eq("status", "pending").select("id,status").maybeSingle();
  if (error) throw error;
  if (!data) return reply({ error: "This photo is no longer awaiting review." }, 409, origin);
  return reply({ success: true, photo: data }, 200, origin);
}
async function moderateCreatorVideo(body: any, origin: string) {
  const id = String(body.videoId || "");
  const status = String(body.status || "");
  const note = String(body.note || "").trim().slice(0, 500);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return reply({ error: "Invalid video identifier." }, 400, origin);
  }
  if (!["approved", "rejected"].includes(status)) return reply({ error: "Choose approve or reject." }, 400, origin);
  if (status === "rejected" && note.length < 3) return reply({ error: "Add a short reason when rejecting a video." }, 400, origin);
  const { data, error } = await db.from("creator_video_posts").update({
    status, moderation_note: note, moderated_at: new Date().toISOString()
  }).eq("id", id).eq("status", "pending").select("id,status").maybeSingle();
  if (error) throw error;
  if (!data) return reply({ error: "This video is no longer awaiting review." }, 409, origin);
  return reply({ success: true, video: data }, 200, origin);
}
async function addFunding(body: any, origin: string, username: string) {
  const amount = Number(body.amountKes), reference = String(body.reference || "").trim();
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000 || Math.round(amount * 100) !== amount * 100) {
    return reply({ error: "Enter a valid funding amount in Kenyan shillings." }, 400, origin);
  }
  if (reference.length < 3 || reference.length > 120) return reply({ error: "Enter a funding reference between 3 and 120 characters." }, 400, origin);
  const { data, error } = await db.rpc("photo_add_funding", {
    p_amount_kes: amount, p_reference: reference, p_admin_username: username
  });
  if (error) throw error;
  return reply({ success: true, funding: data }, 200, origin);
}
async function toggleRewards(body: any, origin: string) {
  const enabled = body.enabled === true;
  const { data: program, error: readError } = await db.from("photo_earn_program")
    .select("reward_per_view_kes,funded_balance_kes").eq("id", true).single();
  if (readError) throw readError;
  if (enabled && Number(program.funded_balance_kes || 0) < Number(program.reward_per_view_kes || 1)) {
    return reply({ error: "Add at least one reward payment to the funding pool before enabling rewards." }, 400, origin);
  }
  const { data, error } = await db.from("photo_earn_program")
    .update({ rewards_enabled: enabled, updated_at: new Date().toISOString() })
    .eq("id", true)
    .select("rewards_enabled,funded_balance_kes,reward_per_view_kes")
    .single();
  if (error) throw error;
  return reply({ success: true, program: data }, 200, origin);
}
async function finishPayout(body: any, origin: string) {
  const id = String(body.payoutId || ""), status = String(body.status || "");
  const reference = String(body.reference || "").trim().slice(0, 120);
  const note = String(body.note || "").trim().slice(0, 500);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return reply({ error: "Invalid payout identifier." }, 400, origin);
  }
  if (!["processing", "paid", "rejected"].includes(status)) return reply({ error: "Choose a valid payout status." }, 400, origin);
  if (status === "paid" && reference.length < 3) return reply({ error: "Enter the M-Pesa transaction reference after the payment is sent." }, 400, origin);
  const { data, error } = await db.rpc("photo_finish_payout", {
    p_payout_id: id, p_result: status, p_transaction_reference: reference || null, p_admin_note: note
  });
  if (error) return reply({ error: error.message || "Payout status could not be updated." }, 400, origin);
  return reply({ success: true, payout: data }, 200, origin);
}
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  if (!ALLOWED_ORIGINS.has(origin)) return new Response("Forbidden", { status: 403 });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405, origin);
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) return reply({ error: "Photo admin is unavailable." }, 503, origin);
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") return reply({ error: "Invalid request." }, 400, origin);
    const auth = await authenticate(req, origin);
    if (auth.error) return auth.error;
    const action = String(body.action || "");
    if (action === "dashboard") return await dashboard(origin);
    if (action === "moderate-photo") return await moderatePhoto(body, origin);
    if (action === "moderate-video") return await moderateCreatorVideo(body, origin);
    if (action === "add-funding") return await addFunding(body, origin, auth.username || "admin");
    if (action === "toggle-rewards") return await toggleRewards(body, origin);
    if (action === "finish-payout") return await finishPayout(body, origin);
    return reply({ error: "Unknown photo admin action." }, 400, origin);
  } catch (error) {
    const errorInfo = error && typeof error === "object"
      ? {
          message: String((error as any).message ?? error),
          code: (error as any).code ?? null,
          details: (error as any).details ?? null,
          hint: (error as any).hint ?? null
        }
      : { message: String(error) };
    console.error("Photo admin request failed:", JSON.stringify(errorInfo));
    return reply({ error: "The photo admin service could not complete the request." }, 500, origin);
  }
});
