(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  let token = null;
  let mustChangePassword = false;
  let refreshTimer = null;
  let loading = false;
  let config = null;
  let activeApplicationId = null;


  function show(view) {
    $("loginPanel").classList.toggle("hidden", view !== "login");
    $("deniedPanel").classList.toggle("hidden", view !== "denied");
    $("dashboardPanel").classList.toggle("hidden", view !== "dashboard");
    $("signOutButton").classList.toggle("hidden", view !== "dashboard");
  }

  const adminViewDetails = {
    overview: { eyebrow: "Casual Jobs · operations overview", title: "Overview", description: "A clear view of site activity and the work that needs attention." },
    applications: { eyebrow: "Recruitment workspace", title: "Applications", description: "Review applicant information and manage application decisions." },
    users: { eyebrow: "Account management", title: "Users", description: "Monitor new registrations and users currently signed in." },
    videos: { eyebrow: "Content moderation", title: "Video review", description: "Review creator-submitted videos before making them public." },
    "video-stats": { eyebrow: "Content analytics", title: "Video statistics", description: "Track the size, publishing activity and comment activity of the video library." },
    "photo-earn": { eyebrow: "Creator programme", title: "Creator earnings", description: "Review creator photos and videos, manage funded rewards and process M-Pesa withdrawals." },
    "candidate-promotions": { eyebrow: "Paid applicant visibility", title: "Applicant adverts", description: "Configure the KSh 500 Paybill and monitor verified applicant promotions." },
    security: { eyebrow: "Workspace settings", title: "Account security", description: "Manage the password used to access private administration." }
  };

  function navigateAdmin(view) {
    if (!Object.prototype.hasOwnProperty.call(adminViewDetails, view)) view = "overview";
    if (mustChangePassword && view !== "security") view = "security";
    document.querySelectorAll("[data-admin-section]").forEach((section) => {
      section.classList.toggle("hidden", section.dataset.adminSection !== view);
    });
    document.querySelectorAll("#adminNavigation [data-admin-view]").forEach((button) => {
      const active = button.dataset.adminView === view;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-current", active ? "page" : "false");
      button.disabled = mustChangePassword && button.dataset.adminView !== "security";
    });
    const details = adminViewDetails[view];
    $("adminViewEyebrow").textContent = details.eyebrow;
    $("adminViewTitle").textContent = details.title;
    $("adminViewDescription").textContent = details.description;
  }

  async function photoAdminApi(action, body = {}) {
    if (!config?.SUPABASE_URL || !config?.SUPABASE_ANON_KEY || !token) throw new Error("Admin sign-in required.");
    const response = await fetch(config.SUPABASE_URL + "/functions/v1/photo-earn-admin", {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": config.SUPABASE_ANON_KEY, "Authorization": "Bearer " + token },
      body: JSON.stringify({ action, ...body }),
      cache: "no-store"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401) { clearSession(); show("login"); }
      throw new Error(data.error || "Photo admin request failed.");
    }
    return data;
  }

  function photoMoney(value) {
    return "KSh " + Number(value || 0).toLocaleString("en-KE", { maximumFractionDigits: 2 });
  }

  async function loadPhotoEarnAdmin() {
    if (!token || mustChangePassword) return;
    try {
      const data = await photoAdminApi("dashboard");
      const metrics = data.metrics || {};
      $("photoEarnTotal").textContent = String(metrics.totalPhotos ?? 0);
      $("photoEarnPending").textContent = String(metrics.pendingPhotos ?? 0);
      $("photoEarnApproved").textContent = String(metrics.approvedPhotos ?? 0);
      $("photoEarnViews").textContent = Number(metrics.totalPhotoViews ?? 0).toLocaleString("en-KE");
      $("photoEarnCreators").textContent = String(metrics.creators ?? 0);
      $("creatorVideoTotal").textContent = String(metrics.totalVideos ?? 0);
      $("creatorVideoPending").textContent = String(metrics.pendingVideos ?? 0);
      $("creatorVideoApproved").textContent = String(metrics.approvedVideos ?? 0);
      $("creatorVideoViews").textContent = Number(metrics.totalVideoViews ?? 0).toLocaleString("en-KE");
      const program = data.program || {};
      $("photoEarnFunded").textContent = photoMoney(program.funded_balance_kes);
      $("photoEarnRate").textContent = "Reward rate: " + photoMoney(program.reward_per_view_kes || 1) + " per eligible view · minimum payout " + photoMoney(program.minimum_payout_kes || 100);
      const enabled = program.rewards_enabled === true;
      $("photoEarnProgramBadge").textContent = enabled ? "Rewards enabled" : "Rewards paused";
      $("photoEarnProgramBadge").className = "status " + (enabled ? "approved" : "pending");
      $("photoRewardsToggle").textContent = enabled ? "Pause rewards" : "Enable rewards";
      $("photoRewardsToggle").dataset.enabled = enabled ? "true" : "false";
      const photos = data.pendingPhotos || [];
      $("photoPendingRows").innerHTML = photos.length ? photos.map(item =>
        "<tr><td><div class='photo-review-cell'><img class='photo-admin-image' src='" + safe(item.imageUrl) + "' alt=''><div class='photo-review-caption'><strong>" + safe(item.caption || "Photo without a caption") + "</strong><br><small>" + Number(item.total_views || 0) + " views</small></div></div></td>" +
        "<td>" + safe(item.creator?.full_name || "Creator") + "<br><small>" + safe(item.creator?.phone || "No phone on profile") + "</small></td>" +
        "<td><small>" + safe(formatDate(item.created_at)) + "</small></td>" +
        "<td><div class='photo-admin-actions'><input data-photo-note='" + safe(item.id) + "' maxlength='500' placeholder='Reason if rejecting'><button type='button' data-photo-status='approved' data-photo-id='" + safe(item.id) + "'>Approve</button><button type='button' data-photo-status='rejected' data-photo-id='" + safe(item.id) + "'>Reject</button></div></td></tr>"
      ).join("") : '<tr><td colspan="4" class="empty">No photos are waiting for review.</td></tr>';
      const videos = data.pendingVideos || [];
      $("creatorVideoPendingRows").innerHTML = videos.length ? videos.map(item =>
        "<tr><td><div class='creator-video-review-item'><video class='creator-video-admin-preview' src='" + safe(item.videoUrl) + "' controls playsinline preload='metadata'></video><strong class='creator-video-review-title'>" + safe(item.title || "Untitled creator video") + "</strong>" +
        (item.caption ? "<small>" + safe(item.caption) + "</small>" : "") + "</div></td>" +
        "<td>" + safe(item.creator?.full_name || "Creator") + "<br><small>" + safe(item.creator?.phone || "No phone on profile") + "</small></td>" +
        "<td><small>" + Number(item.duration_seconds || 0).toFixed(1) + " seconds</small><small>" + (Number(item.file_size || 0) / 1024 / 1024).toFixed(1) + " MB · " + safe(item.mime_type || "") + "</small></td>" +
        "<td><small>" + safe(formatDate(item.created_at)) + "</small></td>" +
        "<td><div class='creator-video-review-actions'><input data-video-note='" + safe(item.id) + "' maxlength='500' placeholder='Reason if rejecting'><button type='button' data-video-status='approved' data-video-id='" + safe(item.id) + "'>Approve</button><button type='button' data-video-status='rejected' data-video-id='" + safe(item.id) + "'>Reject</button></div></td></tr>"
      ).join("") : '<tr><td colspan="5" class="empty">No creator videos are waiting for review.</td></tr>';
      const payouts = data.payouts || [];
      $("photoPayoutRows").innerHTML = payouts.length ? payouts.map(item =>
        "<tr><td><strong>" + safe(item.creator?.full_name || "Creator") + "</strong><br><small>" + safe(item.creator?.phone || "") + "</small></td>" +
        "<td><strong>" + photoMoney(item.amount_kes) + "</strong></td><td>" + safe(item.mpesa_phone) + "</td>" +
        "<td><small>" + safe(formatDate(item.requested_at)) + "</small><br><small>" + safe(item.status) + "</small></td>" +
        "<td><div class='photo-admin-actions'><input data-payout-reference='" + safe(item.id) + "' maxlength='120' placeholder='M-Pesa reference'><input data-payout-note='" + safe(item.id) + "' maxlength='500' placeholder='Admin note'><button type='button' data-payout-status='processing' data-payout-id='" + safe(item.id) + "'>Processing</button><button type='button' data-payout-status='paid' data-payout-id='" + safe(item.id) + "'>Mark paid</button><button type='button' data-payout-status='rejected' data-payout-id='" + safe(item.id) + "'>Reject</button></div></td></tr>"
      ).join("") : '<tr><td colspan="5" class="empty">No unpaid withdrawal requests.</td></tr>';
    } catch (error) {
      $("photoEarnMessage").textContent = "Photo programme data could not be loaded: " + error.message;
    }
  }

  function safe(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat("en-KE", {
      timeZone: "Africa/Nairobi", dateStyle: "medium", timeStyle: "short"
    }).format(date);
  }

  function setMessage(id, message, success = false) {
    const node = $(id);
    node.textContent = message || "";
    node.style.color = success ? "#2f754a" : "";
  }

  async function api(action, body = {}, includeToken = true) {
    if (!config?.SUPABASE_URL || !config?.SUPABASE_ANON_KEY) {
      throw new Error("The admin service is not configured.");
    }
    const headers = {
      "Content-Type": "application/json",
      "apikey": config.SUPABASE_ANON_KEY
    };
    if (includeToken && token) headers.Authorization = "Bearer " + token;

    const functionName = "admin-console";
    const response = await fetch(config.SUPABASE_URL + "/functions/v1/" + functionName, {
      method: "POST",
      headers,
      body: JSON.stringify({ action, ...body }),
      cache: "no-store"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401 && action !== "login" && action !== "change-password") {
        clearSession();
        show("login");
      }
      throw new Error(data.error || "Admin request failed.");
    }
    return data;
  }

  function clearSession() {
    token = null;
    mustChangePassword = false;
    sessionStorage.removeItem("casualJobsAdminToken");
    sessionStorage.removeItem("casualJobsAdminMustChange");
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = null;
  }

  function statusLabel(status) {
    const labels = {
      pending: "Pending",
      reviewing: "Under review",
      approved: "Approved",
      rejected: "Disapproved",
      needs_fixing: "Needs fixing"
    };
    return labels[status] || String(status || "Unknown").replace(/_/g, " ");
  }

  function renderApplications(rows) {
    $("recentApplications").innerHTML = rows.length ? rows.map((item) => {
      const job = Array.isArray(item.jobs) ? item.jobs[0] : item.jobs;
      return "<tr><td><strong>" + safe(item.applicant_name || "Applicant") + "</strong></td>" +
        "<td>" + safe(item.applicant_email || "—") + "</td>" +
        "<td>" + safe(item.applicant_phone || "Not provided") + "</td>" +
        "<td>" + safe(job?.title || "Job application") + "</td><td>" +
        '<span class="status ' + safe(item.status || "unknown") + '">' +
        safe(statusLabel(item.status)) + "</span></td>" +
        "<td><small>" + safe(formatDate(item.created_at)) + "</small></td>" +
        '<td><button class="view-app" type="button" data-view-application="' + safe(item.id) + '">View full form</button></td></tr>';
    }).join("") : '<tr><td colspan="7" class="empty">No applications have been submitted yet.</td></tr>';
  }

  function renderAccounts(rows) {
    $("recentAccounts").innerHTML = rows.length ? rows.map((item) =>
      "<tr><td><strong>" + safe(item.full_name || "New account") + "</strong></td>" +
      "<td>" + safe(item.email || "—") + "</td>" +
      "<td>" + safe(item.phone || "Not provided") + "</td>" +
      "<td>" + safe(item.role || "Member").replace(/_/g, " ") + "</td>" +
      "<td><small>" + safe(formatDate(item.created_at)) + "</small></td></tr>"
    ).join("") : '<tr><td colspan="5" class="empty">No accounts have been created yet.</td></tr>';
  }

  function renderActiveUsers(rows) {
    $("activeUsersList").innerHTML = rows.length ? rows.map((item) =>
      "<tr><td><strong>" + safe(item.full_name || "Signed-in user") + "</strong></td>" +
      "<td>" + safe(item.email || "—") + "</td>" +
      "<td>" + safe(item.phone || "Not provided") + "</td>" +
      "<td><small>" + safe(formatDate(item.last_seen_at)) + "</small></td></tr>"
    ).join("") : '<tr><td colspan="4" class="empty">No signed-in users active in the last 5 minutes.</td></tr>';
  }

  function labelFor(key) {
    return String(key || "").replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
  }

  function displayValue(value) {
    if (value === null || value === undefined || value === "") return "Not provided";
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (Array.isArray(value)) return value.map(displayValue).join(", ");
    if (typeof value === "object") return JSON.stringify(value, null, 2);
    return String(value);
  }

  function fileSize(bytes) {
    const size = Number(bytes || 0);
    if (!size) return "";
    return size < 1024 * 1024 ? Math.round(size / 1024) + " KB" : (size / 1024 / 1024).toFixed(1) + " MB";
  }

  function renderApplicationDetail(application) {
    const job = Array.isArray(application.jobs) ? application.jobs[0] : application.jobs;
    const detailItems = [
      ["Applicant", application.applicant_name],
      ["Email", application.applicant_email],
      ["Phone number", application.applicant_phone],
      ["Job title", job?.title],
      ["Company", job?.company],
      ["Location", job?.location],
      ["Status", statusLabel(application.status)],
      ["Submitted", formatDate(application.created_at)],
      ["Portfolio / LinkedIn", application.portfolio_url],
      ["Application source", application.application_source]
    ];
    const overview = detailItems.map(([label, value]) =>
      '<div class="detail-item"><div class="detail-label">' + safe(label) + '</div><div class="detail-value">' + safe(displayValue(value)) + '</div></div>'
    ).join("");
    const answers = application.screening_answers && typeof application.screening_answers === "object"
      ? Object.entries(application.screening_answers).map(([key, value]) =>
        '<div class="detail-answer"><span class="detail-label">' + safe(labelFor(key)) + '</span><div class="detail-value">' + safe(displayValue(value)) + '</div></div>'
      ).join("")
      : '<p class="intro">No screening answers were saved.</p>';
    const documents = Array.isArray(application.documents) && application.documents.length
      ? '<div class="document-list">' + application.documents.map((doc) => {
        const meta = [fileSize(doc.size), doc.mime_type].filter(Boolean).join(" · ");
        return doc.signedUrl
          ? '<a class="document-link" href="' + safe(doc.signedUrl) + '" target="_blank" rel="noopener noreferrer"><span><strong>' + safe(doc.name) + '</strong><span class="document-meta">' + safe(meta) + '</span></span><span>Open document ↗</span></a>'
          : '<div class="document-link"><span><strong>' + safe(doc.name) + '</strong><span class="document-meta">Document link unavailable</span></span></div>';
      }).join("") + '</div>'
      : '<p class="intro">No documents were attached to this application.</p>';
    const message = application.message
      ? '<div class="detail-section"><h3>Applicant introduction / motivation</h3><div class="detail-item"><div class="detail-value">' + safe(application.message) + '</div></div></div>'
      : "";
    const decision = application.decision_message
      ? '<div class="detail-section"><h3>Recruitment decision message</h3><div class="detail-item"><div class="detail-value">' + safe(application.decision_message) + '</div></div></div>'
      : "";
    const cv = application.cv_content
      ? '<div class="detail-section"><h3>AI-generated CV on record</h3><pre class="detail-pre">' + safe(JSON.stringify(application.cv_content, null, 2)) + '</pre></div>'
      : "";
    const score = application.ai_match_score !== null && application.ai_match_score !== undefined
      ? '<p class="intro">AI match score: <strong>' + safe(application.ai_match_score) + '</strong> · ' + safe(application.ai_match_reason || "") + '</p>'
      : "";
    const decisionControls =
      '<section class="detail-section decision-box"><h3>Application decision</h3>' +
      '<p class="intro">Choose a decision. A message is required when requesting corrections or disapproving an application; applicants will see it in their account dashboard.</p>' +
      '<label class="detail-label" for="applicationDecisionMessage">Message to applicant</label>' +
      '<textarea id="applicationDecisionMessage" rows="4" maxlength="1200" placeholder="Explain the decision or tell the applicant exactly what needs fixing.">' + safe(application.decision_message || "") + '</textarea>' +
      '<div class="decision-actions">' +
      '<button class="decision-action decision-muted" type="button" data-application-status="reviewing">Under review</button>' +
      '<button class="decision-action decision-warning" type="button" data-application-status="needs_fixing">Needs fixing</button>' +
      '<button class="decision-action decision-success" type="button" data-application-status="approved">Approve</button>' +
      '<button class="decision-action decision-danger" type="button" data-application-status="rejected">Disapprove</button>' +
      '</div><p id="applicationDecisionFeedback" class="message" role="status" aria-live="polite"></p></section>';
    $("applicationDetailContent").innerHTML =
      '<section class="detail-section"><h3>Applicant and vacancy</h3><div class="detail-grid">' + overview + '</div></section>' +
      '<section class="detail-section"><h3>Complete interview form</h3>' + answers + '</section>' +
      '<section class="detail-section"><h3>Uploaded documents</h3>' + documents + '</section>' +
      message + decision + decisionControls + score + cv;
  }

  async function viewApplication(applicationId) {
    activeApplicationId = applicationId;
    const modal = $("applicationDetailModal");
    modal.classList.remove("hidden");
    $("applicationDetailContent").innerHTML = '<p class="intro">Loading the complete application…</p>';
    try {
      const result = await api("application-detail", { applicationId });
      if (!result.application) throw new Error("The application details were not returned.");
      renderApplicationDetail(result.application);
    } catch (error) {
      $("applicationDetailContent").innerHTML = '<p class="dashboard-alert">' + safe(error.message || "Could not load this application.") + '</p>';
    }
  }


  async function setApplicationStatus(status) {
    if (!activeApplicationId) return;
    const note = $("applicationDecisionMessage")?.value.trim() || "";
    const feedback = $("applicationDecisionFeedback");
    if ((status === "needs_fixing" || status === "rejected") && !note) {
      feedback.textContent = status === "needs_fixing"
        ? "Please explain what the applicant needs to correct."
        : "Please provide a short reason for disapproval.";
      return;
    }
    const buttons = Array.from(document.querySelectorAll("[data-application-status]"));
    buttons.forEach((button) => { button.disabled = true; });
    feedback.textContent = "Saving decision…";
    try {
      const result = await api("update-application-status", {
        applicationId: activeApplicationId,
        status,
        decisionMessage: note
      });
      feedback.textContent = "Saved. The applicant will see: " + statusLabel(result.application?.status || status) + ".";
      await loadDashboard();
      await viewApplication(activeApplicationId);
    } catch (error) {
      feedback.textContent = error.message || "Could not update this application.";
      buttons.forEach((button) => { button.disabled = false; });
    }
  }

  function closeApplicationDetail() {
    $("applicationDetailModal").classList.add("hidden");
    $("applicationDetailContent").innerHTML = "";
  }



  function renderCreatorVideoReview(rows) {
    const target = $("creatorVideoReviewRows");
    if (!rows.length) {
      target.innerHTML = '<p class="creator-video-empty">No unpublished creator videos are waiting for approval.</p>';
      $("creatorVideoReviewSummary").textContent = "All caught up";
      return;
    }
    $("creatorVideoReviewSummary").textContent = rows.length + " video" + (rows.length === 1 ? "" : "s") + " waiting for your approval";
    target.innerHTML = rows.map((item) => {
      const thumbnail = item.thumbnail_url
        ? '<img class="creator-video-thumb" src="' + safe(item.thumbnail_url) + '" alt="' + safe(item.title) + ' thumbnail" loading="lazy">'
        : '<div class="creator-video-thumb creator-video-no-thumb">No thumbnail</div>';
      const size = fileSize(item.file_size);
      return '<article class="creator-video-card">' + thumbnail +
        '<div class="creator-video-info"><div class="creator-video-creator">' + safe(item.source_channel_name || "YouTube creator") + '</div>' +
        '<h3>' + safe(item.title || "Untitled video") + '</h3>' +
        '<div class="creator-video-meta">' + safe(item.category || "AI Money") + (size ? " · " + safe(size) : "") + ' · ' + safe(formatDate(item.created_at)) + '</div>' +
        '<div class="creator-video-actions">' +
        (item.source_video_url ? '<a href="' + safe(item.source_video_url) + '" target="_blank" rel="noopener noreferrer">View source</a>' : "") +
        '<button class="view-app" type="button" data-publish-learning-video="' + safe(item.id) + '">Publish video</button>' +
        '</div></div></article>';
    }).join("");
  }

  async function loadCreatorVideoReview() {
    const data = await api("learning-video-list");
    renderCreatorVideoReview(Array.isArray(data.videos) ? data.videos : []);
  }

  async function publishCreatorVideo(videoId, button) {
    if (!videoId || button?.disabled) return;
    button.disabled = true;
    button.textContent = "Publishing…";
    try {
      await api("learning-video-set-published", { videoId, isPublished: true });
      // Refresh dashboard metrics and the recent-video table immediately so
      // the newly published video changes from "Awaiting review" to "Published".
      await loadDashboard();
      $("creatorVideoReviewFeedback").textContent = "Video published immediately to the AI videos library.";
      $("creatorVideoReviewFeedback").style.color = "#2f754a";
    } catch (error) {
      button.disabled = false;
      button.textContent = "Publish video";
      $("creatorVideoReviewFeedback").textContent = error.message || "Could not publish this video.";
      $("creatorVideoReviewFeedback").style.color = "";
    }
  }

  function renderTopVideoViews(rows) {
    const body = $("topVideoRows");
    if (!body) return;
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="4" class="empty">No qualified views yet. Views appear after a video has played for 10 seconds.</td></tr>';
      return;
    }
    body.innerHTML = rows.map((item) =>
      "<tr><td><strong>" + safe(item.title || "Untitled video") + "</strong></td>" +
      '<td><strong class="video-view-number">' + safe(Number(item.view_count || 0).toLocaleString("en-KE")) + "</strong></td>" +
      "<td>" + safe(Number(item.views_today || 0).toLocaleString("en-KE")) + "</td>" +
      "<td>" + safe(Number(item.views_last_7_days || 0).toLocaleString("en-KE")) + "</td></tr>"
    ).join("");
  }

  function renderRecentVideos(rows) {
    const body = $("recentVideoRows");
    if (!body) return;
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="6" class="empty">No videos have been added yet.</td></tr>';
      return;
    }
    body.innerHTML = rows.map((item) => {
      const source = item.source_platform === "youtube"
        ? "YouTube · " + (item.source_channel_name || "Creator import")
        : "Site upload";
      const isPending = item.is_published !== true && item.source_platform === "youtube" && item.file_type === "video/mp4";
      const status = item.is_published === true
        ? '<span class="video-status">Published</span>'
        : isPending
          ? '<span class="video-status pending">Awaiting review</span>'
          : '<span class="video-status unpublished">Unpublished</span>';
      return "<tr><td><strong>" + safe(item.title || "Untitled video") + "</strong></td>" +
        "<td>" + safe(source) + "</td><td>" + status + "</td>" +
        "<td>" + safe(Number(item.view_count || 0).toLocaleString("en-KE")) + "</td>" +
        "<td>" + safe(fileSize(item.file_size)) + "</td>" +
        "<td><small>" + safe(formatDate(item.created_at)) + "</small></td></tr>";
    }).join("");
  }


  function renderCandidatePromotionRows(rows) {
    const target = $("candidatePromotionRows");
    const items = Array.isArray(rows) ? rows : [];
    $("candidatePromotionSummary").textContent = items.length + " applicant advert" + (items.length === 1 ? "" : "s");
    if (!items.length) {
      target.innerHTML = '<tr><td colspan="6" class="empty">No applicant adverts have been submitted yet.</td></tr>';
      return;
    }
    target.innerHTML = items.map(item => {
      const verified = item.payment_status === "verified";
      const live = item.status === "live";
      const action = live
        ? '<button type="button" data-candidate-promotion-status="paused" data-candidate-promotion-id="' + safe(item.id) + '">Pause advert</button>'
        : (verified && item.status === "paused"
          ? '<button type="button" data-candidate-promotion-status="live" data-candidate-promotion-id="' + safe(item.id) + '">Resume advert</button>'
          : (item.payment_status === "pending" && item.status === "pending_payment"
            ? '<button type="button" data-candidate-promotion-approve="' + safe(item.id) + '">Approve &amp; publish</button><button type="button" data-candidate-promotion-status="rejected" data-candidate-promotion-id="' + safe(item.id) + '">Reject</button>'
            : (item.status !== "rejected" ? '<button type="button" data-candidate-promotion-status="rejected" data-candidate-promotion-id="' + safe(item.id) + '">Reject</button>' : "")));
      return '<tr><td><strong>' + safe(item.display_name || "Applicant") + '</strong><br><small>' + safe(item.role_sought || "") + '</small><br><small>' + safe(formatDate(item.created_at)) + '</small></td>' +
        '<td>' + safe((item.skills || []).join(", ")) + '<br><small>' + safe(item.location || "") + '</small></td>' +
        '<td><strong>' + safe(item.payment_code || "—") + '</strong><br><small>' + safe(item.payment_phone || "No payer phone") + '</small></td>' +
        '<td><span class="status ' + (verified ? "approved" : "pending") + '">' + (verified ? "Manually approved · KSh 500" : "Awaiting manual check") + '</span>' + (item.paid_at ? '<br><small>' + safe(formatDate(item.paid_at)) + '</small>' : "") + '</td>' +
        '<td><span class="status ' + (live ? "approved" : "pending") + '">' + (live ? "Live" : item.status === "pending_payment" ? "Awaiting review" : safe(item.status || "Pending")) + '</span>' + (item.admin_reviewed_at ? '<br><small>Reviewed ' + safe(formatDate(item.admin_reviewed_at)) + '</small>' : "") + '</td>' +
        '<td><div class="photo-admin-actions">' + action + '</div></td></tr>';
    }).join("");
  }

  async function loadCandidatePromotionsAdmin() {
    try {
      const data = await api("candidate-promotions-dashboard");
      $("candidatePromotionPaybill").value = data.settings?.paybill || "";
      $("candidatePromotionRows").innerHTML = "";
      renderCandidatePromotionRows(data.promotions || []);
      $("candidatePromotionPaybillMessage").textContent = data.settings?.paybill
        ? "Paybill configured · SASAPAY · 756756 · Account 357501 · KSh 500"
        : "Paybill not configured. Applicants must not send payment yet.";
    } catch (error) {
      $("candidatePromotionAdminMessage").textContent = "Could not load applicant adverts: " + error.message;
    }
  }

  async function loadDashboard() {
    if (!token || mustChangePassword || loading) return;
    loading = true;
    $("refreshButton").disabled = true;
    $("dashboardAlert").textContent = "";
    try {
      const data = await api("metrics");
      const m = data.metrics || {};
      $("activeVisitors").textContent = String(m.activeVisitors ?? 0);
      $("activeSignedInUsers").textContent = String(m.activeSignedInUsers ?? 0);
      $("totalVisitors").textContent = String(m.totalVisitors ?? 0);
      $("visitorsToday").textContent = String(m.visitorsToday ?? 0);
      $("totalApplications").textContent = String(m.totalApplications ?? 0);
      $("todayApplications").textContent = String(m.applicationsToday ?? 0) + " submitted today";
      $("totalAccounts").textContent = String(m.totalAccounts ?? 0);
      $("todayAccounts").textContent = String(m.accountsToday ?? 0) + " created today";
      $("pendingApplications").textContent = String(m.pendingApplications ?? 0);
      $("weekAccounts").textContent = String(m.accountsLast7Days ?? 0);
      $("videoTotal").textContent = String(m.totalVideos ?? 0);
      $("videoPublished").textContent = String(m.publishedVideos ?? 0);
      $("videoPendingReview").textContent = String(m.videosAwaitingReview ?? 0);
      $("videoComments").textContent = String(m.totalVideoComments ?? 0);
      $("videoCommentsNote").textContent = String(m.videoCommentsToday ?? 0) + " posted today";
      $("videoAddedThisWeek").textContent = String(m.videosLast7Days ?? 0);
      $("videoViewsTotal").textContent = Number(m.totalVideoViews ?? 0).toLocaleString("en-KE");
      $("videoViewsToday").textContent = Number(m.videoViewsToday ?? 0).toLocaleString("en-KE");
      $("videoViewsWeek").textContent = Number(m.videoViewsLast7Days ?? 0).toLocaleString("en-KE");
      renderTopVideoViews(data.topVideoViews || []);
      renderRecentVideos(data.recentVideos || []);
      renderApplications(data.recentApplications || []);
      renderAccounts(data.recentAccounts || []);
      renderActiveUsers(data.activeUsers || []);
      await loadCreatorVideoReview();
      await loadPhotoEarnAdmin();
      await loadCandidatePromotionsAdmin();
      $("lastRefresh").textContent = "Last updated: " + formatDate(data.refreshedAt);
    } catch (error) {
      $("dashboardAlert").textContent = "Dashboard data could not be loaded: " + error.message;
    } finally {
      loading = false;
      $("refreshButton").disabled = false;
    }
  }

  function startRefresh() {
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = setInterval(loadDashboard, 30000);
    if (!mustChangePassword) {
      loadDashboard();
    }
  }

  async function signIn(event) {
    event.preventDefault();
    $("signInButton").disabled = true;
    setMessage("authMessage", "");
    try {
      const formElement = event.currentTarget;
      const form = new FormData(formElement);
      const data = await api("login", {
        password: String(form.get("password") || "")
      }, false);
      token = data.token;
      mustChangePassword = data.mustChangePassword === true;
      sessionStorage.setItem("casualJobsAdminToken", token);
      sessionStorage.setItem("casualJobsAdminMustChange", mustChangePassword ? "true" : "false");
      formElement.reset();
      show("dashboard");
      $("securityRequirement").classList.toggle("hidden", !mustChangePassword);
      $("securityIntro").textContent = mustChangePassword
        ? "Replace the temporary password before you can access the admin workspace."
        : "Change your admin password at any time. Use a unique password with at least 12 characters.";
      setMessage("passwordMessage", mustChangePassword
        ? "Change your one-time password to unlock the dashboard."
        : "", false);
      navigateAdmin(mustChangePassword ? "security" : "overview");
      startRefresh();
    } catch (error) {
      setMessage("authMessage", error.message);
    } finally {
      $("signInButton").disabled = false;
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    const currentPassword = $("currentAdminPassword").value;
    const newPassword = $("newAdminPassword").value;
    const confirmation = $("confirmAdminPassword").value;
    if (newPassword.length < 12) {
      setMessage("passwordMessage", "Use at least 12 characters.");
      return;
    }
    if (newPassword !== confirmation) {
      setMessage("passwordMessage", "The new passwords do not match.");
      return;
    }
    $("changePasswordButton").disabled = true;
    setMessage("passwordMessage", "");
    const wasRequired = mustChangePassword;
    try {
      await api("change-password", { currentPassword, newPassword });
      mustChangePassword = false;
      sessionStorage.setItem("casualJobsAdminMustChange", "false");
      $("securityRequirement").classList.add("hidden");
      $("securityIntro").textContent = "Change your admin password at any time. Use a unique password with at least 12 characters.";
      $("changePasswordForm").reset();
      setMessage("passwordMessage", "Password changed successfully.", true);
      if (wasRequired) {
        $("dashboardAlert").textContent = "Your password has been updated. The admin workspace is now unlocked.";
        navigateAdmin("overview");
      } else {
        navigateAdmin("security");
      }
      if ($("temporaryPasswordNotice")) $("temporaryPasswordNotice").classList.add("hidden");
      startRefresh();
    } catch (error) {
      setMessage("passwordMessage", error.message);
    } finally {
      $("changePasswordButton").disabled = false;
    }
  }

  async function signOut() {
    try { await api("logout"); } catch (_) {}
    clearSession();
    $("signInForm").reset();
    setMessage("authMessage", "You have signed out.", true);
    show("login");
  }

  async function restoreSession() {
    token = sessionStorage.getItem("casualJobsAdminToken");
    if (!token) {
      show("login");
      return;
    }
    mustChangePassword = sessionStorage.getItem("casualJobsAdminMustChange") === "true";
    show("dashboard");
    $("securityRequirement").classList.toggle("hidden", !mustChangePassword);
    $("securityIntro").textContent = mustChangePassword
      ? "Replace the temporary password before you can access the admin workspace."
      : "Change your admin password at any time. Use a unique password with at least 12 characters.";
    navigateAdmin(mustChangePassword ? "security" : "overview");
    if (mustChangePassword) {
      setMessage("passwordMessage", "Change your one-time password to unlock the dashboard.");
      return;
    }
    await loadDashboard();
    startRefresh();
  }

  async function init() {
    // Keep the private admin page functional even if the shared config.js
    // asset is delayed or omitted by a cached static deployment. This is a
    // publishable browser key only; privileged credentials stay server-side.
    config = window.WORKWELL_CONFIG || {
      SUPABASE_URL: "https://alsdctyhfabyuuiephlh.supabase.co",
      SUPABASE_ANON_KEY: "sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI"
    };
    if (!config.SUPABASE_URL || !config.SUPABASE_ANON_KEY) {
      setMessage("authMessage", "Admin sign-in could not be configured. Reload the page and try again.");
      show("login");
      return;
    }
    $("signInForm").addEventListener("submit", signIn);
    $("changePasswordForm").addEventListener("submit", changePassword);
    $("refreshButton").addEventListener("click", loadDashboard);
    $("adminNavigation").addEventListener("click", (event) => {
      const button = event.target.closest("[data-admin-view]");
      if (button && !button.disabled) navigateAdmin(button.dataset.adminView);
    });
    $("overviewView").addEventListener("click", (event) => {
      const button = event.target.closest("[data-admin-view]");
      if (button) navigateAdmin(button.dataset.adminView);
    });
    $("candidatePromotionPaybillForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      const button = event.currentTarget.querySelector("button[type='submit']");
      button.disabled = true;
      $("candidatePromotionPaybillMessage").textContent = "Saving…";
      try {
        const result = await api("candidate-promotions-set-paybill", { paybill: $("candidatePromotionPaybill").value.trim() });
        $("candidatePromotionPaybillMessage").textContent = "Paybill saved. Account reference TALENT · KSh 500.";
        $("candidatePromotionPaybillMessage").style.color = "#2f754a";
        await loadCandidatePromotionsAdmin();
      } catch (error) {
        $("candidatePromotionPaybillMessage").textContent = error.message || "Could not save Paybill.";
        $("candidatePromotionPaybillMessage").style.color = "";
      } finally { button.disabled = false; }
    });
    $("candidatePromotionRows").addEventListener("click", async (event) => {
      const approveButton = event.target.closest("[data-candidate-promotion-approve]");
      if (approveButton) {
        approveButton.disabled = true;
        $("candidatePromotionAdminMessage").textContent = "Publishing after manual M-Pesa verification…";
        try {
          await api("candidate-promotions-approve-payment", {
            promotionId: approveButton.dataset.candidatePromotionApprove,
            reviewNote: "M-Pesa payment manually checked and approved by administrator."
          });
          $("candidatePromotionAdminMessage").textContent = "Payment approved. Applicant advert is now live across the talent placements.";
          await loadCandidatePromotionsAdmin();
        } catch (error) {
          $("candidatePromotionAdminMessage").textContent = error.message || "Could not approve applicant payment.";
          approveButton.disabled = false;
        }
        return;
      }
      const button = event.target.closest("[data-candidate-promotion-status]");
      if (!button) return;
      button.disabled = true;
      $("candidatePromotionAdminMessage").textContent = "Updating applicant advert…";
      try {
        await api("candidate-promotions-set-status", {
          promotionId: button.dataset.candidatePromotionId,
          status: button.dataset.candidatePromotionStatus
        });
        $("candidatePromotionAdminMessage").textContent = "Applicant advert status updated.";
        await loadCandidatePromotionsAdmin();
      } catch (error) {
        $("candidatePromotionAdminMessage").textContent = error.message || "Could not update applicant advert.";
        button.disabled = false;
      }
    });
    $("photoFundingForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      const button = event.currentTarget.querySelector("button[type='submit']");
      button.disabled = true;
      $("photoEarnMessage").textContent = "";
      try {
        await photoAdminApi("add-funding", {
          amountKes: Number($("photoFundingAmount").value),
          reference: $("photoFundingReference").value.trim()
        });
        event.currentTarget.reset();
        $("photoEarnMessage").textContent = "Funding recorded. Rewards remain off until you enable them.";
        await loadPhotoEarnAdmin();
      } catch (error) { $("photoEarnMessage").textContent = error.message; }
      finally { button.disabled = false; }
    });
    $("photoRewardsToggle").addEventListener("click", async () => {
      const enabled = $("photoRewardsToggle").dataset.enabled !== "true";
      $("photoRewardsToggle").disabled = true;
      $("photoEarnMessage").textContent = "";
      try {
        await photoAdminApi("toggle-rewards", { enabled });
        $("photoEarnMessage").textContent = enabled ? "Creator rewards are now enabled." : "Creator rewards have been paused.";
        await loadPhotoEarnAdmin();
      } catch (error) { $("photoEarnMessage").textContent = error.message; }
      finally { $("photoRewardsToggle").disabled = false; }
    });
    $("photoPendingRows").addEventListener("click", async (event) => {
      const button = event.target.closest("[data-photo-status]");
      if (!button) return;
      const id = button.dataset.photoId, status = button.dataset.photoStatus;
      const note = document.querySelector("[data-photo-note='" + id + "']")?.value || "";
      if (status === "rejected" && !note.trim()) { $("photoEarnMessage").textContent = "Add a reason before rejecting a photo."; return; }
      button.disabled = true;
      try {
        await photoAdminApi("moderate-photo", { photoId: id, status, note });
        $("photoEarnMessage").textContent = status === "approved" ? "Photo approved and published." : "Photo rejected.";
        await loadPhotoEarnAdmin();
      } catch (error) { $("photoEarnMessage").textContent = error.message; button.disabled = false; }
    });
    $("creatorVideoPendingRows").addEventListener("click", async (event) => {
      const button = event.target.closest("[data-video-status]");
      if (!button) return;
      const id = button.dataset.videoId, status = button.dataset.videoStatus;
      const note = document.querySelector("[data-video-note='" + id + "']")?.value || "";
      if (status === "rejected" && !note.trim()) { $("photoEarnMessage").textContent = "Add a reason before rejecting a video."; return; }
      button.disabled = true;
      try {
        await photoAdminApi("moderate-video", { videoId: id, status, note });
        $("photoEarnMessage").textContent = status === "approved" ? "Creator video approved and published." : "Creator video rejected.";
        await loadPhotoEarnAdmin();
      } catch (error) { $("photoEarnMessage").textContent = error.message; button.disabled = false; }
    });
    $("photoPayoutRows").addEventListener("click", async (event) => {
      const button = event.target.closest("[data-payout-status]");
      if (!button) return;
      const id = button.dataset.payoutId, status = button.dataset.payoutStatus;
      const reference = document.querySelector("[data-payout-reference='" + id + "']")?.value || "";
      const note = document.querySelector("[data-payout-note='" + id + "']")?.value || "";
      if (status === "paid" && !reference.trim()) { $("photoEarnMessage").textContent = "Enter the M-Pesa transaction reference after sending payment."; return; }
      button.disabled = true;
      try {
        await photoAdminApi("finish-payout", { payoutId: id, status, reference, note });
        $("photoEarnMessage").textContent = "Withdrawal request updated.";
        await loadPhotoEarnAdmin();
      } catch (error) { $("photoEarnMessage").textContent = error.message; button.disabled = false; }
    });
    $("creatorVideoReviewRows").addEventListener("click", (event) => {
      const button = event.target.closest("[data-publish-learning-video]");
      if (button) publishCreatorVideo(button.dataset.publishLearningVideo, button);
    });
    $("recentApplications").addEventListener("click", (event) => {
      const button = event.target.closest("[data-view-application]");
      if (button) viewApplication(button.dataset.viewApplication);
    });
    $("applicationDetailContent").addEventListener("click", (event) => {
      const button = event.target.closest("[data-application-status]");
      if (button) setApplicationStatus(button.dataset.applicationStatus);
    });
    $("closeApplicationDetail").addEventListener("click", closeApplicationDetail);
    $("applicationDetailModal").addEventListener("click", (event) => {
      if (event.target === $("applicationDetailModal")) closeApplicationDetail();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !$("applicationDetailModal").classList.contains("hidden")) closeApplicationDetail();
    });
    $("signOutButton").addEventListener("click", signOut);
    $("deniedSignOut").addEventListener("click", signOut);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        loadDashboard();
      }
    });
    await restoreSession();
  }

  init();
})();
