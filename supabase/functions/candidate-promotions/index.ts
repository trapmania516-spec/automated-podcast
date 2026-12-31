import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ALLOWED_ORIGINS = new Set([
  "https://casualjobskenya.co.ke",
  "https://www.casualjobskenya.co.ke",
  "https://workwell-764.pages.dev"
]);
const adminDb = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

function headers(origin: string) {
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
    headers: { ...headers(origin), "Content-Type": "application/json", "Cache-Control": "no-store" }
  });
}
function clean(value: unknown, max: number) {
  return String(value ?? "").trim().replace(/\s+/g, " ").slice(0, max);
}
function normalizePhone(value: unknown) {
  const raw = String(value ?? "").replace(/[\s()+-]/g, "");
  if (/^0[17]\d{8}$/.test(raw)) return "254" + raw.slice(1);
  if (/^254[17]\d{8}$/.test(raw)) return raw;
  return "";
}
async function userFromRequest(req: Request) {
  const authorization = req.headers.get("Authorization") || "";
  const token = authorization.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const { data, error } = await adminDb.auth.getUser(token);
  return error ? null : data.user;
}
async function getSettings() {
  const { data, error } = await adminDb.from("candidate_promotion_settings")
    .select("price_kes,paybill,account_reference").eq("id", "default").single();
  if (error) throw error;
  return data;
}
function publicCandidate(row: any) {
  return {
    id: row.id,
    displayName: row.display_name,
    roleSought: row.role_sought,
    skills: row.skills || [],
    experienceSummary: row.experience_summary,
    location: row.location,
    employmentType: row.employment_type,
    bio: row.bio,
    publicContactUrl: row.public_contact_url || null,
    publicPhone: row.show_phone ? row.public_phone : null,
    createdAt: row.created_at
  };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  if (req.method === "OPTIONS") {
    if (!ALLOWED_ORIGINS.has(origin)) return new Response("Forbidden", { status: 403 });
    return new Response("ok", { headers: headers(origin) });
  }
  if (origin && !ALLOWED_ORIGINS.has(origin)) return new Response("Forbidden", { status: 403 });
  try {
    if (req.method !== "POST") return json({ error: "Method not allowed." }, 405, origin);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    if (action === "settings") {
      const settings = await getSettings();
      return json({
        priceKes: settings.price_kes,
        paybill: settings.paybill || null,
        accountReference: settings.account_reference || "TALENT",
        configured: Boolean(settings.paybill)
      }, 200, origin);
    }

    if (action === "public-list") {
      const { data, error } = await adminDb.from("candidate_promotions")
        .select("id,display_name,role_sought,skills,experience_summary,location,employment_type,bio,public_contact_url,public_phone,show_phone,created_at")
        .eq("status", "live").eq("payment_status", "verified")
        .order("paid_at", { ascending: false }).limit(36);
      if (error) throw error;
      return json({ candidates: (data || []).map(publicCandidate) }, 200, origin);
    }

    const user = await userFromRequest(req);
    if (!user) return json({ error: "Sign in with your job seeker account to continue." }, 401, origin);

    if (action === "my-status") {
      const { data, error } = await adminDb.from("candidate_promotions")
        .select("id,role_sought,payment_code,payment_status,status,paid_at,created_at")
        .eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      return json({ promotion: data || null }, 200, origin);
    }

    if (action === "submit") {
      const { data: profile, error: profileError } = await adminDb.from("profiles")
        .select("id,role,full_name").eq("id", user.id).maybeSingle();
      if (profileError) throw profileError;
      if (!profile || profile.role !== "job_seeker") {
        return json({ error: "Only job seeker accounts can advertise an applicant profile." }, 403, origin);
      }
      const settings = await getSettings();
      if (!settings.paybill) {
        return json({ error: "M-Pesa Paybill details are not configured yet. Please check back shortly." }, 503, origin);
      }

      const displayName = clean(body.displayName || profile.full_name, 60);
      const roleSought = clean(body.roleSought, 90);
      const skills = Array.isArray(body.skills)
        ? body.skills.map((v: unknown) => clean(v, 35)).filter(Boolean).slice(0, 12)
        : clean(body.skills, 350).split(",").map(v => clean(v, 35)).filter(Boolean).slice(0, 12);
      const experienceSummary = clean(body.experienceSummary, 220);
      const location = clean(body.location, 90);
      const employmentType = clean(body.employmentType || "Any suitable work", 50);
      const bio = clean(body.bio, 500);
      const publicContactUrl = clean(body.publicContactUrl, 240);
      const showPhone = body.showPhone === true;
      const publicPhone = showPhone ? normalizePhone(body.publicPhone) : null;
      const paymentCode = clean(body.paymentCode, 14).toUpperCase();
      const paymentPhone = normalizePhone(body.paymentPhone);

      if (displayName.length < 2 || roleSought.length < 3 || skills.length < 1 ||
          experienceSummary.length < 4 || location.length < 2 || bio.length < 20) {
        return json({ error: "Complete your public name, target role, at least one skill, experience, location and short profile." }, 400, origin);
      }
      if (publicContactUrl && !/^https:\/\//i.test(publicContactUrl)) {
        return json({ error: "The public portfolio/contact link must start with https://." }, 400, origin);
      }
      if (showPhone && !publicPhone) {
        return json({ error: "Enter a valid Kenyan phone number to display publicly." }, 400, origin);
      }
      if (!/^[A-Z0-9]{8,12}$/.test(paymentCode)) {
        return json({ error: "Enter the M-Pesa receipt code exactly as shown in the confirmation message." }, 400, origin);
      }

      const { data: existing, error: existingError } = await adminDb.from("candidate_promotions")
        .select("id,status,payment_status").eq("user_id", user.id).maybeSingle();
      if (existingError) throw existingError;
      if (existing?.status === "live" && existing.payment_status === "verified") {
        return json({ error: "Your applicant advert is already live. Contact support before replacing it." }, 409, origin);
      }

      const { data: receipt, error: receiptError } = await adminDb.from("candidate_promotion_receipts")
        .select("transaction_code,shortcode,amount_kes").eq("transaction_code", paymentCode).maybeSingle();
      if (receiptError) throw receiptError;
      if (receipt && (String(receipt.shortcode) !== String(settings.paybill) || Number(receipt.amount_kes) !== 500)) {
        return json({ error: "That M-Pesa receipt does not match a KSh 500 payment to this Paybill." }, 409, origin);
      }

      const now = new Date().toISOString();
      const row = {
        user_id: user.id,
        display_name: displayName,
        role_sought: roleSought,
        skills,
        experience_summary: experienceSummary,
        location,
        employment_type: employmentType,
        bio,
        public_contact_url: publicContactUrl || null,
        public_phone: publicPhone,
        show_phone: showPhone,
        payment_code: paymentCode,
        payment_phone: paymentPhone || null,
        payment_status: receipt ? "verified" : "pending",
        status: receipt ? "live" : "pending_payment",
        paid_amount_kes: receipt ? 500 : null,
        paid_at: receipt ? now : null,
        verified_at: receipt ? now : null,
        updated_at: now
      };
      const { data, error } = await adminDb.from("candidate_promotions")
        .upsert(row, { onConflict: "user_id" })
        .select("id,status,payment_status,paid_at,created_at").single();
      if (error) {
        if (error.code === "23505") return json({ error: "That M-Pesa receipt code has already been submitted." }, 409, origin);
        throw error;
      }
      return json({
        success: true,
        promotion: data,
        message: receipt ? "Payment matched. Your applicant advert is now live." : "M-Pesa code received. Your advert will appear automatically after Safaricom confirms the payment."
      }, 200, origin);
    }

    return json({ error: "Unknown action." }, 400, origin);
  } catch (error) {
    console.error("Candidate promotions error:", error instanceof Error ? error.message : String(error));
    return json({ error: "The applicant promotion service could not complete the request." }, 500, origin);
  }
});
