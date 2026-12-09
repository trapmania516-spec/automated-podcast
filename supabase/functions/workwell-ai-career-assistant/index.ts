import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const baseHeaders = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
  "Vary": "Origin",
};
function respond(body: unknown, status = 200, origin = "") {
  const allowed = origin === "https://workwell-764.pages.dev"
    || /^https:\/\/[a-z0-9-]+\.workwell-764\.pages\.dev$/i.test(origin)
    || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  return new Response(JSON.stringify(body), {
    status, headers: { ...baseHeaders, "Access-Control-Allow-Origin": allowed ? origin : "https://workwell-764.pages.dev" },
  });
}
const clean = (v: unknown, max = 1500) => typeof v === "string" ? v.trim().slice(0, max) : "";
function list(v: unknown, max = 20, length = 500) {
  const source = Array.isArray(v) ? v : typeof v === "string" ? v.split(/[,;\n]/) : [];
  return source.map((x) => clean(x, length)).filter(Boolean).slice(0, max);
}
async function hashCode(value: string) {
  const result = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(result), (b) => b.toString(16).padStart(2, "0")).join("");
}
function normalizeProfile(raw: any, user: any, fullName: string) {
  return {
    fullName: clean(fullName || user.user_metadata?.full_name, 90),
    email: clean(user.email, 254),
    phone: clean(raw.phone, 40),
    location: clean(raw.location || "Nairobi, Kenya", 120),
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
    canWorkInNairobi: raw.canWorkInNairobi === true,
  };
}
function fallbackCv(p: any) {
  return {
    name:p.fullName,email:p.email,phone:p.phone,location:p.location,headline:p.targetRole || "Professional profile",
    summary:p.profileSummary || "Professional summary not supplied.",skills:p.skills,experience:p.workExperience,
    education:p.education,certifications:p.certifications,languages:p.languages,portfolio:p.portfolio,
  };
}
function cleanCv(raw: any, fallback: any) {
  const cv = raw && typeof raw === "object" ? raw : {};
  return {
    name:clean(cv.name || fallback.name,90),email:clean(cv.email || fallback.email,254),
    phone:clean(cv.phone || fallback.phone,40),location:clean(cv.location || fallback.location,120),
    headline:clean(cv.headline || fallback.headline,140),summary:clean(cv.summary || fallback.summary,1800),
    skills:list(cv.skills ?? fallback.skills,40,80),experience:list(cv.experience ?? fallback.experience,15,800),
    education:list(cv.education ?? fallback.education,12,500),certifications:list(cv.certifications ?? fallback.certifications,20,200),
    languages:list(cv.languages ?? fallback.languages,15,80),portfolio:clean(cv.portfolio || fallback.portfolio,500),
  };
}
async function generateWithGemini(profile: any, jobs: any[]) {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) throw new Error("The Workwell AI service is not configured yet. Please try again later.");
  const model = Deno.env.get("GEMINI_MODEL") || "gemini-3.5-flash-lite";
  const prompt = {
    task:"Create a truthful master CV and assess the candidate against the supplied Workwell jobs. Return JSON only.",
    rules:[
      "Only use facts from candidate_profile. Never invent employers, dates, qualifications, certificates, skills, achievements, years of experience, licences, or contact details.",
      "You may improve wording, structure, clarity, and ordering, but every factual claim must remain supported by the candidate profile.",
      "When details are missing, omit them. Do not guess.",
      "Score each job from 0 to 100 based on evidence and published requirements. Do not inflate scores. Explain fit and important gaps.",
      "Return only jobs with a score of 45 or higher, highest score first, and no more than 12 matches. Return an empty matches array if none fit.",
      "Tailored CVs may reorder and emphasize supplied experience and skills, but must not add facts.",
      "Cover letters must be role-specific, factual, professional, and at most 250 words.",
      "The candidate is considering Nairobi, Kenya jobs. Do not claim licences or availability unless supplied.",
    ],
    output_shape:{
      master_cv:{name:"string",email:"string",phone:"string",location:"string",headline:"string",summary:"string",skills:["string"],experience:["string"],education:["string"],certifications:["string"],languages:["string"],portfolio:"string"},
      matches:[{job_id:"exact supplied job id",score:"integer 45-100",reason:"evidence-based fit explanation",missing_requirements:["requirements not evidenced"],tailored_cv:"same fields as master_cv",cover_letter:"maximum 250 words"}],
    },
    candidate_profile:profile,
    available_jobs:jobs.map((j:any)=>({id:j.id,title:j.title,company:j.company,location:j.location,employment_type:j.employment_type,category:j.category,summary:j.summary,responsibilities:j.responsibilities||[],requirements:j.requirements||[]})),
  };
  const result = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent",{
    method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":apiKey},
    body:JSON.stringify({contents:[{role:"user",parts:[{text:JSON.stringify(prompt)}]}],generationConfig:{temperature:0.2,maxOutputTokens:8192,responseMimeType:"application/json"}}),
  });
  const payload = await result.json().catch(()=>({}));
  if (!result.ok) {
    console.error("Gemini request failed",result.status,payload?.error?.message||"");
    throw new Error(result.status===429 ? "Workwell AI is busy right now. Please try again shortly." : "Workwell AI could not complete the CV and job assessment. Please try again.");
  }
  const output = payload?.candidates?.[0]?.content?.parts?.map((p:any)=>p.text||"").join("").trim();
  if (!output) throw new Error("Workwell AI returned an empty result. Please try again.");
  try { return JSON.parse(output); } catch { throw new Error("Workwell AI returned an unreadable result. Please try again."); }
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin") || "";
  if (req.method === "OPTIONS") return respond({ok:true},200,origin);
  if (req.method !== "POST") return respond({error:"Method not allowed."},405,origin);
  try {
    const url = Deno.env.get("SUPABASE_URL");
    const secrets = Deno.env.get("SUPABASE_SECRET_KEYS");
    const keyMap = secrets ? JSON.parse(secrets) : {};
    const serviceKey = keyMap.default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) throw new Error("Workwell AI backend configuration is incomplete.");
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i,"").trim();
    if (!token) return respond({error:"Please sign in to use Workwell AI."},401,origin);

    const admin = createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:authData,error:authError} = await admin.auth.getUser(token);
    const user = authData?.user;
    if (authError || !user?.id || !user.email) return respond({error:"Your session could not be verified. Please sign in again."},401,origin);
    const {data:account,error:accountError} = await admin.from("profiles").select("full_name,role").eq("id",user.id).maybeSingle();
    if (accountError || !account || account.role!=="job_seeker") return respond({error:"Workwell AI is available to job seeker accounts only."},403,origin);

    const body = await req.json().catch(()=>({}));
    const action = clean(body.action,40);
    if (action==="status") {
      const {data:grant} = await admin.from("workwell_ai_access_grants").select("is_active").eq("user_id",user.id).maybeSingle();
      const hasAccess = grant?.is_active===true;
      let saved:any = null;
      if (hasAccess) {
        const {data} = await admin.from("workwell_ai_career_profiles").select("profile,master_cv,updated_at").eq("user_id",user.id).maybeSingle();
        saved = data || null;
      }
      return respond({hasAccess,profile:saved?.profile||null,masterCv:saved?.master_cv||null},200,origin);
    }
    if (action==="redeem") {
      const code = clean(body.promoCode,80).toUpperCase();
      if (!/^[A-Z0-9-]{12,80}$/.test(code)) return respond({error:"Enter a valid invitation code."},400,origin);
      const {data:redeemed,error} = await admin.rpc("redeem_workwell_ai_promo",{p_user_id:user.id,p_code_hash:await hashCode(code)});
      if (error) {
        console.error("Promo redemption error",error.message);
        return respond({error:"We could not verify that invitation code. Please try again."},500,origin);
      }
      if (redeemed!==true) return respond({error:"That invitation code is invalid, expired, or has reached its use limit."},403,origin);
      return respond({ok:true,hasAccess:true},200,origin);
    }
    const {data:access,error:accessError} = await admin.rpc("workwell_ai_admin_has_access",{p_user_id:user.id});
    if (accessError || access!==true) return respond({error:"Workwell AI is locked. Enter an invitation code to unlock it."},403,origin);

    if (action==="generate") {
      const profile = normalizeProfile(body.profile||{},user,account.full_name);
      if (!profile.fullName || !profile.targetRole || !profile.profileSummary || !profile.education.length || !profile.skills.length || !profile.canWorkInNairobi) {
        return respond({error:"Complete the required profile details and confirm you can work in Nairobi before continuing."},400,origin);
      }
      const {data:jobs,error:jobsError} = await admin.from("jobs").select("id,title,company,location,employment_type,category,summary,responsibilities,requirements,status").eq("status","published").order("created_at",{ascending:false}).limit(100);
      if (jobsError || !jobs?.length) return respond({error:"There are no published Workwell jobs available for matching right now."},404,origin);
      const generated = await generateWithGemini(profile,jobs);
      const fallback = fallbackCv(profile);
      const masterCv = cleanCv(generated.master_cv,fallback);
      const ids = new Set(jobs.map((j:any)=>j.id));
      const seenIds = new Set<string>();
      const matches = (Array.isArray(generated.matches)?generated.matches:[]).filter((m:any)=>{if(!ids.has(m?.job_id)||seenIds.has(m.job_id))return false;seenIds.add(m.job_id);return true;}).map((m:any)=>{
        const job = jobs.find((j:any)=>j.id===m.job_id);
        return {
          job_id:job.id,job_title:job.title,company:job.company,location:job.location,category:job.category,
          score:Math.max(45,Math.min(100,Math.round(Number(m.score)||45))),
          reason:clean(m.reason,700),missing_requirements:list(m.missing_requirements,12,250),
          tailored_cv:cleanCv(m.tailored_cv,fallback),cover_letter:clean(m.cover_letter,1400),
        };
      }).sort((a:any,b:any)=>b.score-a.score).slice(0,12);
      const {error:saveError} = await admin.from("workwell_ai_career_profiles").upsert({user_id:user.id,profile,master_cv:masterCv,updated_at:new Date().toISOString()});
      if (saveError) throw new Error("Your CV was created, but Workwell could not save your profile. Please retry.");
      const {data:run,error:runError} = await admin.from("workwell_ai_match_sessions").insert({user_id:user.id,matches}).select("id").single();
      if (runError || !run?.id) throw new Error("Your CV was created, but the job matches could not be saved.");
      return respond({ok:true,sessionId:run.id,profile,masterCv,matches},200,origin);
    }
    if (action==="apply") {
      const sessionId = clean(body.sessionId,80);
      const selectedIds = Array.isArray(body.jobIds) ? [...new Set(body.jobIds.map((id:unknown)=>clean(id,80)).filter(Boolean))].slice(0,25) : [];
      if (!sessionId || !selectedIds.length) return respond({error:"Select at least one matched job to apply for."},400,origin);
      const {data:run,error:runError} = await admin.from("workwell_ai_match_sessions").select("id,user_id,matches,expires_at").eq("id",sessionId).eq("user_id",user.id).gt("expires_at",new Date().toISOString()).maybeSingle();
      if (runError || !run) return respond({error:"This job-match session has expired. Generate your matches again."},404,origin);
      const {data:saved} = await admin.from("workwell_ai_career_profiles").select("profile").eq("user_id",user.id).maybeSingle();
      const p = saved?.profile;
      if (!p) return respond({error:"Your career profile could not be found. Generate your CV again."},404,origin);
      if (p.canWorkInNairobi!==true) return respond({error:"Confirm that you can work in Nairobi before applying."},400,origin);
      const matches = Array.isArray(run.matches)?run.matches:[];
      const chosen = matches.filter((m:any)=>selectedIds.includes(m.job_id));
      if (chosen.length!==selectedIds.length) return respond({error:"One or more selected jobs are not part of this match session."},400,origin);
      const {data:existing} = await admin.from("applications").select("job_id").eq("applicant_id",user.id).in("job_id",selectedIds);
      const already = new Set((existing||[]).map((r:any)=>r.job_id));
      const {data:live} = await admin.from("jobs").select("id").eq("status","published").in("id",selectedIds);
      const liveIds = new Set((live||[]).map((r:any)=>r.id));
      const results:any[] = [];
      for (const match of chosen) {
        if (already.has(match.job_id)) { results.push({job_id:match.job_id,job_title:match.job_title,status:"already_applied"}); continue; }
        if (!liveIds.has(match.job_id)) { results.push({job_id:match.job_id,job_title:match.job_title,status:"job_unavailable"}); continue; }
        const letter = clean(match.cover_letter,1400) || ("I am applying for the "+match.job_title+" position. My Workwell profile and tailored CV are attached for your review.");
        const {data:inserted,error:insertError} = await admin.from("applications").insert({
          job_id:match.job_id,applicant_id:user.id,applicant_name:p.fullName,applicant_email:user.email,
          portfolio_url:p.portfolio||null,message:letter.slice(0,1500),
          screening_answers:{
            relevant_experience:(p.workExperience||[]).join("\n").slice(0,700)||p.profileSummary,
            motivation:letter.slice(0,700),
            achievement:(p.keyAchievements||[]).join("\n").slice(0,700)||"No separate achievement was supplied.",
            availability:p.availability||"To be discussed",location_confirmation:p.canWorkInNairobi===true,source:"workwell_ai",
          },
          status:"pending",cv_content:match.tailored_cv,ai_match_score:match.score,
          ai_match_reason:match.reason,application_source:"workwell_ai",
        }).select("id").single();
        if (insertError) {
          results.push({job_id:match.job_id,job_title:match.job_title,status:insertError.code==="23505"?"already_applied":"failed"});
          if (insertError.code!=="23505") console.error("AI application insert failed",match.job_id,insertError.message);
        } else {
          results.push({job_id:match.job_id,job_title:match.job_title,application_id:inserted?.id,status:"submitted"});
          already.add(match.job_id);
        }
      }
      return respond({ok:true,submitted:results.filter((r)=>r.status==="submitted").length,results},200,origin);
    }
    return respond({error:"Unknown Workwell AI action."},400,origin);
  } catch (error) {
    console.error("Workwell AI error",error instanceof Error?error.message:"unknown error");
    return respond({error:error instanceof Error?error.message:"Workwell AI could not complete your request."},500,origin);
  }
});
