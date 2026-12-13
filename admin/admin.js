(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const loginPanel = $("loginPanel");
  const deniedPanel = $("deniedPanel");
  const dashboardPanel = $("dashboardPanel");
  const authMessage = $("authMessage");
  const dashboardAlert = $("dashboardAlert");
  let client = null;
  let refreshTimer = null;
  let heartbeatTimer = null;
  let currentUserId = null;
  let loading = false;
  const ADMIN_LOGIN_EMAIL = "trapmania516@gmail.com";

  function show(view) {
    loginPanel.classList.toggle("hidden", view !== "login");
    deniedPanel.classList.toggle("hidden", view !== "denied");
    dashboardPanel.classList.toggle("hidden", view !== "dashboard");
    $("signOutButton").classList.toggle("hidden", view !== "dashboard" && view !== "denied");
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

  function nairobiMidnightIso() {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(new Date());
    const part = (type) => parts.find((item) => item.type === type)?.value;
    const day = part("year") + "-" + part("month") + "-" + part("day");
    return new Date(day + "T00:00:00+03:00").toISOString();
  }

  async function touchPresence() {
    if (!client || !currentUserId || document.visibilityState === "hidden") return;
    const { error } = await client.from("user_presence").upsert(
      { user_id: currentUserId },
      { onConflict: "user_id" }
    );
    if (error) console.warn("Admin presence heartbeat was not recorded:", error.message);
  }

  function startTimers() {
    if (refreshTimer) clearInterval(refreshTimer);
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    refreshTimer = setInterval(() => loadDashboard(), 30000);
    heartbeatTimer = setInterval(() => touchPresence(), 60000);
    touchPresence();
  }

  function stopTimers() {
    if (refreshTimer) clearInterval(refreshTimer);
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    refreshTimer = null;
    heartbeatTimer = null;
    currentUserId = null;
  }

  function statusPill(status) {
    const value = String(status || "unknown").toLowerCase();
    return '<span class="status ' + safe(value) + '">' + safe(value.replace(/_/g, " ")) + "</span>";
  }

  async function loadDashboard() {
    if (!client || !currentUserId || loading) return;
    loading = true;
    $("refreshButton").disabled = true;
    dashboardAlert.textContent = "";
    const today = nairobiMidnightIso();
    const lastWeek = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const activeSince = new Date(Date.now() - 5 * 60 * 1000).toISOString();

    try {
      const results = await Promise.all([
        client.from("profiles").select("id", { count: "exact", head: true }),
        client.from("applications").select("id", { count: "exact", head: true }),
        client.from("profiles").select("id", { count: "exact", head: true }).gte("created_at", today),
        client.from("applications").select("id", { count: "exact", head: true }).gte("created_at", today),
        client.from("user_presence").select("user_id", { count: "exact", head: true }).gte("last_seen_at", activeSince),
        client.from("applications").select("id,applicant_name,status,created_at,jobs(title)").order("created_at", { ascending: false }).limit(10),
        client.from("profiles").select("id,full_name,role,created_at").order("created_at", { ascending: false }).limit(10),
        client.from("applications").select("id", { count: "exact", head: true }).eq("status", "pending"),
        client.from("profiles").select("id", { count: "exact", head: true }).gte("created_at", lastWeek)
      ]);
      const failed = results.find((result) => result.error);
      if (failed) throw failed.error;

      const [accounts, applications, accountsToday, applicationsToday, active, recentApps, recentUsers, pending, week] = results;
      $("activeUsers").textContent = String(active.count ?? 0);
      $("totalApplications").textContent = String(applications.count ?? 0);
      $("todayApplications").textContent = String(applicationsToday.count ?? 0) + " submitted today";
      $("totalAccounts").textContent = String(accounts.count ?? 0);
      $("todayAccounts").textContent = String(accountsToday.count ?? 0) + " created today";
      $("pendingApplications").textContent = String(pending.count ?? 0);
      $("weekAccounts").textContent = String(week.count ?? 0);

      const appRows = recentApps.data || [];
      $("recentApplications").innerHTML = appRows.length ? appRows.map((item) => {
        const job = Array.isArray(item.jobs) ? item.jobs[0] : item.jobs;
        return "<tr><td><strong>" + safe(item.applicant_name || "Applicant") + "</strong></td>" +
          "<td>" + safe(job?.title || "Job application") + "</td><td>" + statusPill(item.status) +
          "</td><td><small>" + safe(formatDate(item.created_at)) + "</small></td></tr>";
      }).join("") : '<tr><td colspan="4" class="empty">No applications have been submitted yet.</td></tr>';

      const accountRows = recentUsers.data || [];
      $("recentAccounts").innerHTML = accountRows.length ? accountRows.map((item) =>
        "<tr><td><strong>" + safe(item.full_name || "New account") + "</strong></td>" +
        "<td>" + safe(item.role || "Member").replace(/_/g, " ") + "</td>" +
        "<td><small>" + safe(formatDate(item.created_at)) + "</small></td></tr>"
      ).join("") : '<tr><td colspan="3" class="empty">No accounts have been created yet.</td></tr>';

      $("lastRefresh").textContent = "Last updated: " + formatDate(new Date().toISOString());
    } catch (error) {
      dashboardAlert.textContent = "Dashboard data could not be loaded: " + (error.message || "Unknown error") +
        ". The database has not returned any unverified totals.";
    } finally {
      loading = false;
      $("refreshButton").disabled = false;
    }
  }

  async function applySession(session) {
    stopTimers();
    authMessage.textContent = "";
    if (!session) {
      show("login");
      return;
    }
    const isAdmin = session.user?.app_metadata?.admin === true || session.user?.app_metadata?.admin === "true";
    if (!isAdmin) {
      show("denied");
      return;
    }
    currentUserId = session.user.id;
    show("dashboard");
    startTimers();
    await loadDashboard();
  }

  async function signOut() {
    stopTimers();
    const { error } = await client.auth.signOut();
    if (error) authMessage.textContent = error.message;
    show("login");
  }

  async function init() {
    const config = window.WORKWELL_CONFIG;
    if (!config?.SUPABASE_URL || !config?.SUPABASE_ANON_KEY || !window.supabase?.createClient) {
      authMessage.textContent = "The secure account service is unavailable.";
      return;
    }
    client = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });

    $("signInForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      $("signInButton").disabled = true;
      authMessage.textContent = "";
      const values = new FormData(event.currentTarget);
      const { data, error } = await client.auth.signInWithPassword({
        email: (String(values.get("username") || "").trim().toLowerCase() === "admin"
          ? ADMIN_LOGIN_EMAIL
          : String(values.get("username") || "").trim()),
        password: String(values.get("password") || "")
      });
      $("signInButton").disabled = false;
      if (error) {
        authMessage.textContent = error.message;
        return;
      }
      await applySession(data.session);
    });

    $("changePasswordForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      const password = $("newAdminPassword").value;
      const confirmation = $("confirmAdminPassword").value;
      const message = $("passwordMessage");
      const button = $("changePasswordButton");
      message.textContent = "";
      if (password.length < 12) {
        message.textContent = "Use at least 12 characters.";
        return;
      }
      if (password !== confirmation) {
        message.textContent = "The passwords do not match.";
        return;
      }
      button.disabled = true;
      const { error } = await client.auth.updateUser({ password });
      button.disabled = false;
      if (error) {
        message.textContent = error.message;
        return;
      }
      $("changePasswordForm").reset();
      message.style.color = "#2f754a";
      message.textContent = "Password updated successfully.";
    });

    $("refreshButton").addEventListener("click", loadDashboard);
    $("signOutButton").addEventListener("click", signOut);
    $("deniedSignOut").addEventListener("click", signOut);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        touchPresence();
        loadDashboard();
      }
    });

    client.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => applySession(session), 0);
    });
    const { data, error } = await client.auth.getSession();
    if (error) authMessage.textContent = error.message;
    await applySession(data?.session || null);
  }

  init();
})();
