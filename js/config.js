/**
 * Shared configuration & preset storage for QuickFX (Console, Background, Settings).
 * Syncs across all 3 CEP extensions via %APPDATA%\QuickFXConsole\config.json + localStorage.
 */
(function (global) {
  "use strict";

  var PLUGIN_VERSION = "2.0.2";
  var STORAGE_CONFIG = "quickfx_v2_config";
  var STORAGE_PRESETS = "quickfx_custom_presets_v1";
  var STORAGE_FAVS = "quickfx_favorites_v1";
  var STORAGE_RECENT = "quickfx_recent_v1";

  var DEFAULT_CONFIG = {
    hotkey: {
      label: "Alt + Space",
      vk: 32,
      alt: true,
      ctrl: false,
      shift: false
    },
    onlyPremiere: true,
    autoClose: true
  };

  var DEFAULT_PRESETS = [
    {
      id: "preset_blur_bg",
      name: "Blur de Fundo (Gaussian 35)",
      subtitle: "Gaussian Blur (Blurriness: 35)",
      builtin: true,
      steps: [
        { name: "Gaussian Blur", category: "video", properties: [{ name: "Blurriness", value: 35 }] }
      ]
    },
    {
      id: "preset_bw_contrast",
      name: "Preto e Branco",
      subtitle: "Black & White",
      builtin: true,
      steps: [
        { name: "Black & White", category: "video", properties: [] }
      ]
    },
    {
      id: "preset_zoom_110",
      name: "Punch-in Suave (110%)",
      subtitle: "Motion → Scale: 110%",
      builtin: true,
      steps: [
        {
          name: "Motion",
          matchName: "AE.ADBE Motion",
          category: "video",
          isIntrinsic: true,
          properties: [{ name: "Scale", index: 1, value: 110 }]
        }
      ]
    },
    {
      id: "preset_lumetri_sharpen",
      name: "Cor + Nitidez",
      subtitle: "Lumetri Color + Unsharp Mask",
      builtin: true,
      steps: [
        { name: "Lumetri Color", category: "video", properties: [] },
        { name: "Unsharp Mask", category: "video", properties: [] }
      ]
    },
    {
      id: "preset_stabilize",
      name: "Estabilizar Clipe",
      subtitle: "Warp Stabilizer",
      builtin: true,
      steps: [
        { name: "Warp Stabilizer", category: "video", properties: [] }
      ]
    }
  ];

  function getNodeModules() {
    if (typeof window.cep_node !== "undefined" && window.cep_node.require) {
      return {
        fs: window.cep_node.require("fs"),
        path: window.cep_node.require("path"),
        os: window.cep_node.require("os")
      };
    }
    if (typeof require === "function") {
      try {
        return {
          fs: require("fs"),
          path: require("path"),
          os: require("os")
        };
      } catch (e) {}
    }
    return null;
  }

  function getConfigFilePath() {
    var mod = getNodeModules();
    if (!mod) return null;
    var base = process.env.APPDATA || mod.os.homedir();
    var dir = mod.path.join(base, "QuickFXConsole");
    try {
      if (!mod.fs.existsSync(dir)) {
        mod.fs.mkdirSync(dir, { recursive: true });
      }
      return mod.path.join(dir, "config.json");
    } catch (e) {
      return null;
    }
  }

  function loadConfig() {
    var cfg = null;
    var mod = getNodeModules();
    var filePath = getConfigFilePath();
    if (mod && filePath) {
      try {
        if (mod.fs.existsSync(filePath)) {
          cfg = JSON.parse(mod.fs.readFileSync(filePath, "utf8"));
        }
      } catch (e) {}
    }
    if (!cfg) {
      try {
        cfg = JSON.parse(localStorage.getItem(STORAGE_CONFIG));
      } catch (e2) {}
    }
    var merged = {
      hotkey: (cfg && cfg.hotkey && cfg.hotkey.vk) ? cfg.hotkey : Object.assign({}, DEFAULT_CONFIG.hotkey),
      onlyPremiere: cfg && typeof cfg.onlyPremiere === "boolean" ? cfg.onlyPremiere : DEFAULT_CONFIG.onlyPremiere,
      autoClose: cfg && typeof cfg.autoClose === "boolean" ? cfg.autoClose : DEFAULT_CONFIG.autoClose
    };
    return merged;
  }

  function saveConfig(cfg) {
    try {
      localStorage.setItem(STORAGE_CONFIG, JSON.stringify(cfg));
    } catch (e) {}
    var mod = getNodeModules();
    var filePath = getConfigFilePath();
    if (mod && filePath) {
      try {
        mod.fs.writeFileSync(filePath, JSON.stringify(cfg, null, 2), "utf8");
      } catch (e2) {}
    }
  }

  function loadPresets() {
    try {
      var saved = JSON.parse(localStorage.getItem(STORAGE_PRESETS));
      if (Array.isArray(saved)) return saved;
    } catch (e) {}
    return DEFAULT_PRESETS.slice();
  }

  function savePresets(presets) {
    try {
      localStorage.setItem(STORAGE_PRESETS, JSON.stringify(presets));
    } catch (e) {}
  }

  function keyEventToHotkey(e) {
    var vk = e.keyCode || e.which;
    // Ignore standalone modifier keys
    if (!vk || vk === 16 || vk === 17 || vk === 18 || vk === 91 || vk === 92 || vk === 93) {
      return null;
    }

    var parts = [];
    if (e.ctrlKey) parts.push("Ctrl");
    if (e.altKey) parts.push("Alt");
    if (e.shiftKey) parts.push("Shift");

    var keyName = formatKeyName(vk, e.key, e.code);
    parts.push(keyName);

    return {
      label: parts.join(" + "),
      vk: vk,
      alt: !!e.altKey,
      ctrl: !!e.ctrlKey,
      shift: !!e.shiftKey
    };
  }

  function formatKeyName(vk, key, code) {
    if (vk === 32) return "Space";
    if (vk === 9) return "Tab";
    if (vk === 192) return "`";
    if (vk === 189) return "-";
    if (vk === 187) return "=";
    if (vk === 219) return "[";
    if (vk === 221) return "]";
    if (vk === 220) return "\\";
    if (vk === 186) return ";";
    if (vk === 222) return "'";
    if (vk === 188) return ",";
    if (vk === 190) return ".";
    if (vk === 191) return "/";
    if (vk >= 112 && vk <= 123) return "F" + (vk - 111);
    if (vk >= 65 && vk <= 90) return String.fromCharCode(vk);
    if (vk >= 48 && vk <= 57) return String.fromCharCode(vk);
    if (code && code.indexOf("Numpad") === 0) return code;
    if (key && key.length === 1) return key.toUpperCase();
    return key || ("Key" + vk);
  }

  global.QuickFXConfig = {
    PLUGIN_VERSION: PLUGIN_VERSION,
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    DEFAULT_PRESETS: DEFAULT_PRESETS,
    STORAGE_FAVS: STORAGE_FAVS,
    STORAGE_RECENT: STORAGE_RECENT,
    loadConfig: loadConfig,
    saveConfig: saveConfig,
    loadPresets: loadPresets,
    savePresets: savePresets,
    keyEventToHotkey: keyEventToHotkey
  };
})(window);
