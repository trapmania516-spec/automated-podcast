import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const BOOTSTRAP_SALT = "e9fb1ba519480846ca927166fb0d1a14";
const BOOTSTRAP_HASH = "0296417e72d46fa8614e883d279004e0d5374e4ef8d8289ee43ee18459bc7e6a";
const BOOTSTRAP_ITERATIONS = 310000;
const SESSION_HOURS = 8;
const ALLOWED_ORIGINS = new Set([
  "https://casualjobskenya.co.ke",
  "https://www.casualjobskenya.co.ke",
  "https://workwell-764.pages.dev"
]);

const adminDb = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

function corsHeaders(origin: string) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin"
  };
}

function json(data: unknown, status: number, origin: string) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json", "Cache-Control": "no-store" }
  });
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function constantTimeEqual(a: string, b: string): boolean {
  let mismatch = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) mismatch |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return mismatch === 0;
}

async function derivePasswordHash(password: string, salt: Uint8Array, iterations: number): Promise<string> {
  const material = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" }, material, 256
  );
  return bytesToHex(new Uint8Array(bits));
}

async function sha256Hex(value: string): Promise<string> {
  return bytesToHex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
}

function randomBytes(length: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(length));
}

function nairobiMidnightIso(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return new Date(part("year") + "-" + part("month") + "-" + part("day") + "T00:00:00+03:00").toISOString();
}

async function verifyStoredPassword(password: string, credential: any): Promise<boolean> {
  const salt = hexToBytes(String(credential.password_salt || ""));
  const iterations = Number(credential.hash_iterations || 0);
  if (salt.length !== 16 || iterations < 310000 || iterations > 1000000) return false;
  const actual = await derivePasswordHash(password, salt, iterations);
  return constantTimeEqual(actual, String(credential.password_hash || ""));
}

async function verifyBootstrapPassword(password: string): Promise<boolean> {
  const actual = await derivePasswordHash(password, hexToBytes(BOOTSTRAP_SALT), BOOTSTRAP_ITERATIONS);
  return constantTimeEqual(actual, BOOTSTRAP_HASH);
}

async function newStoredPassword(password: string) {
  const salt = randomBytes(16);
  return {
    password_salt: bytesToHex(salt),
    password_hash: await derivePasswordHash(password, salt, 310000),
    hash_iterations: 310000
  };
}

async function findAdmin() {
  const { data, error } = await adminDb.from("admin_credentials")
    .select("*").eq("username", "admin").maybeSingle();
  if (error) throw error;
  return data;
}

async function login(password: string, origin: string) {
  let credential = await findAdmin();

  // First successful use of the one-time bootstrap password creates the
  // standalone admin credential. Once the row exists, bootstrap is disabled.
  if (!credential) {
    if (!(await verifyBootstrapPassword(password))) {
      return json({ error: "Incorrect password." }, 401, origin);
    }
    const stored = await newStoredPassword(password);
    const { data, error } = await adminDb.from("admin_credentials").insert({
      username: "admin", ...stored, must_change_password: true,
      failed_attempts: 0, updated_at: new Date().toISOString()
    }).select("*").single();
    if (error) throw error;
    credential = data;
  } else {
    if (credential.locked_until && new Date(credential.locked_until).getTime() > Date.now()) {
      return json({ error: "Too many failed attempts. Try again in 15 minutes." }, 429, origin);
    }
    const valid = await verifyStoredPassword(password, credential);
    if (!valid) {
      const attempts = Number(credential.failed_attempts || 0) + 1;
      await adminDb.from("admin_credentials").update({
        failed_attempts: attempts,
        locked_until: attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000).toISOString() : null,
        updated_at: new Date().toISOString()
      }).eq("username", "admin");
      return json({ error: "Incorrect password." }, 401, origin);
    }
  }

  const token = bytesToBase64Url(randomBytes(32));
  const expiry = new Date(Date.now() + SESSION_HOURS * 60 * 60 * 1000).toISOString();
  const { error } = await adminDb.from("admin_credentials").update({
    failed_attempts: 0, locked_until: null,
    session_token_hash: await sha256Hex(token),
    session_expires_at: expiry,
    updated_at: new Date().toISOString()
  }).eq("username", "admin");
  if (error) throw error;

  return json({
    token,
    username: "admin",
    mustChangePassword: credential.must_change_password === true,
    expiresAt: expiry
  }, 200, origin);
}

