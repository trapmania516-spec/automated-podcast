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

async function metrics(origin: string) {
  const today = nairobiMidnightIso();
  const week = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const activeSince = new Date(Date.now() - 5 * 60 * 1000).toISOString();

  // Run these sequentially rather than opening nine simultaneous PostgREST
  // requests from the edge function. This keeps the dashboard within the
  // project's shared connection pool and identifies the exact failing query.
  async function run(label: string, request: Promise<any>) {
    try {
      const result = await request;
      if (result.error) {
        const error = result.error;
        const detail = {
          message: error.message || "",
          code: error.code || "",
          details: error.details || "",
          hint: error.hint || ""
        };
        console.error("Admin metrics query failed:", label, JSON.stringify(detail));
        throw new Error("METRICS_QUERY_FAILED: " + label);
      }
      return result;
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("METRICS_QUERY_FAILED:")) throw error;
      const detail = error && typeof error === "object"
        ? { name: (error as any).name || "", message: (error as any).message || "", cause: String((error as any).cause || "") }
        : String(error);
      console.error("Admin metrics request threw:", label, JSON.stringify(detail));
      throw new Error("METRICS_QUERY_FAILED: " + label);
    }
  }

  const accounts = await run("total accounts", adminDb.from("profiles").select("id", { count: "exact", head: true }));
  const applications = await run("total applications", adminDb.from("applications").select("id", { count: "exact", head: true }));
  const accountsToday = await run("accounts created today", adminDb.from("profiles").select("id", { count: "exact", head: true }).gte("created_at", today));
  const applicationsToday = await run("applications created today", adminDb.from("applications").select("id", { count: "exact", head: true }).gte("created_at", today));
  const active = await run("active users", adminDb.from("user_presence").select("user_id", { count: "exact", head: true }).gte("last_seen_at", activeSince));
  const recentApps = await run("recent applications", adminDb.from("applications").select("id,applicant_name,status,created_at,jobs(title)")
    .order("created_at", { ascending: false }).limit(10));
  const recentUsers = await run("recent accounts", adminDb.from("profiles").select("id,full_name,role,created_at")
    .order("created_at", { ascending: false }).limit(10));
  const pending = await run("pending applications", adminDb.from("applications").select("id", { count: "exact", head: true }).eq("status", "pending"));
  const weekly = await run("accounts in past seven days", adminDb.from("profiles").select("id", { count: "exact", head: true }).gte("created_at", week));

  return json({
    metrics: {
      totalAccounts: accounts.count ?? 0,
      totalApplications: applications.count ?? 0,
      accountsToday: accountsToday.count ?? 0,
      applicationsToday: applicationsToday.count ?? 0,
      activeUsers: active.count ?? 0,
      pendingApplications: pending.count ?? 0,
      accountsLast7Days: weekly.count ?? 0
    },
    recentApplications: recentApps.data ?? [],
    recentAccounts: recentUsers.data ?? [],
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

    if (action === "metrics") return await metrics(origin);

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
