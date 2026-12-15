(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  let token = null;
  let mustChangePassword = false;
  let refreshTimer = null;
  let loading = false;
  let config = null;
  let activeApplicationId = null;
  let featuredVideo = null;
  let featuredVideoUploading = false;
  let featuredThumbnailAutoAttemptedUrl = null;
  let learningVideoUploading = false;

  function show(view) {
    $("loginPanel").classList.toggle("hidden", view !== "login");
    $("deniedPanel").classList.toggle("hidden", view !== "denied");
    $("dashboardPanel").classList.toggle("hidden", view !== "dashboard");
    $("signOutButton").classList.toggle("hidden", view !== "dashboard");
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

    const functionName = (action.startsWith("featured-video-") || action.startsWith("learning-video-") || action.startsWith("youtube-")) ? "featured-video-r2" : "admin-console";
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


  function humanFileSize(bytes) {
    const value = Number(bytes || 0);
    return value < 1024 * 1024
      ? Math.max(1, Math.round(value / 1024)) + " KB"
      : (value / 1024 / 1024).toFixed(1) + " MB";
  }

  function setFeaturedVideoStatus(message, success = false) {
    const node = $("featuredVideoStatus");
    if (!node) return;
    node.textContent = message || "";
    node.style.color = success ? "#2f754a" : "";
  }

  function renderFeaturedVideo(video) {
    featuredVideo = video || null;
    const current = $("featuredVideoCurrent");
    const file = $("featuredVideoFile");
    const title = $("featuredVideoTitle");
    const preview = $("featuredVideoPreview");
    const toggle = $("toggleFeaturedVideoButton");
    if (!current || !file || !title || !preview || !toggle) return;

    if (!featuredVideo) {
      current.classList.add("hidden");
      title.value = "The EASIEST Ways to Make Money With AI in 2027";
      preview.pause();
      preview.removeAttribute("src");
      preview.load();
      toggle.disabled = true;
      return;
    }

    title.value = featuredVideo.title || title.value;
    current.classList.remove("hidden");
    $("generateFeaturedThumbnailButton").textContent = featuredVideo.thumbnailUrl
      ? "Change thumbnail using current frame" : "Use current video frame as thumbnail";
    setMessage("featuredVideoThumbnailStatus", featuredVideo.thumbnailUrl
      ? "A real video-frame thumbnail is saved." : "No frame thumbnail saved yet.");
    $("featuredVideoCurrentTitle").textContent = featuredVideo.title || "Featured video";
    $("featuredVideoCurrentState").textContent = featuredVideo.isActive ? "Published on website" : "Hidden from website";
    $("featuredVideoCurrentState").style.background = featuredVideo.isActive ? "#edf5e8" : "#fff4da";
    $("featuredVideoCurrentState").style.color = featuredVideo.isActive ? "#355d37" : "#8a671c";
    preview.preload = "metadata";
    if (preview.src !== featuredVideo.videoUrl) preview.src = featuredVideo.videoUrl;
    if (!featuredVideo.thumbnailUrl) void autoSaveFeaturedThumbnail(featuredVideo.videoUrl);
    toggle.textContent = featuredVideo.isActive ? "Hide from website" : "Show on website";
    toggle.disabled = false;
  }

  async function loadFeaturedVideo() {
    if (!token || mustChangePassword) return;
    setFeaturedVideoStatus("Loading featured video settings…");
    try {
      const data = await api("featured-video-details");
      renderFeaturedVideo(data.video || null);
      setFeaturedVideoStatus(data.video
        ? (data.video.isActive ? "The featured video is live on the homepage." : "A video is saved but currently hidden.")
        : "No featured video has been uploaded yet.", true);
    } catch (error) {
      setFeaturedVideoStatus("Video settings could not be loaded: " + error.message);
    }
  }

  function uploadPart(url, blob, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", url, true);
      xhr.upload.addEventListener("progress", (event) => {
        if (event.lengthComputable) onProgress(event.loaded);
      });
      xhr.onload = () => {
        if (xhr.status < 200 || xhr.status >= 300) {
          reject(new Error("R2 rejected a video part (HTTP " + xhr.status + ")."));
          return;
        }
        const etag = xhr.getResponseHeader("ETag");
        if (!etag) {
          reject(new Error("R2 did not expose the ETag. Add ETag to the bucket CORS ExposeHeaders setting."));
          return;
        }
        resolve(etag);
      };
      xhr.onerror = () => reject(new Error("Network error while uploading a video part to R2."));
      xhr.onabort = () => reject(new Error("The video upload was interrupted."));
      xhr.send(blob);
    });
  }

  async function createVideoThumbnailDataUrl(file) {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = url;

    const waitFor = (target, eventName, timeoutMs = 15000) => new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        cleanup();
        reject(new Error("The selected video did not load a thumbnail frame."));
      }, timeoutMs);
      const onReady = () => { cleanup(); resolve(); };
      const onError = () => { cleanup(); reject(new Error("The selected video could not be decoded for its thumbnail.")); };
      function cleanup() {
        window.clearTimeout(timer);
        target.removeEventListener(eventName, onReady);
        target.removeEventListener("error", onError);
      }
      target.addEventListener(eventName, onReady, { once: true });
      target.addEventListener("error", onError, { once: true });
    });

    try {
      const metadata = waitFor(video, "loadedmetadata");
      video.load();
      await metadata;
      const frameReady = video.readyState >= 2 ? Promise.resolve() : waitFor(video, "loadeddata");
      await frameReady;

      if (Number.isFinite(video.duration) && video.duration > 0) {
        const targetTime = Math.min(2, Math.max(0.4, video.duration * 0.06));
        if (Math.abs(video.currentTime - targetTime) > 0.1) {
          const seeked = waitFor(video, "seeked");
          video.currentTime = targetTime;
          await seeked;
        }
      }

      const width = video.videoWidth || 1280;
      const height = video.videoHeight || 720;
      const scale = Math.min(1, 1280 / width, 720 / height);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Your browser could not create the video thumbnail.");
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", 0.82);
    } finally {
      video.pause();
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
    }
  }

  async function createRemoteVideoThumbnailDataUrl(videoUrl) {
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const waitFor = (eventName, timeoutMs = 18000) => new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        cleanup();
        reject(new Error("The saved video did not provide a thumbnail frame."));
      }, timeoutMs);
      const onReady = () => { cleanup(); resolve(); };
      const onError = () => { cleanup(); reject(new Error("The saved video host did not allow thumbnail extraction.")); };
      function cleanup() {
        window.clearTimeout(timer);
        video.removeEventListener(eventName, onReady);
        video.removeEventListener("error", onError);
      }
      video.addEventListener(eventName, onReady, { once: true });
      video.addEventListener("error", onError, { once: true });
    });
    try {
      const metadata = waitFor("loadedmetadata");
      video.src = videoUrl;
      video.load();
      await metadata;
      if (video.readyState < 2) await waitFor("loadeddata");
      if (Number.isFinite(video.duration) && video.duration > 0) {
        const frameTime = Math.min(2, Math.max(0.4, video.duration * 0.06));
        const seeked = waitFor("seeked");
        video.currentTime = frameTime;
        await seeked;
      }
      const width = video.videoWidth || 1280;
      const height = video.videoHeight || 720;
      const scale = Math.min(1, 1280 / width, 720 / height);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("The thumbnail canvas is unavailable.");
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", 0.82);
    } finally {
      video.pause();
      video.removeAttribute("src");
      video.load();
    }
  }

  async function autoSaveFeaturedThumbnail(videoUrl) {
    if (!videoUrl || featuredThumbnailAutoAttemptedUrl === videoUrl) return;
    featuredThumbnailAutoAttemptedUrl = videoUrl;
    try {
      const thumbnailDataUrl = await createRemoteVideoThumbnailDataUrl(videoUrl);
      const result = await api("featured-video-thumbnail-save", { thumbnailDataUrl });
      if (featuredVideo && featuredVideo.videoUrl === videoUrl) {
        featuredVideo.thumbnailUrl = result.thumbnailUrl || null;
      }
      setMessage("featuredVideoThumbnailStatus", "A real frame from the saved video has been generated and saved.", true);
      $("generateFeaturedThumbnailButton").textContent = "Change thumbnail using current frame";
    } catch (error) {
      setMessage("featuredVideoThumbnailStatus",
        "Automatic frame capture was blocked by the video host. You can still choose a frame in the preview or upload the original file again.");
    }
  }

  async function saveFeaturedPreviewFrame() {
    const preview = $("featuredVideoPreview");
    const button = $("generateFeaturedThumbnailButton");
    if (!featuredVideo || !preview || !preview.videoWidth || !preview.videoHeight) {
      setMessage("featuredVideoThumbnailStatus", "Play or seek the preview to a visible frame, then try again.");
      return;
    }
    button.disabled = true;
    setMessage("featuredVideoThumbnailStatus", "Saving the selected video frame…");
    try {
      const canvas = document.createElement("canvas");
      const width = preview.videoWidth;
      const height = preview.videoHeight;
      const scale = Math.min(1, 1280 / width, 720 / height);
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Your browser could not capture this video frame.");
      context.drawImage(preview, 0, 0, canvas.width, canvas.height);
      const thumbnailDataUrl = canvas.toDataURL("image/jpeg", 0.82);
      const data = await api("featured-video-thumbnail-save", { thumbnailDataUrl });
      featuredVideo.thumbnailUrl = data.thumbnailUrl || null;
      setMessage("featuredVideoThumbnailStatus", "Real video-frame thumbnail saved.", true);
    } catch (error) {
      setMessage("featuredVideoThumbnailStatus",
        error?.name === "SecurityError"
          ? "Your browser blocked frame capture from the video host. Re-select the original video and upload it once to generate its thumbnail."
          : (error?.message || "The thumbnail could not be saved."));
    } finally {
      button.disabled = false;
    }
  }

  async function uploadFeaturedVideo(event) {
    event.preventDefault();
    if (featuredVideoUploading) return;
    const title = String($("featuredVideoTitle").value || "").trim();
    const file = $("featuredVideoFile").files?.[0];
    const allowedTypes = ["video/mp4", "video/webm", "video/quicktime"];
    if (title.length < 3 || title.length > 140) {
      setFeaturedVideoStatus("Enter a title between 3 and 140 characters.");
      return;
    }
    if (!file) {
      setFeaturedVideoStatus("Choose a video file to upload.");
      return;
    }
    if (!allowedTypes.includes(file.type)) {
      setFeaturedVideoStatus("Choose an MP4, WebM or MOV video.");
      return;
    }

    featuredVideoUploading = true;
    const button = $("featuredVideoUploadButton");
    const progressWrap = $("featuredVideoProgressWrap");
    const progress = $("featuredVideoProgress");
    const progressLabel = $("featuredVideoProgressLabel");
    let multipart = null;
    button.disabled = true;
    progressWrap.classList.remove("hidden");
    progress.style.width = "0%";
    progressLabel.textContent = "0%";
    setFeaturedVideoStatus("Preparing a secure Cloudflare R2 upload…");

    try {
      setFeaturedVideoStatus("Extracting a real frame from the selected video…");
      let thumbnailDataUrl = null;
      try {
        thumbnailDataUrl = await createVideoThumbnailDataUrl(file);
      } catch (thumbnailError) {
        setMessage("featuredVideoThumbnailStatus", thumbnailError.message || "A thumbnail could not be extracted.");
      }

      multipart = await api("featured-video-multipart-create", {
        title, fileType: file.type, fileSize: file.size
      });
      const partCount = Number(multipart.partCount);
      const partSize = Number(multipart.partSize);
      if (!multipart.path || !multipart.uploadId || !Number.isInteger(partCount) || partCount < 1 || !partSize) {
        throw new Error("R2 did not return valid multipart upload details.");
      }

      const loaded = new Array(partCount).fill(0);
      const completed = new Array(partCount);
      let next = 0;

      function refreshProgress() {
        const sent = loaded.reduce((sum, value) => sum + value, 0);
        const pct = Math.min(100, Math.round(sent / file.size * 100));
        progress.style.width = pct + "%";
        progressLabel.textContent = pct + "%";
        setFeaturedVideoStatus("Uploading directly to R2 · " + humanFileSize(sent) + " of " + humanFileSize(file.size));
      }

      async function uploadOne(index) {
        const offset = index * partSize;
        const chunk = file.slice(offset, Math.min(file.size, offset + partSize), file.type);
        let lastError = null;
        for (let attempt = 0; attempt < 4; attempt++) {
          try {
            loaded[index] = 0;
            const signed = await api("featured-video-part-url", {
              path: multipart.path, uploadId: multipart.uploadId, partNumber: index + 1
            });
            const etag = await uploadPart(signed.uploadUrl, chunk, (bytes) => {
              loaded[index] = Math.min(bytes, chunk.size);
              refreshProgress();
            });
            loaded[index] = chunk.size;
            completed[index] = { PartNumber: index + 1, ETag: etag };
            refreshProgress();
            return;
          } catch (error) {
            lastError = error;
            loaded[index] = 0;
            refreshProgress();
            if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, [1500, 3500, 7000][attempt]));
          }
        }
        throw lastError || new Error("A video part could not be uploaded.");
      }

      async function worker() {
        while (true) {
          const index = next++;
          if (index >= partCount) return;
          await uploadOne(index);
        }
      }

      setFeaturedVideoStatus("Uploading " + file.name + " (" + humanFileSize(file.size) + ") to R2…");
      await Promise.all(Array.from({ length: Math.min(3, partCount) }, () => worker()));
      setFeaturedVideoStatus("Upload complete. Verifying and publishing…");

      await api("featured-video-multipart-complete", {
        title, fileType: file.type, fileSize: file.size,
        path: multipart.path, uploadId: multipart.uploadId,
        partSize, parts: completed, thumbnailDataUrl
      });

      $("featuredVideoForm").reset();
      $("featuredVideoTitle").value = title;
      await loadFeaturedVideo();
      setFeaturedVideoStatus("Video uploaded to R2 and published. The homepage banner is now live.", true);
    } catch (error) {
      if (multipart?.uploadId && multipart?.path) {
        await api("featured-video-multipart-abort", {
          path: multipart.path, uploadId: multipart.uploadId
        }).catch(() => {});
      }
      setFeaturedVideoStatus("Upload failed: " + (error?.message || "Unknown error"));
    } finally {
      featuredVideoUploading = false;
      button.disabled = false;
      progressWrap.classList.add("hidden");
    }
  }

  async function toggleFeaturedVideo() {
    if (!featuredVideo) return;
    const button = $("toggleFeaturedVideoButton");
    button.disabled = true;
    setFeaturedVideoStatus("Updating homepage video…");
    try {
      const data = await api("featured-video-set-active", { active: !featuredVideo.isActive });
      renderFeaturedVideo(data.video || null);
      setFeaturedVideoStatus(data.video?.isActive
        ? "The video is now visible on the homepage."
        : "The video is hidden from the homepage.", true);
    } catch (error) {
      setFeaturedVideoStatus("Could not update the video: " + error.message);
    } finally {
      button.disabled = false;
    }
  }


  function setLearningVideoStatus(message, success = false) {
    setMessage("learningVideoStatus", message, success);
  }

  function renderLearningVideos(rows) {
    const list = $("learningVideoList");
    if (!list) return;
    if (!rows.length) {
      list.innerHTML = '<div class="empty">No AI learning videos yet. Upload your first lesson above.</div>';
      return;
    }
    list.innerHTML = rows.map((video) => {
      const published = video.isPublished === true;
      return `<article class="learning-video-item">
        <div><strong>${safe(video.title)}</strong><small>${safe(video.category)} · ${safe(formatDate(video.createdAt))} · ${video.sourcePlatform === "youtube" ? "YouTube · " + safe(video.sourceChannelName || "Original video") : humanFileSize(Number(video.fileSize || 0))}</small></div>
        <span class="status ${published ? "" : "pending"}">${published ? "Published" : "Hidden"}</span>
        <div class="learning-video-item-actions">
          <button class="learning-video-action toggle" type="button" data-learning-action="toggle" data-id="${safe(video.id)}" data-published="${published}">${published ? "Hide" : "Publish"}</button>
          <button class="learning-video-action delete" type="button" data-learning-action="delete" data-id="${safe(video.id)}">Delete</button>
        </div>
      </article>`;
    }).join("");
  }

  async function loadLearningVideos() {
    if (!token || mustChangePassword) return;
    try {
      const data = await api("learning-video-list");
      const rows = Array.isArray(data.videos) ? data.videos : [];
      renderLearningVideos(rows);
      setLearningVideoStatus(rows.length + (rows.length === 1 ? " video in the AI library." : " videos in the AI library."), true);
    } catch (error) {
      $("learningVideoList").innerHTML = '<div class="empty">The video library could not be loaded.</div>';
      setLearningVideoStatus("Could not load the AI video library: " + error.message);
    }
  }

  function setYoutubeChannelStatus(message, success = false) {
    setMessage("youtubeChannelStatus", message, success);
  }

  function renderYoutubeChannels(rows) {
    const list = $("youtubeChannelList");
    if (!list) return;
    if (!rows.length) {
      list.innerHTML = '<div class="empty">No creator channels added yet.</div>';
    } else {
      list.innerHTML = rows.map((channel) => {
        const active = channel.is_active === true;
        const complete = channel.initial_import_complete === true;
        const label = channel.channel_name || channel.channel_url;
        const state = !active ? "Paused" : complete ? "Monitoring daily" : "Waiting for first scan";
        const stateClass = !active ? "pending" : complete ? "" : "pending";
        const lastChecked = channel.last_checked_at ? " · Last checked " + safe(formatDate(channel.last_checked_at)) : "";
        const error = channel.last_error ? '<small style="display:block;color:#a33;margin-top:4px">' + safe(channel.last_error) + '</small>' : "";
        return `<article class="learning-video-item" style="align-items:flex-start">
          <div style="min-width:0;flex:1"><strong>${safe(label)}</strong><small>${safe(channel.category)} · ${safe(state)}${lastChecked}</small>${error}</div>
          <span class="status ${stateClass}">${safe(state)}</span>
          <div class="learning-video-item-actions">
            <button class="learning-video-action toggle" type="button" data-youtube-action="toggle" data-id="${safe(channel.id)}" data-active="${active}">${active ? "Pause" : "Resume"}</button>
            <button class="learning-video-action delete" type="button" data-youtube-action="delete" data-id="${safe(channel.id)}">Remove</button>
          </div>
        </article>`;
      }).join("");
    }
    const addButton = $("youtubeChannelAddButton");
    if (addButton) {
      addButton.disabled = rows.length >= 3;
      addButton.textContent = rows.length >= 3 ? "Three channels added" : "Add creator channel";
    }
  }

  async function loadYoutubeChannels() {
    if (!token || mustChangePassword) return;
    try {
      const data = await api("youtube-channel-list");
      const rows = Array.isArray(data.channels) ? data.channels : [];
      renderYoutubeChannels(rows);
      setYoutubeChannelStatus(rows.length + " of 3 creator channels registered.", true);
    } catch (error) {
      $("youtubeChannelList").innerHTML = '<div class="empty">Creator channels could not be loaded.</div>';
      setYoutubeChannelStatus("Could not load creator channels: " + error.message);
    }
  }

  async function addYoutubeChannel(event) {
    event.preventDefault();
    const button = $("youtubeChannelAddButton");
    const channelUrl = String($("youtubeChannelUrl").value || "").trim();
    const category = String($("youtubeChannelCategory").value || "").trim();
    if (!/^https:\/\/(www\.)?(youtube\.com|m\.youtube\.com)\//i.test(channelUrl)) {
      setYoutubeChannelStatus("Enter the full YouTube channel URL, not an individual video link.");
      return;
    }
    button.disabled = true;
    setYoutubeChannelStatus("Saving creator channel…");
    try {
      await api("youtube-channel-add", { channelUrl, category });
      $("youtubeChannelForm").reset();
      $("youtubeChannelCategory").value = "AI Side Hustles";
      await loadYoutubeChannels();
      setYoutubeChannelStatus("Channel added. Its latest 10 videos will be imported on the next GitHub scan.", true);
    } catch (error) {
      setYoutubeChannelStatus("Could not add channel: " + error.message);
    } finally {
      const atLimit = $("youtubeChannelList").querySelectorAll("article.learning-video-item").length >= 3;
      button.disabled = atLimit;
      button.textContent = atLimit ? "Three channels added" : "Add creator channel";
    }
  }

  async function handleYoutubeChannelAction(event) {
    const button = event.target.closest("[data-youtube-action]");
    if (!button) return;
    const id = button.dataset.id;
    const action = button.dataset.youtubeAction;
    button.disabled = true;
    try {
      if (action === "delete") {
        if (!window.confirm("Remove this creator channel from daily monitoring? Videos already imported will remain in your AI library.")) return;
        await api("youtube-channel-delete", { id });
        setYoutubeChannelStatus("Creator channel removed. Existing imported videos were kept.", true);
      } else if (action === "toggle") {
        const isActive = button.dataset.active === "true";
        await api("youtube-channel-set-active", { id, isActive: !isActive });
        setYoutubeChannelStatus(!isActive ? "Daily monitoring resumed." : "Daily monitoring paused.", true);
      }
      await loadYoutubeChannels();
    } catch (error) {
      setYoutubeChannelStatus("Could not update creator channel: " + error.message);
    } finally {
      button.disabled = false;
    }
  }

  async function addYoutubeLearningVideo(event) {
    event.preventDefault();
    const button=$("learningYoutubeVideoButton"),videoUrl=String($("learningYoutubeVideoUrl").value||"").trim();
    const category=String($("learningYoutubeVideoCategory").value||"").trim(),description=String($("learningYoutubeVideoDescription").value||"").trim();
    button.disabled=true;setMessage("learningYoutubeVideoStatus","Checking the video and fetching its original thumbnail…");
    try{const result=await api("learning-video-youtube-add",{videoUrl,category,description});$("learningYoutubeVideoForm").reset();$("learningYoutubeVideoCategory").value="AI Side Hustles";await loadLearningVideos();setMessage("learningYoutubeVideoStatus","Added: "+(result.video?.title||"YouTube video")+". Its own thumbnail is now in the library.",true);}
    catch(error){setMessage("learningYoutubeVideoStatus","Could not add YouTube video: "+error.message);}finally{button.disabled=false;}
  }

  async function uploadLearningVideo(event) {
    event.preventDefault();
    if (learningVideoUploading) return;
    const title = String($("learningVideoTitle").value || "").trim();
    const description = String($("learningVideoDescription").value || "").trim();
    const category = String($("learningVideoCategory").value || "").trim();
    const file = $("learningVideoFile").files?.[0];
    const allowedTypes = ["video/mp4", "video/webm", "video/quicktime"];
    if (title.length < 3 || title.length > 140) {
      setLearningVideoStatus("Enter a title between 3 and 140 characters.");
      return;
    }
    if (description.length > 4000) {
      setLearningVideoStatus("Keep the description under 4,000 characters.");
      return;
    }
    if (!file) {
      setLearningVideoStatus("Choose a video file to upload.");
      return;
    }
    if (!allowedTypes.includes(file.type)) {
      setLearningVideoStatus("Choose an MP4, WebM or MOV video.");
      return;
    }

    learningVideoUploading = true;
    const button = $("learningVideoUploadButton");
    const progressWrap = $("learningVideoProgressWrap");
    const progress = $("learningVideoProgress");
    const progressLabel = $("learningVideoProgressLabel");
    let multipart = null;
    button.disabled = true;
    progressWrap.classList.remove("hidden");
    progress.style.width = "0%";
    progressLabel.textContent = "0%";
    setLearningVideoStatus("Preparing a secure Cloudflare R2 upload…");

    try {
      multipart = await api("learning-video-multipart-create", {
        title, description, category, fileType: file.type, fileSize: file.size
      });
      const partCount = Number(multipart.partCount);
      const partSize = Number(multipart.partSize);
      if (!multipart.path || !multipart.uploadId || !Number.isInteger(partCount) || partCount < 1 || !partSize) {
        throw new Error("R2 did not return valid multipart upload details.");
      }

      const loaded = new Array(partCount).fill(0);
      const completed = new Array(partCount);
      let next = 0;

      function refreshProgress() {
        const sent = loaded.reduce((sum, value) => sum + value, 0);
        const pct = Math.min(100, Math.round(sent / file.size * 100));
        progress.style.width = pct + "%";
        progressLabel.textContent = pct + "%";
        setLearningVideoStatus("Uploading directly to R2 · " + humanFileSize(sent) + " of " + humanFileSize(file.size));
      }

      async function uploadOne(index) {
        const offset = index * partSize;
        const chunk = file.slice(offset, Math.min(file.size, offset + partSize), file.type);
        let lastError = null;
        for (let attempt = 0; attempt < 4; attempt++) {
          try {
            loaded[index] = 0;
            const signed = await api("learning-video-part-url", {
              path: multipart.path, uploadId: multipart.uploadId, partNumber: index + 1
            });
            const etag = await uploadPart(signed.uploadUrl, chunk, (bytes) => {
              loaded[index] = Math.min(bytes, chunk.size);
              refreshProgress();
            });
            loaded[index] = chunk.size;
            completed[index] = { PartNumber: index + 1, ETag: etag };
            refreshProgress();
            return;
          } catch (error) {
            lastError = error;
            loaded[index] = 0;
            refreshProgress();
            if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, [1500, 3500, 7000][attempt]));
          }
        }
        throw lastError || new Error("A video part could not be uploaded.");
      }

      async function worker() {
        while (true) {
          const index = next++;
          if (index >= partCount) return;
          await uploadOne(index);
        }
      }

      setLearningVideoStatus("Uploading " + file.name + " (" + humanFileSize(file.size) + ") to R2…");
      await Promise.all(Array.from({ length: Math.min(3, partCount) }, () => worker()));
      setLearningVideoStatus("Upload complete. Verifying and publishing to the AI video library…");
      await api("learning-video-multipart-complete", {
        title, description, category, fileType: file.type, fileSize: file.size,
        path: multipart.path, uploadId: multipart.uploadId, partSize, parts: completed
      });

      $("learningVideoForm").reset();
      await loadLearningVideos();
      setLearningVideoStatus("Video uploaded to R2 and published on the AI Videos page.", true);
    } catch (error) {
      if (multipart?.uploadId && multipart?.path) {
        await api("learning-video-multipart-abort", {
          path: multipart.path, uploadId: multipart.uploadId
        }).catch(() => {});
      }
      setLearningVideoStatus("Upload failed: " + (error?.message || "Unknown error"));
    } finally {
      learningVideoUploading = false;
      button.disabled = false;
      progressWrap.classList.add("hidden");
    }
  }

  async function handleLearningVideoAction(event) {
    const button = event.target.closest("[data-learning-action]");
    if (!button) return;
    const id = button.dataset.id;
    const action = button.dataset.learningAction;
    button.disabled = true;
    try {
      if (action === "delete") {
        if (!window.confirm("Delete this video from the AI Videos library? This cannot be undone.")) return;
        await api("learning-video-delete", { id });
        setLearningVideoStatus("Video deleted from the AI library.", true);
      } else if (action === "toggle") {
        const isPublished = button.dataset.published === "true";
        await api("learning-video-set-published", { id, isPublished: !isPublished });
        setLearningVideoStatus(!isPublished ? "Video published on the AI Videos page." : "Video hidden from the AI Videos page.", true);
      }
      await loadLearningVideos();
    } catch (error) {
      setLearningVideoStatus("Could not update the video: " + error.message);
    } finally {
      button.disabled = false;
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
      renderApplications(data.recentApplications || []);
      renderAccounts(data.recentAccounts || []);
      renderActiveUsers(data.activeUsers || []);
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
      loadFeaturedVideo();
      loadLearningVideos();
      loadYoutubeChannels();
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
      $("passwordPanel").classList.toggle("hidden", false);
      setMessage("passwordMessage", mustChangePassword
        ? "This is your one-time password. Replace it now to unlock the dashboard."
        : "You can change your admin password here at any time.", mustChangePassword);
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
    try {
      await api("change-password", { currentPassword, newPassword });
      mustChangePassword = false;
      sessionStorage.setItem("casualJobsAdminMustChange", "false");
      $("changePasswordForm").reset();
      setMessage("passwordMessage", "Password changed. Your admin dashboard is unlocked.", true);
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
    $("passwordPanel").classList.remove("hidden");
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
    $("featuredVideoForm").addEventListener("submit", uploadFeaturedVideo);
    $("toggleFeaturedVideoButton").addEventListener("click", toggleFeaturedVideo);
    $("generateFeaturedThumbnailButton").addEventListener("click", saveFeaturedPreviewFrame);
    $("learningYoutubeVideoForm").addEventListener("submit", addYoutubeLearningVideo);
    $("learningVideoForm").addEventListener("submit", uploadLearningVideo);
    $("learningVideoList").addEventListener("click", handleLearningVideoAction);
    $("youtubeChannelForm").addEventListener("submit", addYoutubeChannel);
    $("youtubeChannelList").addEventListener("click", handleYoutubeChannelAction);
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
        loadFeaturedVideo();
        loadLearningVideos();
        loadYoutubeChannels();
      }
    });
    await restoreSession();
  }

  init();
})();
