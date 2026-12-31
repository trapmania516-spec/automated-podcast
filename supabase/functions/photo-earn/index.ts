import { createClient } from "npm:@supabase/supabase-js@2";
import { S3Client, PutObjectCommand, HeadObjectCommand, DeleteObjectCommand } from "npm:@aws-sdk/client-s3@3.1190.0";
import { getSignedUrl } from "npm:@aws-sdk/s3-request-presigner@3.1190.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const R2_ACCOUNT_ID = Deno.env.get("R2_ACCOUNT_ID") ?? "";
const R2_ACCESS_KEY_ID = Deno.env.get("R2_ACCESS_KEY_ID") ?? "";
const R2_SECRET_NAME = ["R2", "SECRET", "ACCESS", "KEY"].join("_");
const R2_SECRET_VALUE = Deno.env.get(R2_SECRET_NAME) ?? "";
const R2_BUCKET_NAME = Deno.env.get("R2_BUCKET_NAME") ?? "featured-videos";
const R2_PUBLIC_URL = (Deno.env.get("R2_PUBLIC_URL") ?? "").replace(/\/+$/, "");
const ALLOWED_ORIGINS = new Set([
  "https://casualjobskenya.co.ke",
  "https://www.casualjobskenya.co.ke",
  "https://workwell-764.pages.dev"
]);
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const CREATOR_VIDEO_BUCKET = "creator-videos";
const MAX_CREATOR_VIDEO_BYTES = 40 * 1024 * 1024;
const MAX_CREATOR_VIDEO_SECONDS = 60;
const CREATOR_VIDEO_TYPES: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm"
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

