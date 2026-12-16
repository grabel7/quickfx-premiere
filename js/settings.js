/**
 * QuickFX Settings Window — Interactive Hotkey Recorder & Preset Manager.
 */
(function () {
  "use strict";

  var csInterface = new CSInterface();
  var isInCEP = csInterface.isInCEP();

  var config = QuickFXConfig.loadConfig();
  var presets = QuickFXConfig.loadPresets();
  var premierePresets = [];
  var recording = false;
  var pendingCapture = null;

  var els = {
    tabBtns: document.querySelectorAll(".tab-btn"),
    tabPanels: document.querySelectorAll(".tab-panel"),
    pluginVersion: document.getElementById("pluginVersion"),
    hotkeyInput: document.getElementById("hotkeyInput"),
    resetHotkeyBtn: document.getElementById("resetHotkeyBtn"),
    onlyPremiereChk: document.getElementById("onlyPremiereChk"),
    autoCloseChk: document.getElementById("autoCloseChk"),
    ignoreWhileTypingChk: document.getElementById("ignoreWhileTypingChk"),
    syncEffectsBtn: document.getElementById("syncEffectsBtn"),
    syncStatus: document.getElementById("syncStatus"),
    premierePresetsInfo: document.getElementById("premierePresetsInfo"),
    reloadPremierePresetsBtn: document.getElementById("reloadPremierePresetsBtn"),
    captureBtn: document.getElementById("captureBtn"),
    includeIntrinsicChk: document.getElementById("includeIntrinsicChk"),
    captureBox: document.getElementById("captureBox"),
    presetNameInput: document.getElementById("presetNameInput"),
    saveCaptureBtn: document.getElementById("saveCaptureBtn"),
    cancelCaptureBtn: document.getElementById("cancelCaptureBtn"),
    captureSummary: document.getElementById("captureSummary"),
    captureError: document.getElementById("captureError"),
    presetsList: document.getElementById("presetsList"),
    exportPresetsBtn: document.getElementById("exportPresetsBtn"),
    importPresetsBtn: document.getElementById("importPresetsBtn"),
    importPresetsFile: document.getElementById("importPresetsFile"),
    footerNote: document.getElementById("footerNote"),
    cancelBtn: document.getElementById("cancelBtn"),
    okBtn: document.getElementById("okBtn")
  };

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function dispatchCEP(type, data) {
    if (!isInCEP) return;
    var ev = new CSEvent(type, "APPLICATION");
    if (typeof data !== "undefined") {
      ev.data = typeof data === "string" ? data : JSON.stringify(data);
    }
    csInterface.dispatchEvent(ev);
  }

  function ensureBackgroundRunning() {
    if (!isInCEP) return;
    var alive = false;
    var onPong = function () { alive = true; };
    csInterface.addEventListener("com.quickfx.bg.pong", onPong);
    dispatchCEP("com.quickfx.bg.ping");
    setTimeout(function () {
      csInterface.removeEventListener("com.quickfx.bg.pong", onPong);
      if (!alive) {
        csInterface.requestOpenExtension("com.quickfx.console.bg", "");
      }
    }, 350);
  }

  function loadPremierePresets(forceReload) {
    var hostVer = (csInterface.hostEnvironment && csInterface.hostEnvironment.appVersion) || "";
    if (typeof PremierePresetLoader !== "undefined") {
      var res = PremierePresetLoader.loadPremierePresets(csInterface, hostVer, !!forceReload);
      premierePresets = (res && res.presets) ? res.presets : [];
      if (premierePresets.length > 0) {
        els.premierePresetsInfo.textContent =
          premierePresets.length + " preset(s) do Premiere carregados automaticamente" +
          (res.versionDir ? " (v" + res.versionDir + ")" : "") + ".";
      } else if (res && res.filePath) {
        els.premierePresetsInfo.textContent = "Arquivo de presets encontrado, mas sem presets de usuário.";
      } else {
        els.premierePresetsInfo.textContent = "Nenhum preset instalado encontrado em Documentos/Adobe/Premiere Pro.";
      }
    }
  }

  function getPluginVersion() {
    var fallback = (QuickFXConfig && QuickFXConfig.PLUGIN_VERSION) || "2.0.1";
    if (!isInCEP) return fallback;
    try {
      var req = (window.cep_node && window.cep_node.require) ? window.cep_node.require : require;
      var fs = req("fs");
      var path = req("path");
      var extPath = csInterface.getSystemPath(SystemPath.EXTENSION);
      var manifestPath = path.join(extPath, "CSXS", "manifest.xml");
      var xml = fs.readFileSync(manifestPath, "utf8");
      var m = xml.match(/ExtensionBundleVersion="([^"]+)"/);
      if (m && m[1]) return m[1];
    } catch (e) {}
    return fallback;
  }

  function hydrateUI() {
    if (els.pluginVersion) {
      els.pluginVersion.textContent = "v" + getPluginVersion();
    }
    els.hotkeyInput.value = config.hotkey.label;
    els.onlyPremiereChk.checked = config.onlyPremiere;
    els.autoCloseChk.checked = config.autoClose;
    if (els.ignoreWhileTypingChk) els.ignoreWhileTypingChk.checked = config.ignoreWhileTyping !== false;
    loadPremierePresets();
    renderPresets();
  }

  function renderPresets() {
    var combined = premierePresets.concat(presets);
    if (combined.length === 0) {
      els.presetsList.innerHTML = '<div class="preset-row"><span class="preset-sub">Nenhum preset salvo.</span></div>';
      return;
    }
    els.presetsList.innerHTML = combined
      .map(function (p) {
        var tag = p.source === "premiere" ? " [Premiere]" : "";
        return (
          '<div class="preset-row">' +
            '<div class="preset-info">' +
              '<span class="preset-name">' + escapeHtml(p.name) + tag + "</span>" +
              '<span class="preset-sub">' + escapeHtml(p.subtitle || (p.steps.length + " efeito(s)")) + "</span>" +
            "</div>" +
            (!p.builtin
              ? '<button class="preset-del" data-del="' + escapeHtml(p.id) + '" title="Excluir">×</button>'
              : "") +
          "</div>"
        );
      })
      .join("");
  }

  els.reloadPremierePresetsBtn.addEventListener("click", function () {
    loadPremierePresets(true);
    renderPresets();
    dispatchCEP("com.quickfx.presets.updated");
  });

  // Tabs
  els.tabBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var target = btn.getAttribute("data-tab");
      els.tabBtns.forEach(function (b) { b.classList.toggle("active", b === btn); });
      els.tabPanels.forEach(function (p) { p.classList.toggle("active", p.id === "tab-" + target); });
    });
  });

  // Hotkey Recorder
  function startRecording() {
    recording = true;
    dispatchCEP("com.quickfx.recording.start");
    els.hotkeyInput.classList.add("recording");
    els.hotkeyInput.value = "Pressione o atalho...";
  }

  function stopRecording() {
    if (recording) {
      dispatchCEP("com.quickfx.recording.stop");
    }
    recording = false;
    els.hotkeyInput.classList.remove("recording");
    els.hotkeyInput.value = config.hotkey.label;
  }

  function stopRecordingOnExit() {
    if (recording) {
      recording = false;
      dispatchCEP("com.quickfx.recording.stop");
    }
  }

  window.addEventListener("beforeunload", stopRecordingOnExit);
  window.addEventListener("pagehide", stopRecordingOnExit);

  els.hotkeyInput.addEventListener("click", startRecording);
  els.hotkeyInput.addEventListener("blur", stopRecording);

  els.hotkeyInput.addEventListener("keydown", function (e) {
    if (!recording) return;
    e.preventDefault();
    e.stopPropagation();

    if (e.key === "Escape") {
      stopRecording();
      els.hotkeyInput.blur();
      return;
    }

    var parsed = QuickFXConfig.keyEventToHotkey(e);
    if (!parsed) return; // Waiting for non-modifier key

    config.hotkey = parsed;
    stopRecording();
    els.hotkeyInput.blur();
    els.footerNote.textContent = "Clique em OK para aplicar o novo atalho.";
  });

  els.resetHotkeyBtn.addEventListener("click", function () {
    config.hotkey = Object.assign({}, QuickFXConfig.DEFAULT_CONFIG.hotkey);
    els.hotkeyInput.value = config.hotkey.label;
    els.footerNote.textContent = "Atalho restaurado para Alt + Space.";
  });

  // Sync Effects
  els.syncEffectsBtn.addEventListener("click", function () {
    if (!isInCEP) {
      els.syncStatus.textContent = "Modo Preview (sem Premiere conectado).";
      return;
    }
    els.syncStatus.textContent = "Sincronizando...";
    csInterface.evalScript("QuickFX.getAllEffects()", function (raw) {
      try {
        var data = JSON.parse(raw);
        if (data && data.ok) {
          localStorage.setItem("quickfx_effects_cache_v1", JSON.stringify(data));
          var total =
            (data.videoEffects ? data.videoEffects.length : 0) +
            (data.audioEffects ? data.audioEffects.length : 0);
          els.syncStatus.textContent = total + " efeitos sincronizados!";
          dispatchCEP("com.quickfx.presets.updated");
        } else {
          els.syncStatus.textContent = "Erro ao sincronizar.";
        }
      } catch (e) {
        els.syncStatus.textContent = "Erro ao sincronizar.";
      }
    });
  });

  // Capture Preset from Selected Clip
  els.captureBtn.addEventListener("click", function () {
    els.captureError.classList.add("hidden");
    var inc = els.includeIntrinsicChk.checked;

    if (!isInCEP) {
      pendingCapture = {
        clipName: "Clipe_Demo",
        steps: [
          { name: "Lumetri Color", category: "video", properties: [] },
          { name: "Gaussian Blur", category: "video", properties: [{ name: "Blurriness", value: 20 }] }
        ]
      };
      showCaptureBox();
      return;
    }

    csInterface.evalScript("QuickFX.captureSelectedClipPreset(" + (inc ? "true" : "false") + ")", function (raw) {
      try {
        var res = JSON.parse(raw);
        if (res && res.ok) {
          pendingCapture = res;
          showCaptureBox();
        } else {
          els.captureError.textContent = (res && res.error) || "Selecione um clipe com efeitos na timeline.";
          els.captureError.classList.remove("hidden");
        }
      } catch (e) {
        els.captureError.textContent = "Erro ao ler efeitos do clipe selecionado.";
        els.captureError.classList.remove("hidden");
      }
    });
  });

  function showCaptureBox() {
    els.presetNameInput.value = "Preset - " + (pendingCapture.clipName || "Novo");
    els.captureSummary.textContent = pendingCapture.steps.map(function (s) { return s.name; }).join(" + ");
    els.captureBox.classList.remove("hidden");
    els.presetNameInput.focus();
    els.presetNameInput.select();
  }

  els.saveCaptureBtn.addEventListener("click", function () {
    if (!pendingCapture) return;
    var name = els.presetNameInput.value.trim();
    if (!name) return;

    presets.unshift({
      id: "preset_" + Date.now(),
      name: name,
      subtitle: pendingCapture.steps.map(function (s) { return s.name; }).join(" + "),
      builtin: false,
      steps: pendingCapture.steps
    });
    QuickFXConfig.savePresets(presets);
    dispatchCEP("com.quickfx.presets.updated");
    pendingCapture = null;
    els.captureBox.classList.add("hidden");
    renderPresets();
  });

  els.cancelCaptureBtn.addEventListener("click", function () {
    pendingCapture = null;
    els.captureBox.classList.add("hidden");
  });

  els.presetsList.addEventListener("click", function (e) {
    var del = e.target.closest(".preset-del");
    if (!del) return;
    var id = del.getAttribute("data-del");
    presets = presets.filter(function (p) { return p.id !== id; });
    QuickFXConfig.savePresets(presets);
    dispatchCEP("com.quickfx.presets.updated");
    renderPresets();
  });

  // Export / Import JSON
  els.exportPresetsBtn.addEventListener("click", function () {
    var blob = new Blob([JSON.stringify(presets, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "quickfx-presets.json";
    a.click();
    URL.revokeObjectURL(url);
  });

  els.importPresetsBtn.addEventListener("click", function () {
    els.importPresetsFile.click();
  });

  els.importPresetsFile.addEventListener("change", function (e) {
    var f = e.target.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var arr = JSON.parse(reader.result);
        if (Array.isArray(arr)) {
          presets = arr;
          QuickFXConfig.savePresets(presets);
          dispatchCEP("com.quickfx.presets.updated");
          renderPresets();
        }
      } catch (err) {}
    };
    reader.readAsText(f);
  });

  // Footer OK / Cancel
  els.cancelBtn.addEventListener("click", function () {
    stopRecordingOnExit();
    if (isInCEP) csInterface.closeExtension();
    else window.close();
  });

  els.okBtn.addEventListener("click", function () {
    stopRecordingOnExit();
    config.onlyPremiere = els.onlyPremiereChk.checked;
    config.autoClose = els.autoCloseChk.checked;
    if (els.ignoreWhileTypingChk) config.ignoreWhileTyping = els.ignoreWhileTypingChk.checked;
    QuickFXConfig.saveConfig(config);
    QuickFXConfig.savePresets(presets);
    dispatchCEP("com.quickfx.config.updated", config);
    dispatchCEP("com.quickfx.presets.updated");
    if (isInCEP) {
      // Allow CEP IPC events to flush before closing ModalDialog
      setTimeout(function () {
        csInterface.closeExtension();
      }, 100);
    } else {
      els.footerNote.textContent = "Salvo! (" + config.hotkey.label + ")";
    }
  });

  ensureBackgroundRunning();
  hydrateUI();
})();
