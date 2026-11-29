/**
 * QuickFX Background Daemon (runs invisibly when Premiere Pro launches).
 * Listens for the user's configured activation hotkey and toggles the compact console bar.
 */
(function () {
  "use strict";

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

  var consoleOpen = false;
  var consoleFocused = false;
  var recordingHotkey = false;
  var lastTriggerTs = 0;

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
      if (fs.existsSync(logFilePath) && fs.statSync(logFilePath).size > 32768) {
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
  }

  function stopWatcher() {
    stoppingIntentionally = true;
    if (restartTimer) {
      clearTimeout(restartTimer);
      restartTimer = null;
    }
    stdoutBuffer = "";
    if (watcherProc) {
      try { watcherProc.kill(); } catch (e) {}
      watcherProc = null;
    }
  }

  function startWatcher() {
    stopWatcher();
    stoppingIntentionally = false;

    var cfg = QuickFXConfig.loadConfig();
    if (!cfg || !cfg.hotkey || !cfg.hotkey.vk) return;

    var extPath = csInterface.getSystemPath(SystemPath.EXTENSION);
    var scriptPath = path.join(extPath, "scripts", "hotkey-watcher.ps1");

    var args = [
      "-NoProfile",
      "-NonInteractive",
      "-WindowStyle", "Hidden",
      "-ExecutionPolicy", "Bypass",
      "-File", scriptPath,
      "-KeyCode", String(cfg.hotkey.vk),
      "-Alt", cfg.hotkey.alt ? "1" : "0",
      "-Ctrl", cfg.hotkey.ctrl ? "1" : "0",
      "-Shift", cfg.hotkey.shift ? "1" : "0",
      "-OnlyPremiere", cfg.onlyPremiere ? "1" : "0",
      "-ParentPid", String(process.pid || 0)
    ];

    logDebug("startWatcher v" + (QuickFXConfig.PLUGIN_VERSION || "?") + " hotkey=" + cfg.hotkey.label);

    try {
      var proc = cp.spawn("powershell.exe", args, {
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"]
      });
      watcherProc = proc;

      proc.stdout.on("data", function (chunk) {
        if (proc !== watcherProc) return;
        stdoutBuffer += String(chunk);
        var lines = stdoutBuffer.split(/\r?\n/);
        stdoutBuffer = lines.pop() || "";

        for (var i = 0; i < lines.length; i++) {
          var line = lines[i].trim();
          if (line.indexOf("READY") === 0) {
            logDebug("watcher " + line);
          } else if (line === "TRIGGER") {
            var now = Date.now();
            if (now - lastTriggerTs < 220) {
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
        if (errText) logDebug("watcher stderr: " + errText.slice(0, 200));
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

  function openConsoleNow(isRetry) {
    if (reopenTimer) {
      clearTimeout(reopenTimer);
      reopenTimer = null;
    }
    if (openRetryTimer) {
      clearTimeout(openRetryTimer);
      openRetryTimer = null;
    }

    logDebug("requestOpenExtension" + (isRetry ? " (retry)" : ""));
    csInterface.requestOpenExtension("com.quickfx.console", "");

    // If Premiere Pro silently ignores the first requestOpenExtension after closeExtension,
    // automatically retry once if com.quickfx.console.opened does not arrive in 180ms.
    if (!isRetry) {
      openRetryTimer = setTimeout(function () {
        openRetryTimer = null;
        if (!consoleOpen) {
          openConsoleNow(true);
        }
      }, 180);
    }
  }

  function handleTrigger() {
    if (recordingHotkey) {
      logDebug("trigger ignored (recordingHotkey)");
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
    }, 90);
  }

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
      reopenTimer = setTimeout(function () { openConsoleNow(false); }, 80);
    }
  });

  // Track whether the floating console bar is open, closed, or focused
  csInterface.addEventListener("com.quickfx.console.opened", function () {
    if (openRetryTimer) {
      clearTimeout(openRetryTimer);
      openRetryTimer = null;
    }
    consoleOpen = true;
    consoleFocused = true;
    logDebug("console.opened");
  });

  csInterface.addEventListener("com.quickfx.console.closed", function () {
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
    recordingHotkey = true;
  });

  csInterface.addEventListener("com.quickfx.recording.stop", function () {
    recordingHotkey = false;
  });

  // Restart hotkey watcher immediately whenever Settings saves a new hotkey
  csInterface.addEventListener("com.quickfx.config.updated", function () {
    recordingHotkey = false;
    startWatcher();
  });

  window.addEventListener("beforeunload", function () {
    clearPendingTimers();
    stopWatcher();
  });

  startWatcher();
})();
