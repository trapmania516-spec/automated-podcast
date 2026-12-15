(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const player = $("watchPlayer");
  if (!player) return;
  const config = window.WORKWELL_CONFIG || {
    SUPABASE_URL: "https://alsdctyhfabyuuiephlh.supabase.co",
    SUPABASE_ANON_KEY: "sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI"
  };
  const endpoint = String(config.SUPABASE_URL || "").replace(/\/+$/, "") + "/functions/v1/ai-learning-videos";
  const id = new URLSearchParams(window.location.search).get("v") || "";

  function safe(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    })[char]);
  }
  function formatDate(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("en-KE", {timeZone:"Africa/Nairobi",dateStyle:"long"}).format(date);
  }
  function themeFor(category) {
    const value = String(category || "").toLowerCase();
    if (value.includes("freelanc")) return "freelancing";
    if (value.includes("content")) return "content";
    if (value.includes("tool")) return "tools";
    if (value.includes("automat")) return "automation";
    if (value.includes("business")) return "business";
    if (value.includes("beginner")) return "beginner";
    return "side-hustles";
  }
  function markFor(category) {
    const theme=themeFor(category);
    return ({freelancing:"↗",content:"▣",tools:"⚙",automation:"⌘",business:"◈",beginner:"◎","side-hustles":"AI"})[theme] || "AI";
  }
  function relatedCard(video) {
    const theme=themeFor(video.category);
    return `<a class="ai-watch-related-card" href="/ai-videos/watch/?v=${encodeURIComponent(video.id)}">
      <div class="ai-hub-thumbnail" data-theme="${theme}"><div class="ai-hub-thumb-copy"><div class="ai-hub-thumb-kicker">${safe(video.category)}</div><div class="ai-hub-thumb-title">${safe(video.title)}</div></div><span class="ai-hub-thumb-mark">${markFor(video.category)}</span><span class="ai-hub-play">▶</span></div>
      <div class="ai-watch-related-copy"><strong>${safe(video.title)}</strong><small>${safe(video.category)} · ${safe(formatDate(video.createdAt))}</small></div>
    </a>`;
  }
  function showError() {
    $("watchLoading").hidden = true;
    $("watchLayout").hidden = true;
    $("watchError").hidden = false;
  }
  async function getJson(url) {
    const response=await fetch(url,{method:"GET",headers:{apikey:config.SUPABASE_ANON_KEY||""},cache:"no-store"});
    if(!response.ok) throw new Error("Request failed");
    return response.json();
  }
  async function init() {
    if (!/^[0-9a-f-]{36}$/i.test(id)) { showError(); return; }
    try {
      const [selected,feed]=await Promise.all([
        getJson(endpoint+"?id="+encodeURIComponent(id)),
        getJson(endpoint)
      ]);
      const video=selected.video;
      if(!video?.videoUrl) { showError(); return; }
      player.src=video.videoUrl;
      $("watchCategory").textContent=video.category || "AI Money Lesson";
      $("watchTitle").textContent=video.title || "AI learning video";
      $("watchDate").textContent="Published "+formatDate(video.createdAt);
      $("watchDescription").textContent=video.description || "Watch this practical lesson and explore more AI learning videos.";
      document.title=(video.title || "Watch AI lesson")+" | AI Money Videos";
      const description=document.querySelector('meta[name="description"]');
      if(description) description.content=video.description || video.title;
      const related=(Array.isArray(feed.videos)?feed.videos:[]).filter((item)=>item.id!==video.id).slice(0,10);
      $("relatedVideos").innerHTML=related.length?related.map(relatedCard).join(""):'<p class="ai-watch-loading">More lessons will appear here soon.</p>';
      $("watchLoading").hidden=true;
      $("watchLayout").hidden=false;
    } catch (_) {
      showError();
    }
  }
  init();
})();