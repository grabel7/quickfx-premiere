/**
 * QuickFX Background Daemon (runs invisibly when Premiere Pro launches or activates).
 * Listens for the user's configured activation hotkey and toggles the compact console bar.
 */
(function () {
  "use strict";

  if (window.__QUICKFX_BG_INITIALIZED__) return;
  window.__QUICKFX_BG_INITIALIZED__ = true;

  var csInterface = new CSInterface();
  if (!csInterface.isInCEP()) return;

  var cp = null;
  var path = null;
  var fs = null;
  var os = null;
  try {
    var req = (window.cep_node && window.cep_node.require) ? window.cep_node.require : require;
    cp = req("child_process");
    path = req("path");
    fs = req("fs");
    os = req("os");
  } catch (e) {
    return;
  }

  var watcherProc = null;
  var stoppingIntentionally = false;
  var restartTimer = null;
  var stdoutBuffer = "";
  var activeConfigSignature = "";
  var configPollTimer = null;
  var lastConfigMtime = 0;

  var consoleOpen = false;
  var consoleFocused = false;
  var recordingHotkey = false;
  var recordingSafetyTimer = null;
  var lastTriggerTs = 0;
  var openingUntilTs = 0;

  var pingSeq = 0;
  var pendingPingId = null;
  var pendingPingTimer = null;
  var reopenTimer = null;
  var openRetryTimer = null;

  var logFilePath = null;
  try {
    var baseDir = process.env.APPDATA || os.homedir();
    var logDir = path.join(baseDir, "QuickFXConsole");
    if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });
    logFilePath = path.join(logDir, "debug.log");
  } catch (e) {}

  function logDebug(msg) {
    if (!logFilePath || !fs) return;
    try {
      if (fs.existsSync(logFilePath) && fs.statSync(logFilePath).size > 65536) {
        fs.writeFileSync(logFilePath, "", "utf8");
      }
      var ts = new Date().toISOString();
      fs.appendFileSync(logFilePath, "[" + ts + "] " + msg + "\n", "utf8");
    } catch (e) {}
  }

  function clearPendingTimers() {
    if (pendingPingTimer) {
      clearTimeout(pendingPingTimer);
      pendingPingTimer = null;
      pendingPingId = null;
    }
    if (reopenTimer) {
      clearTimeout(reopenTimer);
      reopenTimer = null;
    }
    if (openRetryTimer) {
      clearTimeout(openRetryTimer);
      openRetryTimer = null;
    }
    if (recordingSafetyTimer) {
      clearTimeout(recordingSafetyTimer);
      recordingSafetyTimer = null;
    }
    if (configPollTimer) {
      clearInterval(configPollTimer);
      configPollTimer = null;
    }
  }

  function getKeyCharCode(hk) {
    if (hk && typeof hk.keyChar === "string" && hk.keyChar.length === 1) {
      return hk.keyChar.charCodeAt(0);
    }
    return 0;
  }

  function getConfigSignature(cfg) {
    if (!cfg || !cfg.hotkey) return "";
    var hk = cfg.hotkey;
    return [
      hk.vk || 0,
      hk.scanCode || 0,
      hk.extended ? 1 : 0,
      getKeyCharCode(hk),
      hk.alt ? 1 : 0,
      hk.ctrl ? 1 : 0,
      hk.shift ? 1 : 0,
      cfg.onlyPremiere ? 1 : 0,
      cfg.ignoreWhileTyping !== false ? 1 : 0
    ].join("|");
  }

  function sendWatcherCommand(cmd) {
    if (!watcherProc || !watcherProc.stdin || !watcherProc.stdin.writable) {
      return false;
    }
    try {
      watcherProc.stdin.write(cmd + "\n");
      return true;
    } catch (e) {
      logDebug("stdin write error: " + e);
      return false;
    }
  }

  function buildConfigCommand(cfg) {
    var hk = cfg.hotkey;
    return [
      "CONFIG",
      hk.vk || 0,
      hk.scanCode || 0,
      hk.extended ? 1 : 0,
      getKeyCharCode(hk),
      hk.alt ? 1 : 0,
      hk.ctrl ? 1 : 0,
      hk.shift ? 1 : 0,
      cfg.onlyPremiere ? 1 : 0,
      cfg.ignoreWhileTyping !== false ? 1 : 0
    ].join(" ");
  }

  function stopWatcher() {
    stoppingIntentionally = true;
    if (restartTimer) {
      clearTimeout(restartTimer);
      restartTimer = null;
    }
    stdoutBuffer = "";
    if (watcherProc) {
      try {
        if (watcherProc.stdin && watcherProc.stdin.writable) {
          watcherProc.stdin.write("QUIT\n");
          watcherProc.stdin.end();
        }
      } catch (e) {}
      try { watcherProc.kill(); } catch (e2) {}
      watcherProc = null;
    }
  }

  function applyConfigUpdate(explicitCfg) {
    var cfg = null;
    if (explicitCfg && explicitCfg.hotkey) {
      cfg = {
        hotkey: QuickFXConfig.normalizeHotkey(explicitCfg.hotkey),
        onlyPremiere: typeof explicitCfg.onlyPremiere === "boolean" ? explicitCfg.onlyPremiere : true,
        autoClose: typeof explicitCfg.autoClose === "boolean" ? explicitCfg.autoClose : true,
        ignoreWhileTyping: typeof explicitCfg.ignoreWhileTyping === "boolean" ? explicitCfg.ignoreWhileTyping : true
      };
    } else {
      cfg = QuickFXConfig.loadConfig();
    }

    if (!cfg || !cfg.hotkey || (!cfg.hotkey.vk && !cfg.hotkey.scanCode)) return;

    var sig = getConfigSignature(cfg);
    if (watcherProc && sig === activeConfigSignature) {
      return;
    }

    activeConfigSignature = sig;
    logDebug(
      "applyConfig hotkey=" + cfg.hotkey.label +
      " vk=" + cfg.hotkey.vk +
      " scan=" + cfg.hotkey.scanCode +
      " ext=" + (cfg.hotkey.extended ? 1 : 0) +
      " charCode=" + getKeyCharCode(cfg.hotkey)
    );

    if (watcherProc && sendWatcherCommand(buildConfigCommand(cfg))) {
      return;
    }

    startWatcher(cfg);
  }

  function startWatcher(initialCfg) {
    stopWatcher();
    stoppingIntentionally = false;

    var cfg = initialCfg || QuickFXConfig.loadConfig();
    if (!cfg || !cfg.hotkey || (!cfg.hotkey.vk && !cfg.hotkey.scanCode)) return;

    activeConfigSignature = getConfigSignature(cfg);

    var extPath = csInterface.getSystemPath(SystemPath.EXTENSION);
    var scriptPath = path.join(extPath, "scripts", "hotkey-watcher.ps1");
    var hk = cfg.hotkey;

    var args = [
      "-NoProfile",
      "-NonInteractive",
      "-WindowStyle", "Hidden",
      "-ExecutionPolicy", "Bypass",
      "-File", scriptPath,
      "-KeyCode", String(hk.vk || 0),
      "-ScanCode", String(hk.scanCode || 0),
      "-Extended", hk.extended ? "1" : "0",
      "-KeyCharCode", String(getKeyCharCode(hk)),
      "-Alt", hk.alt ? "1" : "0",
      "-Ctrl", hk.ctrl ? "1" : "0",
      "-Shift", hk.shift ? "1" : "0",
      "-OnlyPremiere", cfg.onlyPremiere ? "1" : "0",
      "-IgnoreWhileTyping", cfg.ignoreWhileTyping !== false ? "1" : "0",
      "-ParentPid", String(process.pid || 0)
    ];

    logDebug(
      "startWatcher v" + (QuickFXConfig.PLUGIN_VERSION || "?") +
      " hotkey=" + hk.label +
      " vk=" + (hk.vk || 0) +
      " scan=" + (hk.scanCode || 0) +
      " ext=" + (hk.extended ? 1 : 0)
    );

    try {
      var proc = cp.spawn("powershell.exe", args, {
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"]
      });
      watcherProc = proc;

      proc.stdin.on("error", function () {});

      proc.stdout.on("data", function (chunk) {
        if (proc !== watcherProc) return;
        stdoutBuffer += String(chunk);
        var lines = stdoutBuffer.split(/\r?\n/);
        stdoutBuffer = lines.pop() || "";

        for (var i = 0; i < lines.length; i++) {
          var line = lines[i].trim();
          if (line.indexOf("READY") === 0 || line.indexOf("CONFIGURED") === 0) {
            logDebug("watcher " + line);
          } else if (line === "TRIGGER") {
            var now = Date.now();
            if (now - lastTriggerTs < 200) {
              logDebug("trigger debounced");
              continue;
            }
            lastTriggerTs = now;
            handleTrigger();
          }
        }
      });

      proc.stderr.on("data", function (chunk) {
        var errText = String(chunk).trim();
        if (errText) logDebug("watcher stderr: " + errText.slice(0, 300));
      });

      proc.on("exit", function (code) {
        if (proc !== watcherProc) return;
        watcherProc = null;
        logDebug("watcher exit code=" + code + " intentional=" + stoppingIntentionally);
        if (!stoppingIntentionally) {
          restartTimer = setTimeout(function () {
            restartTimer = null;
            if (!stoppingIntentionally) startWatcher();
          }, 1500);
        }
      });
    } catch (e) {
      logDebug("spawn error: " + e);
    }
  }

  function startConfigFileWatcher() {
    var cfgPath = QuickFXConfig.getConfigFilePath ? QuickFXConfig.getConfigFilePath() : null;
    if (!cfgPath || !fs) return;

    try {
      if (fs.existsSync(cfgPath)) {
        lastConfigMtime = fs.statSync(cfgPath).mtimeMs || 0;
      }
    } catch (e) {}

    configPollTimer = setInterval(function () {
      try {
        if (!fs.existsSync(cfgPath)) return;
        var mtime = fs.statSync(cfgPath).mtimeMs || 0;
        if (mtime !== lastConfigMtime) {
          lastConfigMtime = mtime;
          setRecordingState(false);
          applyConfigUpdate();
        }
      } catch (e) {}
    }, 700);
  }

  function setRecordingState(active) {
    recordingHotkey = !!active;
    if (recordingSafetyTimer) {
      clearTimeout(recordingSafetyTimer);
      recordingSafetyTimer = null;
    }
    if (recordingHotkey) {
      sendWatcherCommand("PAUSE");
      // Safety net: never stay paused forever if Settings closes unexpectedly
      recordingSafetyTimer = setTimeout(function () {
        recordingSafetyTimer = null;
        recordingHotkey = false;
        sendWatcherCommand("RESUME");
        logDebug("recording safety timeout -> resumed");
      }, 20000);
    } else {
      sendWatcherCommand("RESUME");
    }
  }

  function openConsoleNow(isRetry) {
    if (reopenTimer) {
      clearTimeout(reopenTimer);
      reopenTimer = null;
    }
    if (openRetryTimer) {
      clearTimeout(openRetryTimer);
      openRetryTimer = null;
    }

    openingUntilTs = Date.now() + 450;
    logDebug("requestOpenExtension" + (isRetry ? " (retry)" : ""));
    csInterface.requestOpenExtension("com.quickfx.console", "");

    // Give Premiere Pro / CEF plenty of time to boot the Modeless window;
    // only retry once after 650ms if com.quickfx.console.opened still hasn't arrived.
    if (!isRetry) {
      openRetryTimer = setTimeout(function () {
        openRetryTimer = null;
        if (!consoleOpen) {
          openConsoleNow(true);
        }
      }, 650);
    }
  }

  function handleTrigger() {
    if (recordingHotkey) {
      logDebug("trigger ignored (recordingHotkey)");
      return;
    }

    if (!consoleOpen && Date.now() < openingUntilTs) {
      logDebug("trigger ignored (opening in progress)");
      return;
    }

    if (pendingPingTimer) {
      clearTimeout(pendingPingTimer);
      pendingPingTimer = null;
      pendingPingId = null;
    }

    logDebug("handleTrigger consoleOpen=" + consoleOpen + " consoleFocused=" + consoleFocused);

    if (!consoleOpen) {
      openConsoleNow(false);
      return;
    }

    // Verify if the console is still alive and whether it currently has focus:
    // - Alive & focused: app.js closes it (toggle off).
    // - Alive & unfocused (user clicked back into Premiere): app.js closes the stale instance
    //   and we immediately reopen it focused on this same press.
    // - Dead (e.g. closed via X button without firing beforeunload): timeout opens it immediately.
    var reqId = String(++pingSeq);
    pendingPingId = reqId;
    var ev = new CSEvent("com.quickfx.ping", "APPLICATION");
    ev.data = JSON.stringify({ reqId: reqId });
    csInterface.dispatchEvent(ev);

    pendingPingTimer = setTimeout(function () {
      if (pendingPingId !== reqId) return;
      pendingPingTimer = null;
      pendingPingId = null;
      logDebug("ping timeout -> console dead, opening now");
      consoleOpen = false;
      consoleFocused = false;
      openConsoleNow(false);
    }, 120);
  }

  csInterface.addEventListener("com.quickfx.bg.ping", function () {
    var pong = new CSEvent("com.quickfx.bg.pong", "APPLICATION");
    pong.data = JSON.stringify({ version: QuickFXConfig.PLUGIN_VERSION || "2.0.5" });
    csInterface.dispatchEvent(pong);
  });

  csInterface.addEventListener("com.quickfx.pong", function (ev) {
    var data = null;
    try {
      data = typeof ev.data === "string" ? JSON.parse(ev.data) : ev.data;
    } catch (e) {}
    if (!data || data.reqId !== pendingPingId) return;

    clearTimeout(pendingPingTimer);
    pendingPingTimer = null;
    pendingPingId = null;

    logDebug("pong focused=" + !!data.focused);
    consoleOpen = false;
    consoleFocused = false;

    if (!data.focused) {
      // Console was open in the background without focus: reopen fresh & focused
      if (reopenTimer) clearTimeout(reopenTimer);
      reopenTimer = setTimeout(function () { openConsoleNow(false); }, 120);
    }
  });

  // Track whether the floating console bar is open, closed, or focused
  csInterface.addEventListener("com.quickfx.console.opened", function () {
    if (openRetryTimer) {
      clearTimeout(openRetryTimer);
      openRetryTimer = null;
    }
    openingUntilTs = 0;
    consoleOpen = true;
    consoleFocused = true;
    logDebug("console.opened");
  });

  csInterface.addEventListener("com.quickfx.console.closed", function () {
    if (openRetryTimer) {
      clearTimeout(openRetryTimer);
      openRetryTimer = null;
    }
    openingUntilTs = 0;
    consoleOpen = false;
    consoleFocused = false;
    logDebug("console.closed");
  });

  csInterface.addEventListener("com.quickfx.console.focus", function () {
    consoleOpen = true;
    consoleFocused = true;
  });

  csInterface.addEventListener("com.quickfx.console.blur", function () {
    consoleFocused = false;
  });

  csInterface.addEventListener("com.quickfx.recording.start", function () {
    setRecordingState(true);
  });

  csInterface.addEventListener("com.quickfx.recording.stop", function () {
    setRecordingState(false);
  });

  // Update hotkey watcher immediately whenever Settings saves a new hotkey
  csInterface.addEventListener("com.quickfx.config.updated", function (ev) {
    setRecordingState(false);
    var parsed = null;
    try {
      if (ev && ev.data) {
        parsed = typeof ev.data === "string" ? JSON.parse(ev.data) : ev.data;
      }
    } catch (e) {}
    applyConfigUpdate(parsed);
  });

  window.addEventListener("beforeunload", function () {
    clearPendingTimers();
    stopWatcher();
  });

  startWatcher();
  startConfigFileWatcher();
})();