async function authenticate(req: Request, origin: string) {
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token || token.length < 32) return { error: json({ error: "Sign-in required." }, 401, origin) };
  const hash = await sha256Hex(token);
  const { data, error } = await adminDb.from("admin_credentials").select("*")
    .eq("username", "admin").eq("session_token_hash", hash).maybeSingle();
  if (error) throw error;
  if (!data || !data.session_expires_at || new Date(data.session_expires_at).getTime() <= Date.now()) {
    return { error: json({ error: "Your admin session expired. Sign in again." }, 401, origin) };
  }
  return { credential: data };
}

async function recordVisitorHeartbeat(body: any, origin: string) {
  const visitorId = String(body.visitorId || "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(visitorId)) {
    return json({ error: "Invalid visitor identifier." }, 400, origin);
  }
  const rawPath = String(body.pagePath || "/");
  const pagePath = rawPath.startsWith("/") ? rawPath.split("?")[0].slice(0, 240) : "/";
  const { error } = await adminDb.from("visitor_presence").upsert({
    visitor_id: visitorId,
    last_seen_at: new Date().toISOString(),
    last_path: pagePath
  }, { onConflict: "visitor_id" });
  if (error) {
    console.error("Visitor heartbeat write failed:", error.message || error.code || "unknown");
    throw new Error("VISITOR_HEARTBEAT_FAILED");
  }
  return json({ success: true }, 200, origin);
}



async function updateApplicationStatus(applicationId: string, requestedStatus: string, decisionMessage: string, origin: string) {
  const allowedStatuses = new Set(["pending", "reviewing", "approved", "rejected", "needs_fixing"]);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(applicationId)) {
    return json({ error: "Invalid application identifier." }, 400, origin);
  }
  if (!allowedStatuses.has(requestedStatus)) {
    return json({ error: "Choose a valid application status." }, 400, origin);
  }
  let message = String(decisionMessage || "").trim();
  if (message.length > 1200) {
    return json({ error: "The applicant message must be 1,200 characters or fewer." }, 400, origin);
  }
  if ((requestedStatus === "needs_fixing" || requestedStatus === "rejected") && !message) {
    return json({ error: requestedStatus === "needs_fixing"
      ? "Add instructions telling the applicant what needs fixing."
      : "Add a brief reason before disapproving this application." }, 400, origin);
  }
  if (!message) {
    const defaults: Record<string, string> = {
      pending: "Your application is still pending review. Please keep checking your Casual Jobs dashboard for updates. Our usual review time is up to 14 days or less.",
      reviewing: "Your application is now under review. Please keep checking your Casual Jobs dashboard for updates. Our usual review time is up to 14 days or less.",
      approved: "Your application has been approved. You are invited to an on-site interview. We will share the interview date, time and venue separately. Please keep checking your dashboard for updates. No payment is required at any stage."
    };
    message = defaults[requestedStatus] || "";
  }

  const { data, error } = await adminDb.from("applications")
    .update({
      status: requestedStatus,
      decision_message: message || null,
      reviewed_at: new Date().toISOString()
    })
    .eq("id", applicationId)
    .select("id,status,decision_message,reviewed_at")
    .maybeSingle();

  if (error) {
    console.error("Admin application status update failed:", error.message || error.code || "unknown");
    throw new Error("APPLICATION_STATUS_UPDATE_FAILED");
  }
  if (!data) return json({ error: "Application not found." }, 404, origin);
  return json({ success: true, application: data }, 200, origin);
}


