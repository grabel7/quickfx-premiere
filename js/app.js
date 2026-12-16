/**
 * QuickFX Compact Command Bar (Excalibur-style).
 * Starts at 380x44px and dynamically resizes to fit matching suggestions.
 */
(function () {
  "use strict";

  var csInterface = new CSInterface();
  var isInCEP = csInterface.isInCEP();
  var STORAGE_EFFECTS_CACHE = "quickfx_effects_cache_v1";

  var BAR_WIDTH = 380;
  var BAR_HEIGHT = 44;
  var HEADER_HEIGHT = 18;
  var ROW_HEIGHT = 31;
  var MAX_HEIGHT = 360;

  var GROUP_META = {
    prfpset: { label: "Presets do Premiere", order: 0 },
    preset: { label: "Meus Presets", order: 1 },
    video: { label: "Efeitos de Vídeo", order: 2 },
    audio: { label: "Efeitos de Áudio", order: 3 },
    transition: { label: "Transições", order: 4 },
    action: { label: "Ações", order: 5 },
    system: { label: "QuickFX", order: 6 }
  };

  var BUILTIN_ACTIONS = [
    { id: "action_fade_in_out", actionId: "fade_in_out", name: "Fade In / Fade Out" },
    { id: "action_reset_motion", actionId: "reset_motion", name: "Resetar Movimento" },
    { id: "action_reset_opacity", actionId: "reset_opacity", name: "Resetar Opacidade" },
    { id: "action_scale_110", actionId: "scale_110", name: "Zoom Punch-in 110%" },
    { id: "action_scale_120", actionId: "scale_120", name: "Zoom Punch-in 120%" },
    { id: "action_toggle_enable", actionId: "toggle_enable", name: "Ativar / Desativar Clipe" },
    { id: "action_marker_green", actionId: "add_marker_green", name: "Marcador Verde (OK)" },
    { id: "action_marker_red", actionId: "add_marker_red", name: "Marcador Vermelho (Revisar)" },
    { id: "action_label_4", actionId: "label_4", name: "Rótulo: Laranja (Manga)" },
    { id: "action_label_6", actionId: "label_6", name: "Rótulo: Verde (Floresta)" }
  ];

  var DEMO_EFFECTS = {
    videoEffects: [
      "Lumetri Color", "Gaussian Blur", "Transform", "Warp Stabilizer", "Crop",
      "Ultra Key", "Drop Shadow", "Directional Blur", "Fast Box Blur", "Unsharp Mask",
      "Basic 3D", "Corner Pin", "Mirror", "Mosaic", "Black & White", "Tint",
      "Brightness & Contrast", "Horizontal Flip", "Vertical Flip", "VR Glow", "Sharpen"
    ],
    audioEffects: [
      "DeNoise", "Parametric Equalizer", "Dynamics", "Hard Limiter", "Multiband Compressor",
      "Studio Reverb", "DeReverb", "DeEsser", "Highpass", "Lowpass", "Pitch Shifter"
    ],
    videoTransitions: [
      "Cross Dissolve", "Dip to Black", "Dip to White", "Film Dissolve", "Push", "Slide", "Wipe", "Morph Cut"
    ],
    audioTransitions: [
      "Constant Power", "Constant Gain", "Exponential Fade"
    ]
  };

  var state = {
    query: "",
    browseAll: false,
    selectedIndex: 0,
    catalog: [],
    filtered: [],
    favorites: {},
    recent: [],
    config: QuickFXConfig.loadConfig()
  };

  var els = {
    barWrap: document.getElementById("barWrap"),
    searchInput: document.getElementById("searchInput"),
    settingsBtn: document.getElementById("settingsBtn"),
    suggestions: document.getElementById("suggestions"),
    feedbackBar: document.getElementById("feedbackBar")
  };

  var feedbackTimer = null;
  var isClosing = false;

  function notifyBg(eventType) {
    if (!isInCEP) return;
    var ev = new CSEvent(eventType, "APPLICATION");
    csInterface.dispatchEvent(ev);
  }

  function closeConsole() {
    if (isClosing) return;
    if (isInCEP) {
      isClosing = true;
      notifyBg("com.quickfx.console.closed");
      setTimeout(function () {
        csInterface.closeExtension();
      }, 35);
    } else {
      state.query = "";
      state.browseAll = false;
      els.searchInput.value = "";
      filterAndRender();
      showFeedback("Console fechado (Modo Preview)", "ok");
    }
  }

  function openSettings() {
    if (isInCEP) {
      csInterface.requestOpenExtension("com.quickfx.console.settings", "");
    } else {
      window.open("settings.html", "_blank", "width=540,height=460");
    }
  }

  function showFeedback(msg, kind) {
    els.feedbackBar.textContent = msg;
    els.feedbackBar.className = "feedback-bar " + (kind || "ok");
    updateWindowHeight();
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(function () {
      els.feedbackBar.classList.add("hidden");
      updateWindowHeight();
    }, 2400);
  }

  function loadUserMeta() {
    state.config = QuickFXConfig.loadConfig();
    try {
      state.favorites = JSON.parse(localStorage.getItem(QuickFXConfig.STORAGE_FAVS)) || {};
    } catch (e) { state.favorites = {}; }
    try {
      state.recent = JSON.parse(localStorage.getItem(QuickFXConfig.STORAGE_RECENT)) || [];
    } catch (e2) { state.recent = []; }
  }

  function saveFavorites() {
    localStorage.setItem(QuickFXConfig.STORAGE_FAVS, JSON.stringify(state.favorites));
  }

  function recordRecent(id) {
    state.recent = state.recent.filter(function (x) { return x !== id; });
    state.recent.unshift(id);
    if (state.recent.length > 25) state.recent.length = 25;
    localStorage.setItem(QuickFXConfig.STORAGE_RECENT, JSON.stringify(state.recent));
  }

  function escapeHostArg(str) {
    return str
      .replace(/\\/g, "\\\\")
      .replace(/'/g, "\\'")
      .replace(/\r/g, "\\r")
      .replace(/\n/g, "\\n");
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function buildCatalog(effectsData) {
    var items = [];

    // 1. Auto-loaded Premiere Pro installed presets (.prfpset)
    var hostVer = (csInterface.hostEnvironment && csInterface.hostEnvironment.appVersion) || "";
    if (typeof PremierePresetLoader !== "undefined") {
      var loaded = PremierePresetLoader.loadPremierePresets(csInterface, hostVer);
      if (loaded && loaded.presets && loaded.presets.length > 0) {
        loaded.presets.forEach(function (p) {
          items.push({
            id: p.id,
            type: "preset",
            group: "prfpset",
            name: p.name,
            preset: p
          });
        });
      }
    }

    // 2. Custom / starter presets
    var presets = QuickFXConfig.loadPresets();

    presets.forEach(function (p) {
      items.push({
        id: p.id,
        type: "preset",
        group: "preset",
        name: p.name,
        preset: p
      });
    });

    BUILTIN_ACTIONS.forEach(function (a) {
      items.push({
        id: a.id,
        type: "action",
        group: "action",
        name: a.name,
        actionId: a.actionId
      });
    });

    (effectsData.videoEffects || []).forEach(function (name) {
      items.push({ id: "vfx_" + name, type: "effect", effectCategory: "video", group: "video", name: name });
    });

    (effectsData.audioEffects || []).forEach(function (name) {
      items.push({ id: "afx_" + name, type: "effect", effectCategory: "audio", group: "audio", name: name });
    });

    (effectsData.videoTransitions || []).forEach(function (name) {
      items.push({ id: "vtr_" + name, type: "effect", effectCategory: "vtransition", group: "transition", name: name });
    });

    (effectsData.audioTransitions || []).forEach(function (name) {
      items.push({ id: "atr_" + name, type: "effect", effectCategory: "atransition", group: "transition", name: name });
    });

    items.push({
      id: "sys_settings",
      type: "system",
      group: "system",
      name: "Configurações (Atalho & Presets)"
    });

    state.catalog = items;
    filterAndRender();
  }

  function fuzzyMatch(query, text) {
    if (!query) return { score: 0, indices: [] };
    var q = query.toLowerCase();
    var t = text.toLowerCase();

    var exact = t.indexOf(q);
    if (exact !== -1) {
      var idxs = [];
      for (var k = 0; k < q.length; k++) idxs.push(exact + k);
      return { score: (exact === 0 ? 120 : 80) - exact * 0.5, indices: idxs };
    }

    var qi = 0, score = 0, streak = 0, indices = [];
    for (var ti = 0; ti < t.length && qi < q.length; ti++) {
      if (t[ti] === q[qi]) {
        indices.push(ti);
        score += 10;
        if (ti === 0 || t[ti - 1] === " " || t[ti - 1] === "-") score += 18;
        streak++;
        score += streak * 4;
        qi++;
      } else {
        streak = 0;
      }
    }
    if (qi < q.length) return null;
    return { score: score - t.length * 0.1, indices: indices };
  }

  function highlightText(text, indices) {
    if (!indices || indices.length === 0) return escapeHtml(text);
    var map = {};
    for (var i = 0; i < indices.length; i++) map[indices[i]] = true;
    var out = "";
    for (var j = 0; j < text.length; j++) {
      var ch = escapeHtml(text[j]);
      out += map[j] ? "<mark>" + ch + "</mark>" : ch;
    }
    return out;
  }

  function filterAndRender() {
    var q = state.query.trim();

    // Excalibur behavior: when empty and not browsing, stay collapsed as a clean 44px bar!
    if (!q && !state.browseAll) {
      state.filtered = [];
      state.selectedIndex = 0;
      els.suggestions.innerHTML = "";
      els.barWrap.classList.remove("has-list");
      updateWindowHeight();
      return;
    }

    var scored = [];
    for (var i = 0; i < state.catalog.length; i++) {
      var item = state.catalog[i];
      var m = fuzzyMatch(q, item.name);
      if (!m) continue;

      var rank = m.score;
      if (state.favorites[item.id]) rank += 180;
      var recIdx = state.recent.indexOf(item.id);
      if (recIdx !== -1) rank += (50 - recIdx * 1.5);

      scored.push({ item: item, score: rank, indices: m.indices });
    }

    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.item.name.localeCompare(b.item.name);
    });

    // Keep top 40 matches, grouped cleanly
    var top = scored.slice(0, 40);
    if (!q) {
      // When browsing with ArrowDown on empty bar, group by category order
      top.sort(function (a, b) {
        var favDiff = (state.favorites[b.item.id] ? 1 : 0) - (state.favorites[a.item.id] ? 1 : 0);
        if (favDiff !== 0) return favDiff;
        var go = GROUP_META[a.item.group].order - GROUP_META[b.item.group].order;
        if (go !== 0) return go;
        return a.item.name.localeCompare(b.item.name);
      });
    }

    state.filtered = top;
    if (state.selectedIndex >= state.filtered.length) {
      state.selectedIndex = Math.max(0, state.filtered.length - 1);
    }

    renderList();
  }

  function renderList() {
    if (state.filtered.length === 0) {
      els.suggestions.innerHTML = "";
      els.barWrap.classList.remove("has-list");
      updateWindowHeight();
      return;
    }

    els.barWrap.classList.add("has-list");
    var html = "";
    var lastGroup = null;
    var headerCount = 0;

    for (var i = 0; i < state.filtered.length; i++) {
      var entry = state.filtered[i];
      var item = entry.item;

      if (item.group !== lastGroup) {
        lastGroup = item.group;
        headerCount++;
        html += '<div class="group-header">' + GROUP_META[item.group].label + "</div>";
      }

      var isSel = i === state.selectedIndex;
      var isFav = !!state.favorites[item.id];
      html +=
        '<div class="row-item' + (isSel ? " selected" : "") + '" data-index="' + i + '">' +
          '<span class="row-title">' + highlightText(item.name, entry.indices) + "</span>" +
          (item.type !== "system"
            ? '<button class="row-fav' + (isFav ? " active" : "") + '" data-fav="' + escapeHtml(item.id) + '" title="Favoritar (Ctrl+F)">★</button>'
            : "") +
        "</div>";
    }

    els.suggestions.innerHTML = html;

    var selEl = els.suggestions.querySelector(".row-item.selected");
    if (selEl) selEl.scrollIntoView({ block: "nearest" });

    updateWindowHeight(headerCount);
  }

  function updateWindowHeight(headerCount) {
    var feedbackH = els.feedbackBar.classList.contains("hidden") ? 0 : 24;
    var rowsH = state.filtered.length * ROW_HEIGHT;
    var headersH = (headerCount || els.suggestions.querySelectorAll(".group-header").length) * HEADER_HEIGHT;
    var desired = Math.min(MAX_HEIGHT, BAR_HEIGHT + rowsH + headersH + feedbackH);
    if (isInCEP) {
      csInterface.resizeContent(BAR_WIDTH, desired);
    }
  }

  function executeItem(item, keepOpen) {
    if (!item) return;

    if (item.type === "system") {
      openSettings();
      return;
    }

    recordRecent(item.id);

    if (!isInCEP) {
      showFeedback('Aplicado: "' + item.name + '"', "ok");
      return;
    }

    var call = "";
    if (item.type === "effect") {
      var payload = JSON.stringify({ name: item.name, category: item.effectCategory, position: "both" });
      call = "QuickFX.applyEffect('" + escapeHostArg(payload) + "')";
    } else if (item.type === "preset") {
      call = "QuickFX.applyPreset('" + escapeHostArg(JSON.stringify(item.preset)) + "')";
    } else if (item.type === "action") {
      call = "QuickFX.runAction('" + escapeHostArg(item.actionId) + "')";
    }

    csInterface.evalScript(call, function (raw) {
      var res = null;
      try { res = JSON.parse(raw); } catch (e) {}

      if (res && res.ok) {
        if (state.config.autoClose && !keepOpen) {
          closeConsole();
        } else {
          showFeedback(res.message || "Aplicado!", "ok");
        }
      } else {
        showFeedback((res && res.error) ? res.error : "Selecione um clipe na timeline.", "err");
      }
    });
  }

  function syncEffects(force) {
    if (!isInCEP) {
      buildCatalog(DEMO_EFFECTS);
      return;
    }

    if (!force) {
      try {
        var cached = JSON.parse(localStorage.getItem(STORAGE_EFFECTS_CACHE));
        if (cached && cached.videoEffects && cached.videoEffects.length > 0) {
          buildCatalog(cached);
        }
      } catch (e) {}
    }

    csInterface.evalScript("QuickFX.getAllEffects()", function (raw) {
      try {
        var data = JSON.parse(raw);
        if (data && data.ok) {
          localStorage.setItem(STORAGE_EFFECTS_CACHE, JSON.stringify(data));
          buildCatalog(data);
        }
      } catch (e2) {
        if (state.catalog.length === 0) buildCatalog(DEMO_EFFECTS);
      }
    });
  }

  // Events
  els.searchInput.addEventListener("input", function (e) {
    state.query = e.target.value;
    if (!state.query.trim()) state.browseAll = false;
    state.selectedIndex = 0;
    filterAndRender();
  });

  els.settingsBtn.addEventListener("click", openSettings);

  els.suggestions.addEventListener("click", function (e) {
    var fav = e.target.closest(".row-fav");
    if (fav) {
      e.stopPropagation();
      var id = fav.getAttribute("data-fav");
      if (state.favorites[id]) delete state.favorites[id];
      else state.favorites[id] = true;
      saveFavorites();
      filterAndRender();
      els.searchInput.focus();
      return;
    }

    var row = e.target.closest(".row-item");
    if (row) {
      var idx = parseInt(row.getAttribute("data-index"), 10);
      if (!isNaN(idx) && state.filtered[idx]) {
        state.selectedIndex = idx;
        executeItem(state.filtered[idx].item, e.shiftKey);
      }
    }
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      e.preventDefault();
      closeConsole();
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!state.query.trim() && !state.browseAll) {
        state.browseAll = true;
        state.selectedIndex = 0;
        filterAndRender();
        return;
      }
      if (state.filtered.length > 0) {
        state.selectedIndex = (state.selectedIndex + 1) % state.filtered.length;
        renderList();
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (state.filtered.length > 0) {
        state.selectedIndex = (state.selectedIndex - 1 + state.filtered.length) % state.filtered.length;
        renderList();
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (state.filtered[state.selectedIndex]) {
        executeItem(state.filtered[state.selectedIndex].item, e.shiftKey);
      }
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
      e.preventDefault();
      if (state.filtered[state.selectedIndex]) {
        var item = state.filtered[state.selectedIndex].item;
        if (item.type !== "system") {
          if (state.favorites[item.id]) delete state.favorites[item.id];
          else state.favorites[item.id] = true;
          saveFavorites();
          filterAndRender();
        }
      }
    }
  });

  function focusSearchInput() {
    try { window.focus(); } catch (e) {}
    if (els.searchInput) {
      els.searchInput.focus();
    }
  }

  // CEP Events from Background / Settings
  csInterface.addEventListener("com.quickfx.ping", function (ev) {
    var reqId = "";
    try {
      var payload = typeof ev.data === "string" ? JSON.parse(ev.data) : ev.data;
      reqId = (payload && payload.reqId) || "";
    } catch (e) {}

    var focused = document.hasFocus();
    if (isInCEP) {
      var reply = new CSEvent("com.quickfx.pong", "APPLICATION");
      reply.data = JSON.stringify({ reqId: reqId, focused: focused });
      csInterface.dispatchEvent(reply);
    }

    closeConsole();
  });

  csInterface.addEventListener("com.quickfx.close", function () {
    closeConsole();
  });

  csInterface.addEventListener("com.quickfx.config.updated", function () {
    state.config = QuickFXConfig.loadConfig();
  });

  csInterface.addEventListener("com.quickfx.presets.updated", function () {
    syncEffects(false);
  });

  window.addEventListener("beforeunload", function () {
    notifyBg("com.quickfx.console.closed");
  });

  window.addEventListener("focus", function () {
    notifyBg("com.quickfx.console.focus");
    if (els.searchInput) els.searchInput.focus();
  });

  window.addEventListener("blur", function () {
    notifyBg("com.quickfx.console.blur");
  });

  function ensureBackgroundRunning() {
    if (!isInCEP) return;
    var alive = false;
    var onPong = function () { alive = true; };
    csInterface.addEventListener("com.quickfx.bg.pong", onPong);
    notifyBg("com.quickfx.bg.ping");
    setTimeout(function () {
      csInterface.removeEventListener("com.quickfx.bg.pong", onPong);
      if (!alive) {
        csInterface.requestOpenExtension("com.quickfx.console.bg", "");
      }
    }, 350);
  }

  // Init
  loadUserMeta();
  ensureBackgroundRunning();
  notifyBg("com.quickfx.console.opened");
  syncEffects(false);
  focusSearchInput();
  setTimeout(focusSearchInput, 40);
  setTimeout(focusSearchInput, 120);
})();
