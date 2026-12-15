(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const grid = $("videoGrid");
  if (!grid) return;
  const config = window.WORKWELL_CONFIG || {
    SUPABASE_URL: "https://alsdctyhfabyuuiephlh.supabase.co",
    SUPABASE_ANON_KEY: "sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI"
  };
  const apiBase = String(config.SUPABASE_URL || "").replace(/\/+$/, "");
  const endpoint = apiBase + "/functions/v1/ai-learning-videos";
  const featuredEndpoint = apiBase + "/functions/v1/featured-video";
  const categories = ["AI Side Hustles","Freelancing","Content Creation","AI Tools","Automation","Online Business","Beginner Guides"];
  let videos = [];
  let activeCategory = "all";
  let searchText = "";

  function safe(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    })[char]);
  }
  function formatDate(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("en-KE", {timeZone:"Africa/Nairobi",month:"short",day:"numeric",year:"numeric"}).format(date);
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
    const theme = themeFor(category);
    return ({freelancing:"↗",content:"▣",tools:"⚙",automation:"⌘",business:"◈",beginner:"◎","side-hustles":"AI"})[theme] || "AI";
  }
  function card(video) {
    const theme = themeFor(video.category);
    const title = safe(video.title);
    const description = safe(video.description || "");
    const href = video.isFeatured ? "/ai-videos/watch/?featured=1" : "/ai-videos/watch/?v=" + encodeURIComponent(video.id);
    const featuredLabel = video.isFeatured ? '<span class="ai-hub-featured-label">FEATURED</span>' : "";
    const thumbnail = video.thumbnailUrl
      ? '<img class="ai-hub-thumbnail-image" src="' + safe(video.thumbnailUrl) + '" alt="" loading="lazy" decoding="async">'
      : "";
    return `<a class="ai-hub-video-card" href="${href}" aria-label="Watch ${title}">
      <div class="ai-hub-thumbnail" data-theme="${theme}">
        ${featuredLabel}
        <div class="ai-hub-thumb-copy"><div class="ai-hub-thumb-kicker">${safe(video.category || "AI Money Lesson")}</div><div class="ai-hub-thumb-title">${title}</div></div>
        <span class="ai-hub-thumb-mark">${markFor(video.category)}</span><span class="ai-hub-play" aria-hidden="true">▶</span>
      </div>
      <div class="ai-hub-video-meta"><span class="ai-hub-channel-mark">CJ</span><div class="ai-hub-video-copy"><h3>${title}</h3><p>Casual Jobs · ${safe(formatDate(video.createdAt))}</p>${description ? `<p class="ai-hub-video-description">${description}</p>` : ""}</div></div>
    </a>`;
  }
  function filteredVideos() {
    let items = videos.filter((video) => {
      const categoryMatch = activeCategory === "all" || String(video.category || "").toLowerCase() === activeCategory.toLowerCase();
      const haystack = [video.title,video.description,video.category].join(" ").toLowerCase();
      return categoryMatch && haystack.includes(searchText);
    });
    const sort = $("videoSort")?.value || "newest";
    if (sort === "oldest") items = items.slice().reverse();
    if (sort === "title") items = items.slice().sort((a,b) => String(a.title).localeCompare(String(b.title)));
    return items.sort((a,b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)));
  }
  function render() {
    const items = filteredVideos();
    $("videoResultCount").textContent = items.length + (items.length === 1 ? " lesson" : " lessons");
    grid.innerHTML = items.map(card).join("");
    const empty = $("videoEmpty");
    empty.hidden = items.length > 0;
    if (!items.length) {
      $("videoEmptyTitle").textContent = videos.length ? "No matching lessons" : "No lessons published yet";
      $("videoEmptyCopy").textContent = videos.length
        ? "Try another search or choose a different category."
        : "New practical AI lessons will appear here as they are published. Check back soon.";
    }
  }
  function setCategory(category) {
    activeCategory = category || "all";
    document.querySelectorAll("[data-category]").forEach((button) => {
      const active = String(button.dataset.category || "all").toLowerCase() === activeCategory.toLowerCase();
      button.classList.toggle("active", active);
      if (button.tagName === "BUTTON" && button.closest(".ai-hub-chips")) button.setAttribute("aria-pressed", active ? "true" : "false");
    });
    render();
  }
  async function load() {
    // Load the regular library first. Add the homepage feature as its first card
    // when the small featured-video metadata request returns.
    const featuredRequest = fetch(featuredEndpoint, {
      method:"GET", headers:{apikey:config.SUPABASE_ANON_KEY || ""}
    }).then((response) => response.ok ? response.json() : null).catch(() => null);

    try {
      const response = await fetch(endpoint, {
        method:"GET", headers:{apikey:config.SUPABASE_ANON_KEY || ""}
      });
      if (!response.ok) throw new Error("The video library could not be loaded.");
      const data = await response.json();
      videos = Array.isArray(data.videos) ? data.videos : [];
      render();

      featuredRequest.then((data) => {
        if (!data?.active || !data.videoUrl) return;
        const featuredVideo = {
          id:"featured-main",
          title:data.title || "Featured AI money tutorial",
          description:"Start with this featured lesson, then explore the rest of our free AI tutorials.",
          category:"AI Side Hustles",
          createdAt:data.updatedAt || null,
          videoUrl:data.videoUrl,
          isFeatured:true
        };
        videos = [featuredVideo, ...videos.filter((video) => !video.isFeatured)];
        render();
      });
    } catch (error) {
      grid.innerHTML = "";
      $("videoResultCount").textContent = "Videos are temporarily unavailable";
      $("videoEmpty").hidden = false;
      $("videoEmptyTitle").textContent = "We could not load the lessons";
      $("videoEmptyCopy").textContent = error.message || "Please refresh the page and try again.";
    }
  }

  document.querySelectorAll("[data-category]").forEach((button) => button.addEventListener("click", () => setCategory(button.dataset.category)));
  $("videoSearch").addEventListener("input", (event) => {
    searchText = String(event.target.value || "").trim().toLowerCase();
    render();
  });
  $("videoSearchClear").addEventListener("click", () => {
    $("videoSearch").value = "";
    searchText = "";
    render();
    $("videoSearch").focus();
  });
  $("videoSort").addEventListener("change", render);
  $("clearVideoFilters").addEventListener("click", () => {
    $("videoSearch").value = "";
    searchText = "";
    setCategory("all");
  });
  load();
})();