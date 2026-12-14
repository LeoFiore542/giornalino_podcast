(function () {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function revealOnLoad() {
    const nodes = document.querySelectorAll(".reveal");
    if (reduced || !("IntersectionObserver" in window)) {
      nodes.forEach((el) => el.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -3% 0px" }
    );

    nodes.forEach((el) => observer.observe(el));
  }

  function initViewToggle() {
    const catalogs = document.querySelectorAll(".media-catalog");
    const buttons = document.querySelectorAll(".view-btn");
    if (!catalogs.length || !buttons.length) return;

    const storageKey =
      "voce-view-" +
      (document.body.classList.contains("page-podcast") ? "podcast" : "giornalino");
    const saved = localStorage.getItem(storageKey);
    if (saved === "grid" || saved === "list") {
      setView(saved);
    }

    buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const view = btn.getAttribute("data-view");
        if (!view) return;
        setView(view);
        localStorage.setItem(storageKey, view);
      });
    });

    function setView(view) {
      catalogs.forEach((catalog) => catalog.setAttribute("data-view", view));
      buttons.forEach((btn) => {
        const active = btn.getAttribute("data-view") === view;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });
    }
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const total = Math.floor(seconds);
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return mins + ":" + String(secs).padStart(2, "0");
  }

  function initAudioPlayers() {
    const audios = Array.from(document.querySelectorAll("audio.media-audio"));
    if (!audios.length) return;

    const PLAY_SVG =
      '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.2 2.6a.7.7 0 0 1 1.05-.6l8.2 5.4a.7.7 0 0 1 0 1.2l-8.2 5.4A.7.7 0 0 1 4.2 13.4V2.6z"/></svg>';
    const PAUSE_SVG =
      '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="2.5" width="3.2" height="11" rx="0.8"/><rect x="9.3" y="2.5" width="3.2" height="11" rx="0.8"/></svg>';

    audios.forEach((audio, index) => {
      const title = audio.getAttribute("data-title") || "episodio";

      const player = document.createElement("div");
      player.className = "audio-player";
      player.id = "audio-player-" + (index + 1);

      const playBtn = document.createElement("button");
      playBtn.type = "button";
      playBtn.className = "audio-play-btn";
      playBtn.id = "audio-play-" + (index + 1);
      playBtn.setAttribute("aria-label", "Riproduci " + title);
      playBtn.setAttribute("aria-pressed", "false");
      playBtn.innerHTML = PLAY_SVG;

      const track = document.createElement("div");
      track.className = "audio-track";

      const seek = document.createElement("input");
      seek.type = "range";
      seek.className = "audio-seek";
      seek.min = "0";
      seek.max = "100";
      seek.step = "0.1";
      seek.value = "0";
      seek.setAttribute("aria-label", "Avanzamento di " + title);

      const times = document.createElement("div");
      times.className = "audio-times";

      const elapsed = document.createElement("span");
      elapsed.textContent = "0:00";

      const duration = document.createElement("span");
      duration.textContent = "--:--";

      times.append(elapsed, duration);
      track.append(seek, times);
      player.append(playBtn, track);

      audio.removeAttribute("controls");
      audio.hidden = true;
      audio.insertAdjacentElement("afterend", player);

      function syncPlayState() {
        const playing = !audio.paused && !audio.ended;
        player.classList.toggle("is-playing", playing);
        playBtn.innerHTML = playing ? PAUSE_SVG : PLAY_SVG;
        playBtn.setAttribute("aria-pressed", playing ? "true" : "false");
        playBtn.setAttribute(
          "aria-label",
          (playing ? "Metti in pausa " : "Riproduci ") + title
        );
      }

      playBtn.addEventListener("click", () => {
        if (audio.paused) {
          audios.forEach((other) => {
            if (other !== audio && !other.paused) {
              other.pause();
            }
          });
          audio.play().catch(() => {});
        } else {
          audio.pause();
        }
      });

      audio.addEventListener("loadedmetadata", () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          duration.textContent = formatTime(audio.duration);
        }
      });

      audio.addEventListener("timeupdate", () => {
        elapsed.textContent = formatTime(audio.currentTime);
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          seek.value = String((audio.currentTime / audio.duration) * 100);
        }
      });

      audio.addEventListener("play", syncPlayState);
      audio.addEventListener("pause", syncPlayState);
      audio.addEventListener("ended", () => {
        syncPlayState();
        seek.value = "0";
        elapsed.textContent = "0:00";
      });

      seek.addEventListener("input", () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          audio.currentTime = (Number(seek.value) / 100) * audio.duration;
        }
      });
    });
  }

  function initCookieBanner() {
    const banner = document.getElementById("cookie-banner");
    const accept = document.getElementById("cookie-accept");
    if (!banner || !accept) return;

    const key = "voce-cookie-notice";
    if (!localStorage.getItem(key)) {
      banner.hidden = false;
    }

    accept.addEventListener("click", () => {
      localStorage.setItem(key, "1");
      banner.hidden = true;
    });
  }

  function initMediaViewCounters() {
    const badges = Array.from(document.querySelectorAll(".media-views[data-slug]"));
    if (!badges.length) return;

    const formatter = new Intl.NumberFormat("it-IT");

    function renderCount(badge, countEl, value) {
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return;
      const n = Math.floor(value);
      countEl.textContent = formatter.format(n);
      const label = n === 1 ? "1 visualizzazione" : `${n} visualizzazioni`;
      badge.setAttribute("aria-label", label);
      badge.title = label;
      badge.hidden = false;
    }

    badges.forEach((badge) => {
      const countEl = badge.querySelector(".media-views-count");
      const slug = (badge.dataset.slug || "").trim();
      if (!countEl || !slug) return;

      const apiUrl = (badge.dataset.viewsApi || "").trim();
      const namespace = (badge.dataset.viewsNamespace || "").trim();
      const controller = typeof AbortController === "function" ? new AbortController() : null;
      const timeoutId = controller ? setTimeout(() => controller.abort(), 5000) : null;
      const clearTimer = () => {
        if (timeoutId !== null) clearTimeout(timeoutId);
      };

      if (apiUrl) {
        fetch(apiUrl, {
          method: "GET",
          credentials: "omit",
          referrerPolicy: "no-referrer",
          cache: "no-store",
          signal: controller ? controller.signal : undefined,
        })
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (data && typeof data.views === "number") {
              renderCount(badge, countEl, data.views);
            }
          })
          .catch(() => {})
          .finally(clearTimer);
        return;
      }

      if (!namespace) {
        clearTimer();
        return;
      }

      const safeKey = `giornalino-${slug}`.replace(/[^A-Za-z0-9_.-]/g, "-").slice(0, 64);
      const endpoint = `https://abacus.jasoncameron.dev/get/${encodeURIComponent(namespace)}/${encodeURIComponent(safeKey)}`;

      fetch(endpoint, {
        method: "GET",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        cache: "no-store",
        signal: controller ? controller.signal : undefined,
      })
        .then((res) => {
          if (res.status === 404) return { value: 0 };
          return res.ok ? res.json() : null;
        })
        .then((data) => {
          if (data && typeof data.value === "number") {
            renderCount(badge, countEl, data.value);
          }
        })
        .catch(() => {})
        .finally(clearTimer);
    });
  }

  let deferredInstallPrompt = null;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    const installBtn = document.getElementById("pwa-install-btn");
    if (installBtn) {
      installBtn.hidden = false;
    }
  });

  function initPwa() {
    if ("serviceWorker" in navigator) {
      const swMeta = document.querySelector('meta[name="sw-url"]');
      const scopeMeta = document.querySelector('meta[name="sw-scope"]');
      const swUrl = swMeta && swMeta.content ? swMeta.content : null;
      const swScope = scopeMeta && scopeMeta.content ? scopeMeta.content : undefined;
      if (swUrl) {
        const registerSw = () => {
          navigator.serviceWorker
            .register(swUrl, swScope ? { scope: swScope } : undefined)
            .catch(() => {});
        };
        if (document.readyState === "complete") {
          registerSw();
        } else {
          window.addEventListener("load", registerSw);
        }
      }
    }

    const installBtn = document.getElementById("pwa-install-btn");
    if (!installBtn) return;

    if (deferredInstallPrompt) {
      installBtn.hidden = false;
    }

    installBtn.addEventListener("click", () => {
      if (!deferredInstallPrompt) return;
      installBtn.disabled = true;
      const promptEvent = deferredInstallPrompt;
      deferredInstallPrompt = null;
      promptEvent.prompt();
      promptEvent.userChoice
        .catch(() => {})
        .finally(() => {
          installBtn.disabled = false;
          installBtn.hidden = true;
        });
    });

    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      installBtn.hidden = true;
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    revealOnLoad();
    initViewToggle();
    initAudioPlayers();
    initCookieBanner();
    initMediaViewCounters();
    initPwa();
  });

  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      initMediaViewCounters();
    }
  });
})();
