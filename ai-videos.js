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

  function slugPart(value) {
    return String(value || "ai-learning-video").toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "").slice(0, 72).replace(/-+$/g, "") || "ai-learning-video";
  }

  function watchHref(video) {
    const id = String(video.id || "");
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
      ? "/ai-videos/watch/" + slugPart(video.title) + "-" + id + "/"
      : "/ai-videos/watch/?featured=1";
  }

  function updateVideoStructuredData(rows) {
    const node = $("videoListStructuredData");
    if (!node) return;
    const videosForSchema = rows.filter(video =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(video.id || ""))
    );
    const items = videosForSchema.map((video, index) => {
      const url = "https://casualjobskenya.co.ke" + watchHref(video);
      return {
        "@type": "ListItem",
        "position": index + 1,
        "item": {
          "@type": "WebPage",
          "@id": url,
          "url": url,
          "name": String(video.title || "AI learning video"),
          "description": String(video.description || "A free practical AI learning video from Casual Jobs Kenya.")
        }
      };
    });
    node.textContent = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "ItemList",
      "@id": "https://casualjobskenya.co.ke/ai-videos/#video-list",
      "name": "Free AI tutorials and digital skills video lessons",
      "numberOfItems": items.length,
      "itemListElement": items
    });
    const firstWithThumbnail = rows.find(video => video.thumbnailUrl);
    if (firstWithThumbnail) {
      const image = String(firstWithThumbnail.thumbnailUrl);
      const og = document.querySelector('meta[property="og:image"]');
      if (og) og.content = image;
      const twitter = document.querySelector('meta[name="twitter:image"]');
      if (twitter) twitter.content = image;
      const twitterCard = document.querySelector('meta[name="twitter:card"]');
      if (twitterCard) twitterCard.content = "summary_large_image";
    }
  }

  function card(video, index) {
    const title = safe(video.title);
    const channel = "Casual Jobs Kenya";
    const href = watchHref(video);
    const eager = index === 0;
    const thumbnail = video.thumbnailUrl
      ? '<img class="ai-hub-thumbnail-image yt-video-thumbnail-image" src="' + safe(video.thumbnailUrl) + '" alt="' + title + '" loading="' + (eager ? 'eager' : 'lazy') + '"' + (eager ? ' fetchpriority="high"' : '') + ' decoding="async">'
      : '<div class="yt-thumbnail-no-poster" aria-label="No video thumbnail available yet"></div>';
    const featuredBadge = video.isFeatured
      ? '<span class="yt-featured-badge">FEATURED</span>'
      : "";

    return '<a class="yt-video-card" href="' + href + '">' +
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
    const sort = $("videoSort")?.value || "newest";
    if (sort === "oldest") return videos.slice().reverse();
    if (sort === "title") return videos.slice().sort((a, b) => String(a.title).localeCompare(String(b.title)));
    return videos.slice();
  }

  function render() {
    const rows = filtered();
    $("videoResultCount").textContent = rows.length + (rows.length === 1 ? " video" : " videos");
    grid.innerHTML = rows.map(card).join("");
    updateVideoStructuredData(rows);
    $("videoEmpty").hidden = rows.length > 0;

    if (!rows.length) {
      $("videoEmptyTitle").textContent = "New lessons are on the way";
      $("videoEmptyCopy").textContent = "Published tutorials will appear here. Check back for practical lessons on AI tools, freelancing and online business.";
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
          videoUrl: stored.videoUrl || featured.videoUrl,
          thumbnailUrl: featured.thumbnailUrl || stored.thumbnailUrl || null,
          sourceChannelName: "Casual Jobs Kenya",
          createdAt: stored.createdAt || featured.updatedAt || null,
          isFeatured: true
        };
        videos = [featuredVideo, ...videos.filter((video) => video.id !== featuredVideo.id)];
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

  $("videoSort").addEventListener("change", render);

  setMenuOpen(!compactMenu.matches);
  load().catch(() => {
    grid.innerHTML = "";
    $("videoResultCount").textContent = "Videos are temporarily unavailable";
    $("videoEmpty").hidden = false;
    $("videoEmptyTitle").textContent = "We could not load the videos";
    $("videoEmptyCopy").textContent = "Please refresh the page and try again.";
  });
})();