async function applicationDetail(applicationId: string, origin: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(applicationId)) {
    return json({ error: "Invalid application identifier." }, 400, origin);
  }

  const { data: application, error } = await adminDb.from("applications")
    .select("*,jobs(title,company,location,country_code,employment_type)")
    .eq("id", applicationId)
    .maybeSingle();
  if (error) {
    console.error("Admin application detail query failed:", error.message || error.code || "unknown");
    throw new Error("APPLICATION_DETAIL_QUERY_FAILED");
  }
  if (!application) return json({ error: "Application not found." }, 404, origin);

  const { data: profile, error: profileError } = await adminDb.from("profiles")
    .select("full_name,phone").eq("id", application.applicant_id).maybeSingle();
  if (profileError) console.error("Applicant profile lookup failed:", profileError.message || profileError.code || "unknown");

  let applicantEmail = application.applicant_email || null;
  if (!applicantEmail && application.applicant_id) {
    try {
      const { data: authResult, error: authError } = await adminDb.auth.admin.getUserById(application.applicant_id);
      if (!authError) applicantEmail = authResult.user?.email || null;
    } catch (lookupError) {
      console.error("Applicant email lookup failed:", lookupError instanceof Error ? lookupError.message : String(lookupError));
    }
  }

  const documents = [];
  const paths = Array.isArray(application.document_paths) ? application.document_paths : [];
  for (const item of paths) {
    const path = String(item?.path || "");
    const expectedPrefix = String(application.applicant_id) + "/" + String(application.id) + "/";
    if (!path.startsWith(expectedPrefix) || path.length > 900) continue;
    try {
      const { data: signed, error: signedError } = await adminDb.storage
        .from("application-documents").createSignedUrl(path, 5 * 60);
      if (signedError) {
        console.error("Could not sign application document:", signedError.message || signedError.name);
        documents.push({ name: String(item?.name || "Application document"), size: Number(item?.size || 0), mime_type: String(item?.mime_type || ""), unavailable: true });
      } else {
        documents.push({
          name: String(item?.name || "Application document"),
          size: Number(item?.size || 0),
          mime_type: String(item?.mime_type || ""),
          signedUrl: signed?.signedUrl || null
        });
      }
    } catch (signError) {
      console.error("Application document signing failed:", signError instanceof Error ? signError.message : String(signError));
      documents.push({ name: String(item?.name || "Application document"), size: Number(item?.size || 0), mime_type: String(item?.mime_type || ""), unavailable: true });
    }
  }

  const { document_paths: _privatePaths, ...record } = application;
  return json({
    application: {
      ...record,
      applicant_name: application.applicant_name || profile?.full_name || null,
      applicant_email: applicantEmail,
      applicant_phone: application.applicant_phone || profile?.phone || null,
      documents
    },
    refreshedAt: new Date().toISOString()
  }, 200, origin);
}



const FEATURED_VIDEO_BUCKET = "featured-videos";
const FEATURED_VIDEO_TYPES: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov"
};

async function ensureFeaturedVideoBucket() {
  const { data, error } = await adminDb.storage.getBucket(FEATURED_VIDEO_BUCKET);
  if (data && !error) {
    // Remove this bucket's custom upload cap. Supabase's project/plan-wide
    // maximum still applies independently of this bucket setting.
    const { error: updateError } = await adminDb.storage.updateBucket(FEATURED_VIDEO_BUCKET, {
      public: true,
      fileSizeLimit: null,
      allowedMimeTypes: Object.keys(FEATURED_VIDEO_TYPES)
    });
    if (updateError) throw updateError;
    return;
  }
  const message = String(error?.message || "");
  if (error && !/not found|does not exist|404/i.test(message)) throw error;
  const { error: createError } = await adminDb.storage.createBucket(FEATURED_VIDEO_BUCKET, {
    public: true,
    allowedMimeTypes: Object.keys(FEATURED_VIDEO_TYPES)
  });
  if (createError && !/already exists|duplicate/i.test(String(createError.message || ""))) {
    throw createError;
  }
}

async function readFeaturedVideo() {
  const { data, error } = await adminDb.from("featured_videos")
    .select("id,title,storage_path,is_active,created_at,updated_at")
    .eq("id", "main").maybeSingle();
  if (error) throw error;
  return data;
}

async function featuredVideoDetails(origin: string) {
  await ensureFeaturedVideoBucket();
  const video = await readFeaturedVideo();
  if (!video) return json({ video: null }, 200, origin);
  const { data } = adminDb.storage.from(FEATURED_VIDEO_BUCKET).getPublicUrl(video.storage_path);
  return json({
    video: {
      title: video.title,
      storagePath: video.storage_path,
      videoUrl: data.publicUrl,
      isActive: video.is_active === true,
      updatedAt: video.updated_at
    },
  }, 200, origin);
}

