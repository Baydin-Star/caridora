/* ==========================================================================
   CARIDORA 2.0 — Complete Interactive Storefront, Water Lab & Telemetry Engine
   ========================================================================== */
(function () {
  "use strict";

  const CONFIG = window.CARIDORA_CONFIG;
  const HERO_CHAPTERS = window.CARIDORA_HERO_CHAPTERS || [];
  const PRODUCTS = window.CARIDORA_PRODUCTS || [];
  const RACKS = window.CARIDORA_RACK_ARCHIVE || [];

  const state = {
    heroIdx: 0,
    heroSource: "flow",
    heroPaused: false,
    catTab: "all",
    searchQuery: "",
    difficulty: "all",
    sortBy: "featured",
    selectedTiers: {},
    cardVideoSource: {},
    favorites: loadStorage("caridora_favs_v2", []),
    compareList: loadStorage("caridora_cmp_v2", []),
    cart: loadStorage("caridora_cart_v2", []),
    paymentMethod: "eft",
    labPreset: "tap",
    labPh: 7.3,
    labTds: 220,
    labLiters: 40,
    activeRackId: RACKS[0] ? RACKS[0].id : null
  };

  PRODUCTS.forEach(function (p) {
    state.selectedTiers[p.id] = p.tiers[0].id;
    state.cardVideoSource[p.id] = "flow";
  });

  function loadStorage(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveStorage(key, val) {
    try {
      window.localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  function formatTL(amount) {
    return (
      Number(amount).toLocaleString("tr-TR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }) + " TL"
    );
  }

  /* Sonner-Style Non-Blocking Toast System */
  function showToast(message, actionLabel, onAction) {
    const viewport = document.getElementById("toastViewport");
    if (!viewport) return;

    const toast = document.createElement("div");
    toast.className = "toast";

    const span = document.createElement("span");
    span.textContent = message;
    toast.appendChild(span);

    if (actionLabel && typeof onAction === "function") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn--sm";
      btn.textContent = actionLabel;
      btn.addEventListener("click", function () {
        onAction();
        toast.remove();
      });
      toast.appendChild(btn);
    }

    viewport.appendChild(toast);
    let timer = window.setTimeout(function () {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(8px) scale(0.96)";
      window.setTimeout(function () {
        toast.remove();
      }, 200);
    }, 3400);

    toast.addEventListener("mouseenter", function () {
      clearTimeout(timer);
    });
    toast.addEventListener("mouseleave", function () {
      timer = window.setTimeout(function () {
        toast.remove();
      }, 1800);
    });
  }

  /* Reduced Motion & Lazy Media Fallback (Modern Web Guidance) */
  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  function syncReducedMotion(prefersReduced) {
    state.heroPaused = prefersReduced;
    const heroPauseBtn = document.getElementById("heroPauseToggle");
    if (heroPauseBtn) {
      heroPauseBtn.textContent = prefersReduced ? "Oynat" : "Duraklat";
    }
    document.querySelectorAll("video").forEach(function (v) {
      if (prefersReduced) v.pause();
      else if (v.hasAttribute("autoplay")) v.play().catch(function () {});
    });
  }

  function initLazyVideoFallback() {
    if (Object.hasOwn(HTMLMediaElement.prototype, "loading") || !("IntersectionObserver" in window)) {
      return;
    }
    const io = new IntersectionObserver(
      function (entries, obs) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          const v = entry.target;
          v.preload = "metadata";
          v.load();
          if (!reducedMotionQuery.matches && v.hasAttribute("autoplay")) {
            v.play().catch(function () {});
          }
          obs.unobserve(v);
        });
      },
      { rootMargin: "260px 0px" }
    );

    document.querySelectorAll('video[loading="lazy"]').forEach(function (v) {
      if (v.dataset.ioBound) return;
      v.dataset.ioBound = "1";
      v.preload = "none";
      io.observe(v);
    });
  }

  function bindDialogLightDismiss(dialog) {
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;
    dialog.addEventListener("click", function (e) {
      if (e.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      const inside =
        r.top <= e.clientY &&
        e.clientY <= r.top + r.height &&
        r.left <= e.clientX &&
        e.clientX <= r.left + r.width;
      if (!inside) dialog.close();
    });
  }

  /* Live Dispatch Schedule Banner */
  function initLiveDispatchBanner() {
    const el = document.getElementById("liveDispatchStatus");
    if (!el) return;
    const day = new Date().getDay(); // 0 Sun, 1 Mon, 2 Tue, 3 Wed, 4 Thu, 5 Fri, 6 Sat
    let msg = "Pazartesi 14:00 Ekspres Canlı Çıkış (Hafta Sonu Depo Beklemesiz)";
    if (day === 1 || day === 2) {
      msg = "Yarın 14:00 Canlı Sevkiyat Çıkışı Aktif · Termal EPS Zırh Hazır";
    } else if (day === 3) {
      msg = "Çarşamba Haftanın Son Canlı Çıkışı · Hafta Sonu Bekleme Riski Sıfır";
    }
    el.textContent = "Canlı Sevkiyat Takvimi: " + msg;
  }

  /* 1. Hero Dual-Source Cinema Console */
  function renderHeroChapters() {
    const wrap = document.getElementById("heroChapterTabs");
    if (!wrap) return;
    wrap.innerHTML = HERO_CHAPTERS.map(function (c, idx) {
      return (
        '<button type="button" class="chapter-tab' +
        (idx === state.heroIdx ? " is-active" : "") +
        '" data-hero-idx="' +
        idx +
        '">' +
        "<strong>" +
        c.label +
        "</strong>" +
        "<span>" +
        c.grade +
        "</span>" +
        "</button>"
      );
    }).join("");
  }

  function updateHeroStage() {
    const chapter = HERO_CHAPTERS[state.heroIdx];
    if (!chapter) return;

    const video = document.getElementById("heroMainVideo");
    const source = document.getElementById("heroMainSource");
    const isAuth = state.heroSource === "auth";
    const nextVideo = isAuth ? chapter.authVideo : chapter.flowVideo;
    const nextPoster = isAuth ? chapter.authPoster : chapter.flowPoster;

    document.getElementById("heroTankBadge").textContent = chapter.tankCode;
    document.getElementById("heroGradeBadge").textContent = chapter.grade;
    document.getElementById("heroModeIndicator").textContent = isAuth
      ? "Üretimhane Orijinal 720p HD Kayıt"
      : "Google Flow 4K Makro Sinema";
    document.getElementById("heroTelePh").textContent = chapter.ph;
    document.getElementById("heroTeleTds").textContent = chapter.tds;
    document.getElementById("heroTeleGh").textContent = chapter.ghKh;
    document.getElementById("heroTeleTemp").textContent = chapter.temp;

    const inspectBtn = document.getElementById("heroInspectBtn");
    if (inspectBtn) inspectBtn.setAttribute("data-hero-product", chapter.id);

    document.querySelectorAll("[data-hero-idx]").forEach(function (b, idx) {
      b.classList.toggle("is-active", idx === state.heroIdx);
    });
    document.querySelectorAll("[data-hero-source]").forEach(function (b) {
      b.classList.toggle("is-active", b.getAttribute("data-hero-source") === state.heroSource);
    });

    if (video && video.dataset.activeSrc !== nextVideo) {
      video.dataset.activeSrc = nextVideo;
      video.poster = nextPoster;
      if (source) source.remove();
      video.src = nextVideo;
      video.load();
      if (!state.heroPaused && !reducedMotionQuery.matches) {
        video.play().catch(function () {});
      }
    }
  }

  function initHeroConsole() {
    renderHeroChapters();

    const chapterWrap = document.getElementById("heroChapterTabs");
    if (chapterWrap) {
      chapterWrap.addEventListener("click", function (e) {
        const btn = e.target.closest("[data-hero-idx]");
        if (!btn) return;
        state.heroIdx = Number(btn.getAttribute("data-hero-idx")) || 0;
        updateHeroStage();
      });
    }

    document.querySelectorAll("[data-hero-source]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.heroSource = btn.getAttribute("data-hero-source");
        updateHeroStage();
      });
    });

    const pauseBtn = document.getElementById("heroPauseToggle");
    if (pauseBtn) {
      pauseBtn.addEventListener("click", function () {
        const video = document.getElementById("heroMainVideo");
        if (!video) return;
        state.heroPaused = !state.heroPaused;
        if (state.heroPaused) {
          video.pause();
          pauseBtn.textContent = "Oynat";
        } else {
          video.play().catch(function () {});
          pauseBtn.textContent = "Duraklat";
        }
      });
    }

    const inspectBtn = document.getElementById("heroInspectBtn");
    if (inspectBtn) {
      inspectBtn.addEventListener("click", function () {
        openProductDetail(inspectBtn.getAttribute("data-hero-product"));
      });
    }
  }

  /* 2. Storefront Filtering, Sorting & Rendering */
  function getVisibleProducts() {
    const q = state.searchQuery.trim().toLowerCase();

    const filtered = PRODUCTS.filter(function (p) {
      if (state.catTab === "favorites") {
        if (state.favorites.indexOf(p.id) === -1) return false;
      } else if (state.catTab !== "all" && p.category !== state.catTab) {
        return false;
      }

      if (state.difficulty !== "all" && p.difficulty !== state.difficulty) {
        return false;
      }

      if (q) {
        const hay = (
          p.name +
          " " +
          p.scientific +
          " " +
          p.gradeBadge +
          " " +
          p.sku +
          " " +
          p.params.ph +
          " " +
          p.params.tds
        ).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    return filtered.sort(function (a, b) {
      const priceA = a.tiers[0].price;
      const priceB = b.tiers[0].price;
      if (state.sortBy === "price-asc") return priceA - priceB;
      if (state.sortBy === "price-desc") return priceB - priceA;
      if (state.sortBy === "stock-desc") return b.stockCount - a.stockCount;
      return a.featuredRank - b.featuredRank;
    });
  }

  function renderStorefront() {
    const grid = document.getElementById("productGrid");
    const summaryEl = document.getElementById("storeResultSummary");
    const resetBtn = document.getElementById("resetFiltersBtn");
    if (!grid) return;

    const items = getVisibleProducts();
    const isFiltered =
      state.catTab !== "all" || state.searchQuery.trim() !== "" || state.difficulty !== "all";
    if (resetBtn) resetBtn.style.display = isFiltered ? "inline-flex" : "none";
    if (summaryEl) {
      summaryEl.textContent =
        items.length +
        " ürün gösteriliyor · %100 Canlı Varış Garantisi ve 1.500 TL üzeri ücretsiz termal kargo.";
    }

    if (!items.length) {
      grid.innerHTML =
        '<div style="grid-column:1/-1;padding:2.5rem;text-align:center;background:var(--surface-1);border:1px solid var(--border);border-radius:10px;">' +
        '<strong style="font-size:1.1rem;display:block;margin-bottom:0.5rem;">Aramanızla eşleşen sonuç bulunamadı</strong>' +
        '<p style="color:var(--muted);margin-bottom:1rem;">Filtreleri sıfırlayarak tüm safkan kolonileri ve biyotop tasarımlarını görüntüleyebilirsiniz.</p>' +
        '<button type="button" class="btn btn--secondary" id="emptyResetBtn">Tüm Koleksiyonu Göster</button>' +
        "</div>";
      const emptyBtn = document.getElementById("emptyResetBtn");
      if (emptyBtn) emptyBtn.addEventListener("click", resetStoreFilters);
      return;
    }

    grid.innerHTML = items
      .map(function (p) {
        const tierId = state.selectedTiers[p.id] || p.tiers[0].id;
        const activeTier =
          p.tiers.find(function (t) {
            return t.id === tierId;
          }) || p.tiers[0];

        const srcMode = state.cardVideoSource[p.id] || "flow";
        const videoSrc = srcMode === "auth" ? p.authVideo : p.flowVideo;
        const posterSrc = srcMode === "auth" ? p.authPoster : p.flowPoster;
        const isFav = state.favorites.indexOf(p.id) !== -1;
        const isCmp = state.compareList.indexOf(p.id) !== -1;

        const unitPrice = activeTier.totalUnits > 1
          ? "Canlı başı " + formatTL(activeTier.price / activeTier.totalUnits)
          : "SKU: " + p.sku;

        const waterPillClass =
          p.waterProfile === "ro"
            ? "pill pill--ocean"
            : p.waterProfile === "tap"
              ? "pill pill--emerald"
              : "pill pill--accent";
        const waterLabel =
          p.waterProfile === "ro"
            ? "RO Osmos · " + p.gradeBadge
            : p.waterProfile === "tap"
              ? "Çeşme Suyu · " + p.gradeBadge
              : p.gradeBadge;

        const tiersHtml = p.tiers
          .map(function (t) {
            return (
              '<button type="button" class="tier-option' +
              (t.id === activeTier.id ? " is-active" : "") +
              '" data-select-tier="' +
              p.id +
              '" data-tier-id="' +
              t.id +
              '">' +
              "<strong>" +
              t.label +
              "</strong>" +
              "<span>" +
              t.sub +
              "</span>" +
              "</button>"
            );
          })
          .join("");

        return (
          '<article class="p-card" data-pcard="' +
          p.id +
          '">' +
          '<div class="p-card__media" style="background-image:url(\'' +
          posterSrc +
          '\')">' +
          '<video loading="lazy" autoplay muted loop playsinline width="1280" height="720" preload="metadata" poster="' +
          posterSrc +
          '" src="' +
          videoSrc +
          '"></video>' +
          '<div class="p-card__overlay-top">' +
          '<span class="' +
          waterPillClass +
          '">' +
          waterLabel +
          "</span>" +
          '<div class="p-card__quick-icons">' +
          '<button type="button" class="mini-icon-btn' +
          (isCmp ? " is-active" : "") +
          '" data-toggle-cmp="' +
          p.id +
          '" title="Karşılaştırmaya ekle" aria-label="Karşılaştır">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>' +
          "</button>" +
          '<button type="button" class="mini-icon-btn' +
          (isFav ? " is-active" : "") +
          '" data-toggle-fav="' +
          p.id +
          '" title="Favorilere ekle" aria-label="Favori">' +
          '<svg viewBox="0 0 24 24" fill="' +
          (isFav ? "currentColor" : "none") +
          '" stroke="currentColor" stroke-width="2"><path d="M12 21s-6.7-4.35-9.33-8.18C.8 10.1 2.08 5.8 5.88 4.68c2.16-.64 4.46.18 6.12 2.04 1.66-1.86 3.96-2.68 6.12-2.04 3.8 1.12 5.08 5.42 3.21 8.14C18.7 16.65 12 21 12 21z"/></svg>' +
          "</button>" +
          "</div>" +
          "</div>" +
          '<div class="p-card__overlay-bottom">' +
          '<span class="pill mono">Stok: ' +
          p.stockCount +
          " · " +
          p.tankRef +
          "</span>" +
          '<button type="button" class="video-switch-pill" data-card-video="' +
          p.id +
          '">' +
          (srcMode === "flow" ? "⇄ Üretimhane HD" : "⇄ 4K Stüdyo Makro") +
          "</button>" +
          "</div>" +
          "</div>" +
          '<div class="p-card__body">' +
          '<div class="p-card__header">' +
          "<div>" +
          '<h3 class="p-card__title">' +
          p.name +
          "</h3>" +
          '<p class="p-card__latin">' +
          p.scientific +
          "</p>" +
          "</div>" +
          '<div class="p-card__price-box">' +
          '<span class="p-card__price">' +
          formatTL(activeTier.price) +
          "</span>" +
          '<span class="p-card__unit-price tabular">' +
          unitPrice +
          "</span>" +
          "</div>" +
          "</div>" +
          '<div class="p-card__specs">' +
          '<div class="spec-box"><small>HEDEF pH</small><strong>' +
          p.params.ph +
          "</strong></div>" +
          '<div class="spec-box"><small>TDS ARALIĞI</small><strong>' +
          p.params.tds +
          "</strong></div>" +
          '<div class="spec-box"><small>SU / FORM</small><strong>' +
          p.params.temp +
          "</strong></div>" +
          "</div>" +
          '<div class="p-card__tiers" role="group" aria-label="Paket seçimi">' +
          tiersHtml +
          "</div>" +
          '<div class="p-card__actions">' +
          '<button type="button" class="btn" data-add-item="' +
          p.id +
          '">Sepete Ekle</button>' +
          '<button type="button" class="btn btn--secondary" data-open-pdp="' +
          p.id +
          '">Detay</button>' +
          '<button type="button" class="btn btn--wa-mini" data-wa-card="' +
          p.id +
          '" title="WhatsApp ile bu tür hakkında sor veya tank videosu iste" aria-label="WhatsApp ile sor">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>' +
          "</button>" +
          "</div>" +
          "</div>" +
          "</article>"
        );
      })
      .join("");

    initLazyVideoFallback();
    if (reducedMotionQuery.matches) syncReducedMotion(true);
  }

  function resetStoreFilters() {
    state.catTab = "all";
    state.searchQuery = "";
    state.difficulty = "all";
    state.sortBy = "featured";
    const sInput = document.getElementById("storeSearchInput");
    const dSel = document.getElementById("storeDifficultySelect");
    const sortSel = document.getElementById("storeSortSelect");
    if (sInput) sInput.value = "";
    if (dSel) dSel.value = "all";
    if (sortSel) sortSel.value = "featured";
    syncCategoryTabUI();
    renderStorefront();
  }

  function syncCategoryTabUI() {
    document.querySelectorAll("[data-cat-tab]").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-cat-tab") === state.catTab);
    });
  }

  function jumpToCategory(cat) {
    state.catTab = cat;
    syncCategoryTabUI();
    renderStorefront();
    const storeSec = document.getElementById("magaza");
    if (storeSec) storeSec.scrollIntoView({ behavior: reducedMotionQuery.matches ? "auto" : "smooth" });
  }

  function toggleFavorite(productId) {
    const idx = state.favorites.indexOf(productId);
    const p = PRODUCTS.find(function (x) {
      return x.id === productId;
    });
    if (idx === -1) {
      state.favorites.push(productId);
      showToast((p ? p.name : "Ürün") + " favorilerinize eklendi.");
    } else {
      state.favorites.splice(idx, 1);
      showToast((p ? p.name : "Ürün") + " favorilerden çıkarıldı.");
    }
    saveStorage("caridora_favs_v2", state.favorites);
    updateHeaderCounters();
    if (state.catTab === "favorites") {
      renderStorefront();
    } else {
      const btn = document.querySelector('[data-toggle-fav="' + productId + '"]');
      if (btn) {
        const active = state.favorites.indexOf(productId) !== -1;
        btn.classList.toggle("is-active", active);
        const path = btn.querySelector("svg");
        if (path) path.setAttribute("fill", active ? "currentColor" : "none");
      }
    }
  }

  function toggleCompare(productId) {
    const idx = state.compareList.indexOf(productId);
    const p = PRODUCTS.find(function (x) {
      return x.id === productId;
    });
    if (idx === -1) {
      if (state.compareList.length >= 3) {
        showToast("En fazla 3 ürünü yan yana karşılaştırabilirsiniz.", "Tabloyu Aç", openCompareModal);
        return;
      }
      state.compareList.push(productId);
      showToast((p ? p.name : "Ürün") + " karşılaştırma listesine eklendi.", "Karşılaştır", openCompareModal);
    } else {
      state.compareList.splice(idx, 1);
    }
    saveStorage("caridora_cmp_v2", state.compareList);
    updateHeaderCounters();
    const cmpBtn = document.querySelector('[data-toggle-cmp="' + productId + '"]');
    if (cmpBtn) {
      cmpBtn.classList.toggle("is-active", state.compareList.indexOf(productId) !== -1);
    }
  }

  function initStoreEvents() {
    document.querySelectorAll("[data-jump-category]").forEach(function (el) {
      el.addEventListener("click", function () {
        jumpToCategory(el.getAttribute("data-jump-category"));
      });
    });

    document.querySelectorAll("[data-cat-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const next = btn.getAttribute("data-cat-tab");
        const run = function () {
          state.catTab = next;
          syncCategoryTabUI();
          renderStorefront();
        };
        if (document.startViewTransition && !reducedMotionQuery.matches) {
          document.startViewTransition(run);
        } else {
          run();
        }
      });
    });

    const searchInput = document.getElementById("storeSearchInput");
    if (searchInput) {
      searchInput.addEventListener("input", function () {
        state.searchQuery = searchInput.value;
        renderStorefront();
      });
    }

    const diffSelect = document.getElementById("storeDifficultySelect");
    if (diffSelect) {
      diffSelect.addEventListener("change", function () {
        state.difficulty = diffSelect.value;
        renderStorefront();
      });
    }

    const sortSelect = document.getElementById("storeSortSelect");
    if (sortSelect) {
      sortSelect.addEventListener("change", function () {
        state.sortBy = sortSelect.value;
        renderStorefront();
      });
    }

    const resetBtn = document.getElementById("resetFiltersBtn");
    if (resetBtn) resetBtn.addEventListener("click", resetStoreFilters);

    const favHeaderBtn = document.getElementById("filterFavsHeaderBtn");
    if (favHeaderBtn) {
      favHeaderBtn.addEventListener("click", function () {
        jumpToCategory("favorites");
      });
    }

    const grid = document.getElementById("productGrid");
    if (grid) {
      grid.addEventListener("click", function (e) {
        const tierBtn = e.target.closest("[data-select-tier]");
        if (tierBtn) {
          const pid = tierBtn.getAttribute("data-select-tier");
          const tid = tierBtn.getAttribute("data-tier-id");
          state.selectedTiers[pid] = tid;
          const card = tierBtn.closest("[data-pcard]");
          const prod = PRODUCTS.find(function (x) { return x.id === pid; });
          if (card && prod) {
            const tier = prod.tiers.find(function (t) { return t.id === tid; }) || prod.tiers[0];
            const priceEl = card.querySelector(".p-card__price");
            const unitEl = card.querySelector(".p-card__unit-price");
            if (priceEl) priceEl.textContent = formatTL(tier.price);
            if (unitEl) {
              unitEl.textContent = tier.totalUnits > 1
                ? "Canlı başı " + formatTL(tier.price / tier.totalUnits)
                : "SKU: " + prod.sku;
            }
            card.querySelectorAll("[data-select-tier]").forEach(function (b) {
              b.classList.toggle("is-active", b === tierBtn);
            });
          }
          return;
        }
        const vidBtn = e.target.closest("[data-card-video]");
        if (vidBtn) {
          const pid = vidBtn.getAttribute("data-card-video");
          const nextMode = state.cardVideoSource[pid] === "auth" ? "flow" : "auth";
          state.cardVideoSource[pid] = nextMode;
          const card = vidBtn.closest("[data-pcard]");
          const prod = PRODUCTS.find(function (x) { return x.id === pid; });
          if (card && prod) {
            const v = card.querySelector("video");
            const mediaBox = card.querySelector(".p-card__media");
            const nextSrc = nextMode === "auth" ? prod.authVideo : prod.flowVideo;
            const nextPoster = nextMode === "auth" ? prod.authPoster : prod.flowPoster;
            vidBtn.textContent = nextMode === "flow" ? "⇄ Üretimhane HD" : "⇄ 4K Stüdyo Makro";
            if (mediaBox) mediaBox.style.backgroundImage = "url('" + nextPoster + "')";
            if (v) {
              v.removeAttribute("loading");
              v.poster = nextPoster;
              v.src = nextSrc;
              v.load();
              if (!reducedMotionQuery.matches) v.play().catch(function () {});
            }
          }
          return;
        }
        const favBtn = e.target.closest("[data-toggle-fav]");
        if (favBtn) {
          toggleFavorite(favBtn.getAttribute("data-toggle-fav"));
          return;
        }
        const cmpBtn = e.target.closest("[data-toggle-cmp]");
        if (cmpBtn) {
          toggleCompare(cmpBtn.getAttribute("data-toggle-cmp"));
          return;
        }
        const addBtn = e.target.closest("[data-add-item]");
        if (addBtn) {
          const pid = addBtn.getAttribute("data-add-item");
          addToCart(pid, state.selectedTiers[pid], true);
          return;
        }
        const pdpBtn = e.target.closest("[data-open-pdp]");
        if (pdpBtn) {
          openProductDetail(pdpBtn.getAttribute("data-open-pdp"));
          return;
        }
        const waBtn = e.target.closest("[data-wa-card]");
        if (waBtn) {
          const pid = waBtn.getAttribute("data-wa-card");
          openProductWhatsappInquiry(pid);
        }
      });
    }
  }

  /* 3. Interactive Water Compatibility & Starter-Bundle Lab */
  function getCurrentLabBundle() {
    const isCaridina = state.labPh <= 6.3 && state.labTds <= 165;
    const liters = state.labLiters;

    if (isCaridina) {
      const shrimpTier = liters >= 60 ? "t10" : "t5";
      return {
        mode: "caridina",
        badge: "RO Osmos & Aktif Toprak Uyumlu",
        title: "Yüksek Sınıf Caridina & Taiwan Bee Reçetesi",
        note:
          "pH " +
          state.labPh.toFixed(1) +
          " ve " +
          state.labTds +
          " ppm TDS değerleriniz Red Fancy Tiger, Blue Shadow Panda ve Black Galaxy BOA üretimi için ideal laboratuvar aralığındadır.",
        items: [
          { productId: "red-fancy-tiger", tierId: shrimpTier },
          { productId: "bucephalandra-kok", tierId: "t1" },
          { productId: "gh-plus-mineral", tierId: "t1" }
        ]
      };
    }

    const neoTier = liters <= 25 ? "t5" : liters <= 65 ? "t10" : "t20";
    return {
      mode: "neocaridina",
      badge: "Dinlenmiş Şebeke / Çeşme Suyu Uyumlu",
      title: "Dayanıklı Neocaridina Hızlı Üreme Reçetesi",
      note:
        "pH " +
        state.labPh.toFixed(1) +
        " ve " +
        state.labTds +
        " ppm TDS değerlerinizde Yellow Goldenback, Bloody Mary Sakura ve Clea Helena kolonileri RO cihazına gerek kalmadan güvenle çoğalır.",
      items: [
        { productId: "yellow-goldenback", tierId: neoTier },
        { productId: "christmas-moss-porsiyon", tierId: liters >= 50 ? "t3" : "t1" },
        { productId: "immuno-chitin-yem", tierId: "t1" }
      ]
    };
  }

  function updateLabUI() {
    document.getElementById("labPhVal").textContent = "pH " + state.labPh.toFixed(1);
    document.getElementById("labTdsVal").textContent = state.labTds + " ppm";
    document.getElementById("labLitersVal").textContent = state.labLiters + " Litre";

    const bundle = getCurrentLabBundle();
    document.getElementById("labVerdictBadge").textContent = bundle.badge;
    document.getElementById("labVerdictTitle").textContent = bundle.title;
    document.getElementById("labVerdictNote").textContent = bundle.note;

    const colonyText =
      state.labLiters <= 25 ? "5+1 Canlı" : state.labLiters <= 65 ? "10+2 Canlı" : "20+4 Canlı";
    const soilKg = (state.labLiters * 0.12).toLocaleString("tr-TR", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    });
    const mossCount = state.labLiters <= 30 ? "1 Porsiyon" : state.labLiters <= 70 ? "2 Porsiyon" : "3 Porsiyon";
    const mineralGr = (state.labLiters * 0.2 * 0.75).toLocaleString("tr-TR", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    });

    document.getElementById("labOutColony").textContent = colonyText;
    document.getElementById("labOutSoil").textContent =
      soilKg + (bundle.mode === "caridina" ? " L Aktif" : " kg Nötr");
    document.getElementById("labOutMoss").textContent = mossCount;
    document.getElementById("labOutMineral").textContent = mineralGr + " gr/hafta";

    let rawTotalCents = 0;
    const rowsHtml = bundle.items
      .map(function (entry) {
        const prod = PRODUCTS.find(function (p) {
          return p.id === entry.productId;
        });
        if (!prod) return "";
        const tier =
          prod.tiers.find(function (t) {
            return t.id === entry.tierId;
          }) || prod.tiers[0];
        rawTotalCents += Math.round(tier.price * 100);
        return (
          '<div class="bundle-row">' +
          "<span><strong>" +
          prod.name +
          "</strong> · " +
          tier.label +
          "</span>" +
          '<span class="mono">' +
          formatTL(tier.price) +
          "</span>" +
          "</div>"
        );
      })
      .join("");

    const discountedTotal = Math.round(rawTotalCents * (1 - CONFIG.bundleDiscountRate)) / 100;
    document.getElementById("labBundleList").innerHTML = rowsHtml;
    document.getElementById("labBundlePriceBadge").textContent = formatTL(discountedTotal);
  }

  function initWaterLab() {
    const phSlider = document.getElementById("labPhSlider");
    const tdsSlider = document.getElementById("labTdsSlider");
    const litersSlider = document.getElementById("labLitersSlider");

    document.querySelectorAll("[data-water-preset]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const preset = btn.getAttribute("data-water-preset");
        state.labPreset = preset;
        document.querySelectorAll("[data-water-preset]").forEach(function (b) {
          b.classList.toggle("is-active", b === btn);
        });
        if (preset === "tap") {
          state.labPh = 7.3;
          state.labTds = 220;
        } else if (preset === "ro") {
          state.labPh = 5.7;
          state.labTds = 130;
        }
        if (phSlider) phSlider.value = String(state.labPh);
        if (tdsSlider) tdsSlider.value = String(state.labTds);
        updateLabUI();
      });
    });

    if (phSlider) {
      phSlider.addEventListener("input", function () {
        state.labPh = Number(phSlider.value);
        updateLabUI();
      });
    }
    if (tdsSlider) {
      tdsSlider.addEventListener("input", function () {
        state.labTds = Number(tdsSlider.value);
        updateLabUI();
      });
    }
    if (litersSlider) {
      litersSlider.addEventListener("input", function () {
        state.labLiters = Number(litersSlider.value);
        updateLabUI();
      });
    }

    const filterBtn = document.getElementById("labFilterStoreBtn");
    if (filterBtn) {
      filterBtn.addEventListener("click", function () {
        const bundle = getCurrentLabBundle();
        jumpToCategory(bundle.mode);
      });
    }

    const addBundleBtn = document.getElementById("addLabBundleBtn");
    if (addBundleBtn) {
      addBundleBtn.addEventListener("click", function () {
        const bundle = getCurrentLabBundle();
        bundle.items.forEach(function (entry) {
          addToCart(entry.productId, entry.tierId, false, CONFIG.bundleDiscountRate);
        });
        openCartDrawer();
        showToast("%10 indirimli 3'lü uyumlu başlangıç seti sepetinize eklendi.");
      });
    }

    updateLabUI();
  }

  /* 4. 10-Tank Live Breeding Facility Telemetry Console */
  function renderFacilityGrid() {
    const grid = document.getElementById("facilityTankGrid");
    if (!grid) return;
    grid.innerHTML = RACKS.map(function (r) {
      return (
        '<button type="button" class="tank-tile' +
        (r.id === state.activeRackId ? " is-active" : "") +
        '" data-select-rack="' +
        r.id +
        '">' +
        '<img src="' +
        r.poster +
        '" width="64" height="46" loading="lazy" alt="' +
        r.title +
        '">' +
        '<span class="tank-tile__info">' +
        '<span class="tank-tile__code">' +
        r.code +
        " · pH " +
        r.ph +
        "</span>" +
        '<span class="tank-tile__name">' +
        r.title +
        "</span>" +
        '<span class="tank-tile__tds">' +
        r.tds +
        " · " +
        r.temp +
        "</span>" +
        "</span>" +
        "</button>"
      );
    }).join("");
  }

  function selectFacilityTank(rackId) {
    const rack = RACKS.find(function (r) {
      return r.id === rackId;
    });
    if (!rack) return;
    state.activeRackId = rack.id;

    document.querySelectorAll("[data-select-rack]").forEach(function (b) {
      b.classList.toggle("is-active", b.getAttribute("data-select-rack") === rack.id);
    });

    document.getElementById("facilityHudCode").textContent = rack.code + " · DOĞRULANMIŞ HD KAYIT";
    document.getElementById("facilityHudSpecies").textContent = rack.species;
    document.getElementById("facilityTitle").textContent = rack.title;
    document.getElementById("facilityFiltration").textContent = "Filtrasyon: " + rack.filtration;
    document.getElementById("facPh").textContent = rack.ph;
    document.getElementById("facTds").textContent = rack.tds;
    document.getElementById("facGh").textContent = rack.ghKh;
    document.getElementById("facTemp").textContent = rack.temp;
    document.getElementById("facilityNote").textContent = rack.note;

    const orderBtn = document.getElementById("facilityOrderBtn");
    if (orderBtn) orderBtn.setAttribute("data-facility-product", rack.productId);

    const vid = document.getElementById("facilityVideo");
    const src = document.getElementById("facilityVideoSrc");
    if (vid && vid.dataset.activeSrc !== rack.video) {
      vid.dataset.activeSrc = rack.video;
      vid.removeAttribute("loading");
      vid.poster = rack.poster;
      if (src) src.remove();
      vid.src = rack.video;
      vid.load();
      if (!reducedMotionQuery.matches) vid.play().catch(function () {});
    }
  }

  function initFacilityConsole() {
    renderFacilityGrid();
    const grid = document.getElementById("facilityTankGrid");
    if (grid) {
      grid.addEventListener("click", function (e) {
        const btn = e.target.closest("[data-select-rack]");
        if (btn) selectFacilityTank(btn.getAttribute("data-select-rack"));
      });
    }
    const orderBtn = document.getElementById("facilityOrderBtn");
    if (orderBtn) {
      orderBtn.addEventListener("click", function () {
        openProductDetail(orderBtn.getAttribute("data-facility-product"));
      });
    }
  }

  /* 5. Hardware-Accelerated 1:1 Pointer-Captured Comparison Loupe (Emil / Apple Design) */
  function initComparisonLoupe() {
    const stage = document.getElementById("loupeStage");
    const topImg = document.getElementById("loupeTopImg");
    const divider = document.getElementById("loupeDivider");
    const knob = document.getElementById("loupeKnob");
    if (!stage || !topImg || !divider || !knob) return;

    let dragging = false;

    function updateSplit(clientX) {
      const rect = stage.getBoundingClientRect();
      if (!rect.width) return;
      const pct = Math.max(4, Math.min(96, ((clientX - rect.left) / rect.width) * 100));
      const clipRight = (100 - pct).toFixed(2) + "%";
      topImg.style.clipPath = "inset(0 " + clipRight + " 0 0)";
      divider.style.left = pct.toFixed(2) + "%";
      knob.style.left = pct.toFixed(2) + "%";
    }

    stage.addEventListener("pointerdown", function (e) {
      if (dragging) return;
      dragging = true;
      stage.setPointerCapture(e.pointerId);
      updateSplit(e.clientX);
    });

    stage.addEventListener("pointermove", function (e) {
      if (!dragging) return;
      updateSplit(e.clientX);
    });

    const endDrag = function () {
      dragging = false;
    };
    stage.addEventListener("pointerup", endDrag);
    stage.addEventListener("pointercancel", endDrag);
  }

  /* 6. Product Detail Modal (PDP) */
  function openProductDetail(productId) {
    const p = PRODUCTS.find(function (x) {
      return x.id === productId;
    });
    const modal = document.getElementById("productModal");
    const titleEl = document.getElementById("pdpModalTitle");
    const bodyEl = document.getElementById("pdpModalBody");
    if (!p || !modal || !bodyEl) return;

    let currentTier =
      p.tiers.find(function (t) {
        return t.id === state.selectedTiers[p.id];
      }) || p.tiers[0];

    titleEl.textContent = p.name + " · " + p.sku;

    const tiersHtml = p.tiers
      .map(function (t) {
        return (
          '<button type="button" class="tier-option' +
          (t.id === currentTier.id ? " is-active" : "") +
          '" data-pdp-tier="' +
          t.id +
          '">' +
          "<strong>" +
          t.label +
          " · " +
          formatTL(t.price) +
          "</strong>" +
          "<span>" +
          t.sub +
          "</span>" +
          "</button>"
        );
      })
      .join("");

    bodyEl.innerHTML =
      '<div class="pdp-grid">' +
      "<div>" +
      '<div class="pdp-video-wrap">' +
      '<video id="pdpVideo" autoplay muted loop playsinline width="1280" height="720" poster="' +
      p.flowPoster +
      '">' +
      '<source id="pdpSource" src="' +
      p.flowVideo +
      '" type="video/mp4">' +
      "</video>" +
      "</div>" +
      '<div style="display:flex;gap:0.5rem;margin-top:0.65rem;">' +
      '<button type="button" class="btn btn--sm" data-pdp-vid="' +
      p.flowVideo +
      '">4K Stüdyo Makro</button>' +
      '<button type="button" class="btn btn--sm btn--secondary" data-pdp-vid="' +
      p.authVideo +
      '">Üretimhane Canlı Kayıt (' +
      p.tankRef +
      ")</button>" +
      "</div>" +
      "</div>" +
      '<div style="display:flex;flex-direction:column;gap:0.95rem;">' +
      '<div><span class="pill pill--emerald">' +
      p.gradeBadge +
      " · Stokta " +
      p.stockCount +
      "</span>" +
      '<p style="font-size:0.84rem;color:var(--muted);margin-top:0.4rem;">' +
      p.scientific +
      "</p></div>" +
      '<p style="font-size:0.92rem;line-height:1.6;">' +
      p.summary +
      "</p>" +
      '<table class="pdp-table">' +
      "<tbody>" +
      "<tr><th>Hedef pH Değeri</th><td class='mono'>" +
      p.params.ph +
      "</td></tr>" +
      "<tr><th>İletkenlik (TDS)</th><td class='mono'>" +
      p.params.tds +
      "</td></tr>" +
      "<tr><th>Genel / Karbonat Sertliği</th><td class='mono'>" +
      p.params.gh +
      " / " +
      p.params.kh +
      "</td></tr>" +
      "<tr><th>İdeal Su Sıcaklığı</th><td class='mono'>" +
      p.params.temp +
      "</td></tr>" +
      "<tr><th>Gönderim Boyu / Formu</th><td>" +
      p.params.size +
      "</td></tr>" +
      "<tr><th>Canlı Varış Güvencesi</th><td style='color:#79d2a6;font-weight:600;'>%100 Termal EPS + Saf Oksijen Garantili</td></tr>" +
      "</tbody>" +
      "</table>" +
      '<div class="p-card__tiers">' +
      tiersHtml +
      "</div>" +
      '<div style="display:grid;grid-template-columns:1fr;gap:0.5rem;">' +
      '<button type="button" class="btn btn--lg btn--full" id="pdpAddCartBtn">' +
      currentTier.label +
      " Sepete Ekle · " +
      formatTL(currentTier.price) +
      "</button>" +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:0.5rem;">' +
      '<button type="button" class="btn btn--emerald btn--sm" id="pdpWhatsappVideoBtn">WhatsApp Tank Videosu İste</button>' +
      '<button type="button" class="btn btn--secondary btn--sm" id="pdpStockAlertBtn">Yeni Hasat / Yavru Alarmı</button>' +
      "</div>" +
      "</div>" +
      "</div>" +
      "</div>";

    bodyEl.querySelectorAll("[data-pdp-tier]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const tid = btn.getAttribute("data-pdp-tier");
        const found = p.tiers.find(function (t) {
          return t.id === tid;
        });
        if (!found) return;
        currentTier = found;
        state.selectedTiers[p.id] = tid;
        bodyEl.querySelectorAll("[data-pdp-tier]").forEach(function (b) {
          b.classList.toggle("is-active", b === btn);
        });
        document.getElementById("pdpAddCartBtn").textContent =
          currentTier.label + " Sepete Ekle · " + formatTL(currentTier.price);
        renderStorefront();
      });
    });

    bodyEl.querySelectorAll("[data-pdp-vid]").forEach(function (vBtn) {
      vBtn.addEventListener("click", function () {
        const nextSrc = vBtn.getAttribute("data-pdp-vid");
        const vid = document.getElementById("pdpVideo");
        const source = document.getElementById("pdpSource");
        bodyEl.querySelectorAll("[data-pdp-vid]").forEach(function (b) {
          b.className = b === vBtn ? "btn btn--sm" : "btn btn--sm btn--secondary";
        });
        if (vid && vid.dataset.activeSrc !== nextSrc) {
          vid.dataset.activeSrc = nextSrc;
          if (source) source.remove();
          vid.src = nextSrc;
          vid.load();
          if (!reducedMotionQuery.matches) vid.play().catch(function () {});
        }
      });
    });

    document.getElementById("pdpAddCartBtn").addEventListener("click", function () {
      modal.close();
      addToCart(p.id, currentTier.id, true);
    });

    document.getElementById("pdpWhatsappVideoBtn")?.addEventListener("click", function () {
      openProductWhatsappInquiry(p.id);
    });

    document.getElementById("pdpStockAlertBtn")?.addEventListener("click", function () {
      const contact = window.prompt(
        p.name + " yeni yavru / özel seçilim çıktığında haber vermemiz için WhatsApp telefonunuzu veya e-postanızı yazın:"
      );
      if (!contact || !contact.trim()) return;
      fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "stock_alert",
          name: "Yavru/Stok Alarmı",
          contact: contact.trim(),
          productId: p.id,
          details: p.name + " (" + currentTier.label + ")"
        })
      })
        .then(function () {
          showToast("Stok ve yeni hasat alarmınız üretimhane sistemine kaydedildi.");
        })
        .catch(function () {
          showToast("Talebiniz alındı.");
        });
    });

    if (!modal.open) modal.showModal();
  }

  /* 7. Side-by-Side Genetics & Water Comparison Modal */
  function openCompareModal() {
    const modal = document.getElementById("compareModal");
    const body = document.getElementById("compareModalBody");
    if (!modal || !body) return;

    const items = state.compareList
      .map(function (id) {
        return PRODUCTS.find(function (p) {
          return p.id === id;
        });
      })
      .filter(Boolean);

    if (!items.length) {
      body.innerHTML =
        '<p style="color:var(--muted);">Henüz karşılaştırma listesine ürün eklemediniz. Mağazadaki kartların sağ üst köşesindeki karşılaştır simgesine tıklayarak 3 ürüne kadar yan yana inceleyebilirsiniz.</p>';
    } else {
      const headCols = items
        .map(function (p) {
          return "<th><strong>" + p.name + "</strong><br><small style='color:var(--muted);'>" + p.gradeBadge + "</small></th>";
        })
        .join("");
      const priceCols = items
        .map(function (p) {
          return "<td class='mono'>" + formatTL(p.tiers[0].price) + " (" + p.tiers[0].label + ")</td>";
        })
        .join("");
      const waterCols = items
        .map(function (p) {
          return "<td>" + (p.waterProfile === "ro" ? "RO Osmos + Aktif Toprak" : p.waterProfile === "tap" ? "Dinlenmiş Çeşme Suyu" : "Tüm Karides Tankları") + "</td>";
        })
        .join("");
      const phCols = items.map(function (p) { return "<td class='mono'>" + p.params.ph + "</td>"; }).join("");
      const tdsCols = items.map(function (p) { return "<td class='mono'>" + p.params.tds + "</td>"; }).join("");
      const ghCols = items.map(function (p) { return "<td class='mono'>" + p.params.gh + " / " + p.params.kh + "</td>"; }).join("");
      const sizeCols = items.map(function (p) { return "<td>" + p.params.size + "</td>"; }).join("");
      const actCols = items
        .map(function (p) {
          return '<td><button type="button" class="btn btn--sm" data-cmp-add="' + p.id + '">Sepete Ekle</button></td>';
        })
        .join("");

      body.innerHTML =
        '<table class="compare-grid-table">' +
        "<thead><tr><th>Özellik</th>" + headCols + "</tr></thead>" +
        "<tbody>" +
        "<tr><th>Başlangıç Paketi</th>" + priceCols + "</tr>" +
        "<tr><th>Su Tipi</th>" + waterCols + "</tr>" +
        "<tr><th>Hedef pH</th>" + phCols + "</tr>" +
        "<tr><th>İletkenlik (TDS)</th>" + tdsCols + "</tr>" +
        "<tr><th>GH / KH</th>" + ghCols + "</tr>" +
        "<tr><th>Boy &amp; Form</th>" + sizeCols + "</tr>" +
        "<tr><th>İşlem</th>" + actCols + "</tr>" +
        "</tbody></table>";

      body.querySelectorAll("[data-cmp-add]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          const pid = btn.getAttribute("data-cmp-add");
          modal.close();
          addToCart(pid, state.selectedTiers[pid], true);
        });
      });
    }

    if (!modal.open) modal.showModal();
  }

  /* 8. Instant Command Search Palette (Ctrl+K / Cmd+K) */
  function renderCommandResults(query) {
    const listEl = document.getElementById("cmdResultsList");
    if (!listEl) return;
    const q = (query || "").trim().toLowerCase();
    const matches = PRODUCTS.filter(function (p) {
      if (!q) return true;
      return (
        (p.name + " " + p.scientific + " " + p.sku + " " + p.params.tds + " " + p.params.ph)
          .toLowerCase()
          .indexOf(q) !== -1
      );
    });

    listEl.innerHTML = matches
      .map(function (p) {
        return (
          '<button type="button" class="cmd-row" data-cmd-pick="' +
          p.id +
          '">' +
          "<span><strong>" +
          p.name +
          "</strong> <small style='color:var(--muted);'>· " +
          p.gradeBadge +
          " · TDS " +
          p.params.tds +
          "</small></span>" +
          '<span class="mono" style="color:var(--accent-hover);">' +
          formatTL(p.tiers[0].price) +
          "</span>" +
          "</button>"
        );
      })
      .join("");
  }

  function initCommandPalette() {
    const modal = document.getElementById("cmdModal");
    const input = document.getElementById("cmdSearchInput");
    const openBtn = document.getElementById("openCmdSearchBtn");
    const closeBtn = document.getElementById("closeCmdModal");
    const listEl = document.getElementById("cmdResultsList");
    if (!modal || !input) return;

    bindDialogLightDismiss(modal);

    function openCmd() {
      renderCommandResults("");
      input.value = "";
      if (!modal.open) modal.showModal();
      input.focus();
    }

    if (openBtn) openBtn.addEventListener("click", openCmd);
    if (closeBtn) closeBtn.addEventListener("click", function () { modal.close(); });

    document.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (modal.open) modal.close();
        else openCmd();
      }
    });

    input.addEventListener("input", function () {
      renderCommandResults(input.value);
    });

    if (listEl) {
      listEl.addEventListener("click", function (e) {
        const row = e.target.closest("[data-cmd-pick]");
        if (!row) return;
        modal.close();
        openProductDetail(row.getAttribute("data-cmd-pick"));
      });
    }
  }

  /* 9. Precision Cart Math (Exact 0,01 TL integer-cent calculation) & Multi-Step Checkout */
  function addToCart(productId, tierId, notify, discountRate) {
    const p = PRODUCTS.find(function (x) {
      return x.id === productId;
    });
    if (!p) return;
    const tier =
      p.tiers.find(function (t) {
        return t.id === tierId;
      }) || p.tiers[0];

    const disc = discountRate || 0;
    const effectivePrice = Math.round(tier.price * (1 - disc) * 100) / 100;
    const key = p.id + "::" + tier.id + (disc ? "::bundle" : "");

    const existing = state.cart.find(function (c) {
      return c.key === key;
    });
    if (existing) {
      existing.qty += 1;
    } else {
      state.cart.push({
        key: key,
        productId: p.id,
        tierId: tier.id,
        isBundle: Boolean(disc),
        name: p.name,
        tierLabel: tier.label + (disc ? " (%10 Set)" : ""),
        unitPrice: effectivePrice,
        thumb: p.flowStill,
        qty: 1
      });
    }

    saveStorage("caridora_cart_v2", state.cart);
    updateHeaderCounters();
    renderCartDrawer();

    if (notify) {
      showToast(p.name + " (" + tier.label + ") sepete eklendi.", "Sepeti Aç", openCartDrawer);
    }
  }

  function changeCartQty(key, delta) {
    const idx = state.cart.findIndex(function (i) {
      return i.key === key;
    });
    if (idx === -1) return;
    state.cart[idx].qty += delta;
    if (state.cart[idx].qty <= 0) state.cart.splice(idx, 1);
    saveStorage("caridora_cart_v2", state.cart);
    updateHeaderCounters();
    renderCartDrawer();
  }

  function computeCartMath() {
    let subCents = 0;
    let units = 0;
    state.cart.forEach(function (item) {
      subCents += Math.round(item.unitPrice * 100) * item.qty;
      units += item.qty;
    });

    const discountCents =
      state.paymentMethod === "eft" ? Math.round(subCents * CONFIG.eftDiscountRate) : 0;
    const afterDiscCents = subCents - discountCents;
    const thresholdCents = Math.round(CONFIG.freeShippingThreshold * 100);
    const shipCents =
      subCents === 0 || afterDiscCents >= thresholdCents
        ? 0
        : Math.round(CONFIG.standardThermalShipping * 100);
    const grandCents = afterDiscCents + shipCents;
    const remainCents = Math.max(0, thresholdCents - afterDiscCents);

    return {
      units: units,
      subtotal: subCents / 100,
      discount: discountCents / 100,
      shipping: shipCents / 100,
      grandTotal: grandCents / 100,
      remaining: remainCents / 100,
      progress: Math.min(1, afterDiscCents / thresholdCents)
    };
  }

  function updateHeaderCounters() {
    const totals = computeCartMath();
    const cartB = document.getElementById("cartCountBadge");
    const favB = document.getElementById("favCountBadge");
    const cmpB = document.getElementById("compareCountBadge");
    if (cartB) cartB.textContent = String(totals.units);
    if (favB) favB.textContent = String(state.favorites.length);
    if (cmpB) cmpB.textContent = String(state.compareList.length);
  }

  function renderCartDrawer() {
    const m = computeCartMath();
    const freeText = document.getElementById("freeShipText");
    const freeBar = document.getElementById("freeShipBar");
    if (freeBar) freeBar.style.transform = "scaleX(" + m.progress.toFixed(3) + ")";
    if (freeText) {
      if (m.subtotal === 0) {
        freeText.textContent =
          formatTL(CONFIG.freeShippingThreshold) + " üzeri siparişlerde 30 mm EPS termal kargo ücretsiz.";
      } else if (m.remaining === 0) {
        freeText.textContent = "Tebrikler! Ücretsiz EPS termal zırh ve ısı paketi kargo kazandınız.";
      } else {
        freeText.textContent =
          "Ücretsiz termal kargo için " + formatTL(m.remaining) + " daha ekleyebilirsiniz.";
      }
    }

    const listEl = document.getElementById("cartItemsList");
    if (listEl) {
      if (!state.cart.length) {
        listEl.innerHTML =
          '<p style="color:var(--muted);font-size:0.88rem;padding:1rem 0;">Sepetiniz şu an boş. Safkan kolonilerden veya Su Laboratuvarı başlangıç setinden ekleme yapabilirsiniz.</p>';
      } else {
        listEl.innerHTML = state.cart
          .map(function (item) {
            const lineTotal = (Math.round(item.unitPrice * 100) * item.qty) / 100;
            return (
              '<div class="cart-item">' +
              '<img src="' +
              item.thumb +
              '" width="64" height="48" alt="' +
              item.name +
              '">' +
              "<div>" +
              '<strong style="font-size:0.88rem;display:block;">' +
              item.name +
              "</strong>" +
              '<span style="font-size:0.76rem;color:var(--muted);">' +
              item.tierLabel +
              "</span>" +
              '<div class="qty-stepper">' +
              '<button type="button" data-q-dec="' +
              item.key +
              '">-</button>' +
              '<span class="mono" style="font-size:0.82rem;">' +
              item.qty +
              "</span>" +
              '<button type="button" data-q-inc="' +
              item.key +
              '">+</button>' +
              "</div>" +
              "</div>" +
              '<strong class="mono" style="font-size:0.88rem;white-space:nowrap;">' +
              formatTL(lineTotal) +
              "</strong>" +
              "</div>"
            );
          })
          .join("");
      }
    }

    document.getElementById("sumSubtotal").textContent = formatTL(m.subtotal);
    const discRow = document.getElementById("sumDiscountRow");
    if (discRow) discRow.style.display = state.paymentMethod === "eft" ? "flex" : "none";
    document.getElementById("sumDiscount").textContent = "-" + formatTL(m.discount);
    document.getElementById("sumShipping").textContent =
      m.subtotal > 0 && m.shipping === 0 ? "Ücretsiz" : formatTL(m.shipping);
    document.getElementById("sumGrandTotal").textContent = formatTL(m.grandTotal);
  }

  function openCartDrawer() {
    renderCartDrawer();
    const drawer = document.getElementById("cartDrawer");
    if (drawer && !drawer.open) drawer.showModal();
  }

  function formatCheckoutMessage() {
    const m = computeCartMath();
    const custName = (document.getElementById("custFullName")?.value || "Belirtilmedi").trim();
    const custPhone = (document.getElementById("custPhone")?.value || "").trim();
    const custCity = (document.getElementById("custCity")?.value || "").trim();
    const custDist = (document.getElementById("custDistrict")?.value || "").trim();
    const custAddr = (document.getElementById("custAddress")?.value || "").trim();
    const deliv = document.getElementById("deliveryModeSelect")?.value || "Adrese Teslim";
    const payLabel =
      state.paymentMethod === "eft"
        ? "Havale / EFT (%5 İndirimli)"
        : state.paymentMethod === "whatsapp"
          ? "WhatsApp Onaylı Ödeme"
          : "Kredi Kartı (3D Secure)";

    if (!state.cart.length) {
      return "Merhaba CARIDORA, safkan karides kolonileri ve su uyumluluğu hakkında bilgi almak istiyorum.";
    }

    const lines = [
      "Merhaba CARIDORA, %100 Canlı Varış Garantili sepetimi WhatsApp üzerinden onaylamak istiyorum:",
      "",
      "Ad Soyad: " + custName + (custPhone ? " · " + custPhone : ""),
      "İl / İlçe: " + (custCity || "-") + (custDist ? " / " + custDist : ""),
      "Adres: " + (custAddr || "-"),
      "Teslimat Tercihi: " + deliv,
      "Ödeme Yöntemi: " + payLabel,
      ""
    ];
    state.cart.forEach(function (i) {
      const lt = (Math.round(i.unitPrice * 100) * i.qty) / 100;
      lines.push("• " + i.qty + "x " + i.name + " (" + i.tierLabel + ") = " + formatTL(lt));
    });
    lines.push("");
    lines.push("Ara Toplam: " + formatTL(m.subtotal));
    if (m.discount > 0) lines.push("Havale/EFT İndirimi: -" + formatTL(m.discount));
    lines.push("EPS Termal Kargo: " + (m.shipping === 0 ? "Ücretsiz" : formatTL(m.shipping)));
    lines.push("Ödenecek Genel Toplam: " + formatTL(m.grandTotal));
    return lines.join("\n");
  }

  function openProductWhatsappInquiry(productId) {
    const p = PRODUCTS.find(function (x) {
      return x.id === productId;
    });
    if (!p) return;
    const tierId = state.selectedTiers[p.id] || p.tiers[0].id;
    const tier = p.tiers.find(function (t) { return t.id === tierId; }) || p.tiers[0];
    const msg = encodeURIComponent(
      "Merhaba CARIDORA, *" +
        p.name +
        "* (" +
        p.sku +
        " · " +
        p.tankRef +
        " · " +
        tier.label +
        " - " +
        formatTL(tier.price) +
        ") için stok durumu ve tanktan güncel kısa canlı video rica edebilir miyim?"
    );
    window.open("https://wa.me/" + CONFIG.whatsappNumber + "?text=" + msg, "_blank", "noopener");
  }

  /* Live Backend Sync (/api/bootstrap) */
  function syncWithBackend() {
    fetch("/api/bootstrap")
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (data) {
        if (!data || !data.ok) return;
        if (data.settings) {
          if (data.settings.whatsappNumber) CONFIG.whatsappNumber = data.settings.whatsappNumber;
          if (data.settings.orderEmail) CONFIG.orderEmail = data.settings.orderEmail;
          if (data.settings.freeShippingThreshold) {
            CONFIG.freeShippingThreshold = Number(data.settings.freeShippingThreshold) || 1500;
          }
          if (data.settings.standardThermalShipping) {
            CONFIG.standardThermalShipping = Number(data.settings.standardThermalShipping) || 165;
          }
          if (data.settings.eftDiscountRate) {
            CONFIG.eftDiscountRate = Number(data.settings.eftDiscountRate) || 0.05;
          }
          const agEl = document.getElementById("conciergeAgentName");
          const stEl = document.getElementById("conciergeStatusText");
          if (agEl && data.settings.whatsappAgentName) agEl.textContent = data.settings.whatsappAgentName;
          if (stEl && data.settings.whatsappStatusText) stEl.textContent = data.settings.whatsappStatusText;
        }
        if (Array.isArray(data.products) && data.products.length) {
          data.products.forEach(function (srvProd) {
            const local = PRODUCTS.find(function (lp) { return lp.id === srvProd.id; });
            if (local) {
              local.stockCount = srvProd.stockCount;
              local.name = srvProd.name;
              local.gradeBadge = srvProd.gradeBadge;
              if (Array.isArray(srvProd.tiers)) local.tiers = srvProd.tiers;
            }
          });
          renderStorefront();
          updateLabUI();
          renderCartDrawer();
        }
      })
      .catch(function () {});
  }

  /* Live Order Tracking System (Sipariş Takip) */
  function queryOrderTracking(code) {
    const out = document.getElementById("trackOrderResult");
    if (!out) return;
    const clean = String(code || "").trim().toUpperCase();
    if (!clean) return;

    out.innerHTML = '<p style="color:var(--muted);font-size:0.86rem;">Sorgulanıyor...</p>';
    fetch("/api/orders/track/" + encodeURIComponent(clean))
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (!data || !data.ok) {
          out.innerHTML =
            '<div style="padding:1rem;border-radius:8px;background:var(--bg);border:1px solid var(--border);color:#f08c8c;font-size:0.86rem;">' +
            (data && data.error ? data.error : "Sipariş bulunamadı.") +
            "</div>";
          return;
        }
        const o = data.order;
        const stages = [
          { key: "confirmed", label: "1. Sipariş Alındı & Üretimhane Sırasına Kaydedildi" },
          { key: "fasting", label: "2. 24 Saat Açlık & Sabah Tank TDS Ölçüm Protokolü" },
          { key: "packed", label: "3. Saf Oksijenli Çift Torba & 30 mm EPS Termal Zırh Paketlendi" },
          { key: "shipped", label: "4. Ekspres Kargoya Verildi" + (o.trackingNumber ? " (Takip No: " + o.trackingNumber + ")" : "") },
          { key: "delivered", label: "5. %100 Canlı Varış Garantisiyle Teslim Edildi" }
        ];
        const currentIdx = Math.max(0, stages.findIndex(function (s) { return s.key === o.status; }));

        const stepsHtml = stages
          .map(function (st, idx) {
            const cls =
              idx < currentIdx
                ? "track-step is-done"
                : idx === currentIdx
                  ? "track-step is-current"
                  : "track-step";
            return '<div class="' + cls + '"><span>' + (idx <= currentIdx ? "●" : "○") + "</span><span>" + st.label + "</span></div>";
          })
          .join("");

        const itemsLine = (o.items || [])
          .map(function (it) { return it.qty + "x " + it.name + " (" + it.tierLabel + ")"; })
          .join(" · ");

        const waHelp =
          "https://wa.me/" +
          encodeURIComponent(CONFIG.whatsappNumber) +
          "?text=" +
          encodeURIComponent("Merhaba CARIDORA, " + o.orderCode + " numaralı siparişim hakkında bilgi almak istiyorum.");

        out.innerHTML =
          '<div style="padding:1.1rem;border-radius:10px;background:var(--bg);border:1px solid var(--border-strong);">' +
          '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:0.5rem;margin-bottom:0.65rem;">' +
          "<strong>Sipariş Kodu: <span class='mono' style='color:var(--accent-hover);'>" + o.orderCode + "</span></strong>" +
          "<span class='mono'>" + formatTL((o.totalKurus || 0) / 100) + "</span>" +
          "</div>" +
          '<p style="font-size:0.83rem;color:var(--muted);">Alıcı: ' + o.customerName + " · " + o.city + (o.district ? " / " + o.district : "") + " (" + o.deliveryMode + ")</p>" +
          '<p style="font-size:0.82rem;color:var(--ink-soft);margin-top:0.35rem;">İçerik: ' + itemsLine + "</p>" +
          (o.statusNote ? '<p style="margin-top:0.65rem;padding:0.6rem;border-radius:6px;background:var(--surface-2);font-size:0.82rem;color:#79d2a6;">Üretimhane Notu: ' + o.statusNote + "</p>" : "") +
          '<div class="track-steps">' + stepsHtml + "</div>" +
          '<a href="' + waHelp + '" target="_blank" rel="noopener" class="btn btn--emerald btn--sm btn--full" style="margin-top:0.9rem;">Bu Sipariş İçin WhatsApp Hattına Bağlan</a>' +
          "</div>";
      })
      .catch(function () {
        out.innerHTML = '<p style="color:#f08c8c;font-size:0.85rem;">Sunucu bağlantısı kurulamadı.</p>';
      });
  }

  /* Floating WhatsApp & Live Breeder Chat Hub */
  function initConciergeHub() {
    const panel = document.getElementById("conciergePanel");
    const launcher = document.getElementById("conciergeLauncherBtn");
    const closeBtn = document.getElementById("closeConciergeBtn");
    const tabChat = document.getElementById("conciergeTabChat");
    const tabWa = document.getElementById("conciergeTabWa");
    const feed = document.getElementById("liveChatFeed");
    const form = document.getElementById("liveChatForm");
    const input = document.getElementById("liveChatInput");
    const transferWaBtn = document.getElementById("transferChatToWaBtn");
    if (!panel || !launcher) return;

    let sessionId = "";
    try {
      sessionId = window.localStorage.getItem("caridora_chat_sid_v1") || "";
      if (!sessionId) {
        sessionId = "sid-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
        window.localStorage.setItem("caridora_chat_sid_v1", sessionId);
      }
    } catch (_) {
      sessionId = "sid-guest";
    }

    let lastRenderedCount = -1;
    let pollTimer = null;
    let chatTranscript = [];

    function renderChatMessages(greeting, messages) {
      if (!feed) return;
      chatTranscript = messages || [];
      if (chatTranscript.length === lastRenderedCount) return;
      lastRenderedCount = chatTranscript.length;

      const html = [
        '<div class="chat-bubble chat-bubble--bot"><small>Caridora Üretimhane</small>' +
          (greeting || "Merhaba! Su değerleriniz veya koloni seçimi için buradan canlı yazabilirsiniz.") +
          "</div>"
      ];

      chatTranscript.forEach(function (m) {
        if (m.sender === "customer") {
          html.push('<div class="chat-bubble chat-bubble--customer">' + escapeHtml(m.message) + "</div>");
        } else if (m.sender === "specialist") {
          html.push(
            '<div class="chat-bubble chat-bubble--specialist"><small>Canlı Üretimhane Yanıtı</small>' +
              escapeHtml(m.message) +
              "</div>"
          );
        } else {
          html.push(
            '<div class="chat-bubble chat-bubble--bot"><small>' +
              escapeHtml(m.customer_name || "Caridora Asistan") +
              "</small>" +
              escapeHtml(m.message) +
              "</div>"
          );
        }
      });

      feed.innerHTML = html.join("");
      feed.scrollTop = feed.scrollHeight;
    }

    function escapeHtml(str) {
      return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    }

    function fetchChatHistory() {
      fetch("/api/chat/messages?sessionId=" + encodeURIComponent(sessionId))
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          if (data && data.ok) {
            renderChatMessages(data.greeting, data.messages);
          }
        })
        .catch(function () {});
    }

    function sendChatMessage(text) {
      const clean = String(text || "").trim();
      if (!clean) return;
      if (input) input.value = "";
      fetch("/api/chat/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: sessionId,
          customerName: document.getElementById("custFullName")?.value || "Web Ziyaretçisi",
          message: clean
        })
      })
        .then(function (r) { return r.json(); })
        .then(function (data) {
          if (data && data.ok) {
            lastRenderedCount = -1;
            fetchChatHistory();
          }
        })
        .catch(function () {
          showToast("Mesaj gönderilemedi, doğrudan WhatsApp hattımızı kullanabilirsiniz.");
        });
    }

    launcher.addEventListener("click", function () {
      const willOpen = panel.hasAttribute("hidden");
      if (willOpen) {
        panel.removeAttribute("hidden");
        fetchChatHistory();
        clearInterval(pollTimer);
        pollTimer = window.setInterval(function () {
          if (!panel.hasAttribute("hidden") && !document.hidden) fetchChatHistory();
        }, 3500);
        input?.focus();
      } else {
        panel.setAttribute("hidden", "");
        clearInterval(pollTimer);
      }
    });

    closeBtn?.addEventListener("click", function () {
      panel.setAttribute("hidden", "");
      clearInterval(pollTimer);
    });

    document.querySelectorAll("[data-concierge-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const mode = btn.getAttribute("data-concierge-tab");
        document.querySelectorAll("[data-concierge-tab]").forEach(function (b) {
          b.classList.toggle("is-active", b === btn);
        });
        if (mode === "wa") {
          tabChat?.setAttribute("hidden", "");
          tabWa?.removeAttribute("hidden");
        } else {
          tabWa?.setAttribute("hidden", "");
          tabChat?.removeAttribute("hidden");
        }
      });
    });

    form?.addEventListener("submit", function (e) {
      e.preventDefault();
      sendChatMessage(input?.value || "");
    });

    document.querySelectorAll("[data-quick-chat]").forEach(function (chip) {
      chip.addEventListener("click", function () {
        sendChatMessage(chip.getAttribute("data-quick-chat"));
      });
    });

    transferWaBtn?.addEventListener("click", function () {
      const lastCustomerLines = chatTranscript
        .filter(function (m) { return m.sender === "customer"; })
        .map(function (m) { return "• " + m.message; })
        .join("\n");
      const text = encodeURIComponent(
        "Merhaba CARIDORA, web sitenizdeki canlı sohbetten devam ediyorum:\n" +
          (lastCustomerLines || "Safkan karides kolonileri hakkında bilgi almak istiyorum.")
      );
      window.open("https://wa.me/" + CONFIG.whatsappNumber + "?text=" + text, "_blank", "noopener");
    });

    document.querySelectorAll("[data-wa-topic]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const text = encodeURIComponent(btn.getAttribute("data-wa-topic") || "");
        window.open("https://wa.me/" + CONFIG.whatsappNumber + "?text=" + text, "_blank", "noopener");
      });
    });
  }

  /* 10. Global Dialogs, B2B Desk & Scroll-Spy Init */
  function initOverlaysAndForms() {
    const pdpModal = document.getElementById("productModal");
    const cartDrawer = document.getElementById("cartDrawer");
    const cmpModal = document.getElementById("compareModal");
    const certModal = document.getElementById("certModal");
    const trackModal = document.getElementById("trackOrderModal");

    [pdpModal, cartDrawer, cmpModal, certModal, trackModal].forEach(bindDialogLightDismiss);

    const openTrackModal = function (prefillCode) {
      const inp = document.getElementById("trackCodeInput");
      if (prefillCode && typeof prefillCode === "string" && inp) {
        inp.value = prefillCode;
      }
      if (trackModal && !trackModal.open) trackModal.showModal();
      queryOrderTracking(inp ? inp.value : "CRD-2026-1042");
    };

    document.getElementById("openTrackOrderTopBtn")?.addEventListener("click", function () {
      openTrackModal();
    });
    document.getElementById("openTrackHeaderBtn")?.addEventListener("click", function () {
      openTrackModal();
    });
    document.getElementById("closeTrackModal")?.addEventListener("click", function () {
      trackModal?.close();
    });
    document.getElementById("trackOrderForm")?.addEventListener("submit", function (e) {
      e.preventDefault();
      queryOrderTracking(document.getElementById("trackCodeInput")?.value || "");
    });

    document.getElementById("closeProductModal")?.addEventListener("click", function () {
      pdpModal?.close();
    });
    document.getElementById("openCartBtn")?.addEventListener("click", openCartDrawer);
    document.getElementById("closeCartDrawer")?.addEventListener("click", function () {
      cartDrawer?.close();
    });
    document.getElementById("openCompareBtn")?.addEventListener("click", openCompareModal);
    document.getElementById("closeCompareModal")?.addEventListener("click", function () {
      cmpModal?.close();
    });
    document.getElementById("clearCompareBtn")?.addEventListener("click", function () {
      state.compareList = [];
      saveStorage("caridora_cmp_v2", []);
      updateHeaderCounters();
      renderStorefront();
      openCompareModal();
    });

    const openCert = function () {
      if (certModal && !certModal.open) certModal.showModal();
    };
    document.getElementById("openCertBtn")?.addEventListener("click", openCert);
    document.getElementById("openCertBtn2")?.addEventListener("click", openCert);
    document.getElementById("openCertBtnFooter")?.addEventListener("click", openCert);
    document.getElementById("closeCertModal")?.addEventListener("click", function () {
      certModal?.close();
    });

    document.getElementById("cartItemsList")?.addEventListener("click", function (e) {
      const dec = e.target.closest("[data-q-dec]");
      if (dec) changeCartQty(dec.getAttribute("data-q-dec"), -1);
      const inc = e.target.closest("[data-q-inc]");
      if (inc) changeCartQty(inc.getAttribute("data-q-inc"), 1);
    });

    const paySelect = document.getElementById("paymentModeSelect");
    if (paySelect) {
      paySelect.addEventListener("change", function () {
        state.paymentMethod = paySelect.value;
        renderCartDrawer();
      });
    }

    document.getElementById("checkoutWhatsappBtn")?.addEventListener("click", function () {
      const msg = encodeURIComponent(formatCheckoutMessage());
      window.open("https://wa.me/" + CONFIG.whatsappNumber + "?text=" + msg, "_blank", "noopener");
    });

    const realCheckoutForm = document.getElementById("realCheckoutForm");
    if (realCheckoutForm) {
      realCheckoutForm.addEventListener("submit", function (e) {
        e.preventDefault();
        if (!state.cart.length) {
          showToast("Sipariş oluşturmak için önce sepetinize ürün ekleyin.");
          return;
        }
        const submitBtn = document.getElementById("submitRealOrderBtn");
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = "Sipariş Kaydediliyor...";
        }

        const payload = {
          customerName: document.getElementById("custFullName")?.value || "",
          customerPhone: document.getElementById("custPhone")?.value || "",
          city: document.getElementById("custCity")?.value || "",
          district: document.getElementById("custDistrict")?.value || "",
          address: document.getElementById("custAddress")?.value || "",
          deliveryMode: document.getElementById("deliveryModeSelect")?.value || "Adrese Ekspres Teslim",
          paymentMethod: state.paymentMethod,
          customerNote: document.getElementById("custOrderNote")?.value || "",
          items: state.cart.map(function (c) {
            return {
              productId: c.productId,
              tierId: c.tierId || "t1",
              isBundle: Boolean(c.isBundle),
              qty: c.qty
            };
          })
        };

        fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        })
          .then(function (r) { return r.json(); })
          .then(function (res) {
            if (submitBtn) {
              submitBtn.disabled = false;
              submitBtn.textContent = "Siparişi Kesinleştir & Takip Kodu Oluştur";
            }
            if (!res || !res.ok) {
              showToast((res && res.error) || "Sipariş kaydedilemedi.");
              return;
            }
            const ord = res.order;
            state.cart = [];
            saveStorage("caridora_cart_v2", []);
            updateHeaderCounters();
            renderCartDrawer();
            syncWithBackend();

            const receiptBox = document.getElementById("orderReceiptBox");
            if (receiptBox) {
              receiptBox.style.display = "flex";
              receiptBox.innerHTML =
                '<div style="display:flex;justify-content:space-between;align-items:center;">' +
                "<strong style='color:#79d2a6;font-size:0.96rem;'>Siparişiniz Kaydedildi!</strong>" +
                "<span class='pill pill--emerald mono'>" + ord.orderCode + "</span>" +
                "</div>" +
                "<p>Toplam Tutar: <strong class='mono'>" + formatTL(ord.totalKurus / 100) + "</strong> · Teslimat: " + ord.city + "</p>" +
                (ord.paymentMethod === "eft"
                  ? '<div style="padding:0.65rem;border-radius:6px;background:var(--bg);border:1px solid var(--border);font-size:0.78rem;">' +
                    "<div><strong>Havale / EFT IBAN Bilgisi (%5 İndirimli):</strong></div>" +
                    "<div>" + ord.bankName + " · " + ord.ibanHolder + "</div>" +
                    "<div class='mono' style='color:var(--accent-hover);margin-top:0.2rem;'>" + ord.ibanNumber + "</div>" +
                    "<div style='color:var(--muted);margin-top:0.2rem;'>Açıklama kısmına <strong>" + ord.orderCode + "</strong> yazmanız yeterlidir.</div>" +
                    "</div>"
                  : "") +
                '<div style="display:grid;grid-template-columns:1fr 1fr;gap:0.45rem;">' +
                '<a href="' + ord.whatsappUrl + '" target="_blank" rel="noopener" class="btn btn--emerald btn--sm">WhatsApp Onay Gönder</a>' +
                '<button type="button" class="btn btn--secondary btn--sm" id="receiptTrackBtn">Canlı Durumu Takip Et</button>' +
                "</div>";

              document.getElementById("receiptTrackBtn")?.addEventListener("click", function () {
                cartDrawer?.close();
                openTrackModal(ord.orderCode);
              });
            }
            showToast("Sipariş " + ord.orderCode + " oluşturuldu!");
          })
          .catch(function () {
            if (submitBtn) {
              submitBtn.disabled = false;
              submitBtn.textContent = "Siparişi Kesinleştir & Takip Kodu Oluştur";
            }
            showToast("Sunucu hatası oluştu, WhatsApp butonunu kullanabilirsiniz.");
          });
      });
    }

    document.getElementById("footerWhatsappBtn")?.addEventListener("click", function () {
      const msg = encodeURIComponent(
        "Merhaba CARIDORA, akvaryum su değerlerim için uygun safkan karides seçimi konusunda danışmak istiyorum."
      );
      window.open("https://wa.me/" + CONFIG.whatsappNumber + "?text=" + msg, "_blank", "noopener");
    });

    const b2bForm = document.getElementById("b2bQuoteForm");
    if (b2bForm) {
      b2bForm.addEventListener("submit", function (e) {
        e.preventDefault();
        const comp = document.getElementById("b2bCompany")?.value || "";
        const cat = document.getElementById("b2bCategory")?.value || "";
        const notes = document.getElementById("b2bNotes")?.value || "";
        fetch("/api/leads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "b2b_wholesale",
            name: comp,
            contact: comp,
            details: cat + " · " + notes
          })
        }).catch(function () {});
        const text = encodeURIComponent(
          "Merhaba CARIDORA Kurumsal B2B Masası,\n\nFirma/Şehir: " +
            comp +
            "\nTalep Grubu: " +
            cat +
            "\nNot/Adet: " +
            notes +
            "\n\nToptan fiyat listesi ve sevkiyat takvimi rica ediyorum."
        );
        window.open("https://wa.me/" + CONFIG.whatsappNumber + "?text=" + text, "_blank", "noopener");
        showToast("Kurumsal B2B teklif talebiniz hazırlandı.");
      });
    }

    /* Active Navigation Scroll-Spy */
    if ("IntersectionObserver" in window) {
      const navLinks = document.querySelectorAll(".primary-nav a");
      const spy = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            const id = "#" + entry.target.id;
            navLinks.forEach(function (a) {
              a.classList.toggle("is-active", a.getAttribute("href") === id);
            });
          });
        },
        { rootMargin: "-25% 0px -60% 0px" }
      );
      ["kategoriler", "magaza", "su-laboratuvari", "uretimhane", "kalite", "sevkiyat"].forEach(
        function (secId) {
          const el = document.getElementById(secId);
          if (el) spy.observe(el);
        }
      );
    }
  }

  /* Boot */
  initLiveDispatchBanner();
  initHeroConsole();
  renderStorefront();
  initStoreEvents();
  initWaterLab();
  initFacilityConsole();
  initComparisonLoupe();
  initCommandPalette();
  initOverlaysAndForms();
  initConciergeHub();
  updateHeaderCounters();
  initLazyVideoFallback();
  syncWithBackend();

  syncReducedMotion(reducedMotionQuery.matches);
  reducedMotionQuery.addEventListener("change", function (e) {
    syncReducedMotion(e.matches);
  });
})();
