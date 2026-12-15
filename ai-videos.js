(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const grid = $("videoGrid");
  if (!grid) return;

  const config = window.WORKWELL_CONFIG || {
    SUPABASE_URL: "https://alsdctyhfabyuuiephlh.supabase.co",
    SUPABASE_ANON_KEY: "sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI"
  };
  const base = String(config.SUPABASE_URL || "").replace(/\/+$/, "");
  const endpoint = base + "/functions/v1/ai-learning-videos";
  const featuredEndpoint = base + "/functions/v1/featured-video";

  let videos = [];
  let activeCategory = "all";
  let searchText = "";

  function safe(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function date(value) {
    if (!value) return "";
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime())
      ? ""
      : new Intl.DateTimeFormat("en-KE", {
          timeZone: "Africa/Nairobi", month: "short", day: "numeric", year: "numeric"
        }).format(parsed);
  }

  function initials(name) {
    return String(name || "AI Money Classroom").trim()
      .split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase();
  }

  function card(video) {
    const title = safe(video.title);
    const channel = safe(video.sourceChannelName || "AI Money Classroom");
    const href = /^[0-9a-f-]{36}$/i.test(String(video.id || ""))
      ? "/ai-videos/watch/?v=" + encodeURIComponent(video.id)
      : "/ai-videos/watch/?featured=1";
    const thumbnail = video.thumbnailUrl
      ? '<img class="ai-hub-thumbnail-image yt-video-thumbnail-image" src="' + safe(video.thumbnailUrl) + '" alt="' + title + '" loading="lazy" decoding="async">'
      : '<div class="yt-thumbnail-no-poster" aria-label="No video thumbnail available yet"></div>';
    const featuredBadge = video.isFeatured
      ? '<span class="yt-featured-badge">FEATURED</span>'
      : "";

    return '<a class="yt-video-card" href="' + href + '" aria-label="Watch ' + title + '">' +
      '<div class="yt-video-thumbnail">' + thumbnail + featuredBadge +
      '<span class="yt-video-play" aria-hidden="true">▶</span></div>' +
      '<div class="yt-video-card-meta">' +
      '<span class="yt-channel-avatar" aria-hidden="true">' + safe(initials(channel)) + '</span>' +
      '<div class="yt-video-card-copy"><h2 title="' + title + '">' + title + '</h2>' +
      '<p class="yt-video-channel">' + channel + '</p>' +
      '<p class="yt-video-date">' + safe(date(video.createdAt || video.updatedAt)) + '</p></div>' +
      '<span class="yt-video-more" aria-hidden="true">⋮</span></div></a>';
  }

  function filtered() {
    const rows = videos.filter((video) => {
      const categoryMatches = activeCategory === "all" ||
        String(video.category || "").toLowerCase() === activeCategory.toLowerCase();
      const searchable = [video.title, video.description, video.category, video.sourceChannelName]
        .join(" ").toLowerCase();
      return categoryMatches && searchable.includes(searchText);
    });
    const sort = $("videoSort")?.value || "newest";
    if (sort === "oldest") return rows.slice().reverse();
    if (sort === "title") return rows.slice().sort((a, b) => String(a.title).localeCompare(String(b.title)));
    return rows;
  }

  function render() {
    const rows = filtered();
    $("videoResultCount").textContent = rows.length + (rows.length === 1 ? " video" : " videos");
    grid.innerHTML = rows.map(card).join("");
    $("videoEmpty").hidden = rows.length > 0;

    if (!rows.length) {
      $("videoEmptyTitle").textContent = videos.length ? "No videos in this category" : "No videos published yet";
      $("videoEmptyCopy").textContent = videos.length
        ? "Choose another category or select Home to see all videos."
        : "Add a video in the admin dashboard and it will appear here.";
    }
  }

  function category(value) {
    activeCategory = value || "all";
    document.querySelectorAll("[data-category]").forEach((button) => {
      const selected = String(button.dataset.category || "all").toLowerCase() === activeCategory.toLowerCase();
      button.classList.toggle("active", selected);
      if (button.classList.contains("yt-chip")) {
        button.setAttribute("aria-pressed", selected ? "true" : "false");
      }
    });
    render();
  }

  function startFeaturedVideo(video) {
    const section = $("ytFeaturedSection");
    const player = $("ytFeaturedPlayer");
    if (!section || !player || !video?.videoUrl) return;

    $("ytFeaturedTitle").textContent = video.title || "Featured AI money lesson";
    $("ytFeaturedChannel").textContent = "AI Money Classroom";
    $("ytFeaturedOpen").href = "/ai-videos/watch/?featured=1";

    // Only the main featured player downloads the MP4; thumbnails stay lightweight.
    player.pause();
    player.removeAttribute("src");
    player.autoplay = true;
    player.muted = true;
    player.defaultMuted = true;
    player.playsInline = true;
    player.preload = "auto";
    player.controls = true;
    if ("fetchPriority" in player) player.fetchPriority = "high";

    try {
      const mediaOrigin = new URL(video.videoUrl).origin;
      if (!document.querySelector('link[rel="preconnect"][href="' + mediaOrigin + '"]')) {
        const preconnect = document.createElement("link");
        preconnect.rel = "preconnect";
        preconnect.href = mediaOrigin;
        preconnect.crossOrigin = "anonymous";
        document.head.appendChild(preconnect);
      }
    } catch (_) {}

    player.onerror = () => {
      $("ytFeaturedPlaybackHint").textContent =
        "The video file could not be decoded or reached. Check the MP4 format and R2 file.";
    };
    player.onplaying = () => {
      $("ytFeaturedPlaybackHint").textContent = "Now playing. Sound is muted automatically; use the volume control to turn it on.";
    };
    player.src = video.videoUrl;
    section.hidden = false;
    player.load();
    const playback = player.play();
    if (playback && typeof playback.catch === "function") {
      playback.catch(() => {
        $("ytFeaturedPlaybackHint").textContent =
          "Press Play to start. Autoplay is muted; use the player volume control for sound.";
      });
    }
  }

  async function load() {
    try {
      const featuredResponse = await fetch(featuredEndpoint, {
        method: "GET",
        headers: { apikey: config.SUPABASE_ANON_KEY || "" },
        cache: "no-store"
      });
      let featured = null;
      if (featuredResponse.ok) {
        const payload = await featuredResponse.json();
        if (payload.active && payload.videoUrl && payload.videoId) featured = payload;
      }

      const libraryResponse = await fetch(endpoint, {
        method: "GET",
        headers: { apikey: config.SUPABASE_ANON_KEY || "" },
        cache: "no-store"
      });
      if (!libraryResponse.ok) throw new Error("The video library could not be loaded.");
      const data = await libraryResponse.json();
      videos = Array.isArray(data.videos) ? data.videos : [];

      if (featured) {
        const stored = videos.find((video) => video.id === featured.videoId) || {};
        const featuredVideo = {
          ...stored,
          id: featured.videoId,
          title: stored.title || featured.title,
          description: stored.description || "Featured AI Money Classroom lesson.",
          category: stored.category || "AI Side Hustles",
          videoUrl: stored.videoUrl || featured.videoUrl,
          thumbnailUrl: featured.thumbnailUrl || stored.thumbnailUrl || null,
          sourceChannelName: stored.sourceChannelName || "AI Money Classroom",
          createdAt: stored.createdAt || featured.updatedAt || null,
          isFeatured: true
        };
        videos = [featuredVideo, ...videos.filter((video) => video.id !== featuredVideo.id)];
        startFeaturedVideo(featuredVideo);
      }

      render();
    } catch (error) {
      grid.innerHTML = "";
      $("videoResultCount").textContent = "Videos are temporarily unavailable";
      $("videoEmpty").hidden = false;
      $("videoEmptyTitle").textContent = "We could not load the videos";
      $("videoEmptyCopy").textContent = error?.message || "Please refresh the page and try again.";
    }
  }

  const compactMenu = window.matchMedia("(max-width: 920px)");
  const menuButton = $("ytSidebarToggle");
  const menuBackdrop = $("ytSidebarBackdrop");

  function menuIsOpen() {
    return compactMenu.matches
      ? document.body.classList.contains("yt-sidebar-open")
      : !document.body.classList.contains("yt-sidebar-collapsed");
  }

  function syncMenuState() {
    const open = menuIsOpen();
    if (menuButton) menuButton.setAttribute("aria-expanded", open ? "true" : "false");
    if (menuBackdrop) menuBackdrop.hidden = !(compactMenu.matches && open);
  }

  function setMenuOpen(open) {
    if (compactMenu.matches) {
      document.body.classList.toggle("yt-sidebar-open", open);
      document.body.classList.remove("yt-sidebar-collapsed");
    } else {
      document.body.classList.toggle("yt-sidebar-collapsed", !open);
      document.body.classList.remove("yt-sidebar-open");
    }
    syncMenuState();
  }

  menuButton?.addEventListener("click", () => setMenuOpen(!menuIsOpen()));
  menuBackdrop?.addEventListener("click", () => setMenuOpen(false));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menuIsOpen()) setMenuOpen(false);
  });
  compactMenu.addEventListener("change", () => setMenuOpen(!compactMenu.matches));

  document.querySelectorAll("[data-category]").forEach((button) => {
    button.addEventListener("click", () => {
      category(button.dataset.category);
      if (compactMenu.matches) setMenuOpen(false);
    });
  });
  $("videoSearch")?.addEventListener("input", (event) => {
    searchText = String(event.target.value || "").trim().toLowerCase();
    render();
  });
  $("videoSearch")?.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.target.value = "";
      searchText = "";
      render();
    }
  });
  $("videoSort").addEventListener("change", render);
  $("clearVideoFilters").addEventListener("click", () => category("all"));

  setMenuOpen(!compactMenu.matches);
  load().catch(() => {
    grid.innerHTML = "";
    $("videoResultCount").textContent = "Videos are temporarily unavailable";
    $("videoEmpty").hidden = false;
    $("videoEmptyTitle").textContent = "We could not load the videos";
    $("videoEmptyCopy").textContent = "Please refresh the page and try again.";
  });
})();