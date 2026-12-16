/**
 * Shared configuration & preset storage for QuickFX (Console, Background, Settings).
 * Syncs across all 3 CEP extensions via %APPDATA%\QuickFXConsole\config.json + localStorage.
 */
(function (global) {
  "use strict";

  var PLUGIN_VERSION = "2.0.5";
  var STORAGE_CONFIG = "quickfx_v2_config";
  var STORAGE_PRESETS = "quickfx_custom_presets_v1";
  var STORAGE_FAVS = "quickfx_favorites_v1";
  var STORAGE_RECENT = "quickfx_recent_v1";

  var DEFAULT_CONFIG = {
    hotkey: {
      label: "Alt + Space",
      vk: 32,
      scanCode: 0x39,
      extended: false,
      code: "Space",
      keyChar: " ",
      alt: true,
      ctrl: false,
      shift: false
    },
    onlyPremiere: true,
    autoClose: true,
    ignoreWhileTyping: true
  };

  // W3C KeyboardEvent.code -> Windows AT Set-1 hardware scanCode, extended flag, and fallback VK.
  // Using hardware scanCode makes hotkeys 100% independent of keyboard layout (ABNT2, US, US-Intl)
  // and immune to Chromium dead-key / IME keyCode=229 mismatches (e.g. ', ~, ^, `, ´).
  var CODE_TO_SCAN = {
    Escape: { scan: 0x01, ext: false, vk: 27 },
    Digit1: { scan: 0x02, ext: false, vk: 49 },
    Digit2: { scan: 0x03, ext: false, vk: 50 },
    Digit3: { scan: 0x04, ext: false, vk: 51 },
    Digit4: { scan: 0x05, ext: false, vk: 52 },
    Digit5: { scan: 0x06, ext: false, vk: 53 },
    Digit6: { scan: 0x07, ext: false, vk: 54 },
    Digit7: { scan: 0x08, ext: false, vk: 55 },
    Digit8: { scan: 0x09, ext: false, vk: 56 },
    Digit9: { scan: 0x0A, ext: false, vk: 57 },
    Digit0: { scan: 0x0B, ext: false, vk: 48 },
    Minus: { scan: 0x0C, ext: false, vk: 189 },
    Equal: { scan: 0x0D, ext: false, vk: 187 },
    Backspace: { scan: 0x0E, ext: false, vk: 8 },
    Tab: { scan: 0x0F, ext: false, vk: 9 },

    KeyQ: { scan: 0x10, ext: false, vk: 81 },
    KeyW: { scan: 0x11, ext: false, vk: 87 },
    KeyE: { scan: 0x12, ext: false, vk: 69 },
    KeyR: { scan: 0x13, ext: false, vk: 82 },
    KeyT: { scan: 0x14, ext: false, vk: 84 },
    KeyY: { scan: 0x15, ext: false, vk: 89 },
    KeyU: { scan: 0x16, ext: false, vk: 85 },
    KeyI: { scan: 0x17, ext: false, vk: 73 },
    KeyO: { scan: 0x18, ext: false, vk: 79 },
    KeyP: { scan: 0x19, ext: false, vk: 80 },
    BracketLeft: { scan: 0x1A, ext: false, vk: 219 },
    BracketRight: { scan: 0x1B, ext: false, vk: 221 },
    Enter: { scan: 0x1C, ext: false, vk: 13 },

    KeyA: { scan: 0x1E, ext: false, vk: 65 },
    KeyS: { scan: 0x1F, ext: false, vk: 83 },
    KeyD: { scan: 0x20, ext: false, vk: 68 },
    KeyF: { scan: 0x21, ext: false, vk: 70 },
    KeyG: { scan: 0x22, ext: false, vk: 71 },
    KeyH: { scan: 0x23, ext: false, vk: 72 },
    KeyJ: { scan: 0x24, ext: false, vk: 74 },
    KeyK: { scan: 0x25, ext: false, vk: 75 },
    KeyL: { scan: 0x26, ext: false, vk: 76 },
    Semicolon: { scan: 0x27, ext: false, vk: 186 },
    Quote: { scan: 0x28, ext: false, vk: 222 },
    Backquote: { scan: 0x29, ext: false, vk: 192 },
    Backslash: { scan: 0x2B, ext: false, vk: 220 },

    KeyZ: { scan: 0x2C, ext: false, vk: 90 },
    KeyX: { scan: 0x2D, ext: false, vk: 88 },
    KeyC: { scan: 0x2E, ext: false, vk: 67 },
    KeyV: { scan: 0x2F, ext: false, vk: 86 },
    KeyB: { scan: 0x30, ext: false, vk: 66 },
    KeyN: { scan: 0x31, ext: false, vk: 78 },
    KeyM: { scan: 0x32, ext: false, vk: 77 },
    Comma: { scan: 0x33, ext: false, vk: 188 },
    Period: { scan: 0x34, ext: false, vk: 190 },
    Slash: { scan: 0x35, ext: false, vk: 191 },
    Space: { scan: 0x39, ext: false, vk: 32 },
    CapsLock: { scan: 0x3A, ext: false, vk: 20 },

    // ABNT2 / ISO / JIS international keys
    IntlBackslash: { scan: 0x56, ext: false, vk: 226 },
    IntlRo: { scan: 0x73, ext: false, vk: 193 },
    NumpadComma: { scan: 0x7E, ext: false, vk: 194 },
    IntlYen: { scan: 0x7D, ext: false, vk: 255 },

    // Function keys
    F1: { scan: 0x3B, ext: false, vk: 112 },
    F2: { scan: 0x3C, ext: false, vk: 113 },
    F3: { scan: 0x3D, ext: false, vk: 114 },
    F4: { scan: 0x3E, ext: false, vk: 115 },
    F5: { scan: 0x3F, ext: false, vk: 116 },
    F6: { scan: 0x40, ext: false, vk: 117 },
    F7: { scan: 0x41, ext: false, vk: 118 },
    F8: { scan: 0x42, ext: false, vk: 119 },
    F9: { scan: 0x43, ext: false, vk: 120 },
    F10: { scan: 0x44, ext: false, vk: 121 },
    F11: { scan: 0x57, ext: false, vk: 122 },
    F12: { scan: 0x58, ext: false, vk: 123 },
    F13: { scan: 0, ext: false, vk: 124 },
    F14: { scan: 0, ext: false, vk: 125 },
    F15: { scan: 0, ext: false, vk: 126 },
    F16: { scan: 0, ext: false, vk: 127 },
    F17: { scan: 0, ext: false, vk: 128 },
    F18: { scan: 0, ext: false, vk: 129 },
    F19: { scan: 0, ext: false, vk: 130 },
    F20: { scan: 0, ext: false, vk: 131 },
    F21: { scan: 0, ext: false, vk: 132 },
    F22: { scan: 0, ext: false, vk: 133 },
    F23: { scan: 0, ext: false, vk: 134 },
    F24: { scan: 0, ext: false, vk: 135 },

    // Numpad
    NumpadMultiply: { scan: 0x37, ext: false, vk: 106 },
    NumpadSubtract: { scan: 0x4A, ext: false, vk: 109 },
    NumpadAdd: { scan: 0x4E, ext: false, vk: 107 },
    NumpadDivide: { scan: 0x35, ext: true, vk: 111 },
    NumpadEnter: { scan: 0x1C, ext: true, vk: 13 },
    Numpad7: { scan: 0x47, ext: false, vk: 103 },
    Numpad8: { scan: 0x48, ext: false, vk: 104 },
    Numpad9: { scan: 0x49, ext: false, vk: 105 },
    Numpad4: { scan: 0x4B, ext: false, vk: 100 },
    Numpad5: { scan: 0x4C, ext: false, vk: 101 },
    Numpad6: { scan: 0x4D, ext: false, vk: 102 },
    Numpad1: { scan: 0x4F, ext: false, vk: 97 },
    Numpad2: { scan: 0x50, ext: false, vk: 98 },
    Numpad3: { scan: 0x51, ext: false, vk: 99 },
    Numpad0: { scan: 0x52, ext: false, vk: 96 },
    NumpadDecimal: { scan: 0x53, ext: false, vk: 110 },

    // Navigation / Extended
    Insert: { scan: 0x52, ext: true, vk: 45 },
    Delete: { scan: 0x53, ext: true, vk: 46 },
    Home: { scan: 0x47, ext: true, vk: 36 },
    End: { scan: 0x4F, ext: true, vk: 35 },
    PageUp: { scan: 0x49, ext: true, vk: 33 },
    PageDown: { scan: 0x51, ext: true, vk: 34 },
    ArrowUp: { scan: 0x48, ext: true, vk: 38 },
    ArrowDown: { scan: 0x50, ext: true, vk: 40 },
    ArrowLeft: { scan: 0x4B, ext: true, vk: 37 },
    ArrowRight: { scan: 0x4D, ext: true, vk: 39 },
    ScrollLock: { scan: 0x46, ext: false, vk: 145 },
    PrintScreen: { scan: 0x37, ext: true, vk: 44 },
    Pause: { scan: 0, ext: false, vk: 19 }
  };

  var MODIFIER_CODES = {
    ShiftLeft: true,
    ShiftRight: true,
    ControlLeft: true,
    ControlRight: true,
    AltLeft: true,
    AltRight: true,
    MetaLeft: true,
    MetaRight: true,
    OSLeft: true,
    OSRight: true,
    ContextMenu: true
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

  function normalizeHotkey(hk) {
    if (!hk || (!hk.vk && !hk.scanCode)) {
      return Object.assign({}, DEFAULT_CONFIG.hotkey);
    }
    var code = typeof hk.code === "string" ? hk.code : "";
    var info = code && CODE_TO_SCAN[code] ? CODE_TO_SCAN[code] : null;
    var scanCode = typeof hk.scanCode === "number" && hk.scanCode > 0
      ? hk.scanCode
      : (info ? info.scan : 0);
    var extended = typeof hk.extended === "boolean"
      ? hk.extended
      : (info ? !!info.ext : false);
    var vk = Number(hk.vk) || (info ? info.vk : 0);
    var keyChar = typeof hk.keyChar === "string" && hk.keyChar.length === 1 ? hk.keyChar : "";

    // Only fall back to extracting keyChar from a legacy label when VK is missing or VK_PROCESSKEY (229).
    // Never override a valid saved VK (e.g. vk=192 on ABNT2 whose old v2.0.2 label was wrongly saved as "`").
    if (!keyChar && !scanCode && (!vk || vk === 229) && typeof hk.label === "string") {
      var parts = hk.label.split("+");
      var last = parts[parts.length - 1].trim();
      if (last.length === 1) {
        keyChar = last;
      }
    }

    return {
      label: hk.label || formatKeyName(vk, keyChar, code),
      vk: vk,
      scanCode: scanCode,
      extended: extended,
      code: code,
      keyChar: keyChar,
      alt: !!hk.alt,
      ctrl: !!hk.ctrl,
      shift: !!hk.shift
    };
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
      hotkey: normalizeHotkey(cfg && cfg.hotkey),
      onlyPremiere: cfg && typeof cfg.onlyPremiere === "boolean" ? cfg.onlyPremiere : DEFAULT_CONFIG.onlyPremiere,
      autoClose: cfg && typeof cfg.autoClose === "boolean" ? cfg.autoClose : DEFAULT_CONFIG.autoClose,
      ignoreWhileTyping: cfg && typeof cfg.ignoreWhileTyping === "boolean" ? cfg.ignoreWhileTyping : DEFAULT_CONFIG.ignoreWhileTyping
    };
    return merged;
  }

  function saveConfig(cfg) {
    var toSave = {
      hotkey: normalizeHotkey(cfg && cfg.hotkey),
      onlyPremiere: cfg && typeof cfg.onlyPremiere === "boolean" ? cfg.onlyPremiere : DEFAULT_CONFIG.onlyPremiere,
      autoClose: cfg && typeof cfg.autoClose === "boolean" ? cfg.autoClose : DEFAULT_CONFIG.autoClose,
      ignoreWhileTyping: cfg && typeof cfg.ignoreWhileTyping === "boolean" ? cfg.ignoreWhileTyping : DEFAULT_CONFIG.ignoreWhileTyping
    };
    try {
      localStorage.setItem(STORAGE_CONFIG, JSON.stringify(toSave));
    } catch (e) {}
    var mod = getNodeModules();
    var filePath = getConfigFilePath();
    if (mod && filePath) {
      try {
        mod.fs.writeFileSync(filePath, JSON.stringify(toSave, null, 2), "utf8");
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
    var code = e.code || "";
    var rawVk = e.keyCode || e.which || 0;

    // Ignore standalone modifier keys
    if (MODIFIER_CODES[code] ||
        rawVk === 16 || rawVk === 17 || rawVk === 18 ||
        rawVk === 91 || rawVk === 92 || rawVk === 93) {
      return null;
    }

    var info = code && CODE_TO_SCAN[code] ? CODE_TO_SCAN[code] : null;
    var scanCode = info ? info.scan : 0;
    var extended = info ? !!info.ext : false;

    // Dead keys & IME composition in Chromium often report keyCode=229 (VK_PROCESSKEY),
    // which WH_KEYBOARD_LL never receives. Fall back to the physical key's VK + scanCode.
    var vk = (rawVk && rawVk !== 229) ? rawVk : (info ? info.vk : 0);
    if (!vk && !scanCode) {
      return null;
    }

    var parts = [];
    if (e.ctrlKey) parts.push("Ctrl");
    if (e.altKey) parts.push("Alt");
    if (e.shiftKey) parts.push("Shift");

    var keyName = formatKeyName(vk, e.key, code);
    parts.push(keyName);

    var keyChar = (e.key && e.key.length === 1) ? e.key : "";

    return {
      label: parts.join(" + "),
      vk: vk,
      scanCode: scanCode,
      extended: extended,
      code: code,
      keyChar: keyChar,
      alt: !!e.altKey,
      ctrl: !!e.ctrlKey,
      shift: !!e.shiftKey
    };
  }

  function formatKeyName(vk, key, code) {
    if (code === "Space" || vk === 32 || key === " ") return "Space";
    if (code === "Tab" || vk === 9) return "Tab";
    if (code === "NumpadEnter") return "NumpadEnter";
    if (code === "Enter" || vk === 13) return "Enter";
    if (code === "Backspace" || vk === 8) return "Backspace";
    if (code === "CapsLock" || vk === 20) return "CapsLock";
    if (code === "Insert" || code === "Delete" || code === "Home" || code === "End" ||
        code === "PageUp" || code === "PageDown" || code === "PrintScreen" ||
        code === "ScrollLock" || code === "Pause") {
      return code;
    }
    if (code && code.indexOf("Arrow") === 0) return code.replace("Arrow", "");
    if (code && code.indexOf("Numpad") === 0) return code;
    if (code && /^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code;
    if (vk >= 112 && vk <= 135) return "F" + (vk - 111);

    // Prefer the real layout character reported by the OS (e.g. "'" on ABNT2 Backquote, "Ç" on Semicolon)
    if (key && key !== "Dead" && key !== "Process" && key !== "Unidentified" && key.length === 1) {
      return key.toUpperCase();
    }

    // Friendly fallback for dead keys (where e.key === "Dead" in Chromium)
    if (code === "Backquote") return "' / `";
    if (code === "Quote") return "~ / '";
    if (code === "BracketLeft") return "´ / [";
    if (code === "BracketRight") return "[ / ]";
    if (code === "Backslash") return "] / \\";
    if (code === "Semicolon") return "Ç / ;";
    if (code === "Slash") return "; / /";
    if (code === "IntlBackslash") return "\\";
    if (code === "IntlRo") return "/";
    if (code && code.indexOf("Key") === 0 && code.length === 4) return code.charAt(3);
    if (code && code.indexOf("Digit") === 0 && code.length === 6) return code.charAt(5);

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
    if (vk >= 65 && vk <= 90) return String.fromCharCode(vk);
    if (vk >= 48 && vk <= 57) return String.fromCharCode(vk);
    return code || key || ("Key" + vk);
  }

  global.QuickFXConfig = {
    PLUGIN_VERSION: PLUGIN_VERSION,
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    DEFAULT_PRESETS: DEFAULT_PRESETS,
    STORAGE_FAVS: STORAGE_FAVS,
    STORAGE_RECENT: STORAGE_RECENT,
    getConfigFilePath: getConfigFilePath,
    normalizeHotkey: normalizeHotkey,
    loadConfig: loadConfig,
    saveConfig: saveConfig,
    loadPresets: loadPresets,
    savePresets: savePresets,
    keyEventToHotkey: keyEventToHotkey
  };
})(window);
