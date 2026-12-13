(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  let token = null;
  let mustChangePassword = false;
  let refreshTimer = null;
  let loading = false;
  let config = null;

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

    const response = await fetch(config.SUPABASE_URL + "/functions/v1/admin-console", {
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

  function renderApplications(rows) {
    $("recentApplications").innerHTML = rows.length ? rows.map((item) => {
      const job = Array.isArray(item.jobs) ? item.jobs[0] : item.jobs;
      return "<tr><td><strong>" + safe(item.applicant_name || "Applicant") + "</strong></td>" +
        "<td>" + safe(job?.title || "Job application") + "</td><td>" +
        '<span class="status ' + safe(item.status || "unknown") + '">' +
        safe(String(item.status || "unknown").replace(/_/g, " ")) + "</span></td>" +
        "<td><small>" + safe(formatDate(item.created_at)) + "</small></td></tr>";
    }).join("") : '<tr><td colspan="4" class="empty">No applications have been submitted yet.</td></tr>';
  }

  function renderAccounts(rows) {
    $("recentAccounts").innerHTML = rows.length ? rows.map((item) =>
      "<tr><td><strong>" + safe(item.full_name || "New account") + "</strong></td>" +
      "<td>" + safe(item.email || "—") + "</td>" +
      "<td>" + safe(item.role || "Member").replace(/_/g, " ") + "</td>" +
      "<td><small>" + safe(formatDate(item.created_at)) + "</small></td></tr>"
    ).join("") : '<tr><td colspan="4" class="empty">No accounts have been created yet.</td></tr>';
  }

  function renderActiveUsers(rows) {
    $("activeUsersList").innerHTML = rows.length ? rows.map((item) =>
      "<tr><td><strong>" + safe(item.full_name || "Signed-in user") + "</strong></td>" +
      "<td>" + safe(item.email || "—") + "</td>" +
      "<td><small>" + safe(formatDate(item.last_seen_at)) + "</small></td></tr>"
    ).join("") : '<tr><td colspan="3" class="empty">No signed-in users active in the last 5 minutes.</td></tr>';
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
    if (!mustChangePassword) loadDashboard();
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
    $("signOutButton").addEventListener("click", signOut);
    $("deniedSignOut").addEventListener("click", signOut);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") loadDashboard();
    });
    await restoreSession();
  }

  init();
})();
