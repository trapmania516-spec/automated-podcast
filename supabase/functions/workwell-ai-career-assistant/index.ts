import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const baseHeaders = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
  "Vary": "Origin",
};

function respond(body: unknown, status = 200, origin = "") {
  const allowed = origin === "https://casualjobskenya.co.ke"
    || origin === "https://www.casualjobskenya.co.ke"
    || origin === "https://workwell-764.pages.dev"
    || /^https:\/\/[a-z0-9-]+\.workwell-764\.pages\.dev$/i.test(origin)
    || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...baseHeaders,
      "Access-Control-Allow-Origin": allowed ? origin : "https://casualjobskenya.co.ke",
    },
  });
}

const clean = (value: unknown, max = 1500) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

function list(value: unknown, max = 20, length = 500) {
  const source = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(/[,;\n]/)
      : [];
  return source.map((item) => clean(item, length)).filter(Boolean).slice(0, max);
}

function normalizeProfile(raw: any, user: any, fullName: string) {
  return {
    fullName: clean(fullName || user.user_metadata?.full_name, 90),
    email: clean(user.email, 254),
    phone: clean(raw.phone, 40),
    location: clean(raw.location, 120),
    targetRole: clean(raw.targetRole, 120),
    profileSummary: clean(raw.profileSummary, 1800),
    education: list(raw.education, 12, 500),
    workExperience: list(raw.workExperience, 15, 800),
    keyAchievements: list(raw.keyAchievements, 15, 400),
    skills: list(raw.skills, 40, 80),
    certifications: list(raw.certifications, 20, 200),
    languages: list(raw.languages, 15, 80),
    availability: clean(raw.availability, 80),
    portfolio: clean(raw.portfolio, 500),
  };
}

function fallbackCv(profile: any) {
  return {
    name: profile.fullName,
    email: profile.email,
    phone: profile.phone,
    location: profile.location,
    headline: profile.targetRole || "Professional profile",
    summary: profile.profileSummary || "Professional summary not supplied.",
    skills: profile.skills,
    experience: profile.workExperience,
    education: profile.education,
    certifications: profile.certifications,
    languages: profile.languages,
    portfolio: profile.portfolio,
  };
}

function cleanCv(raw: any, fallback: any) {
  const cv = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  return {
    name: clean(cv.name || fallback.name, 90),
    email: clean(cv.email || fallback.email, 254),
    phone: clean(cv.phone || fallback.phone, 40),
    location: clean(cv.location || fallback.location, 120),
    headline: clean(cv.headline || fallback.headline, 140),
    summary: clean(cv.summary || fallback.summary, 1800),
    skills: list(cv.skills ?? fallback.skills, 40, 80),
    experience: list(cv.experience ?? fallback.experience, 15, 800),
    education: list(cv.education ?? fallback.education, 12, 500),
    certifications: list(cv.certifications ?? fallback.certifications, 20, 200),
    languages: list(cv.languages ?? fallback.languages, 15, 80),
    portfolio: clean(cv.portfolio || fallback.portfolio, 500),
  };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin") || "";
  if (req.method === "OPTIONS") return respond({ ok: true }, 200, origin);
  if (req.method !== "POST") return respond({ error: "Method not allowed." }, 405, origin);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) throw new Error("CV writer backend configuration is incomplete.");

    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return respond({ error: "Please sign in to use the free CV writer." }, 401, origin);

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    const user = authData?.user;
    if (authError || !user?.id || !user.email) {
      return respond({ error: "Your session could not be verified. Please sign in again." }, 401, origin);
    }

    const { data: account, error: accountError } = await admin
      .from("profiles")
      .select("full_name,role")
      .eq("id", user.id)
      .maybeSingle();
    if (accountError || !account || account.role !== "job_seeker") {
      return respond({ error: "The free CV writer is available to job-seeker accounts only." }, 403, origin);
    }

    const body = await req.json().catch(() => ({}));
    const action = clean(body.action, 40);

    if (action === "status") {
      const { data: saved, error: savedError } = await admin
        .from("workwell_ai_career_profiles")
        .select("profile,master_cv,updated_at")
        .eq("user_id", user.id)
        .maybeSingle();
      if (savedError) throw new Error("We could not check your free CV usage. Please try again.");
      const hasUsedFreeCv = Boolean(saved?.master_cv);
      return respond({
        hasUsedFreeCv,
        profile: saved?.profile || null,
        masterCv: saved?.master_cv || null,
        updatedAt: saved?.updated_at || null,
      }, 200, origin);
    }

    if (action === "generate") {
      const profile = normalizeProfile(body.profile || {}, user, account.full_name);
      if (
        !profile.fullName
        || !profile.location
        || !profile.targetRole
        || !profile.profileSummary
        || !profile.education.length
        || !profile.skills.length
      ) {
        return respond({
          error: "Complete your name, location, target role, profile summary, education and skills before creating your CV.",
        }, 400, origin);
      }

      const generated = body.generated && typeof body.generated === "object"
        ? body.generated
        : null;
      if (!generated?.master_cv || typeof generated.master_cv !== "object" || Array.isArray(generated.master_cv)) {
        return respond({ error: "The AI response did not contain a complete CV. Please try again." }, 400, origin);
      }

      const fallback = fallbackCv(profile);
      const masterCv = cleanCv(generated.master_cv, fallback);
      masterCv.name = profile.fullName;
      masterCv.email = profile.email;
      masterCv.phone = profile.phone;
      masterCv.location = profile.location;

      // An INSERT against the user_id primary key makes the one-free-CV limit atomic.
      // Concurrent or repeated requests cannot overwrite an existing CV.
      const { error: saveError } = await admin
        .from("workwell_ai_career_profiles")
        .insert({
          user_id: user.id,
          profile,
          master_cv: masterCv,
          updated_at: new Date().toISOString(),
        });

      if (saveError) {
        if (saveError.code === "23505") {
          const { data: existing, error: existingError } = await admin
            .from("workwell_ai_career_profiles")
            .select("profile,master_cv,updated_at")
            .eq("user_id", user.id)
            .maybeSingle();
          if (existingError || !existing?.master_cv) {
            return respond({ error: "This account has already used its free CV. Sign in again to view it." }, 409, origin);
          }
          return respond({
            ok: true,
            alreadyUsed: true,
            hasUsedFreeCv: true,
            profile: existing.profile || null,
            masterCv: existing.master_cv,
            updatedAt: existing.updated_at || null,
          }, 200, origin);
        }
        console.error("CV save failed", saveError.message);
        throw new Error("Your CV was created, but it could not be saved. Please try again.");
      }

      return respond({
        ok: true,
        alreadyUsed: false,
        hasUsedFreeCv: true,
        profile,
        masterCv,
        updatedAt: new Date().toISOString(),
      }, 200, origin);
    }

    return respond({ error: "Unknown CV writer action." }, 400, origin);
  } catch (error) {
    console.error("Casual Jobs CV writer error", error instanceof Error ? error.message : "unknown error");
    return respond({
      error: error instanceof Error ? error.message : "The free CV writer could not complete your request.",
    }, 500, origin);
  }
});
