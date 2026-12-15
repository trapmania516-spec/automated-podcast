/* Workwell local AI — Qwen3 runs in the visitor's browser.
 * No hosted inference API, API key, or server-side model call is used.
 */
(() => {
  "use strict";

  const MODEL_ID = "onnx-community/Qwen3-0.6B-Instruct-ONNX";
  const TRANSFORMERS_CDN = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2";
  let generatorPromise = null;

  function lines(value, maxItems, maxLength) {
    const source = Array.isArray(value) ? value : String(value || "").split(/[\r\n,;]+/);
    return source.map(item => String(item == null ? "" : item).trim().slice(0, maxLength))
      .filter(Boolean).slice(0, maxItems);
  }

  function report(onProgress, message) {
    if (typeof onProgress === "function") onProgress(message);
  }

  async function loadGenerator(onProgress) {
    if (generatorPromise) return generatorPromise;

    generatorPromise = (async () => {
      report(onProgress, "Loading the on-device AI runtime…");
      const { pipeline, env } = await import(TRANSFORMERS_CDN);
      env.allowRemoteModels = true;
      env.allowLocalModels = false;
      env.useBrowserCache = true;

      if (env.backends && env.backends.onnx && env.backends.onnx.wasm) {
        const canUseThreads = window.crossOriginIsolated === true;
        env.backends.onnx.wasm.numThreads = canUseThreads
          ? Math.max(1, Math.min(4, navigator.hardwareConcurrency || 2))
          : 1;
      }

      const options = [];
      let hasWebGPUAdapter = false;
      if (navigator.gpu && typeof navigator.gpu.requestAdapter === "function") {
        try {
          hasWebGPUAdapter = Boolean(await navigator.gpu.requestAdapter());
        } catch (error) {
          console.info("WebGPU adapter check was unavailable; using the CPU fallback.", error);
        }
      }
      if (hasWebGPUAdapter) options.push({ device: "webgpu", dtype: "q4f16" });
      options.push({ device: "wasm", dtype: "q4" });

      let lastError = null;
      for (const option of options) {
        try {
          report(onProgress, option.device === "webgpu"
            ? "Downloading the compact Qwen3 model for GPU use (about 650 MB on first use)…"
            : "Preparing the compact CPU version of Qwen3 (about 650 MB on first use)…");
          return await pipeline("text-generation", MODEL_ID, {
            ...option,
            progress_callback: (event) => {
              if (event && (event.status === "progress" || event.status === "download")) {
                const progress = Number(event.progress);
                const filename = String(event.file || event.name || "model files").split("/").pop();
                if (Number.isFinite(progress)) {
                  report(onProgress, "Downloading " + filename + " — " + Math.round(progress) + "%");
                } else {
                  report(onProgress, "Downloading Qwen3 model files…");
                }
              } else if (event && event.status === "done") {
                report(onProgress, "Model file ready. Preparing the AI engine…");
              }
            },
          });
        } catch (error) {
          lastError = error;
          console.warn("Workwell Qwen3 runtime option failed:", option.device, error);
          if (option.device === "webgpu") {
            report(onProgress, "GPU acceleration is unavailable on this device. Trying the CPU version…");
          }
        }
      }
      throw lastError || new Error("This device could not load the Workwell AI model.");
    })().catch((error) => {
      generatorPromise = null;
      throw new Error(
        "The on-device AI model could not be loaded. Check your internet connection, free some memory, and try again. " +
        (error && error.message ? error.message.slice(0, 180) : "")
      );
    });

    return generatorPromise;
  }

  function extractJson(output) {
    let text = String(output || "")
      .replace(/<think>[\s\S]*?<\/think>/gi, "")
      .replace(/```(?:json)?/gi, "")
      .trim();
    const first = text.indexOf("{");
    const last = text.lastIndexOf("}");
    if (first < 0 || last <= first) throw new Error("The AI did not return a valid CV. Please try again.");
    return JSON.parse(text.slice(first, last + 1));
  }

  function cleanProfile(raw) {
    return {
      fullName: String(raw.fullName || "").trim().slice(0, 90),
      email: String(raw.email || "").trim().slice(0, 254),
      phone: String(raw.phone || "").trim().slice(0, 40),
      location: String(raw.location || "Nairobi, Kenya").trim().slice(0, 120),
      targetRole: String(raw.targetRole || "").trim().slice(0, 120),
      profileSummary: String(raw.profileSummary || "").trim().slice(0, 1800),
      education: lines(raw.education, 12, 500),
      workExperience: lines(raw.workExperience, 15, 800),
      keyAchievements: lines(raw.keyAchievements, 15, 400),
      skills: lines(raw.skills, 40, 80),
      certifications: lines(raw.certifications, 20, 200),
      languages: lines(raw.languages, 15, 80),
      availability: String(raw.availability || "").trim().slice(0, 80),
      portfolio: String(raw.portfolio || "").trim().slice(0, 500),
    };
  }

  async function generate(profileInput, onProgress) {
    const profile = cleanProfile(profileInput || {});
    if (!profile.fullName || !profile.targetRole || !profile.profileSummary || !profile.education.length || !profile.skills.length) {
      throw new Error("Complete your name, location, target role, profile summary, education and skills before creating your CV.");
    }

    const generator = await loadGenerator(onProgress);
    report(onProgress, "Writing your professional CV…");

    const instructions = {
      task: "Create one polished, truthful, ATS-friendly CV from the candidate information. Return one JSON object only.",
      rules: [
        "Use only facts explicitly supplied in candidate_profile. Never invent employers, job titles, dates, duties, qualifications, certificates, licences, skills, achievements, results, or years of experience.",
        "Improve grammar, clarity, structure and professional wording, but keep every factual statement supported by the supplied candidate information.",
        "Do not turn an implied skill into a confirmed qualification. If a detail is missing, omit it.",
        "If the candidate has no work experience, do not fabricate any. Emphasize relevant education, projects, transferable skills and achievements only when supplied.",
        "Use a concise professional summary and clear sections suitable for an entry-level, casual, part-time or experienced applicant as appropriate.",
        "Do not add references, salary expectations, personal identification numbers, marital status, age or other details not supplied.",
        "Return valid JSON only, without Markdown, explanations or commentary. Do not output reasoning."
      ],
      output_shape: {
        master_cv: {
          name: "string",
          email: "string",
          phone: "string",
          location: "string",
          headline: "professional target role",
          summary: "truthful professional summary",
          skills: ["string"],
          experience: ["string"],
          education: ["string"],
          certifications: ["string"],
          languages: ["string"],
          portfolio: "string"
        }
      },
      candidate_profile: profile
    };

    const output = await generator([
      {
        role: "system",
        content: "You are Casual Jobs Kenya's careful CV writer. Create one professional, factual CV using only the user's supplied information. Never invent facts. Return concise valid JSON only."
      },
      {
        role: "user",
        content: JSON.stringify(instructions) + "\n/no_think"
      }
    ], {
      max_new_tokens: 3072,
      do_sample: false,
      repetition_penalty: 1.04
    });

    const generated = output && output[0] ? output[0].generated_text : null;
    const answer = Array.isArray(generated)
      ? (generated[generated.length - 1]?.content || generated[generated.length - 1]?.text || "")
      : String(generated || "");
    const parsed = extractJson(answer);
    if (!parsed.master_cv || typeof parsed.master_cv !== "object" || Array.isArray(parsed.master_cv)) {
      throw new Error("The AI response did not contain a complete CV. Please review your details and try again.");
    }
    report(onProgress, "Your CV is ready. Saving it securely to your account…");
    return { master_cv: parsed.master_cv };
  }

  window.WorkwellLocalAI = {
    modelId: MODEL_ID,
    generate,
  };
})();
