(function () {
  const SOUND_KEY = "voce-flipbook-sound";
  const ZOOM_STEPS = [1, 1.25, 1.5, 1.8, 2.1];
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /**
   * Procedural realistic magazine page-turn sound using Web Audio API.
   * Layered pink-filtered friction, stereo-panned air whoosh, and soft paper settle.
   */
  class PaperSound {
    constructor() {
      this.ctx = null;
      this.noiseBuffer = null;
      this.enabled = localStorage.getItem(SOUND_KEY) !== "0";
      this.lastPlayedAt = 0;
    }

    ensureContext() {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      if (!this.noiseBuffer) {
        const sr = this.ctx.sampleRate;
        const length = Math.floor(sr * 0.65);
        const buffer = this.ctx.createBuffer(1, length, sr);
        const data = buffer.getChannelData(0);
        // Pink-ish noise (Paul Kellet's filter) sounds much closer to real paper than harsh white noise.
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
          b6 = white * 0.115926;
        }
        this.noiseBuffer = buffer;
      }
      return this.ctx;
    }

    unlock() {
      if (this.enabled) {
        this.ensureContext();
      }
    }

    setEnabled(value) {
      this.enabled = Boolean(value);
      localStorage.setItem(SOUND_KEY, this.enabled ? "1" : "0");
      if (this.enabled) {
        this.ensureContext();
      }
    }

    play(direction) {
      if (!this.enabled) return;
      const nowMs = performance.now();
      if (nowMs - this.lastPlayedAt < 180) return;
      this.lastPlayedAt = nowMs;

      const ctx = this.ensureContext();
      if (!ctx || !this.noiseBuffer) return;

      const now = ctx.currentTime;
      const jitter = 0.92 + Math.random() * 0.16;
      const dir = direction === "prev" ? -1 : 1;

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.85, now);

      let destination = ctx.destination;
      if (typeof ctx.createStereoPanner === "function") {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(0.32 * dir, now);
        panner.pan.linearRampToValueAtTime(-0.32 * dir, now + 0.32);
        panner.connect(ctx.destination);
        destination = panner;
      }
      master.connect(destination);

      // Layer 1: Crisp initial corner lift / paper grain friction
      const liftSrc = ctx.createBufferSource();
      liftSrc.buffer = this.noiseBuffer;
      const liftFilter = ctx.createBiquadFilter();
      liftFilter.type = "bandpass";
      liftFilter.frequency.setValueAtTime(2200 * jitter, now);
      liftFilter.frequency.exponentialRampToValueAtTime(1150 * jitter, now + 0.11);
      liftFilter.Q.setValueAtTime(1.5, now);
      const liftGain = ctx.createGain();
      liftGain.gain.setValueAtTime(0.0001, now);
      liftGain.gain.linearRampToValueAtTime(0.28, now + 0.022);
      liftGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      liftSrc.connect(liftFilter);
      liftFilter.connect(liftGain);
      liftGain.connect(master);
      liftSrc.start(now);
      liftSrc.stop(now + 0.14);

      // Layer 2: Aerodynamic sweep of the turning sheet
      const sweepSrc = ctx.createBufferSource();
      sweepSrc.buffer = this.noiseBuffer;
      const sweepFilter = ctx.createBiquadFilter();
      sweepFilter.type = "bandpass";
      sweepFilter.frequency.setValueAtTime(1450 * jitter, now + 0.03);
      sweepFilter.frequency.exponentialRampToValueAtTime(480 * jitter, now + 0.19);
      sweepFilter.frequency.exponentialRampToValueAtTime(920 * jitter, now + 0.31);
      sweepFilter.Q.setValueAtTime(1.15, now + 0.03);
      const sweepGain = ctx.createGain();
      sweepGain.gain.setValueAtTime(0.0001, now + 0.025);
      sweepGain.gain.linearRampToValueAtTime(0.46, now + 0.11);
      sweepGain.gain.exponentialRampToValueAtTime(0.16, now + 0.24);
      sweepGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
      sweepSrc.connect(sweepFilter);
      sweepFilter.connect(sweepGain);
      sweepGain.connect(master);
      sweepSrc.start(now + 0.025, 0.08);
      sweepSrc.stop(now + 0.36);

      // Layer 3: Soft paper settle onto the opposite page
      const settleSrc = ctx.createBufferSource();
      settleSrc.buffer = this.noiseBuffer;
      const settleFilter = ctx.createBiquadFilter();
      settleFilter.type = "lowpass";
      settleFilter.frequency.setValueAtTime(420 * jitter, now + 0.23);
      settleFilter.frequency.exponentialRampToValueAtTime(180, now + 0.34);
      const settleGain = ctx.createGain();
      settleGain.gain.setValueAtTime(0.0001, now + 0.23);
      settleGain.gain.linearRampToValueAtTime(0.32, now + 0.255);
      settleGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      settleSrc.connect(settleFilter);
      settleFilter.connect(settleGain);
      settleGain.connect(master);
      settleSrc.start(now + 0.23, 0.2);
      settleSrc.stop(now + 0.38);
    }
  }

  function initFlipbook() {
    const stage = document.getElementById("fb-stage");
    const viewport = document.getElementById("fb-viewport");
    const zoomWrap = document.getElementById("fb-zoom-wrap");
    const mount = document.getElementById("flipbook-mount");
    if (!stage || !viewport || !zoomWrap || !mount || !window.St || !window.St.PageFlip) {
      return;
    }

    const rawW = Number(stage.dataset.pageWidth) || 905;
    const rawH = Number(stage.dataset.pageHeight) || 1280;
    const totalPages = Number(stage.dataset.pageCount) || 1;
    const aspect = rawW / rawH;

    const btnPrevSide = document.getElementById("fb-prev-side");
    const btnNextSide = document.getElementById("fb-next-side");
    const btnFirst = document.getElementById("fb-first");
    const btnPrev = document.getElementById("fb-prev");
    const btnNext = document.getElementById("fb-next");
    const btnLast = document.getElementById("fb-last");
    const pageForm = document.getElementById("fb-page-form");
    const pageInput = document.getElementById("fb-page-input");
    const btnThumbs = document.getElementById("fb-thumbs-btn");
    const thumbsDrawer = document.getElementById("fb-thumbs-drawer");
    const btnThumbsClose = document.getElementById("fb-thumbs-close");
    const thumbButtons = Array.from(document.querySelectorAll(".fb-thumb-item"));
    const btnZoomOut = document.getElementById("fb-zoom-out");
    const btnZoomIn = document.getElementById("fb-zoom-in");
    const btnZoomReset = document.getElementById("fb-zoom-reset");
    const btnSound = document.getElementById("fb-sound-btn");
    const btnFullscreen = document.getElementById("fb-fullscreen-btn");
    const hint = document.getElementById("fb-hint");

    const sound = new PaperSound();
    const originalPages = Array.from(mount.querySelectorAll(".fb-page"));

    let pageFlip = null;
    let currentPage = 0;
    let currentMode = "landscape";
    let zoomIndex = 0;
    let panX = 0;
    let panY = 0;
    let thumbsHydrated = false;
    let lastPageIndex = 0;

    // Mark eager images loaded when complete
    originalPages.forEach((pageEl) => {
      const img = pageEl.querySelector(".fb-page-img");
      if (!img) return;
      if (img.getAttribute("data-src")) return;
      if (img.complete && img.naturalWidth > 0) {
        pageEl.classList.add("is-loaded");
      } else {
        img.addEventListener("load", () => pageEl.classList.add("is-loaded"), { once: true });
      }
    });

    function loadPageRange(centerIndex) {
      const start = Math.max(0, centerIndex - 3);
      const end = Math.min(originalPages.length - 1, centerIndex + 5);
      for (let i = start; i <= end; i++) {
        const pageEl = originalPages[i];
        const img = pageEl && pageEl.querySelector(".fb-page-img");
        if (!img) continue;
        const lazySrc = img.getAttribute("data-src");
        if (lazySrc) {
          img.removeAttribute("data-src");
          img.addEventListener("load", () => pageEl.classList.add("is-loaded"), { once: true });
          img.src = lazySrc;
        } else if (img.complete && img.naturalWidth > 0) {
          pageEl.classList.add("is-loaded");
        }
      }
    }

    function computeDimensions() {
      const rect = viewport.getBoundingClientRect();
      const portrait = window.innerWidth < 760 || rect.width < 560;
      const availW = Math.max(220, rect.width - 12);
      const availH = Math.max(280, rect.height - 12);

      let pageW;
      let pageH;
      if (portrait) {
        pageH = availH;
        pageW = pageH * aspect;
        if (pageW > availW) {
          pageW = availW;
          pageH = pageW / aspect;
        }
      } else {
        const maxSingleW = availW / 2;
        pageH = availH;
        pageW = pageH * aspect;
        if (pageW > maxSingleW) {
          pageW = maxSingleW;
          pageH = pageW / aspect;
        }
      }

      return {
        width: Math.max(180, Math.floor(pageW)),
        height: Math.max(250, Math.floor(pageH)),
        portrait,
      };
    }

    function formatPageLabel(index) {
      const oneBased = index + 1;
      if (currentMode === "portrait" || index === 0 || oneBased >= totalPages) {
        return String(oneBased);
      }
      const next = Math.min(totalPages, oneBased + 1);
      return oneBased === next ? String(oneBased) : oneBased + "-" + next;
    }

    function syncUI() {
      const atStart = currentPage <= 0;
      const atEnd =
        currentMode === "portrait"
          ? currentPage >= totalPages - 1
          : currentPage >= totalPages - 1 ||
            (currentPage > 0 && currentPage + 1 >= totalPages - 1 && totalPages % 2 === 1 && currentPage === totalPages - 2);

      if (btnPrevSide) btnPrevSide.disabled = atStart;
      if (btnPrev) btnPrev.disabled = atStart;
      if (btnFirst) btnFirst.disabled = atStart;
      if (btnNextSide) btnNextSide.disabled = atEnd;
      if (btnNext) btnNext.disabled = atEnd;
      if (btnLast) btnLast.disabled = atEnd;

      if (pageInput && document.activeElement !== pageInput) {
        pageInput.value = formatPageLabel(currentPage);
      }

      thumbButtons.forEach((btn, idx) => {
        const active =
          idx === currentPage ||
          (currentMode === "landscape" && currentPage > 0 && idx === currentPage + 1);
        btn.classList.toggle("is-current", active);
      });

      const activeBook = document.getElementById("flipbook-mount");
      if (activeBook) {
        const closedFront = currentMode === "landscape" && currentPage === 0;
        const closedBack =
          currentMode === "landscape" &&
          totalPages % 2 === 0 &&
          currentPage >= totalPages - 1;
        activeBook.classList.toggle("is-cover-front", closedFront);
        activeBook.classList.toggle("is-cover-back", closedBack);
      }

      loadPageRange(currentPage);
    }

    function syncSoundUI() {
      if (!btnSound) return;
      btnSound.setAttribute("aria-pressed", sound.enabled ? "true" : "false");
      btnSound.classList.toggle("is-active", sound.enabled);
      btnSound.setAttribute(
        "aria-label",
        sound.enabled ? "Disattiva suono sfoglio" : "Attiva suono sfoglio"
      );
    }

    function applyZoom() {
      const scale = ZOOM_STEPS[zoomIndex];
      const zoomed = scale > 1;
      if (!zoomed) {
        panX = 0;
        panY = 0;
      } else {
        const maxPanX = (viewport.clientWidth * (scale - 1)) / 2 + 60;
        const maxPanY = (viewport.clientHeight * (scale - 1)) / 2 + 60;
        panX = Math.max(-maxPanX, Math.min(maxPanX, panX));
        panY = Math.max(-maxPanY, Math.min(maxPanY, panY));
      }

      viewport.classList.toggle("is-zoomed", zoomed);
      zoomWrap.style.transform =
        "translate3d(" + panX + "px, " + panY + "px, 0) scale(" + scale + ")";

      if (btnZoomReset) btnZoomReset.textContent = Math.round(scale * 100) + "%";
      if (btnZoomOut) btnZoomOut.disabled = zoomIndex <= 0;
      if (btnZoomIn) btnZoomIn.disabled = zoomIndex >= ZOOM_STEPS.length - 1;
    }

    function hideHint() {
      if (hint) hint.classList.add("is-hidden");
    }

    function mountBook(startIndex) {
      const dims = computeDimensions();
      if (pageFlip) {
        try {
          pageFlip.destroy();
        } catch (_) {}
      }

      // Recreate clean mount node & re-attach original pages cleanly
      zoomWrap.innerHTML = "";
      const freshMount = document.createElement("div");
      freshMount.className = "fb-book";
      freshMount.id = "flipbook-mount";
      freshMount.setAttribute("aria-label", "Rivista sfogliabile");
      originalPages.forEach((p) => {
        p.classList.remove("--left", "--right", "--simple", "--active");
        p.removeAttribute("style");
        freshMount.appendChild(p);
      });
      zoomWrap.appendChild(freshMount);

      currentMode = dims.portrait ? "portrait" : "landscape";
      pageFlip = new window.St.PageFlip(freshMount, {
        width: dims.width,
        height: dims.height,
        size: "fixed",
        startPage: startIndex,
        showCover: true,
        usePortrait: dims.portrait,
        flippingTime: reducedMotion ? 180 : 720,
        maxShadowOpacity: 0.45,
        drawShadow: true,
        mobileScrollSupport: false,
        useMouseEvents: true,
        swipeDistance: 26,
        showPageCorners: true,
        disableFlipByClick: false,
      });

      pageFlip.loadFromHTML(freshMount.querySelectorAll(".fb-page"));

      pageFlip.on("flip", (e) => {
        const nextIdx = typeof e.data === "number" ? e.data : pageFlip.getCurrentPageIndex();
        const dir = nextIdx < lastPageIndex ? "prev" : "next";
        lastPageIndex = nextIdx;
        currentPage = nextIdx;
        sound.play(dir);
        hideHint();
        syncUI();
      });

      pageFlip.on("changeOrientation", (e) => {
        if (e && e.data) {
          currentMode = e.data;
          syncUI();
        }
      });

      currentPage = startIndex;
      lastPageIndex = startIndex;
      syncUI();
    }

    // Unlock audio context cleanly on first user interaction
    const unlockOnce = () => {
      sound.unlock();
      window.removeEventListener("pointerdown", unlockOnce);
      window.removeEventListener("keydown", unlockOnce);
    };
    window.addEventListener("pointerdown", unlockOnce, { passive: true });
    window.addEventListener("keydown", unlockOnce);

    // Navigation helpers
    function goPrev() {
      if (!pageFlip) return;
      sound.unlock();
      pageFlip.flipPrev();
    }

    function goNext() {
      if (!pageFlip) return;
      sound.unlock();
      pageFlip.flipNext();
    }

    function goToPage(zeroBasedIndex) {
      if (!pageFlip) return;
      const clamped = Math.max(0, Math.min(totalPages - 1, zeroBasedIndex));
      if (clamped === currentPage) return;
      sound.unlock();
      const dir = clamped < currentPage ? "prev" : "next";
      if (Math.abs(clamped - currentPage) <= 2) {
        pageFlip.flip(clamped);
      } else {
        pageFlip.turnToPage(clamped);
        currentPage = clamped;
        lastPageIndex = clamped;
        sound.play(dir);
        syncUI();
      }
      hideHint();
    }

    if (btnPrevSide) btnPrevSide.addEventListener("click", goPrev);
    if (btnNextSide) btnNextSide.addEventListener("click", goNext);
    if (btnPrev) btnPrev.addEventListener("click", goPrev);
    if (btnNext) btnNext.addEventListener("click", goNext);
    if (btnFirst) btnFirst.addEventListener("click", () => goToPage(0));
    if (btnLast) btnLast.addEventListener("click", () => goToPage(totalPages - 1));

    if (pageForm && pageInput) {
      pageForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const match = pageInput.value.match(/\d+/);
        if (match) {
          const num = parseInt(match[0], 10);
          if (!Number.isNaN(num)) {
            goToPage(num - 1);
          }
        }
        pageInput.blur();
      });
      pageInput.addEventListener("focus", () => pageInput.select());
      pageInput.addEventListener("blur", () => {
        pageInput.value = formatPageLabel(currentPage);
      });
    }

    // Sound toggle
    syncSoundUI();
    if (btnSound) {
      btnSound.addEventListener("click", () => {
        sound.setEnabled(!sound.enabled);
        syncSoundUI();
        if (sound.enabled) {
          sound.play("next");
        }
      });
    }

    // Zoom & pan
    if (btnZoomIn) {
      btnZoomIn.addEventListener("click", () => {
        if (zoomIndex < ZOOM_STEPS.length - 1) {
          zoomIndex++;
          applyZoom();
        }
      });
    }
    if (btnZoomOut) {
      btnZoomOut.addEventListener("click", () => {
        if (zoomIndex > 0) {
          zoomIndex--;
          applyZoom();
        }
      });
    }
    if (btnZoomReset) {
      btnZoomReset.addEventListener("click", () => {
        zoomIndex = 0;
        applyZoom();
      });
    }

    viewport.addEventListener("dblclick", () => {
      zoomIndex = zoomIndex === 0 ? 2 : 0;
      applyZoom();
    });

    let panning = false;
    let panStartX = 0;
    let panStartY = 0;
    let panOriginX = 0;
    let panOriginY = 0;

    viewport.addEventListener("pointerdown", (e) => {
      if (ZOOM_STEPS[zoomIndex] <= 1) return;
      panning = true;
      panStartX = e.clientX;
      panStartY = e.clientY;
      panOriginX = panX;
      panOriginY = panY;
      viewport.classList.add("is-panning");
      viewport.setPointerCapture(e.pointerId);
    });

    viewport.addEventListener("pointermove", (e) => {
      if (!panning) return;
      panX = panOriginX + (e.clientX - panStartX);
      panY = panOriginY + (e.clientY - panStartY);
      applyZoom();
    });

    const endPan = () => {
      if (!panning) return;
      panning = false;
      viewport.classList.remove("is-panning");
    };
    viewport.addEventListener("pointerup", endPan);
    viewport.addEventListener("pointercancel", endPan);

    // Thumbnails drawer
    function toggleThumbs(open) {
      if (!thumbsDrawer || !btnThumbs) return;
      const shouldOpen = typeof open === "boolean" ? open : thumbsDrawer.hidden;
      thumbsDrawer.hidden = !shouldOpen;
      btnThumbs.setAttribute("aria-expanded", shouldOpen ? "true" : "false");
      btnThumbs.classList.toggle("is-active", shouldOpen);
      if (shouldOpen && !thumbsHydrated) {
        thumbsHydrated = true;
        thumbButtons.forEach((btn) => {
          const img = btn.querySelector("img[data-thumb-src]");
          if (img) {
            img.src = img.getAttribute("data-thumb-src");
            img.removeAttribute("data-thumb-src");
          }
        });
      }
      if (shouldOpen) {
        const currentThumb = thumbsDrawer.querySelector(".fb-thumb-item.is-current");
        if (currentThumb) {
          currentThumb.scrollIntoView({ block: "nearest", inline: "center" });
        }
      }
    }

    if (btnThumbs) btnThumbs.addEventListener("click", () => toggleThumbs());
    if (btnThumbsClose) btnThumbsClose.addEventListener("click", () => toggleThumbs(false));
    thumbButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-page"));
        if (!Number.isNaN(idx)) {
          goToPage(idx);
          toggleThumbs(false);
        }
      });
    });

    // Fullscreen
    function toggleFullscreen() {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    }
    if (btnFullscreen) {
      if (!document.fullscreenEnabled) {
        btnFullscreen.style.display = "none";
      } else {
        btnFullscreen.addEventListener("click", toggleFullscreen);
        document.addEventListener("fullscreenchange", () => {
          const active = Boolean(document.fullscreenElement);
          btnFullscreen.setAttribute("aria-pressed", active ? "true" : "false");
          btnFullscreen.classList.toggle("is-active", active);
        });
      }
    }

    // Keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      if (document.activeElement === pageInput) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        goNext();
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        goPrev();
      } else if (e.key === "Home") {
        e.preventDefault();
        goToPage(0);
      } else if (e.key === "End") {
        e.preventDefault();
        goToPage(totalPages - 1);
      } else if (e.key === "+" || e.key === "=") {
        if (zoomIndex < ZOOM_STEPS.length - 1) {
          zoomIndex++;
          applyZoom();
        }
      } else if (e.key === "-") {
        if (zoomIndex > 0) {
          zoomIndex--;
          applyZoom();
        }
      } else if (e.key === "0") {
        zoomIndex = 0;
        applyZoom();
      } else if (e.key === "m" || e.key === "M") {
        sound.setEnabled(!sound.enabled);
        syncSoundUI();
      } else if (e.key === "f" || e.key === "F") {
        toggleFullscreen();
      } else if (e.key === "Escape") {
        if (thumbsDrawer && !thumbsDrawer.hidden) {
          toggleThumbs(false);
        } else if (zoomIndex > 0) {
          zoomIndex = 0;
          applyZoom();
        }
      }
    });

    // Responsive remount on resize / orientation change
    let resizeTimer = null;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        zoomIndex = 0;
        applyZoom();
        mountBook(currentPage);
      }, 200);
    });

    // Initial mount & hint timeout
    applyZoom();
    mountBook(0);
    setTimeout(hideHint, 5500);
  }

  function initViewCounter() {
    const badge = document.getElementById("fb-views");
    const countEl = document.getElementById("fb-views-count");
    if (!badge || !countEl) return;

    const slug = (badge.dataset.slug || "").trim();
    if (!slug) return;

    const apiUrl = (badge.dataset.viewsApi || "").trim();
    const namespace = (badge.dataset.viewsNamespace || "").trim();

    function renderCount(value) {
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return;
      const n = Math.floor(value);
      countEl.textContent = new Intl.NumberFormat("it-IT").format(n);
      const label = n === 1 ? "1 visualizzazione" : `${n} visualizzazioni`;
      badge.setAttribute("aria-label", label);
      badge.title = label;
      badge.hidden = false;
    }

    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 5000) : null;
    const clearTimer = () => {
      if (timeoutId !== null) clearTimeout(timeoutId);
    };

    if (apiUrl) {
      fetch(apiUrl, {
        method: "POST",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        cache: "no-store",
        signal: controller ? controller.signal : undefined,
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && typeof data.views === "number") {
            renderCount(data.views);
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
    const isLocalPreview =
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1" ||
      window.location.protocol === "file:";
    const action = isLocalPreview ? "get" : "hit";
    const endpoint = `https://abacus.jasoncameron.dev/${action}/${encodeURIComponent(namespace)}/${encodeURIComponent(safeKey)}`;

    fetch(endpoint, {
      method: "GET",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
      signal: controller ? controller.signal : undefined,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.value === "number") {
          renderCount(data.value);
        }
      })
      .catch(() => {})
      .finally(clearTimer);
  }

  function initPwa() {
    if (!("serviceWorker" in navigator)) return;
    const swMeta = document.querySelector('meta[name="sw-url"]');
    const scopeMeta = document.querySelector('meta[name="sw-scope"]');
    const swUrl = swMeta && swMeta.content ? swMeta.content : null;
    const swScope = scopeMeta && scopeMeta.content ? scopeMeta.content : undefined;
    if (!swUrl) return;
    window.addEventListener("load", () => {
      navigator.serviceWorker
        .register(swUrl, swScope ? { scope: swScope } : undefined)
        .catch(() => {});
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initFlipbook();
    initViewCounter();
    initPwa();
  });
})();