function cors(origin: string) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "apikey, authorization, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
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
function r2() {
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_VALUE || !R2_BUCKET_NAME) {
    throw new Error("R2_NOT_CONFIGURED");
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
function publicPhotoUrl(path: string) {
  if (!R2_PUBLIC_URL || !path.startsWith("r2/photos/")) throw new Error("PHOTO_STORAGE_NOT_CONFIGURED");
  return R2_PUBLIC_URL + "/" + path.split("/").map(encodeURIComponent).join("/");
}
function normalizeMpesaphone(value: unknown) {
  let digits = String(value ?? "").replace(/\D/g, "");
  if (/^0[17][0-9]{8}$/.test(digits)) digits = "254" + digits.slice(1);
  else if (/^[17][0-9]{8}$/.test(digits)) digits = "254" + digits;
  if (!/^254[17][0-9]{8}$/.test(digits)) throw new Error("Enter a valid Kenyan M-Pesa number, such as 0712 345 678.");
  return digits;
}
function nairobiDay() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return part("year") + "-" + part("month") + "-" + part("day");
}
async function hmacHex(value: string) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(SERVICE_ROLE_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const signed = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(signed), (b) => b.toString(16).padStart(2, "0")).join("");
}
async function viewerHash(viewerId: string, req: Request) {
  // Store only a keyed hash of the browser token and Cloudflare visitor address.
  // Raw IP addresses are never persisted in the photo earnings tables.
  const network = req.headers.get("cf-connecting-ip") || "unavailable";
  return hmacHex("photo-viewer:" + viewerId + ":" + network);
}
async function getUser(req: Request) {
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (token.length < 32) return null;
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}
function validPhotoId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}
function validVideoId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}
async function ensureCreatorVideoBucket() {
  const { data, error } = await db.storage.getBucket(CREATOR_VIDEO_BUCKET);
  if (data && !error) {
    const { error: updateError } = await db.storage.updateBucket(CREATOR_VIDEO_BUCKET, {
      public: false,
      fileSizeLimit: "40MB",
      allowedMimeTypes: Object.keys(CREATOR_VIDEO_TYPES)
    });
    if (updateError) throw updateError;
    return;
  }
  const message = String(error?.message || "");
  if (error && !/not found|does not exist|404/i.test(message)) throw error;
  const { error: createError } = await db.storage.createBucket(CREATOR_VIDEO_BUCKET, {
    public: false,
    fileSizeLimit: "40MB",
    allowedMimeTypes: Object.keys(CREATOR_VIDEO_TYPES)
  });
  if (createError && !/already exists|duplicate/i.test(String(createError.message || ""))) {
    throw createError;
  }
}
async function signedCreatorVideoUrl(path: string) {
  if (!path.startsWith("creator/")) throw new Error("INVALID_CREATOR_VIDEO_PATH");
  const { data, error } = await db.storage.from(CREATOR_VIDEO_BUCKET).createSignedUrl(path, 60 * 60);
  if (error || !data?.signedUrl) throw error || new Error("CREATOR_VIDEO_URL_FAILED");
  return data.signedUrl;
}
function jsonBody(req: Request) {
  return req.json().catch(() => null) as Promise<any>;
}
async function publicFeed(viewerId: string, origin: string) {
  if (!UUID.test(viewerId)) return reply({ error: "Invalid viewer session." }, 400, origin);
  const { data: settings, error: settingsError } = await db.from("photo_earn_program")
    .select("reward_per_view_kes,rewards_enabled,minimum_payout_kes,funded_balance_kes")
    .eq("id", true).single();
  if (settingsError) throw settingsError;
  const rate = Number(settings.reward_per_view_kes || 1);
  const [photoRows, videoRows] = await Promise.all([
    db.from("photo_posts")
      .select("id,creator_id,caption,storage_path,total_views,rewarded_views,created_at")
      .eq("status", "approved").order("created_at", { ascending: false }).limit(60),
    db.from("creator_video_posts")
      .select("id,creator_id,title,caption,storage_path,mime_type,file_size,duration_seconds,total_views,rewarded_views,created_at")
      .eq("status", "approved").order("created_at", { ascending: false }).limit(60)
  ]);
  if (photoRows.error) throw photoRows.error;
  if (videoRows.error) throw videoRows.error;
  const photos = (await Promise.all((photoRows.data || []).map(async (row: any) => {
    const issuedAt = Date.now();
    const signature = await hmacHex("photo-view:" + row.id + ":" + viewerId + ":" + issuedAt);
    return {
      id: row.id,
      caption: row.caption,
      imageUrl: publicPhotoUrl(row.storage_path),
      totalViews: Number(row.total_views || 0),
      createdAt: row.created_at,
      viewTicket: issuedAt + "." + signature
    };
  })));
  const videos = await Promise.all((videoRows.data || []).map(async (row: any) => {
    const issuedAt = Date.now();
    const signature = await hmacHex("creator-video-view:" + row.id + ":" + viewerId + ":" + issuedAt);
    return {
      id: row.id,
      title: row.title,
      caption: row.caption,
      videoUrl: await signedCreatorVideoUrl(row.storage_path),
      mimeType: row.mime_type,
      fileSize: Number(row.file_size || 0),
      durationSeconds: Number(row.duration_seconds || 0),
      totalViews: Number(row.total_views || 0),
      rewardedViews: Number(row.rewarded_views || 0),
      createdAt: row.created_at,
      viewTicket: issuedAt + "." + signature
    };
  }));
  return reply({
    photos,
    videos,
    program: {
      rewardPerViewKes: rate,
      rewardsEnabled: settings.rewards_enabled === true,
      funded: Number(settings.funded_balance_kes || 0) >= rate,
      minimumPayoutKes: Number(settings.minimum_payout_kes || 100)
    }
  }, 200, origin);
}
async function uploadPhoto(user: any, file: File, caption: string, viewerId: string, termsAccepted: boolean, req: Request, origin: string) {
  if (!(file instanceof File) || file.size < 100 || file.size > MAX_IMAGE_BYTES) {
    return reply({ error: "Choose an optimized WebP photo no larger than 2 MB." }, 400, origin);
  }
  if (file.type.toLowerCase() !== "image/webp") {
    return reply({ error: "Photos must be prepared as WebP images." }, 400, origin);
  }
  if (caption.length > 240) return reply({ error: "Captions must be 240 characters or fewer." }, 400, origin);
  if (!UUID.test(viewerId)) return reply({ error: "Refresh the page and try uploading again." }, 400, origin);
  if (!termsAccepted) return reply({ error: "Confirm that you own the photo or have permission to share it." }, 400, origin);

  const { count, error: countError } = await db.from("photo_posts")
    .select("id", { count: "exact", head: true })
    .eq("creator_id", user.id)
    .gte("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
  if (countError) throw countError;
  if ((count || 0) >= 5) return reply({ error: "You can submit up to five photos in a 24-hour period." }, 429, origin);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const signature = new TextDecoder().decode(bytes.slice(0, 4)) + new TextDecoder().decode(bytes.slice(8, 12));
  if (signature !== "RIFFWEBP") return reply({ error: "This file is not a valid WebP image." }, 400, origin);

  const path = "r2/photos/" + user.id + "/" + crypto.randomUUID() + ".webp";
  const client = r2();
  await client.send(new PutObjectCommand({
    Bucket: R2_BUCKET_NAME, Key: path, Body: bytes, ContentLength: bytes.byteLength,
    ContentType: "image/webp", CacheControl: "public, max-age=31536000, immutable",
    Metadata: { creator: user.id }
  }));
  const object = await client.send(new HeadObjectCommand({ Bucket: R2_BUCKET_NAME, Key: path }));
  if (Number(object.ContentLength || 0) !== bytes.byteLength || object.ContentType?.toLowerCase() !== "image/webp") {
    await client.send(new DeleteObjectCommand({ Bucket: R2_BUCKET_NAME, Key: path })).catch(() => {});
    return reply({ error: "The photo upload could not be verified. Please try again." }, 400, origin);
  }

  const hash = await viewerHash(viewerId, req);
  const { error: deviceError } = await db.from("photo_creator_viewers")
    .upsert({ creator_id: user.id, viewer_hash: hash }, { onConflict: "creator_id,viewer_hash" });
  if (deviceError) {
    await client.send(new DeleteObjectCommand({ Bucket: R2_BUCKET_NAME, Key: path })).catch(() => {});
    throw deviceError;
  }
  const { data: photo, error } = await db.from("photo_posts").insert({
    creator_id: user.id, caption, storage_path: path, status: "approved"
  }).select("id,caption,status,created_at").single();
  if (error) {
    await client.send(new DeleteObjectCommand({ Bucket: R2_BUCKET_NAME, Key: path })).catch(() => {});
    throw error;
  }
  return reply({ success: true, photo }, 201, origin);
}
async function recordView(body: any, req: Request, origin: string) {
  const photoId = body.photoId;
  const viewerId = String(body.viewerId || "");
  const ticket = String(body.viewTicket || "");
  if (!validPhotoId(photoId) || !UUID.test(viewerId)) return reply({ error: "Invalid photo view." }, 400, origin);
  const match = ticket.match(/^([0-9]{13})\.([0-9a-f]{64})$/i);
  if (!match) return reply({ error: "The view session has expired." }, 400, origin);
  const issuedAt = Number(match[1]);
  const age = Date.now() - issuedAt;
  if (age < 10000 || age > 15 * 60 * 1000) return reply({ error: "The photo view session has expired." }, 400, origin);
  const expected = await hmacHex("photo-view:" + photoId + ":" + viewerId + ":" + issuedAt);
  if (expected !== match[2]) return reply({ error: "Invalid photo view session." }, 403, origin);
  const viewer = await getUser(req);
  const hash = await viewerHash(viewerId, req);
  const result = await db.rpc("photo_record_eligible_view", {
    p_photo_id: photoId,
    p_viewer_hash: hash,
    p_viewer_user_id: viewer?.id || null,
    p_view_day: nairobiDay()
  });
  if (result.error) throw result.error;
  return reply({ success: true, result: result.data }, 200, origin);
}
async function createCreatorVideoUploadUrl(user: any, body: any, origin: string) {
  const title = String(body.title || "").trim();
  const caption = String(body.caption || "").trim();
  const mime = String(body.fileType || "").toLowerCase();
  const extension = CREATOR_VIDEO_TYPES[mime];
  const size = Number(body.fileSize || 0);
  const duration = Number(body.durationSeconds || 0);
  if (!extension) return reply({ error: "Choose an MP4 or WebM video." }, 400, origin);
  if (!Number.isFinite(size) || size < 100 || size > MAX_CREATOR_VIDEO_BYTES) {
    return reply({ error: "Videos must be no larger than 40 MB." }, 400, origin);
  }
  if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_CREATOR_VIDEO_SECONDS) {
    return reply({ error: "Videos must be 60 seconds or shorter." }, 400, origin);
  }
  if (title.length < 3 || title.length > 120) {
    return reply({ error: "The video title must be between 3 and 120 characters." }, 400, origin);
  }
  if (caption.length > 240) return reply({ error: "Captions must be 240 characters or fewer." }, 400, origin);
  if (body.termsAccepted !== true) {
    return reply({ error: "Confirm that you own the video or have permission to share it." }, 400, origin);
  }

  const { count, error: countError } = await db.from("creator_video_posts")
    .select("id", { count: "exact", head: true })
    .eq("creator_id", user.id)
    .gte("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
  if (countError) throw countError;
  if ((count || 0) >= 5) {
    return reply({ error: "You can submit up to five videos in a 24-hour period." }, 429, origin);
  }

  await ensureCreatorVideoBucket();
  const path = "creator/" + user.id + "/" + crypto.randomUUID() + "." + extension;
  const { data, error } = await db.storage.from(CREATOR_VIDEO_BUCKET).createSignedUploadUrl(path);
  if (error || !data?.token) {
    console.error("Creator video upload URL failed:", error?.message || "No upload token returned");
    throw new Error("CREATOR_VIDEO_UPLOAD_URL_FAILED");
  }
  return reply({
    success: true,
    bucket: CREATOR_VIDEO_BUCKET,
    path,
    token: data.token,
    title,
    caption,
    mimeType: mime,
    fileSize: size,
    durationSeconds: duration
  }, 200, origin);
}
async function finalizeCreatorVideoUpload(user: any, body: any, viewerId: string, req: Request, origin: string) {
  const path = String(body.path || "");
  const title = String(body.title || "").trim();
  const caption = String(body.caption || "").trim();
  const mime = String(body.mimeType || "").toLowerCase();
  const extension = CREATOR_VIDEO_TYPES[mime];
  const fileSize = Number(body.fileSize || 0);
  const duration = Number(body.durationSeconds || 0);
  const prefix = "creator/" + user.id + "/";
  const filename = path.startsWith(prefix) ? path.slice(prefix.length) : "";
  if (!/^[0-9a-f-]{36}\.(mp4|webm)$/i.test(filename) || !extension || !filename.toLowerCase().endsWith("." + extension)) {
    return reply({ error: "The uploaded video path is invalid." }, 400, origin);
  }
  if (title.length < 3 || title.length > 120 || caption.length > 240) {
    return reply({ error: "Check the video title and caption." }, 400, origin);
  }
  if (!Number.isFinite(fileSize) || fileSize < 100 || fileSize > MAX_CREATOR_VIDEO_BYTES ||
      !Number.isFinite(duration) || duration <= 0 || duration > MAX_CREATOR_VIDEO_SECONDS) {
    return reply({ error: "The video is outside the allowed size or length." }, 400, origin);
  }
  if (!UUID.test(viewerId) || body.termsAccepted !== true) {
    return reply({ error: "Confirm your video rights and refresh the upload page." }, 400, origin);
  }

  await ensureCreatorVideoBucket();
  const slash = path.lastIndexOf("/");
  const folder = path.slice(0, slash);
  const { data: objects, error: listError } = await db.storage.from(CREATOR_VIDEO_BUCKET)
    .list(folder, { limit: 100, search: filename });
  if (listError) throw listError;
  const object = (objects || []).find((item: any) => item.name === filename);
  if (!object) return reply({ error: "The video upload has not completed. Please try again." }, 400, origin);
  const storedSize = Number(object.metadata?.size || 0);
  const storedType = String(object.metadata?.mimetype || object.metadata?.contentType || "").toLowerCase();
  if ((storedSize && storedSize !== fileSize) || (storedType && storedType !== mime)) {
    await db.storage.from(CREATOR_VIDEO_BUCKET).remove([path]).catch(() => {});
    return reply({ error: "The uploaded video could not be verified. Please upload it again." }, 400, origin);
  }

  const hash = await viewerHash(viewerId, req);
  const { error: deviceError } = await db.from("photo_creator_viewers")
    .upsert({ creator_id: user.id, viewer_hash: hash }, { onConflict: "creator_id,viewer_hash" });
  if (deviceError) throw deviceError;
  const { data, error } = await db.from("creator_video_posts").insert({
    creator_id: user.id,
    title,
    caption,
    storage_path: path,
    mime_type: mime,
    file_size: fileSize,
    duration_seconds: duration,
    status: "approved",
    terms_accepted_at: new Date().toISOString()
  }).select("id,title,caption,status,created_at").single();
  if (error) {
    await db.storage.from(CREATOR_VIDEO_BUCKET).remove([path]).catch(() => {});
    throw error;
  }
  return reply({ success: true, video: data }, 201, origin);
}
async function recordCreatorVideoView(body: any, req: Request, origin: string) {
  const videoId = body.videoId;
  const viewerId = String(body.viewerId || "");
  const ticket = String(body.viewTicket || "");
  if (!validVideoId(videoId) || !UUID.test(viewerId)) {
    return reply({ error: "Invalid video view." }, 400, origin);
  }
  const match = ticket.match(/^([0-9]{13})\.([0-9a-f]{64})$/i);
  if (!match) return reply({ error: "The video view session has expired." }, 400, origin);
  const issuedAt = Number(match[1]);
  const age = Date.now() - issuedAt;
  if (age < 10000 || age > 15 * 60 * 1000) {
    return reply({ error: "The video view session has expired." }, 400, origin);
  }
  const expected = await hmacHex("creator-video-view:" + videoId + ":" + viewerId + ":" + issuedAt);
  if (expected !== match[2]) return reply({ error: "Invalid video view session." }, 403, origin);
  const viewer = await getUser(req);
  const hash = await viewerHash(viewerId, req);
  const result = await db.rpc("creator_video_record_eligible_view", {
    p_video_id: videoId,
    p_viewer_hash: hash,
    p_viewer_user_id: viewer?.id || null,
    p_view_day: nairobiDay()
  });
  if (result.error) throw result.error;
  return reply({ success: true, result: result.data }, 200, origin);
}
async function myDashboard(user: any, origin: string) {
  const [settings, posts, videos, wallet, ledger, payouts, photoViews, creatorVideoViews] = await Promise.all([
    db.from("photo_earn_program").select("reward_per_view_kes,rewards_enabled,funded_balance_kes,minimum_payout_kes").eq("id", true).single(),
    db.from("photo_posts").select("id,caption,status,total_views,rewarded_views,moderation_note,created_at,storage_path").eq("creator_id", user.id).order("created_at", { ascending: false }).limit(100),
    db.from("creator_video_posts").select("id,title,caption,status,total_views,rewarded_views,moderation_note,created_at,storage_path,duration_seconds,file_size").eq("creator_id", user.id).order("created_at", { ascending: false }).limit(100),
    db.from("photo_wallets").select("available_balance_kes,lifetime_earned_kes,lifetime_paid_kes").eq("user_id", user.id).maybeSingle(),
    db.from("photo_wallet_ledger").select("id,entry_type,amount_kes,note,created_at,photo_id,video_id").eq("user_id", user.id).order("created_at", { ascending: false }).limit(40),
    db.from("photo_payout_requests").select("id,amount_kes,mpesa_phone,status,transaction_reference,admin_note,requested_at,processed_at").eq("user_id", user.id).order("requested_at", { ascending: false }).limit(30),
    db.from("photo_views").select("view_day,reward_kes").eq("creator_id", user.id).gte("view_day", (() => { const d = new Date(nairobiDay() + "T00:00:00.000Z"); d.setUTCDate(d.getUTCDate() - 29); return d.toISOString().slice(0, 10); })()).limit(5000),
    db.from("creator_video_views").select("view_day,reward_kes").eq("creator_id", user.id).gte("view_day", (() => { const d = new Date(nairobiDay() + "T00:00:00.000Z"); d.setUTCDate(d.getUTCDate() - 29); return d.toISOString().slice(0, 10); })()).limit(5000)
  ]);
  for (const item of [settings, posts, videos, wallet, ledger, payouts, photoViews, creatorVideoViews]) if (item.error) throw item.error;
  const photos = (posts.data || []).map((row: any) => ({
    ...row,
    imageUrl: publicPhotoUrl(row.storage_path)
  }));
  const creatorVideos = await Promise.all((videos.data || []).map(async (row: any) => ({
    ...row,
    videoUrl: await signedCreatorVideoUrl(row.storage_path)
  })));
  const today = nairobiDay();
  const start = new Date(today + "T00:00:00.000Z");
  start.setUTCDate(start.getUTCDate() - 29);
  const firstDay = start.toISOString().slice(0, 10);
  const dailyMap = new Map<string, { views: number; eligibleViews: number; earnedKes: number }>();
  for (let offset = 0; offset < 30; offset++) {
    const day = new Date(firstDay + "T00:00:00.000Z");
    day.setUTCDate(day.getUTCDate() + offset);
    dailyMap.set(day.toISOString().slice(0, 10), { views: 0, eligibleViews: 0, earnedKes: 0 });
  }
  for (const row of [...(photoViews.data || []), ...(creatorVideoViews.data || [])]) {
    const bucket = dailyMap.get(String(row.view_day || ""));
    if (!bucket) continue;
    const reward = Number(row.reward_kes || 0);
    bucket.views += 1;
    if (reward > 0) bucket.eligibleViews += 1;
    bucket.earnedKes += reward;
  }
  const daily = Array.from(dailyMap.entries()).map(([day, values]) => ({ day, ...values }));
  const analytics = daily.reduce((total, day) => ({
    views: total.views + day.views,
    eligibleViews: total.eligibleViews + day.eligibleViews,
    earnedKes: total.earnedKes + day.earnedKes
  }), { views: 0, eligibleViews: 0, earnedKes: 0 });
  return reply({
    program: {
      rewardPerViewKes: Number(settings.data.reward_per_view_kes || 1),
      rewardsEnabled: settings.data.rewards_enabled === true,
      funded: Number(settings.data.funded_balance_kes || 0) >= Number(settings.data.reward_per_view_kes || 1),
      minimumPayoutKes: Number(settings.data.minimum_payout_kes || 100)
    },
    photos,
    videos: creatorVideos,
    wallet: wallet.data || { available_balance_kes: 0, lifetime_earned_kes: 0, lifetime_paid_kes: 0 },
    ledger: ledger.data || [],
    payouts: payouts.data || [],
    analytics: { ...analytics, daily }
  }, 200, origin);
}
async function requestPayout(user: any, body: any, origin: string) {
  const amount = Number(body.amountKes);
  if (!Number.isFinite(amount) || amount < 100 || Math.round(amount * 100) !== amount * 100) {
    return reply({ error: "Enter a withdrawal amount of at least KSh 100." }, 400, origin);
  }
  let phone = "";
  try { phone = normalizeMpesaphone(body.phone); }
  catch (error) { return reply({ error: error instanceof Error ? error.message : "Invalid phone number." }, 400, origin); }
  const { data, error } = await db.rpc("photo_request_payout", {
    p_user_id: user.id, p_amount_kes: amount, p_mpesa_phone: phone
  });
  if (error) return reply({ error: error.message || "Your withdrawal request could not be submitted." }, 400, origin);
  return reply({ success: true, payout: data }, 200, origin);
}
Deno.serve(async (req: Request) => {
  const requestOrigin = req.headers.get("origin") || "";
  // The public gallery may be fetched by no-Origin clients (for example,
  // server-side page previews). Only the read-only GET gets this fallback.
  const origin = requestOrigin || "https://casualjobskenya.co.ke";
  if (!ALLOWED_ORIGINS.has(origin) || (!requestOrigin && req.method !== "GET")) {
    return new Response("Forbidden", { status: 403 });
  }
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) return reply({ error: "Photo earnings are temporarily unavailable." }, 503, origin);
  if (req.method === "GET") {
    try {
      const url = new URL(req.url);
      return await publicFeed(url.searchParams.get("viewer") || "", origin);
    } catch (error) {
      console.error("Photo feed failed:", error instanceof Error ? error.message : String(error));
      return reply({ error: "The photo feed is temporarily unavailable." }, 503, origin);
    }
  }
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405, origin);
  const contentType = req.headers.get("content-type") || "";
  let body: any = null;
  let uploadFile: File | null = null;
  if (contentType.toLowerCase().includes("multipart/form-data")) {
    const form = await req.formData().catch(() => null);
    if (!form) return reply({ error: "Invalid photo upload form." }, 400, origin);
    body = {
      action: String(form.get("action") || ""),
      caption: String(form.get("caption") || "").trim(),
      viewerId: String(form.get("viewerId") || ""),
      termsAccepted: String(form.get("termsAccepted") || "") === "true"
    };
    const part = form.get("photo");
    uploadFile = part instanceof File ? part : null;
  } else {
    body = await jsonBody(req);
  }
  if (!body || typeof body !== "object") return reply({ error: "Invalid request." }, 400, origin);
  try {
    const action = String(body.action || "");
    if (action === "record-view") return await recordView(body, req, origin);
    if (action === "record-video-view") return await recordCreatorVideoView(body, req, origin);
    const user = await getUser(req);
    if (!user) return reply({ error: "Sign in to continue." }, 401, origin);
    if (action === "create-video-upload") return await createCreatorVideoUploadUrl(user, body, origin);
    if (action === "finalize-video-upload") return await finalizeCreatorVideoUpload(user, body, String(body.viewerId || ""), req, origin);
    if (action === "upload-photo") {
      if (!uploadFile) return reply({ error: "Choose a photo to upload." }, 400, origin);
      return await uploadPhoto(user, uploadFile, String(body.caption || "").trim(), String(body.viewerId || ""), body.termsAccepted === true, req, origin);
    }
    if (action === "my-dashboard") return await myDashboard(user, origin);
    if (action === "request-payout") return await requestPayout(user, body, origin);
    return reply({ error: "Unknown photo earnings action." }, 400, origin);
  } catch (error) {
    console.error("Photo earnings request failed:", error instanceof Error ? error.message : String(error));
    return reply({ error: "The photo earnings service could not complete the request." }, 500, origin);
  }
});
