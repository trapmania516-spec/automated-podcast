(() => {
  "use strict";
  const config = window.WORKWELL_CONFIG || {};
  const endpoint = config.SUPABASE_URL ? config.SUPABASE_URL.replace(/\/$/, "") + "/functions/v1/candidate-promotions" : "";
  const apiKey = config.SUPABASE_ANON_KEY || "";
  const priceLabel = "KSh 500";

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, char => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    })[char]);
  }
  function safeUrl(value) {
    try {
      const url = new URL(String(value || ""));
      return url.protocol === "https:" ? url.href : "";
    } catch (_) { return ""; }
  }
  function safePhone(value) {
    const raw = String(value || "").replace(/[^0-9+]/g, "");
    return /^254[17]\d{8}$/.test(raw) ? raw : "";
  }
  async function callApi(action, payload = {}, token = "") {
    if (!endpoint || !apiKey) throw new Error("The promotion service is not configured.");
    const headers = { "Content-Type":"application/json", "apikey":apiKey };
    if (token) headers.Authorization = "Bearer " + token;
    const response = await fetch(endpoint, {
      method:"POST", headers, body:JSON.stringify({ action, ...payload }), cache:"no-store"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "The request could not be completed.");
    return data;
  }
  function candidateCard(item) {
    const skills = Array.isArray(item.skills) ? item.skills : [];
    const portfolio = safeUrl(item.publicContactUrl);
    const phone = safePhone(item.publicPhone);
    return '<article class="candidate-promo-card">' +
      '<div class="candidate-promo-card-top"><span class="candidate-promo-card-mark">✦</span><span class="candidate-promo-live">PAID PROFILE</span></div>' +
      '<h3>' + escapeHtml(item.roleSought) + '</h3>' +
      '<div class="candidate-promo-person">' + escapeHtml(item.displayName) + ' · ' + escapeHtml(item.location) + '</div>' +
      '<p class="candidate-promo-experience">' + escapeHtml(item.experienceSummary) + '</p>' +
      '<p class="candidate-promo-bio">' + escapeHtml(item.bio) + '</p>' +
      '<div class="candidate-promo-skills">' + skills.map(skill => '<span>' + escapeHtml(skill) + '</span>').join("") + '</div>' +
      '<div class="candidate-promo-card-footer"><span>' + escapeHtml(item.employmentType || "Open to suitable work") + '</span>' +
      (portfolio ? '<a href="' + escapeHtml(portfolio) + '" target="_blank" rel="noopener noreferrer nofollow">Portfolio ↗</a>' : "") +
      (phone ? '<a href="https://wa.me/' + phone + '" target="_blank" rel="noopener noreferrer nofollow">WhatsApp ↗</a>' : "") +
      '</div></article>';
  }
  function spotlightMarkup(candidates) {
    const cards = candidates.slice(0, 4);
    return '<div class="candidate-promo-spotlight-inner"><div class="candidate-promo-spotlight-head"><div><span class="candidate-promo-kicker">APPLICANT VISIBILITY · KSh 500</span><h2>Put your skills in front of employers.</h2><p>Approved applicant adverts appear in high-traffic Casual Jobs placements where employers can scout experience and skills.</p></div><a class="candidate-promo-spotlight-cta" href="/promote-your-skills/">Advertise your skills · KSh 500 <span>→</span></a></div>' +
      (cards.length ? '<div class="candidate-promo-grid candidate-promo-grid-featured">' + cards.map(candidateCard).join("") + '</div>' : '<div class="candidate-promo-empty">Applicant profiles will appear here once payments have been manually checked and adverts approved. <a href="/talent/">Browse the talent directory</a>.</div>') +
      '<div class="candidate-promo-spotlight-foot"><span>Employers: explore the full list of paid, approved applicant profiles.</span><a href="/talent/">Browse all talent →</a></div></div>';
  }
  function mountGeneralPlacements(candidates) {
    if (document.body.classList.contains("candidate-promotion-page")) return;
    let spotlight = document.getElementById("candidatePromotionsSpotlight");
    if (!spotlight) {
      spotlight = document.createElement("section");
      spotlight.id = "candidatePromotionsSpotlight";
      spotlight.className = "candidate-promotions-section";
      const featured = document.querySelector(".featured-video-banner");
      const hero = document.querySelector(".hero");
      const market = document.getElementById("countryMarketPanel");
      if (featured?.parentNode) featured.insertAdjacentElement("afterend", spotlight);
      else if (hero?.parentNode) hero.insertAdjacentElement("afterend", spotlight);
      else if (market?.parentNode) market.insertAdjacentElement("beforebegin", spotlight);
      else document.querySelector("main")?.prepend(spotlight);
    }
    if (spotlight) spotlight.innerHTML = spotlightMarkup(candidates);

    const jobList = document.getElementById("jobList");
    if (jobList && !jobList.dataset.candidatePromoObserver) {
      jobList.dataset.candidatePromoObserver = "1";
      const addInfeed = () => {
        const existing = jobList.querySelector(".candidate-promo-infeed");
        if (existing) return;
        const cards = Array.from(jobList.querySelectorAll(".job-card"));
        if (cards.length < 4) return;
        const slot = document.createElement("section");
        slot.className = "candidate-promo-infeed";
        slot.style.gridColumn = "1 / -1";
        slot.innerHTML = '<div class="candidate-promo-infeed-head"><div><span class="candidate-promo-kicker">APPLICANT VISIBILITY · KSh 500</span><h2>Get your skills seen by employers.</h2><p>Advertise your experience and target role in a prominent job-search placement.</p></div><a href="/promote-your-skills/">Advertise your skills →</a></div>' +
          (candidates.length ? '<div class="candidate-promo-infeed-cards">' + candidates.slice(4, 6).concat(candidates.length < 5 ? candidates.slice(0, 2) : []).map(candidateCard).join("") + '</div>' : '') +
          '<div class="candidate-promo-infeed-foot"><span>Employers can scout approved profiles and contact candidates directly.</span><a href="/talent/">Browse all talent →</a></div>';
        cards[3].insertAdjacentElement("afterend", slot);
      };
      addInfeed();
      new MutationObserver(addInfeed).observe(jobList, { childList:true, subtree:true });
    }
    else {
      const firstGrid = document.querySelector(".category-section .job-grid, main .job-grid");
      const firstGridCards = firstGrid ? Array.from(firstGrid.querySelectorAll(".job-card")) : [];
      if (firstGrid && firstGridCards.length >= 4) {
        const slot = document.createElement("section");
        slot.className = "candidate-promo-infeed";
        slot.style.gridColumn = "1 / -1";
        slot.innerHTML = '<div class="candidate-promo-infeed-head"><div><span class="candidate-promo-kicker">EMPLOYER TALENT SPOTLIGHT</span><h2>Looking for people with the right skills?</h2><p>Discover job seekers advertising their experience and the roles they want.</p></div><a href="/talent/">Browse talent →</a></div>' +
          (candidates.length ? '<div class="candidate-promo-infeed-cards">' + candidates.slice(4, 6).concat(candidates.length < 5 ? candidates.slice(0, 2) : []).map(candidateCard).join("") + '</div>' : '') +
          '<div class="candidate-promo-infeed-foot"><span>Job seekers can advertise their skills for KSh 500.</span><a href="/promote-your-skills/">Get seen by employers →</a></div>';
        firstGridCards[3].insertAdjacentElement("afterend", slot);
      }
    }
  }

  async function loadPublicCandidates() {
    try {
      const result = await callApi("public-list");
      return Array.isArray(result.candidates) ? result.candidates : [];
    } catch (error) {
      console.warn("Could not load applicant spotlight", error);
      return [];
    }
  }

  function showAuthRequired() {
    const box = document.getElementById("candidatePromotionAuth");
    const form = document.getElementById("candidatePromotionForm");
    if (!box || !form) return;
    form.hidden = true;
    box.hidden = false;
    box.innerHTML = '<h3>Sign in to advertise your skills</h3><p>You need a free Casual Jobs job seeker account before submitting an applicant advert.</p><div class="candidate-promo-auth-actions"><a class="button button-dark" href="/ke/?auth=signin&amp;next=%2Fpromote-your-skills%2F">Sign in</a><a class="button button-outline" href="/ke/?auth=signup&amp;next=%2Fpromote-your-skills%2F">Create free account</a></div>';
  }
  function statusMarkup(promotion) {
    if (!promotion) return "";
    const live = promotion.status === "live" && promotion.payment_status === "verified";
    const rejected = promotion.status === "rejected" || promotion.payment_status === "rejected";
    return '<div class="candidate-promo-status-card ' + (live ? "is-live" : rejected ? "is-rejected" : "is-pending") + '">' +
      '<strong>' + (live ? "Your applicant advert is live" : rejected ? "Payment or advert needs attention" : "Waiting for manual payment review") + '</strong>' +
      '<p>' + (live ? "Your public profile is now appearing in the employer talent spotlight and applicant advert placements." :
        rejected ? "This submission has not been activated. Please contact Casual Jobs support before paying again." :
        "Your M-Pesa receipt code " + escapeHtml(promotion.payment_code || "") + " has been received. Our admin team will check it against the SASAPAY Paybill and approve your advert once payment is confirmed. Reviews are usually completed in about 2 minutes.") + '</p>' +
      (live ? '<a href="/talent/">View the talent directory →</a>' : "") +
      '<small>Submitted ' + escapeHtml(new Date(promotion.created_at).toLocaleString("en-KE")) + '</small></div>';
  }

  async function initPromotionPage() {
    const form = document.getElementById("candidatePromotionForm");
    if (!form) return;
    const authBox = document.getElementById("candidatePromotionAuth");
    const statusBox = document.getElementById("candidatePromotionStatus");
    const instructions = document.getElementById("candidateMpesaInstructions");
    const submit = document.getElementById("candidatePromotionSubmit");
    const year = document.getElementById("promotionYear");
    if (year) year.textContent = String(new Date().getFullYear());
    let settings = null;
    try {
      settings = await callApi("settings");
      if (settings.configured) {
        instructions.innerHTML = '<ol><li>Open M-Pesa and choose <strong>Lipa na M-Pesa → Paybill</strong>.</li><li>Business name: <strong>' + escapeHtml(settings.merchantName || "SASAPAY") + '</strong>.</li><li>Paybill: <strong>' + escapeHtml(settings.paybill) + '</strong>.</li><li>Account number: <strong>' + escapeHtml(settings.accountReference) + '</strong>.</li><li>Amount: <strong>KSh ' + Number(settings.priceKes || 500).toLocaleString("en-KE") + '</strong>.</li><li>Enter the M-Pesa receipt code below exactly as it appears in your confirmation message.</li></ol><p><strong>Manual review:</strong> Your advert stays pending until our team checks the receipt code and approves it. Reviews are usually completed in about 2 minutes.</p>';
      } else {
        instructions.innerHTML = '<p class="candidate-promo-paybill-missing">The Paybill details are being configured. <strong>Do not send payment yet.</strong> Return here once the payment instructions are displayed.</p>';
      }
    } catch (error) {
      instructions.textContent = "Payment instructions could not be loaded. Please try again later.";
    }
    if (!window.supabase?.createClient || !config.SUPABASE_URL || !config.SUPABASE_ANON_KEY) {
      showAuthRequired();
      return;
    }
    const client = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY, {
      auth:{ persistSession:true, autoRefreshToken:true, detectSessionInUrl:true }
    });
    const { data:sessionData } = await client.auth.getSession();
    const session = sessionData?.session;
    if (!session?.access_token) {
      showAuthRequired();
      return;
    }
    let existingPromotionNeedsReview = false;
    let existingPaymentApproved = false;
    try {
      const current = await callApi("my-status", {}, session.access_token);
      const promotion = current.promotion;
      if (promotion) {
        statusBox.hidden = false;
        statusBox.innerHTML = statusMarkup(promotion);
        existingPaymentApproved = promotion.payment_status === "verified";
        existingPromotionNeedsReview = promotion.status === "pending_payment" && promotion.payment_status === "pending";
        if (promotion.payment_code) form.elements.paymentCode.value = promotion.payment_code;
        if (existingPaymentApproved && promotion.status === "live") {
          form.hidden = true;
          authBox.hidden = true;
          return;
        }
      }
    } catch (error) {
      if (/sign in|job seeker/i.test(error.message)) {
        showAuthRequired();
        return;
      }
      console.warn(error);
    }
    if (!settings?.configured) {
      submit.disabled = true;
      submit.textContent = "Paybill details not configured";
    } else {
      submit.disabled = false;
    }
    form.hidden = existingPromotionNeedsReview || existingPaymentApproved;
    authBox.hidden = true;
    form.elements.displayName.value = session.user.user_metadata?.full_name || "";
    form.elements.showPhone.addEventListener("change", () => {
      form.elements.publicPhone.disabled = !form.elements.showPhone.checked;
      if (!form.elements.showPhone.checked) form.elements.publicPhone.value = "";
    });
    let promotionPollTimer = null;
    async function refreshPromotionStatus() {
      try {
        const result = await callApi("my-status", {}, session.access_token);
        const promotion = result.promotion;
        if (!promotion) return;
        statusBox.hidden = false;
        statusBox.innerHTML = statusMarkup(promotion);
        if (promotion.status === "live" && promotion.payment_status === "verified") {
          form.hidden = true;
          if (promotionPollTimer) clearInterval(promotionPollTimer);
        }
      } catch (error) {
        console.warn("Applicant promotion payment status refresh failed", error);
      }
    }
    function startPromotionStatusPolling() {
      if (!promotionPollTimer) promotionPollTimer = setInterval(refreshPromotionStatus, 12000);
    }
    if (statusBox.querySelector(".candidate-promo-status-card.is-pending")) startPromotionStatusPolling();
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (!settings?.configured) return;
      const data = new FormData(form);
      const skills = String(data.get("skills") || "").split(",").map(v => v.trim()).filter(Boolean);
      const payload = {
        displayName:data.get("displayName"),
        roleSought:data.get("roleSought"),
        skills,
        experienceSummary:data.get("experienceSummary"),
        location:data.get("location"),
        employmentType:data.get("employmentType"),
        bio:data.get("bio"),
        publicContactUrl:data.get("publicContactUrl"),
        showPhone:data.get("showPhone") === "on",
        publicPhone:data.get("publicPhone"),
        paymentCode:data.get("paymentCode"),
        paymentPhone:data.get("paymentPhone")
      };
      submit.disabled = true;
      submit.textContent = "Submitting…";
      try {
        const result = await callApi("submit", payload, session.access_token);
        statusBox.hidden = false;
        statusBox.innerHTML = statusMarkup(result.promotion);
        const notice = document.createElement("p");
        notice.className = "candidate-promo-submit-message";
        notice.textContent = result.message || "Your payment details were submitted.";
        statusBox.appendChild(notice);
        form.hidden = true;
      } catch (error) {
        const notice = document.createElement("p");
        notice.className = "candidate-promo-submit-error";
        notice.textContent = error.message;
        statusBox.hidden = false;
        statusBox.replaceChildren(notice);
      } finally {
        submit.disabled = false;
        submit.textContent = "Submit payment details";
        startPromotionStatusPolling();
      }
    });
  }

  async function init() {
    const year = document.getElementById("promotionYear");
    if (year) year.textContent = String(new Date().getFullYear());
    if (location.pathname.replace(/\/$/, "") === "/promote-your-skills") {
      await initPromotionPage();
      return;
    }
    if (location.pathname.replace(/\/$/, "") === "/talent") {
      const grid = document.getElementById("candidateDirectory");
      const count = document.getElementById("candidateDirectoryCount");
      if (grid) {
        const candidates = await loadPublicCandidates();
        if (count) count.textContent = candidates.length + (candidates.length === 1 ? " profile" : " profiles");
        grid.innerHTML = candidates.length ? candidates.map(candidateCard).join("") :
          '<div class="candidate-promo-empty">There are no paid applicant adverts live at the moment. <a href="/promote-your-skills/">Advertise your skills for KSh 500</a>.</div>';
      }
      return;
    }
    const candidates = await loadPublicCandidates();
    mountGeneralPlacements(candidates);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once:true });
  else init();
})();