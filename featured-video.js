(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const banner = $("featuredVideoBanner");
  const modal = $("featuredVideoModal");
  const player = $("featuredVideoPlayer");
  const config = window.WORKWELL_CONFIG || {
    SUPABASE_URL: "https://alsdctyhfabyuuiephlh.supabase.co",
    SUPABASE_ANON_KEY: "sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI"
  };
  if (!banner || !modal || !player || !config.SUPABASE_URL || !config.SUPABASE_ANON_KEY) return;

  let activeVideo = null;

  function closeModal() {
    player.pause();
    player.removeAttribute("src");
    player.load();
    modal.hidden = true;
    document.body.classList.remove("featured-video-modal-open");
  }

  async function loadFeaturedVideo() {
    try {
      const response = await fetch(config.SUPABASE_URL + "/functions/v1/featured-video", {
        method: "GET",
        headers: { apikey: config.SUPABASE_ANON_KEY },
        cache: "no-store"
      });
      if (!response.ok) return;
      const data = await response.json();
      if (!data.active || !data.videoUrl || !data.title) return;

      activeVideo = data;
      $("featuredVideoHeadline").textContent = data.title;
      $("featuredVideoModalTitle").textContent = data.title;
      banner.hidden = false;
    } catch (_) {
      // Keep the jobs experience unaffected if the featured video is unavailable.
    }
  }

  $("watchFeaturedVideoButton").addEventListener("click", () => {
    if (!activeVideo) return;
    player.src = activeVideo.videoUrl;
    player.load();
    modal.hidden = false;
    document.body.classList.add("featured-video-modal-open");
    player.play().catch(() => {
      // Playback remains available through the native controls if autoplay is blocked.
    });
  });

  $("closeFeaturedVideoModal").addEventListener("click", closeModal);
  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeModal();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !modal.hidden) closeModal();
  });

  loadFeaturedVideo();
})();