async function createFeaturedVideoUploadUrl(body: any, origin: string) {
  await ensureFeaturedVideoBucket();
  const mime = String(body.fileType || "").toLowerCase();
  const extension = FEATURED_VIDEO_TYPES[mime];
  const size = Number(body.fileSize || 0);
  const title = String(body.title || "").trim();
  if (!extension) return json({ error: "Choose an MP4, WebM or MOV video." }, 400, origin);
  if (!Number.isFinite(size) || size < 1) {
    return json({ error: "Select a valid video file." }, 400, origin);
  }
  if (title.length < 3 || title.length > 140) {
    return json({ error: "The video title must be between 3 and 140 characters." }, 400, origin);
  }
  const path = "featured/" + crypto.randomUUID() + "." + extension;
  const { data, error } = await adminDb.storage.from(FEATURED_VIDEO_BUCKET).createSignedUploadUrl(path);
  if (error || !data?.token) {
    console.error("Featured video signed upload URL failed:", error?.message || "No upload token returned");
    throw new Error("FEATURED_VIDEO_UPLOAD_URL_FAILED");
  }
  return json({ path, token: data.token, bucket: FEATURED_VIDEO_BUCKET }, 200, origin);
}

async function publishFeaturedVideo(body: any, origin: string) {
  const title = String(body.title || "").trim();
  const path = String(body.path || "");
  if (title.length < 3 || title.length > 140) {
    return json({ error: "The video title must be between 3 and 140 characters." }, 400, origin);
  }
  if (!/^featured\/[0-9a-f-]{36}\.(mp4|webm|mov)$/i.test(path)) {
    return json({ error: "The uploaded video path is invalid." }, 400, origin);
  }

  await ensureFeaturedVideoBucket();
  const slash = path.lastIndexOf("/");
  const folder = path.slice(0, slash);
  const filename = path.slice(slash + 1);
  const { data: objects, error: listError } = await adminDb.storage.from(FEATURED_VIDEO_BUCKET)
    .list(folder, { limit: 100, search: filename });
  if (listError) throw listError;
  if (!(objects || []).some((item: any) => item.name === filename)) {
    return json({ error: "The video upload has not completed. Please upload it again." }, 400, origin);
  }

  const previous = await readFeaturedVideo();
  const { error } = await adminDb.from("featured_videos").upsert({
    id: "main",
    title,
    storage_path: path,
    is_active: true,
    updated_at: new Date().toISOString()
  }, { onConflict: "id" });
  if (error) throw error;

  if (previous?.storage_path && previous.storage_path !== path) {
    const { error: removeError } = await adminDb.storage.from(FEATURED_VIDEO_BUCKET).remove([previous.storage_path]);
    if (removeError) console.error("Previous featured video cleanup failed:", removeError.message || "Unknown storage error");
  }

  const { data: publicData } = adminDb.storage.from(FEATURED_VIDEO_BUCKET).getPublicUrl(path);
  return json({
    success: true,
    video: { title, storagePath: path, videoUrl: publicData.publicUrl, isActive: true }
  }, 200, origin);
}

async function setFeaturedVideoActive(active: boolean, origin: string) {
  const existing = await readFeaturedVideo();
  if (!existing) return json({ error: "Upload a video before publishing it." }, 404, origin);
  const { data, error } = await adminDb.from("featured_videos")
    .update({ is_active: active, updated_at: new Date().toISOString() })
    .eq("id", "main")
    .select("title,storage_path,is_active,updated_at")
    .single();
  if (error) throw error;
  const { data: publicData } = adminDb.storage.from(FEATURED_VIDEO_BUCKET).getPublicUrl(data.storage_path);
  return json({
    success: true,
    video: {
      title: data.title,
      storagePath: data.storage_path,
      videoUrl: publicData.publicUrl,
      isActive: data.is_active === true,
      updatedAt: data.updated_at
    }
  }, 200, origin);
}

async function metrics(origin: string) {
  const today = nairobiMidnightIso();
  const week = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const activeSince = new Date(Date.now() - 30 * 60 * 1000).toISOString();

  async function run(label: string, request: Promise<any>) {
    try {
      const result = await request;
      if (result.error) {
        const error = result.error;
        console.error("Admin metrics query failed:", label, JSON.stringify({
          message: error.message || "", code: error.code || "",
          details: error.details || "", hint: error.hint || ""
        }));
        throw new Error("METRICS_QUERY_FAILED: " + label);
      }
      return result;
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("METRICS_QUERY_FAILED:")) throw error;
      console.error("Admin metrics request threw:", label, error instanceof Error ? error.message : String(error));
      throw new Error("METRICS_QUERY_FAILED: " + label);
    }
  }

  const accounts = await run("total accounts", adminDb.from("profiles").select("id", { count: "exact", head: true }));
  const applications = await run("total applications", adminDb.from("applications").select("id", { count: "exact", head: true }));
  const accountsToday = await run("accounts created today", adminDb.from("profiles").select("id", { count: "exact", head: true }).gte("created_at", today));
  const applicationsToday = await run("applications created today", adminDb.from("applications").select("id", { count: "exact", head: true }).gte("created_at", today));
  const activeVisitors = await run("active visitors", adminDb.from("visitor_presence").select("visitor_id", { count: "exact", head: true }).gte("last_seen_at", activeSince));
  const totalVisitors = await run("total unique visitors", adminDb.from("visitor_presence").select("visitor_id", { count: "exact", head: true }));
  const visitorsToday = await run("visitors today", adminDb.from("visitor_presence").select("visitor_id", { count: "exact", head: true }).gte("last_seen_at", today));
  const activeSignedIn = await run("active signed-in users", adminDb.from("user_presence").select("user_id", { count: "exact", head: true }).gte("last_seen_at", activeSince));
  const recentApps = await run("recent applications", adminDb.from("applications").select("id,applicant_id,applicant_name,applicant_email,applicant_phone,status,created_at,jobs(title,company,location)")
    .order("created_at", { ascending: false }).limit(50));
  const recentUsers = await run("recent accounts", adminDb.from("profiles").select("id,full_name,role,phone,created_at")
    .order("created_at", { ascending: false }).limit(10));
  const activePresence = await run("active signed-in accounts", adminDb.from("user_presence").select("user_id,last_seen_at")
    .gte("last_seen_at", activeSince).order("last_seen_at", { ascending: false }).limit(20));
  const pending = await run("pending applications", adminDb.from("applications").select("id", { count: "exact", head: true }).eq("status", "pending"));
  const weekly = await run("accounts in past seven days", adminDb.from("profiles").select("id", { count: "exact", head: true }).gte("created_at", week));

  const totalVideos = await run("total video library records", adminDb.from("ai_learning_videos").select("id", { count: "exact", head: true }));
  const publishedVideos = await run("published videos", adminDb.from("ai_learning_videos").select("id", { count: "exact", head: true }).eq("is_published", true));
  const videosAwaitingReview = await run("creator videos awaiting review", adminDb.from("ai_learning_videos").select("id", { count: "exact", head: true })
    .eq("source_platform", "youtube").eq("is_published", false).eq("file_type", "video/mp4"));
  const totalVideoComments = await run("total video comments", adminDb.from("ai_learning_video_comments").select("id", { count: "exact", head: true }));
  const videoCommentsToday = await run("video comments today", adminDb.from("ai_learning_video_comments").select("id", { count: "exact", head: true }).gte("created_at", today));
  const videosLast7Days = await run("videos added in past seven days", adminDb.from("ai_learning_videos").select("id", { count: "exact", head: true }).gte("created_at", week));
  const recentVideoRows = await run("recent video library records", adminDb.from("ai_learning_videos")
    .select("id,title,source_platform,source_channel_name,is_published,file_type,file_size,created_at")
    .order("created_at", { ascending: false }).limit(10));
  const videoLibraryForViews = await run("video library titles for view analytics", adminDb.from("ai_learning_videos")
    .select("id,title,source_platform,source_channel_name,is_published,created_at")
    .order("created_at", { ascending: false }).limit(500));
  const videoViewStats = await run("qualified video playback view counts", adminDb.rpc("admin_ai_learning_video_view_counts"));
  const viewStatsRows = videoViewStats.data ?? [];
  const viewsByVideoId = new Map(viewStatsRows.map((item: any) => [item.video_id, item]));
  const videoMetadataById = new Map((videoLibraryForViews.data ?? []).map((item: any) => [item.id, item]));
  const totalVideoViews = viewStatsRows.reduce((sum: number, item: any) => sum + Number(item.view_count || 0), 0);
  const videoViewsToday = viewStatsRows.reduce((sum: number, item: any) => sum + Number(item.views_today || 0), 0);
  const videoViewsLast7Days = viewStatsRows.reduce((sum: number, item: any) => sum + Number(item.views_last_7_days || 0), 0);
  const topVideoViews = viewStatsRows.map((item: any) => {
    const video = videoMetadataById.get(item.video_id) ?? {};
    return {
      id: item.video_id,
      title: (video as any).title ?? "Video no longer in library",
      source_platform: (video as any).source_platform ?? null,
      source_channel_name: (video as any).source_channel_name ?? null,
      is_published: (video as any).is_published === true,
      view_count: Number(item.view_count || 0),
      views_today: Number(item.views_today || 0),
      views_last_7_days: Number(item.views_last_7_days || 0)
    };
  }).sort((a: any, b: any) => b.view_count - a.view_count).slice(0, 10);
  const recentVideosWithViews = (recentVideoRows.data ?? []).map((item: any) => ({
    ...item,
    view_count: Number((viewsByVideoId.get(item.id) as any)?.view_count || 0)
  }));

  const recentApplicantIds = Array.from(new Set((recentApps.data ?? []).map((item: any) => item.applicant_id).filter(Boolean)));
  const applicationProfiles = recentApplicantIds.length
    ? await run("recent application applicant profiles", adminDb.from("profiles").select("id,phone").in("id", recentApplicantIds))
    : { data: [] as any[] };
  const applicationPhoneById = new Map((applicationProfiles.data ?? []).map((item: any) => [item.id, item.phone]));

  const recentApplications = (recentApps.data ?? []).map((item: any) => {
    const { applicant_id, ...application } = item;
    return {
      ...application,
      applicant_phone: application.applicant_phone || applicationPhoneById.get(applicant_id) || null
    };
  });

  const activeRows = activePresence.data ?? [];
  const activeIds = activeRows.map((item: any) => item.user_id).filter(Boolean);
  const activeProfiles = activeIds.length
    ? await run("active user profiles", adminDb.from("profiles").select("id,full_name,role,phone").in("id", activeIds))
    : { data: [] as any[] };
  const emailIds = Array.from(new Set([
    ...(recentUsers.data ?? []).map((item: any) => item.id),
    ...activeIds
  ]));
  const emailById = new Map<string, string>();
  await Promise.all(emailIds.map(async (userId) => {
    try {
      const { data, error } = await adminDb.auth.admin.getUserById(userId);
      if (error) {
        console.error("Could not retrieve account email for admin display:", userId, error.message || "Auth lookup failed");
        return;
      }
      if (data.user?.email) emailById.set(userId, data.user.email);
    } catch (error) {
      console.error("Account email lookup failed:", userId, error instanceof Error ? error.message : String(error));
    }
  }));

  const recentAccounts = (recentUsers.data ?? []).map((item: any) => ({
    ...item,
    email: emailById.get(item.id) ?? null
  }));
  const profileById = new Map((activeProfiles.data ?? []).map((item: any) => [item.id, item]));
  const activeUsers = activeRows.map((item: any) => {
    const profile = profileById.get(item.user_id) ?? {};
    return {
      user_id: item.user_id,
      full_name: (profile as any).full_name ?? null,
      role: (profile as any).role ?? null,
      email: emailById.get(item.user_id) ?? null,
      phone: (profile as any).phone ?? null,
      last_seen_at: item.last_seen_at
    };
  });

  return json({
    metrics: {
      activeVisitors: activeVisitors.count ?? 0,
      activeSignedInUsers: activeSignedIn.count ?? 0,
      totalVisitors: totalVisitors.count ?? 0,
      visitorsToday: visitorsToday.count ?? 0,
      totalAccounts: accounts.count ?? 0,
      totalApplications: applications.count ?? 0,
      accountsToday: accountsToday.count ?? 0,
      applicationsToday: applicationsToday.count ?? 0,
      pendingApplications: pending.count ?? 0,
      accountsLast7Days: weekly.count ?? 0,
      totalVideos: totalVideos.count ?? 0,
      publishedVideos: publishedVideos.count ?? 0,
      videosAwaitingReview: videosAwaitingReview.count ?? 0,
      totalVideoComments: totalVideoComments.count ?? 0,
      videoCommentsToday: videoCommentsToday.count ?? 0,
      videosLast7Days: videosLast7Days.count ?? 0,
      totalVideoViews,
      videoViewsToday,
      videoViewsLast7Days
    },
    recentVideos: recentVideosWithViews,
    topVideoViews,
    recentApplications,
    recentAccounts,
    activeUsers,
    refreshedAt: new Date().toISOString()
  }, 200, origin);
}
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  if (req.method === "OPTIONS") {
    if (!ALLOWED_ORIGINS.has(origin)) return new Response("Forbidden", { status: 403 });
    return new Response("ok", { headers: corsHeaders(origin) });
  }
  if (!ALLOWED_ORIGINS.has(origin)) return new Response("Forbidden", { status: 403 });

  try {
    if (!SUPABASE_URL || !SERVICE_ROLE_KEY) throw new Error("Admin service is not configured.");
    if (req.method !== "POST") return json({ error: "Method not allowed." }, 405, origin);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    if (action === "visitor-heartbeat") {
      return await recordVisitorHeartbeat(body, origin);
    }

    if (action === "login") {
      const password = String(body.password || "");
      if (!password || password.length > 256) {
        return json({ error: "Incorrect password." }, 401, origin);
      }
      return await login(password, origin);
    }

    const auth = await authenticate(req, origin);
    if (auth.error) return auth.error;
    const credential = auth.credential;

    if (credential.must_change_password === true && action !== "change-password" && action !== "logout") {
      return json({ error: "Change your temporary password before accessing dashboard data.", mustChangePassword: true }, 403, origin);
    }

    if (action === "featured-video-details") return await featuredVideoDetails(origin);
    if (action === "featured-video-upload-url") return await createFeaturedVideoUploadUrl(body, origin);
    if (action === "featured-video-publish") return await publishFeaturedVideo(body, origin);
    if (action === "featured-video-set-active") return await setFeaturedVideoActive(body.active === true, origin);


    if (action === "learning-video-list") {
      const { data, error } = await adminDb.from("ai_learning_videos")
        .select("id,title,category,file_type,file_size,is_published,source_video_url,source_channel_name,thumbnail_url,created_at")
        .eq("source_platform", "youtube")
        .eq("is_published", false)
        .eq("file_type", "video/mp4")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw new Error("LEARNING_VIDEO_LIST_FAILED");
      return json({ videos: data ?? [] }, 200, origin);
    }
    if (action === "learning-video-set-published") {
      const videoId = String(body.videoId || "");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(videoId)) {
        return json({ error: "Invalid video identifier." }, 400, origin);
      }
      if (body.isPublished !== true) {
        return json({ error: "Only an explicit publish action is supported here." }, 400, origin);
      }
      const { data, error } = await adminDb.from("ai_learning_videos")
        .update({ is_published: true, updated_at: new Date().toISOString() })
        .eq("id", videoId)
        .eq("source_platform", "youtube")
        .eq("is_published", false)
        .eq("file_type", "video/mp4")
        .select("id,title,is_published,updated_at")
        .maybeSingle();
      if (error) throw new Error("LEARNING_VIDEO_PUBLISH_FAILED");
      if (!data) return json({ error: "The unpublished creator video was not found." }, 404, origin);
      return json({ success: true, video: data }, 200, origin);
    }


    if (action === "candidate-promotions-dashboard") {
      const [{ data: settings, error: settingsError }, { data: promotions, error: promotionsError }] = await Promise.all([
        adminDb.from("candidate_promotion_settings").select("price_kes,paybill,account_reference,merchant_name,updated_at").eq("id", "default").single(),
        adminDb.from("candidate_promotions")
          .select("id,user_id,display_name,role_sought,skills,experience_summary,location,payment_code,payment_phone,payment_status,status,paid_amount_kes,paid_at,admin_reviewed_at,admin_review_note,created_at")
          .order("created_at", { ascending: false }).limit(100)
      ]);
      if (settingsError) throw settingsError;
      if (promotionsError) throw promotionsError;
      return json({ settings, promotions: promotions ?? [] }, 200, origin);
    }
    if (action === "candidate-promotions-set-paybill") {
      const paybill = String(body.paybill || "").replace(/\s+/g, "");
      if (!/^\d{5,7}$/.test(paybill)) return json({ error: "Enter a valid 5–7 digit M-Pesa Paybill number." }, 400, origin);
      const { data, error } = await adminDb.from("candidate_promotion_settings")
        .update({ paybill, updated_at: new Date().toISOString() })
        .eq("id", "default")
        .select("price_kes,paybill,account_reference,merchant_name,updated_at").single();
      if (error) throw error;
      return json({ success: true, settings: data }, 200, origin);
    }
    if (action === "candidate-promotions-approve-payment") {
      const promotionId = String(body.promotionId || "");
      const reviewNote = String(body.reviewNote || "M-Pesa payment checked manually by administrator.").trim().slice(0, 500);
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(promotionId)) {
        return json({ error: "Invalid applicant promotion identifier." }, 400, origin);
      }
      const { data: current, error: currentError } = await adminDb.from("candidate_promotions")
        .select("id,payment_code,payment_status,status").eq("id", promotionId).maybeSingle();
      if (currentError) throw currentError;
      if (!current) return json({ error: "Applicant advert not found." }, 404, origin);
      if (!current.payment_code) return json({ error: "The applicant has not submitted an M-Pesa receipt code." }, 409, origin);
      if (current.payment_status === "verified" && current.status === "live") {
        return json({ error: "This applicant advert is already approved and live." }, 409, origin);
      }
      if (current.status === "rejected") {
        return json({ error: "This applicant advert was rejected. Create a new submission before approving payment." }, 409, origin);
      }
      const now = new Date().toISOString();
      const { data, error } = await adminDb.from("candidate_promotions")
        .update({
          payment_status: "verified",
          status: "live",
          paid_amount_kes: 500,
          paid_at: now,
          verified_at: now,
          admin_reviewed_at: now,
          admin_review_note: reviewNote,
          updated_at: now
        })
        .eq("id", promotionId)
        .eq("payment_status", "pending")
        .eq("status", "pending_payment")
        .select("id,status,payment_status,paid_amount_kes,paid_at,admin_reviewed_at").maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: "This advert has already been reviewed or its status changed. Refresh the list." }, 409, origin);
      return json({ success: true, promotion: data, message: "Payment manually approved. Applicant advert is now live." }, 200, origin);
    }

    if (action === "candidate-promotions-set-status") {
      const promotionId = String(body.promotionId || "");
      const status = String(body.status || "");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(promotionId)) {
        return json({ error: "Invalid applicant promotion identifier." }, 400, origin);
      }
      if (!["paused", "live", "rejected"].includes(status)) {
        return json({ error: "Unsupported applicant advert status." }, 400, origin);
      }
      const { data: current, error: currentError } = await adminDb.from("candidate_promotions")
        .select("id,payment_status").eq("id", promotionId).maybeSingle();
      if (currentError) throw currentError;
      if (!current) return json({ error: "Applicant promotion not found." }, 404, origin);
      if (status === "live" && current.payment_status !== "verified") {
        return json({ error: "An advert can go live only after M-Pesa payment is verified." }, 409, origin);
      }
      const { data, error } = await adminDb.from("candidate_promotions")
        .update({ status, updated_at: new Date().toISOString() })
        .eq("id", promotionId)
        .select("id,status,payment_status").single();
      if (error) throw error;
      return json({ success: true, promotion: data }, 200, origin);
    }

    if (action === "metrics") return await metrics(origin);
    if (action === "application-detail") {
      return await applicationDetail(String(body.applicationId || ""), origin);
    }
    if (action === "update-application-status") {
      return await updateApplicationStatus(String(body.applicationId || ""), String(body.status || ""), String(body.decisionMessage || ""), origin);
    }

    if (action === "change-password") {
      const currentPassword = String(body.currentPassword || "");
      const newPassword = String(body.newPassword || "");
      if (!(await verifyStoredPassword(currentPassword, credential))) {
        return json({ error: "Your current password is incorrect." }, 401, origin);
      }
      if (newPassword.length < 12 || newPassword.length > 256) {
        return json({ error: "Choose a password with at least 12 characters." }, 400, origin);
      }
      if (newPassword === currentPassword) {
        return json({ error: "Your new password must be different." }, 400, origin);
      }
      const stored = await newStoredPassword(newPassword);
      const { error } = await adminDb.from("admin_credentials").update({
        ...stored, must_change_password: false, failed_attempts: 0, locked_until: null,
        password_changed_at: new Date().toISOString(), updated_at: new Date().toISOString()
      }).eq("username", "admin");
      if (error) throw error;
      return json({ success: true, mustChangePassword: false }, 200, origin);
    }

    if (action === "logout") {
      const { error } = await adminDb.from("admin_credentials").update({
        session_token_hash: null, session_expires_at: null, updated_at: new Date().toISOString()
      }).eq("username", "admin");
      if (error) throw error;
      return json({ success: true }, 200, origin);
    }

    return json({ error: "Unknown action." }, 400, origin);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("Admin console error:", message);
    const publicMessage = message.startsWith("METRICS_QUERY_FAILED:")
      ? "Dashboard data request failed at: " + message.replace("METRICS_QUERY_FAILED:", "").trim() + "."
      : "The admin service could not complete the request.";
    return json({ error: publicMessage }, 500, origin);
  }
});
